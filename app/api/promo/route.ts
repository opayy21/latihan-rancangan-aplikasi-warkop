import { NextResponse } from "next/server";
import { calcPromo, read } from "../../db";

export async function POST(req: Request) {
  const { code = "", subtotal = 0 } = await req.json();
  return NextResponse.json(calcPromo((await read()).promos, String(code), Number(subtotal)));
}
