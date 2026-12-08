import { NextResponse } from "next/server";
import { read, write, session, makeSession, checkPw, hashPw, pushLog, addLog } from "../../db";

const fails = new Map<string, { n: number; t: number }>();
const WINDOW = 10 * 60000;

export async function GET() {
  const s = await session();
  return NextResponse.json({ ok: !!s, name: s?.name, role: s?.role });
}
export async function POST(req: Request) {
  const { name = "", password = "" } = await req.json();
  const who = String(name).trim().toLowerCase() || "admin";
  const f = fails.get(who);
  const recent = f && Date.now() - f.t < WINDOW ? f.n : 0;
  if (recent >= 5) return NextResponse.json({ ok: false, error: `Terlalu banyak percobaan. Coba lagi ${Math.ceil((WINDOW - (Date.now() - (f?.t ?? 0))) / 60000)} menit lagi.` }, { status: 429 });
  let role: "owner" | "kasir" | null = null;
  let label = who;
  if (who === "admin") { if (process.env.ADMIN_PASSWORD && password === process.env.ADMIN_PASSWORD) role = "owner"; }
  else {
    const u = (await read()).users?.find((x) => x.name.toLowerCase() === who);
    if (u && checkPw(String(password), u.pw)) { role = "kasir"; label = u.name; }
  }
  if (!role && recent + 1 === 5) await addLog(who, "Akun terkunci setelah 5 kali salah");
  if (!role) { fails.set(who, { n: recent + 1, t: Date.now() }); return NextResponse.json({ ok: false }, { status: 401 }); }
  fails.delete(who);
  await addLog(label, "Masuk");
  const res = NextResponse.json({ ok: true, name: label, role });
  res.cookies.set("wt_admin", makeSession(label, role), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12 });
  return res;
}
export async function DELETE() {
  const s = await session();
  if (s) await addLog(s.name, "Keluar");
  const res = NextResponse.json({ ok: true });
  res.cookies.set("wt_admin", "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
export async function PATCH(req: Request) {
  const s = await session();
  if (!s || s.role !== "kasir") return NextResponse.json({ error: "Admin mengganti password lewat ADMIN_PASSWORD di .env.local." }, { status: 400 });
  const { oldPassword = "", newPassword = "" } = await req.json();
  if (String(newPassword).length < 6) return NextResponse.json({ error: "Password baru minimal 6 karakter." }, { status: 400 });
  const db = await read();
  const u = db.users?.find((x) => x.name === s.name);
  if (!u || !checkPw(String(oldPassword), u.pw)) return NextResponse.json({ error: "Password lama salah." }, { status: 400 });
  u.pw = hashPw(String(newPassword));
  pushLog(db, s.name, "Ganti password");
  await write(db);
  return NextResponse.json({ ok: true });
}
