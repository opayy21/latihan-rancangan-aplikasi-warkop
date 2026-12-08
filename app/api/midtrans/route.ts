import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { applyGateway, gw, read, write } from "../../db";

export async function POST(req: Request) {
  const b = await req.json();
  const key = gw().key;
  const sig = createHash("sha512").update(`${b.order_id}${b.status_code}${b.gross_amount}${key}`).digest("hex");
  const given = String(b.signature_key ?? "");
  if (!key || given.length !== sig.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(given)))
    return NextResponse.json({ error: "Signature tidak valid" }, { status: 403 });
  const db = await read();
  const o = db.orders.find((x) => x.gwId === b.order_id);
  if (o && Math.round(Number(b.gross_amount)) === o.total) { applyGateway(db, o, b.transaction_status, b.fraud_status); await write(db); }
  return NextResponse.json({ ok: true });
}
