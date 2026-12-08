import { promises as fs } from "fs";
import path from "path";
import { createHmac, scryptSync, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { menu as seed, Category } from "./data";

export type Line = { id?: string; name: string; qty: number; note: string; sub: number };
export type Order = { id: string; at: string; who: string; pay: string; lines: Line[]; total: number; status: "belum_bayar" | "baru" | "diproses" | "selesai" | "batal"; paidAt?: string; gwId?: string; payUrl?: string; subtotal?: number; discount?: number; promo?: string };
export type DB = { menu: Category[]; orders: Order[]; qris?: string; hours?: Hours; promos?: Promo[]; users?: { name: string; pw: string }[]; notice?: string; log?: { t: string; who: string; text: string }[] };

const FILE = path.join(process.cwd(), "data", "db.json");
export const TTL = Number(process.env.ORDER_TTL_MIN ?? 30);
export async function read(): Promise<DB> {
  let db: DB;
  try { db = JSON.parse(await fs.readFile(FILE, "utf8")); } catch { db = { menu: seed, orders: [] }; }
  if (sweep(db)) await write(db);
  return db;
}
export function cancelOrder(db: DB, o: Order) {
  for (const l of o.lines) {
    const m = db.menu.flatMap((c) => c.items).find((i) => i.id === l.id);
    if (m && m.stock !== undefined) { m.stock += l.qty; if (m.stock > 0) m.sold = false; }
  }
  o.status = "batal";
}
function sweep(db: DB) {
  let changed = false;
  for (const o of db.orders) {
    const limit = (TTL + (o.gwId ? 10 : 0)) * 60000;
    if (o.status === "belum_bayar" && Date.now() - Date.parse(o.at) > limit) { cancelOrder(db, o); changed = true; }
  }
  return changed;
}
export function applyGateway(db: DB, o: Order, ts: string, fraud?: string) {
  if (o.status !== "belum_bayar") return;
  if (ts === "settlement" || (ts === "capture" && fraud === "accept")) { o.status = "baru"; o.paidAt = new Date().toISOString(); }
  else if (["expire", "cancel", "deny"].includes(ts)) cancelOrder(db, o);
}
export function gw() {
  const prod = process.env.MIDTRANS_IS_PRODUCTION === "true";
  return { key: process.env.MIDTRANS_SERVER_KEY ?? "", snap: prod ? "https://app.midtrans.com" : "https://app.sandbox.midtrans.com", api: prod ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com" };
}
export const auth = (key: string) => "Basic " + Buffer.from(key + ":").toString("base64");
export async function write(db: DB) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(db, null, 2));
}
export type Role = "owner" | "kasir";
export type Hours = { on: boolean; open: string; close: string };
export type Promo = { code: string; type: "persen" | "rupiah"; value: number; min: number; active: boolean };
const secret = () => (process.env.ADMIN_PASSWORD ?? "") + ":tsukiji-session";
const mac = (p: string) => createHmac("sha256", secret()).update(p).digest("hex");
export function makeSession(name: string, role: Role) {
  const p = `${name}|${role}|${Date.now() + 12 * 3600e3}`;
  return Buffer.from(p).toString("base64url") + "." + mac(p);
}
export async function session(): Promise<{ name: string; role: Role } | null> {
  if (!process.env.ADMIN_PASSWORD) return null;
  const c = (await cookies()).get("wt_admin")?.value ?? "";
  const [b, h = ""] = c.split(".");
  const p = Buffer.from(b ?? "", "base64url").toString();
  const want = mac(p);
  if (h.length !== want.length || !timingSafeEqual(Buffer.from(h), Buffer.from(want))) return null;
  const [name, role, exp] = p.split("|");
  if (Date.now() > Number(exp)) return null;
  if (role === "kasir" && !(await read()).users?.some((u) => u.name === name)) return null;
  return { name, role: role as Role };
}
export const isAdmin = async () => !!(await session());
export const isOwner = async () => (await session())?.role === "owner";
export function hashPw(pw: string) { const s = randomBytes(8).toString("hex"); return s + ":" + scryptSync(pw, s, 32).toString("hex"); }
export function checkPw(pw: string, stored: string) {
  const [s, h] = stored.split(":"); const x = scryptSync(pw, s, 32).toString("hex");
  return x.length === h.length && timingSafeEqual(Buffer.from(x), Buffer.from(h));
}
export function openNow(h?: Hours) {
  if (!h?.on) return true;
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: process.env.SHOP_TZ ?? "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  return h.open <= h.close ? t >= h.open && t < h.close : t >= h.open || t < h.close;
}
export function calcPromo(promos: Promo[] = [], code: string, sub: number): { discount: number; error?: string; code?: string } {
  const p = promos.find((x) => x.active && x.code.toLowerCase() === code.trim().toLowerCase());
  if (!p) return { discount: 0, error: "Kode promo tidak valid." };
  if (sub < p.min) return { discount: 0, error: `Minimal belanja Rp ${p.min.toLocaleString("id-ID")}.` };
  const raw = p.type === "persen" ? Math.round((sub * Math.min(p.value, 100)) / 100) : p.value;
  return { discount: Math.max(0, Math.min(raw, sub - 1000)), code: p.code };
}

export function pushLog(db: DB, who: string, text: string) {
  db.log ??= [];
  db.log.unshift({ t: new Date().toISOString(), who, text });
  db.log.length = Math.min(db.log.length, 200);
}
export async function addLog(who: string, text: string) {
  const db = await read();
  pushLog(db, who, text);
  await write(db);
}
