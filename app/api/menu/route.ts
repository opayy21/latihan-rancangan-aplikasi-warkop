import { NextResponse } from "next/server";
import { isOwner, read, write, pushLog, session } from "../../db";

export const dynamic = "force-dynamic";
export async function GET() { const db = await read();
  return NextResponse.json({ menu: db.menu, qris: db.qris ?? "" }); }
export async function PUT(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  const db = await read();
  db.menu = await req.json();
  pushLog(db, (await session())?.name ?? "admin", "Ubah menu");
  await write(db);
  return NextResponse.json({ ok: true });
}
