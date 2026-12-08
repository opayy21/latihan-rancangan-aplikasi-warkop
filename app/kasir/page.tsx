"use client";
import { useEffect, useRef, useState } from "react";
import { Category, rupiah } from "../data";

type Order = { id: string; at: string; who: string; pay: string; total: number; discount?: number; promo?: string; status: "belum_bayar" | "baru" | "diproses" | "selesai"; lines: { name: string; qty: number; note: string; sub: number }[] };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const beep = () => { try { const a = new AudioContext(); const o = a.createOscillator(); o.connect(a.destination); o.frequency.value = 880; o.start(); setTimeout(() => { o.stop(); a.close(); }, 350); } catch {} };

export default function Kasir() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"orders" | "menu" | "report" | "settings">("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<Category[]>([]);
  const [qris, setQris] = useState("");
  const [sound, setSound] = useState(true);
  const [date, setDate] = useState(() => new Date().toLocaleDateString("sv-SE"));
  const [me, setMe] = useState<{ name: string; role: string } | null>(null);
  const [uname, setUname] = useState("");
  const [show, setShow] = useState(false);
  const [busyL, setBusyL] = useState(false);
  const [cp, setCp] = useState<{ o: string; n: string } | null>(null);
  type Cfg = { hours: { on: boolean; open: string; close: string }; promos: { code: string; type: "persen" | "rupiah"; value: number; min: number; active: boolean }[]; users: string[]; notice: string; log: { t: string; who: string; text: string }[] };
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [nu, setNu] = useState({ name: "", password: "" });
  const [qs, setQs] = useState("");
  const soundRef = useRef(true); soundRef.current = sound;
  const known = useRef<Set<string> | null>(null);

  useEffect(() => { try { setUname(localStorage.getItem("wt_uname") ?? ""); } catch {} fetch("/api/auth").then((r) => r.json()).then((d) => { setOk(d.ok); if (d.ok) setMe({ name: d.name, role: d.role }); }); }, []);
  const expire = () => { setMsg("Sesi habis. Silakan masuk lagi."); known.current = null; setMe(null); setOk(false); };
  const load = () => fetch("/api/orders").then((r) => { if (r.status === 401) { expire(); return []; } return r.ok ? r.json() : []; }).then((d: Order[]) => {
    if (known.current && d.some((o) => !known.current!.has(o.id)) && soundRef.current) beep();
    known.current = new Set(d.map((o) => o.id)); setOrders(d);
  });
  useEffect(() => {
    if (!ok) return;
    load(); fetch("/api/menu").then((r) => r.json()).then((d) => { setMenu(d.menu); setQris(d.qris ?? ""); });
    if (me?.role === "owner") fetch("/api/settings").then((r) => r.json()).then(setCfg);
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [ok]);

  const login = async () => {
    setBusyL(true); setMsg("");
    try {
      const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: uname, password: pw }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { try { localStorage.setItem("wt_uname", uname); } catch {} setMe({ name: d.name, role: d.role }); setPw(""); setOk(true); }
      else setMsg(d.error ?? "Nama atau password salah.");
    } catch { setMsg("Tidak bisa terhubung ke server."); }
    setBusyL(false);
  };
  const savePw = async () => {
    if (!cp) return;
    const r = await fetch("/api/auth", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ oldPassword: cp.o, newPassword: cp.n }) });
    const d = await r.json(); alert(r.ok ? "Password diganti." : d.error ?? "Gagal."); if (r.ok) setCp(null);
  };
  const advance = async (o: Order) => {
    const to = o.status === "belum_bayar" ? "baru" : o.status === "baru" ? "diproses" : o.status === "diproses" ? "selesai" : null;
    if (!to) return;
    await fetch("/api/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, status: to }) });
    load();
  };
  const logout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    known.current = null; setOrders([]); setCfg(null); setMe(null); setPw(""); setMsg(""); setOk(false);
  };
  const cancel = async (o: Order) => {
    const warn = o.pay === "Online" ? " Pesanan Online: refund harus diproses manual di dashboard Midtrans." : " Kembalikan uang ke pelanggan jika sudah dibayar.";
    if (!confirm(`Batalkan pesanan #${o.id}?${warn}`)) return;
    await fetch("/api/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, status: "batal" }) });
    load();
  };
  const struk = (o: Order) => {
    const w = window.open("", "_blank", "width=320,height=600"); if (!w) return;
    const t = ["WARKOP TSUKIJI", `#${o.id}  ${new Date(o.at).toLocaleString("id-ID")}`, o.who ? `Atas nama: ${o.who}` : "", "--------------------------",
      ...o.lines.map((l) => `${l.qty}x ${l.name}${l.note ? ` (${l.note})` : ""}  ${rupiah(l.sub)}`),
      "--------------------------", ...(o.discount ? [`Diskon (${o.promo}): -${rupiah(o.discount)}`] : []), `TOTAL ${rupiah(o.total)}`, `Bayar: ${o.pay}`, "", "Terima kasih!"].join("\n");
    w.document.write(`<pre style="font:13px monospace;width:260px;white-space:pre-wrap">${esc(t)}</pre>`);
    w.document.close(); w.focus(); w.print();
  };
  const upload = async (file: File, kind: string) => {
    const fd = new FormData(); fd.append("file", file); fd.append("kind", kind);
    const r = await fetch("/api/upload", { method: "POST", body: fd }); const d = await r.json();
    if (!r.ok) { setMsg(d.error); return null; }
    return d.url as string;
  };
  const edit = (ci: number, ii: number, p: object) =>
    setMenu((m) => m.map((c, a) => (a !== ci ? c : { ...c, items: c.items.map((it, b) => (b !== ii ? it : { ...it, ...p })) })));
  const add = (ci: number) =>
    setMenu((m) => m.map((c, a) => (a !== ci ? c : { ...c, items: [...c.items, { id: "n" + Date.now(), name: "Menu baru", desc: "", price: 10000 }] })));
  const del = (ci: number, ii: number) =>
    setMenu((m) => m.map((c, a) => (a !== ci ? c : { ...c, items: c.items.filter((_, b) => b !== ii) })));
  const save = async () => {
    const r = await fetch("/api/menu", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(menu) });
    setMsg(r.ok ? "Menu tersimpan." : "Gagal menyimpan menu.");
  };

  const safe = (c: string) => (/^[=+\-@\t\r]/.test(c) ? "'" + c : c);
  const csv = () => {
    const rows = [["Kode", "Waktu", "Nama/Meja", "Bayar", "Status", "Total", "Item"],
      ...day.map((o) => [o.id, new Date(o.at).toLocaleString("id-ID"), o.who, o.pay, o.status, String(o.total), o.lines.map((l) => `${l.qty}x ${l.name}${l.note ? ` (${l.note})` : ""}`).join("; ")])];
    const body = rows.map((r) => r.map((c) => `"${safe(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }));
    a.download = `pesanan-${date}.csv`; a.click();
  };
  const day = orders.filter((o) => new Date(o.at).toLocaleDateString("sv-SE") === date && o.status !== "belum_bayar");
  const pays: Record<string, number> = {}; const items: Record<string, number> = {};
  day.forEach((o) => { pays[o.pay] = (pays[o.pay] ?? 0) + o.total; o.lines.forEach((l) => { items[l.name] = (items[l.name] ?? 0) + l.qty; }); });

  const hrs: Record<number, number> = {};
  day.forEach((o) => { const h = new Date(o.at).getHours(); hrs[h] = (hrs[h] ?? 0) + 1; });
  const top = Object.entries(hrs).sort((a, b) => b[1] - a[1])[0];
  const busy = top ? `${String(top[0]).padStart(2, "0")}.00 (${top[1]} pesanan)` : "-";
  const days7 = Array.from({ length: 7 }, (_, k) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - k));
    const key = d.toLocaleDateString("sv-SE");
    return { key, label: d.toLocaleDateString("id-ID", { weekday: "short" }), v: orders.filter((o) => o.status !== "belum_bayar" && new Date(o.at).toLocaleDateString("sv-SE") === key).reduce((a, o) => a + o.total, 0) };
  });
  const maxV = Math.max(1, ...days7.map((d) => d.v));
  const H = { "Content-Type": "application/json" };
  const setH = (patch: object) => setCfg((c) => c && { ...c, hours: { ...c.hours, ...patch } });
  const setP = (i: number, patch: object) => setCfg((c) => c && { ...c, promos: c.promos.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const saveCfg = async () => {
    const r = await fetch("/api/settings", { method: "PUT", headers: H, body: JSON.stringify({ hours: cfg?.hours, promos: cfg?.promos, notice: cfg?.notice }) });
    setMsg(r.ok ? "Pengaturan tersimpan." : "Gagal menyimpan.");
  };
  const userAct = async (body: object) => {
    const r = await fetch("/api/settings", { method: "POST", headers: H, body: JSON.stringify(body) });
    const d = await r.json(); setMsg(r.ok ? "Berhasil." : d.error ?? "Gagal.");
    if (r.ok) { setNu({ name: "", password: "" }); fetch("/api/settings").then((x) => x.json()).then(setCfg); }
  };
  if (ok === null) return <main className="adm"><p>Memuat...</p></main>;
  if (!ok) return (
    <main className="login">
      <div className="lcard">
        <div className="noren mini" aria-hidden="true">{["築", "地"].map((c) => (<span className="panel" key={c}>{c}</span>))}</div>
        <h1>Masuk kasir</h1>
        <p className="muted">Kosongkan nama untuk masuk sebagai admin.</p>
        <label>Nama<input value={uname} onChange={(e) => setUname(e.target.value)} autoComplete="username" placeholder="admin" /></label>
        <label>Password
          <span className="pw">
            <input type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && pw && !busyL && login()} autoComplete="current-password" />
            <button type="button" className="chip" onClick={() => setShow(!show)}>{show ? "Sembunyikan" : "Lihat"}</button>
          </span>
        </label>
        <button className="send wide" disabled={busyL || !pw} onClick={login}>{busyL ? "Memeriksa..." : "Masuk"}</button>
        {msg && <p role="alert" className="err">{msg}</p>}
        <a href="/">Kembali ke menu pelanggan</a>
      </div>
    </main>
  );

  return (
    <main className="adm">
      <h1>Kasir Warkop Tsukiji</h1>
      <p>Masuk sebagai <b>{me?.name}</b> ({me?.role === "owner" ? "admin" : "kasir"}) <button className="chip" onClick={logout}>Keluar</button>{me?.role === "kasir" && <button className="chip" onClick={() => setCp({ o: "", n: "" })}>Ganti password</button>}</p>
      {cp && (
        <p className="edit">
          <input type="password" value={cp.o} onChange={(e) => setCp({ ...cp, o: e.target.value })} placeholder="Password lama" aria-label="Password lama" />
          <input type="password" value={cp.n} onChange={(e) => setCp({ ...cp, n: e.target.value })} placeholder="Password baru (min. 6)" aria-label="Password baru" />
          <button className="chip" onClick={savePw}>Simpan</button><button className="chip" onClick={() => setCp(null)}>Batal</button>
        </p>
      )}
      <div className="tools">
        <button className="chip" aria-pressed={tab === "orders"} onClick={() => setTab("orders")}>Pesanan ({orders.filter((o) => o.status !== "selesai").length} aktif)</button>
        <button className="chip" aria-pressed={tab === "report"} onClick={() => setTab("report")}>Laporan</button>
        {me?.role === "owner" && (<><button className="chip" aria-pressed={tab === "menu"} onClick={() => setTab("menu")}>Menu & harga</button><button className="chip" aria-pressed={tab === "settings"} onClick={() => setTab("settings")}>Pengaturan</button></>)}
        <label><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Bunyi pesanan baru</label>
      </div>
      {tab === "orders" && (
        <>
          <p className="tools">
            <input type="search" value={qs} onChange={(e) => setQs(e.target.value)} placeholder="Cari kode atau nama" aria-label="Cari pesanan" />
            <a href="/" target="_blank" rel="noreferrer">+ Buat pesanan manual</a>
          </p>
          {!orders.length && <p>Belum ada pesanan. Halaman ini diperbarui otomatis tiap 5 detik.</p>}
          {orders.filter((o) => !qs.trim() || (o.id + " " + o.who).toLowerCase().includes(qs.trim().toLowerCase())).map((o) => (
            <article className={`ord ${o.status}`} key={o.id}>
              <header><strong>#{o.id} {o.who && `· ${o.who}`}</strong>{o.status === "belum_bayar" && <b className="unpaid">BELUM DIBAYAR</b>}<span>{new Date(o.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} · {o.pay}</span></header>
              <ul>{o.lines.map((l, i) => (<li key={i}>{l.qty}x {l.name}{l.note && <em> ({l.note})</em>}</li>))}</ul>
              {o.discount ? <p>Promo {o.promo}: -{rupiah(o.discount)}</p> : null}
              <footer><b>{rupiah(o.total)}</b>
                <span>
                  <button className="chip" onClick={() => struk(o)}>Cetak struk</button>{" "}
                  {o.status !== "selesai" && <><button className="chip" onClick={() => cancel(o)}>Batalkan</button>{" "}</>}
                  {o.status === "selesai" ? <span>Selesai</span> : <button className="add" onClick={() => advance(o)}>{o.status === "belum_bayar" ? "Uang diterima" : o.status === "baru" ? "Proses pesanan" : "Tandai selesai"}</button>}
                </span>
              </footer>
            </article>
          ))}
        </>
      )}
      {tab === "report" && (
        <section>
          <h2>Ringkasan</h2>
          <p><input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Tanggal laporan" /> <button className="chip" onClick={csv}>Unduh CSV</button></p>
          <p><b>{rupiah(day.reduce((s, o) => s + o.total, 0))}</b> dari {day.length} pesanan</p>
          {day.length > 0 && <p>Rata-rata {rupiah(Math.round(day.reduce((s, o) => s + o.total, 0) / day.length))} per pesanan · jam tersibuk {busy}</p>}
          <h3>7 hari terakhir</h3>
          <div className="chart">{days7.map((d) => (<div className="bar7" key={d.key} title={rupiah(d.v)}><div className="col"><i style={{ height: `${(d.v / maxV) * 100}%` }} /></div><small>{d.v ? `${Math.round(d.v / 1000)}k` : "-"}</small><span>{d.label}</span></div>))}</div>
          <h3>Per metode bayar</h3>
          <ul>{Object.entries(pays).map(([k, v]) => (<li key={k}>{k}: {rupiah(v)}</li>))}</ul>
          <h3>Menu terlaris</h3>
          <ol>{Object.entries(items).sort((a, b) => b[1] - a[1]).map(([k, v]) => (<li key={k}>{k}: {v} porsi</li>))}</ol>
          {!day.length && <p>Belum ada pesanan lunas pada tanggal ini.</p>}
        </section>
      )}
      {tab === "menu" && me?.role === "owner" && (
        <>
          <section>
            <h2>QRIS</h2>
            {qris && <img src={qris} alt="QRIS" width={140} />}
            <div><input type="file" accept="image/*" aria-label="Gambar QRIS" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const u = await upload(f, "qris"); if (u) { setQris(u); setMsg("QRIS terunggah."); } }} /></div>
          </section>
          {menu.map((c, ci) => (
            <section key={c.title}>
              <h2>{c.title}</h2>
              {c.items.map((it, ii) => (
                <div className="edit" key={it.id}>
                  {it.img && <img src={it.img} alt="" />}
                  <input value={it.name} onChange={(e) => edit(ci, ii, { name: e.target.value })} aria-label="Nama menu" />
                  <input type="number" value={it.price} onChange={(e) => edit(ci, ii, { price: Number(e.target.value) })} aria-label="Harga" />
                  <input type="number" value={it.stock ?? ""} placeholder="Stok" onChange={(e) => { const v = e.target.value === "" ? undefined : Number(e.target.value); edit(ci, ii, { stock: v, ...(v && v > 0 ? { sold: false } : {}) }); }} aria-label="Stok (kosong = tak terbatas)" />
                  <input type="file" accept="image/*" aria-label="Foto menu" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const u = await upload(f, "menu"); if (u) { edit(ci, ii, { img: u }); setMsg("Foto terunggah. Klik Simpan menu."); } }} />
                  <label><input type="checkbox" checked={!!it.sold} onChange={(e) => edit(ci, ii, { sold: e.target.checked })} /> Habis</label>
                  <button className="chip" onClick={() => del(ci, ii)}>Hapus</button>
                </div>
              ))}
              <button className="chip" onClick={() => add(ci)}>+ Tambah menu di {c.title}</button>
            </section>
          ))}
          <p><button className="send" onClick={save}>Simpan menu</button> {msg}</p>
        </>
      )}
      {tab === "settings" && me?.role === "owner" && cfg && (
        <>
          <section>
            <h2>Jam buka</h2>
            <label><input type="checkbox" checked={cfg.hours.on} onChange={(e) => setH({ on: e.target.checked })} /> Tolak pesanan di luar jam buka</label>
            <p><input type="time" value={cfg.hours.open} onChange={(e) => setH({ open: e.target.value })} aria-label="Jam buka" /> sampai <input type="time" value={cfg.hours.close} onChange={(e) => setH({ close: e.target.value })} aria-label="Jam tutup" /></p>
          </section>
          <section>
            <h2>Kode promo</h2>
            {cfg.promos.map((p, i) => (
              <div className="edit" key={i}>
                <input value={p.code} onChange={(e) => setP(i, { code: e.target.value })} placeholder="KODE" aria-label="Kode" />
                <select value={p.type} onChange={(e) => setP(i, { type: e.target.value })} aria-label="Jenis"><option value="persen">Persen (%)</option><option value="rupiah">Rupiah (Rp)</option></select>
                <input type="number" value={p.value} onChange={(e) => setP(i, { value: Number(e.target.value) })} aria-label="Nilai" />
                <input type="number" value={p.min} onChange={(e) => setP(i, { min: Number(e.target.value) })} placeholder="Min. belanja" aria-label="Minimal belanja" />
                <label><input type="checkbox" checked={p.active} onChange={(e) => setP(i, { active: e.target.checked })} /> Aktif</label>
                <button className="chip" onClick={() => setCfg({ ...cfg, promos: cfg.promos.filter((_, j) => j !== i) })}>Hapus</button>
              </div>
            ))}
            <button className="chip" onClick={() => setCfg({ ...cfg, promos: [...cfg.promos, { code: "", type: "persen", value: 10, min: 0, active: true }] })}>+ Tambah promo</button>
          </section>
          <p><button className="send" onClick={saveCfg}>Simpan pengaturan</button> {msg}</p>
          <section>
            <h2>Akun kasir</h2>
            {cfg.users.length === 0 && <p>Belum ada akun kasir. Akun kasir hanya bisa mengelola pesanan.</p>}
            {cfg.users.map((u) => (<div className="edit" key={u}><b>{u}</b><button className="chip" onClick={() => { const n = prompt(`Password baru untuk ${u} (min. 6 karakter):`); if (n) userAct({ action: "resetPw", name: u, password: n }); }}>Reset password</button><button className="chip" onClick={() => userAct({ action: "delUser", name: u })}>Hapus</button></div>))}
            <div className="edit">
              <input value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} placeholder="Nama kasir" aria-label="Nama kasir" />
              <input type="password" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} placeholder="Password (min. 6)" aria-label="Password kasir" />
              <button className="chip" onClick={() => userAct({ action: "addUser", ...nu })}>+ Tambah akun</button>
            </div>
          </section>
          <section>
            <h2>Pengumuman untuk pelanggan</h2>
            <input value={cfg.notice} onChange={(e) => setCfg({ ...cfg, notice: e.target.value })} placeholder="Contoh: Kopi susu diskon sampai jam 5 sore" aria-label="Pengumuman" maxLength={140} style={{ width: "100%" }} />
            <p><button className="send" onClick={saveCfg}>Simpan pengaturan</button> {msg}</p>
          </section>
          <section>
            <h2>Cadangan & log aktivitas</h2>
            <p><a href="/api/backup">Unduh cadangan data (JSON)</a></p>
            {cfg.log.length === 0 ? <p>Belum ada aktivitas.</p> : <ul className="log">{cfg.log.slice(0, 30).map((l, i) => (<li key={i}><time>{new Date(l.t).toLocaleString("id-ID")}</time> <b>{l.who}</b> {l.text}</li>))}</ul>}
          </section>
        </>
      )}
    </main>
  );
}
