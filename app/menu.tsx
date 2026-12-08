"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Category, rupiah } from "./data";

const TINTS = ["#25396b", "#d2453a", "#9a6f3c", "#1b2430"];
const PAYS = ["Tunai", "QRIS", "Transfer", ...(process.env.NEXT_PUBLIC_ONLINE_PAY === "true" ? ["Online"] : [])];

export default function Menu({ cats, closed, notice }: { cats: Category[]; closed: string; notice: string }) {
  const router = useRouter();
  const [cart, setCart] = useState<Record<string, { qty: number; note: string }>>({});
  const [who, setWho] = useState("");
  const [pay, setPay] = useState("Tunai");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("Semua");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [last, setLast] = useState("");
  const [promo, setPromo] = useState("");
  const [disc, setDisc] = useState(0);
  const [pmsg, setPmsg] = useState("");
  const [sheet, setSheet] = useState(false);

  useEffect(() => { try { setWho(localStorage.getItem("wt_who") ?? ""); setLast(localStorage.getItem("wt_last") ?? ""); } catch {} }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);

  const all = cats.flatMap((c) => c.items);
  const lines = all.filter((i) => cart[i.id]?.qty);
  const total = lines.reduce((s, i) => s + i.price * cart[i.id].qty, 0);
  const count = lines.reduce((s, i) => s + cart[i.id].qty, 0);
  const shown = cats
    .map((c) => ({ ...c, items: c.items.filter((i) => (cat === "Semua" || c.title === cat) && (i.name + i.desc).toLowerCase().includes(q.toLowerCase())) }))
    .filter((c) => c.items.length);

  const applyPromo = async () => {
    if (!promo.trim()) { setDisc(0); setPmsg(""); return; }
    const r = await fetch("/api/promo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: promo, subtotal: total }) });
    const d = await r.json();
    setDisc(d.discount ?? 0); setPmsg(d.error ?? `Hemat ${rupiah(d.discount)}`);
  };
  useEffect(() => { if (disc > 0) applyPromo(); }, [total]);
  useEffect(() => { if (!count) setSheet(false); }, [count]);

  const change = (id: string, d: number) =>
    setCart((c) => ({ ...c, [id]: { note: c[id]?.note ?? "", qty: Math.max(0, (c[id]?.qty ?? 0) + d) } }));
  const setNote = (id: string, note: string) => setCart((c) => ({ ...c, [id]: { ...c[id], note } }));
  const stepper = (id: string, name: string, max?: number) => (
    <div className="qty">
      <button onClick={() => change(id, -1)} aria-label={`Kurangi ${name}`}>−</button>
      <b>{cart[id]?.qty ?? 0}</b>
      <button disabled={max !== undefined && (cart[id]?.qty ?? 0) >= max} onClick={() => change(id, 1)} aria-label={`Tambah ${name}`}>+</button>
    </div>
  );

  const send = async () => {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ who, pay, promo: disc > 0 ? promo : "", items: lines.map((i) => ({ id: i.id, ...cart[i.id] })) }),
      });
      const o = await res.json();
      if (!res.ok) throw new Error(o.error ?? "Gagal mengirim pesanan");
      if (o.payUrl) { window.location.href = o.payUrl; return; }
      try { localStorage.setItem("wt_who", who); localStorage.setItem("wt_last", o.id); } catch {}
      setCart({}); router.push(`/lacak/${o.id}`);
    } catch (e) { setErr(e instanceof Error ? e.message : "Gagal mengirim pesanan"); }
    setBusy(false);
  };

  return (
    <>
      <div className="wrap">
        {notice && <p className="notice"><b>INFO</b> {notice}</p>}
        {closed && <p className="closed" role="alert">{closed}</p>}
        {last && <p className="last">Pesanan terakhir Anda: <a href={`/lacak/${last}`}>#{last}</a></p>}
        <div className="nav">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari menu favorit" aria-label="Cari menu" />
          <div className="chips">
            {["Semua", ...cats.map((c) => c.title)].map((t) => (<button key={t} className="chip" aria-pressed={cat === t} onClick={() => setCat(t)}>{t}</button>))}
          </div>
        </div>
        {!shown.length && <p>Menu tidak ditemukan. Coba kata kunci lain.</p>}
        {shown.map((c) => (
          <section key={c.title}>
            <h2 className="sec">{c.title}</h2>
            <div className="grid">
              {c.items.map((i) => {
                const n = cart[i.id]?.qty ?? 0;
                return (
                  <article className={`dish${i.sold ? " off" : ""}`} key={i.id}>
                    <div className="pic" style={i.img ? undefined : { background: TINTS[cats.findIndex((x) => x.title === c.title) % 4] }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {i.img ? <img src={i.img} alt={i.name} loading="lazy" /> : <span aria-hidden="true">{i.name[0]}</span>}
                      {i.sold && <em className="badge">Habis</em>}
                      {!i.sold && i.stock !== undefined && i.stock <= 5 && <em className="badge warn">Sisa {i.stock}</em>}
                    </div>
                    <div className="dbody">
                      <h3>{i.name}</h3>
                      <p>{i.desc}</p>
                      <div className="dfoot">
                        <b>{rupiah(i.price)}</b>
                        {i.sold ? null : n ? stepper(i.id, i.name, i.stock) : <button className="add" onClick={() => change(i.id, 1)}>Tambah</button>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {count > 0 && !sheet && (
        <div className="fab">
          <div className="sum"><strong>{count} item</strong><span>{rupiah(total - disc)}</span></div>
          <button className="send" onClick={() => setSheet(true)}>Lihat keranjang</button>
        </div>
      )}

      {sheet && (
        <div className="scrim" onClick={() => setSheet(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Keranjang" onClick={(e) => e.stopPropagation()}>
            <header><h2>Keranjang</h2><button className="chip" onClick={() => setSheet(false)}>Tutup</button></header>
            <ul>
              {lines.map((i) => (
                <li key={i.id}>
                  <div className="lrow"><b>{i.name}</b><span>{rupiah(i.price * cart[i.id].qty)}</span>{stepper(i.id, i.name, i.stock)}</div>
                  <input className="note" value={cart[i.id].note} onChange={(e) => setNote(i.id, e.target.value)} placeholder="Catatan: kurang gula, tanpa pedas" aria-label={`Catatan untuk ${i.name}`} />
                </li>
              ))}
            </ul>
            <label className="field">Nomor meja atau nama<input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Contoh: Meja 4" /></label>
            <div className="field"><span>Metode bayar</span><div className="chips">{PAYS.map((p) => (<button key={p} className="chip" aria-pressed={pay === p} onClick={() => setPay(p)}>{p === "Online" ? "Online (otomatis)" : p}</button>))}</div></div>
            <div className="field"><span>Kode promo</span><div className="pw"><input value={promo} onChange={(e) => { setPromo(e.target.value); setDisc(0); setPmsg(""); }} placeholder="Punya kode promo?" /><button className="chip" onClick={applyPromo}>Pakai</button></div>{pmsg && <small>{pmsg}</small>}</div>
            <dl className="tot">
              <div><dt>Subtotal</dt><dd>{rupiah(total)}</dd></div>
              {disc > 0 && <div><dt>Diskon</dt><dd>-{rupiah(disc)}</dd></div>}
              <div className="grand"><dt>Total</dt><dd>{rupiah(total - disc)}</dd></div>
            </dl>
            {err && <p role="alert" className="err">{err}</p>}
            <button className="send wide" disabled={busy || !!closed} onClick={send}>{busy ? "Mengirim..." : closed ? "Warkop sedang tutup" : "Kirim pesanan"}</button>
          </div>
        </div>
      )}
    </>
  );
}
