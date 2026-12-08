import { NextResponse } from "next/server";
import { isOwner, read } from "../../db";

export const dynamic = "force-dynamic";
export async function GET() {
  if (!(await isOwner())) return NextResponse.json({ error: "Hanya admin yang boleh." }, { status: 403 });
  const { menu, orders, promos, hours, notice, qris } = await read();
  return new NextResponse(JSON.stringify({ menu, orders, promos, hours, notice, qris }, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="cadangan-warkop-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
