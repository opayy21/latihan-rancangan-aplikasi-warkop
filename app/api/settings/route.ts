import { NextResponse } from "next/server";
import { isOwner, read, write, hashPw, Promo, pushLog, session } from "../../db";

export const dynamic = "force-dynamic";
const deny = () => NextResponse.json({ error: "Hanya admin yang boleh." }, { status: 403 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET() {
  if (!(await isOwner())) return deny();
  const db = await read();
  return NextResponse.json({ hours: db.hours ?? { on: false, open: "08:00", close: "22:00" }, promos: db.promos ?? [], users: (db.users ?? []).map((u) => u.name), notice: db.notice ?? "", log: (db.log ?? []).slice(0, 50) });
}
export async function PUT(req: Request) {
  if (!(await isOwner())) return deny();
  const { hours, promos, notice } = await req.json();
  const db = await read();
  db.hours = hours;
  db.notice = String(notice ?? "").slice(0, 140);
  pushLog(db, (await session())?.name ?? "admin", "Ubah pengaturan");
  db.promos = ((promos ?? []) as Promo[]).filter((p) => p.code?.trim()).map((p) => ({ ...p, code: p.code.trim(), value: Number(p.value) || 0, min: Number(p.min) || 0 }));
  await write(db);
  return NextResponse.json({ ok: true });
}
export async function POST(req: Request) {
  if (!(await isOwner())) return deny();
  const b = await req.json();
  const db = await read();
  db.users ??= [];
  pushLog(db, (await session())?.name ?? "admin", `Akun: ${b.action} ${b.name ?? ""}`);
  if (b.action === "addUser") {
    const name = String(b.name ?? "").trim();
    if (!/^[A-Za-z0-9 _-]{3,20}$/.test(name) || name.toLowerCase() === "admin") return bad("Nama 3-20 karakter (huruf/angka) dan bukan 'admin'.");
    if (String(b.password ?? "").length < 6) return bad("Password minimal 6 karakter.");
    if (db.users.some((u) => u.name.toLowerCase() === name.toLowerCase())) return bad("Nama sudah dipakai.");
    db.users.push({ name, pw: hashPw(String(b.password)) });
  } else if (b.action === "delUser") db.users = db.users.filter((u) => u.name !== b.name);
  else if (b.action === "resetPw") {
    const u = db.users.find((x) => x.name === b.name);
    if (!u || String(b.password ?? "").length < 6) return bad("Password minimal 6 karakter.");
    u.pw = hashPw(String(b.password));
  }
  await write(db);
  return NextResponse.json({ ok: true });
}
