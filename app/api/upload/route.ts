import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { isOwner, read, write } from "../../db";

export async function POST(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  const f = await req.formData();
  const file = f.get("file") as File | null;
  const kind = String(f.get("kind") ?? "menu");
  const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as Record<string, string>)[file?.type ?? ""];
  if (!file || !ext || file.size > 2_000_000) return NextResponse.json({ error: "Pakai gambar PNG/JPG/WEBP, maksimal 2 MB." }, { status: 400 });
  const name = (kind === "qris" ? "qris" : "m" + Date.now()) + "." + ext;
  const dir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  const url = `/uploads/${name}?v=${Date.now()}`;
  if (kind === "qris") { const db = await read(); db.qris = url; await write(db); }
  return NextResponse.json({ url });
}
