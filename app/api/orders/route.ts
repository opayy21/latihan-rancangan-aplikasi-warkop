import { NextResponse } from "next/server";
import { isAdmin, read, write, Line, Order, cancelOrder, applyGateway, gw, auth, TTL, calcPromo, openNow, pushLog, session } from "../../db";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const db = await read();
    const o = db.orders.find((x) => x.id === id);
    if (o && o.status === "belum_bayar" && o.gwId) {
      try {
        const g = gw();
        const r = await fetch(`${g.api}/v2/${o.gwId}/status`, { headers: { Accept: "application/json", Authorization: auth(g.key) } });
        const d = await r.json();
        if (d.transaction_status) { applyGateway(db, o, d.transaction_status, d.fraud_status); await write(db); }
      } catch {}
    }
    return o ? NextResponse.json({ id: o.id, status: o.status, total: o.total, pay: o.pay, payUrl: o.status === "belum_bayar" ? o.payUrl : undefined, qris: db.qris ?? "", discount: o.discount, promo: o.promo, expiresAt: Date.parse(o.at) + (TTL + (o.gwId ? 10 : 0)) * 60000, lines: o.lines.map((l) => ({ name: l.name, qty: l.qty, note: l.note, sub: l.sub })) }) : NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });
  }
  if (!(await isAdmin())) return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  return NextResponse.json((await read()).orders.filter((o) => o.status !== "batal").reverse());
}
export async function POST(req: Request) {
  const { who = "", pay = "Tunai", items = [], promo = "" } = await req.json();
  if (pay === "Online" && !gw().key) return NextResponse.json({ error: "Pembayaran online belum diaktifkan." }, { status: 400 });
  const db = await read();
  if (!openNow(db.hours)) return NextResponse.json({ error: `Warkop sedang tutup. Buka ${db.hours?.open}–${db.hours?.close}.` }, { status: 400 });
  const byId = new Map(db.menu.flatMap((c) => c.items).map((i) => [i.id, i]));
  const lines: Line[] = [];
  const used: [typeof items[0] & { stock?: number; sold?: boolean }, number][] = [];
  for (const it of items) {
    const m = byId.get(it.id);
    const qty = Math.floor(Number(it.qty));
    if (!m || m.sold || !(qty > 0) || qty > 99) continue;
    if (m.stock !== undefined && qty > m.stock) return NextResponse.json({ error: `Stok ${m.name} tinggal ${m.stock}.` }, { status: 400 });
    used.push([m, qty]);
    lines.push({ id: m.id, name: m.name, qty, note: String(it.note ?? "").slice(0, 120), sub: m.price * qty });
  }
  if (!lines.length) return NextResponse.json({ error: "Tidak ada item yang tersedia. Segarkan halaman." }, { status: 400 });
  for (const [m, q] of used) if (m.stock !== undefined) { m.stock -= q; if (m.stock <= 0) m.sold = true; }
  const subtotal = lines.reduce((s, l) => s + l.sub, 0);
  const pr = promo ? calcPromo(db.promos, String(promo), subtotal) : ({ discount: 0 } as ReturnType<typeof calcPromo>);
  if (pr.error) return NextResponse.json({ error: pr.error }, { status: 400 });
  const order: Order = {
    id: Date.now().toString(36).toUpperCase().slice(-5), at: new Date().toISOString(),
    who: String(who).slice(0, 40), pay: ["Tunai", "QRIS", "Transfer", "Online"].includes(pay) ? pay : "Tunai",
    lines, subtotal, discount: pr.discount || undefined, promo: pr.code, total: subtotal - pr.discount, status: "belum_bayar",
  };
  db.orders.push(order);
  if (order.pay === "Online") {
    try {
      const g = gw();
      order.gwId = `${order.id}-${Date.now().toString(36)}`;
      const r = await fetch(`${g.snap}/snap/v1/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: auth(g.key) },
        body: JSON.stringify({
          transaction_details: { order_id: order.gwId, gross_amount: order.total },
          expiry: { unit: "minutes", duration: TTL },
          callbacks: { finish: `${new URL(req.url).origin}/lacak/${order.id}` },
        }),
      });
      const d = await r.json();
      if (!r.ok || !d.redirect_url) throw new Error(`Midtrans ${r.status}: ${JSON.stringify(d)}`);
      order.payUrl = d.redirect_url;
    } catch (e) {
      const g = gw();
      console.error("[midtrans]", e, { host: g.snap, keyPrefix: g.key.slice(0, 14), keyLength: g.key.length });
      cancelOrder(db, order);
      db.orders = db.orders.filter((x) => x.id !== order.id);
      await write(db);
      return NextResponse.json({ error: "Pembayaran online gagal dibuat. Coba lagi atau pilih metode lain." }, { status: 502 });
    }
  }
  await write(db);
  return NextResponse.json(order);
}
export async function PATCH(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  const { id, status } = await req.json();
  const db = await read();
  const o = db.orders.find((x) => x.id === id);
  if (!o) return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  const flow: Record<string, string[]> = { belum_bayar: ["baru", "batal"], baru: ["diproses", "batal"], diproses: ["selesai", "batal"] };
  if (!flow[o.status]?.includes(status)) return NextResponse.json({ error: "Perubahan status tidak valid" }, { status: 400 });
  if (status === "batal") cancelOrder(db, o);
  if (status === "baru") o.paidAt = new Date().toISOString();
  pushLog(db, (await session())?.name ?? "?", `Pesanan #${o.id} → ${status}`);
  o.status = status;
  await write(db);
  return NextResponse.json(o);
}
