"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { rupiah } from "../../data";

type O = { status: string; total: number; pay: string; payUrl?: string; qris: string; expiresAt: number; discount?: number; promo?: string; lines: { name: string; qty: number; note: string; sub: number }[] };
const steps = [["belum_bayar", "Menunggu pembayaran"], ["baru", "Pembayaran diterima, antre di kasir"], ["diproses", "Sedang dibuat"], ["selesai", "Siap, silakan ambil"]] as const;

export default function Lacak() {
  const { id } = useParams<{ id: string }>();
  const [o, setO] = useState<O | null | false>(null);
  useEffect(() => {
    const f = () => fetch(`/api/orders?id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : false)).then(setO);
    f(); const t = setInterval(f, 5000);
    return () => clearInterval(t);
  }, [id]);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(id); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const left = o ? Math.max(0, Math.floor((o.expiresAt - now) / 1000)) : 0;
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const st = o ? o.status : "";
  useEffect(() => { if (st === "selesai") { document.title = "Pesanan siap! · Warkop Tsukiji"; navigator.vibrate?.(300); } }, [st]);
  const wa = process.env.NEXT_PUBLIC_WA_NUMBER;
  const bank = process.env.NEXT_PUBLIC_BANK_INFO;
  const at = o ? steps.findIndex((s) => s[0] === o.status) : -1;
  const waText = o ? [`Pesanan #${id}`, ...o.lines.map((l) => `${l.qty}x ${l.name}${l.note ? ` (${l.note})` : ""}`), `Total: ${rupiah(o.total)}`, `Bayar: ${o.pay}`].join("\n") : "";

  return (
    <main className="adm">
      <h1>Pesanan #{id}</h1>
      {o === false ? <p>Pesanan tidak ditemukan. Periksa kembali nomornya.</p> : !o ? <p>Memuat...</p> : (
        <>
          {o.status === "batal" ? <p>Pesanan dibatalkan. Silakan pesan lagi dari menu.</p> : (
            <>
              {o.status === "belum_bayar" && (
                <section className="paycard">
                  <p>Kode pesanan Anda</p>
                  <div className="code">{id}</div>
                  <button className="chip" onClick={copy}>{copied ? "Kode tersalin" : "Salin kode"}</button>
                  <p>Total bayar: <b>{rupiah(o.total)}</b></p>
                  <p>{left > 0 ? <>Selesaikan pembayaran dalam <b>{mmss}</b>, atau pesanan dibatalkan otomatis.</> : "Waktu pembayaran habis. Pesanan akan segera dibatalkan."}</p>
                  {o.pay === "Online" && o.payUrl && <p><a className="send" href={o.payUrl}>Bayar sekarang</a></p>}
                  {o.pay === "Tunai" && <p>Pesanan Anda sudah tercatat di kasir. Silakan bayar tunai di kasir; kode di atas hanya sebagai penanda.</p>}
                  {o.pay === "QRIS" && (
                    <>
                      <p>Pesanan Anda sudah tercatat di kasir. Scan QRIS ini dan bayar sesuai total; kasir akan menandai pesanan lunas.</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {o.qris ? <img className="qrisimg" src={o.qris} alt="Kode QRIS" /> : <p>QRIS belum diatur. Silakan bayar langsung di kasir.</p>}
                    </>
                  )}
                  {o.pay === "Transfer" && <p>Transfer {rupiah(o.total)}{bank ? ` ke ${bank}` : ""}, lalu tunjukkan bukti transfer ke kasir. Pesanan Anda sudah tercatat.</p>}
                </section>
              )}
              <ol className="steps">{steps.map(([k, l], i) => (<li key={k} className={i <= at ? "on" : ""}>{l}</li>))}</ol>
            </>
          )}
          <h2>Rincian pesanan</h2>
          <ul>{o.lines.map((l, i) => (<li key={i}>{l.qty}x {l.name}{l.note && <em> ({l.note})</em>} · {rupiah(l.sub)}</li>))}</ul>
          {o.discount ? <p>Promo {o.promo}: -{rupiah(o.discount)}</p> : null}
          <p>Halaman ini diperbarui otomatis.</p>
          {wa && o.status !== "batal" && <p><a href={`https://wa.me/${wa}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer">Kirim kode pesanan lewat WhatsApp</a></p>}
        </>
      )}
      <p><a href="/">Kembali ke menu</a></p>
    </main>
  );
}
