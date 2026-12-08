import Menu from "./menu";
import { read, openNow } from "./db";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { menu, hours, notice } = await read();
  const open = openNow(hours);
  return (
    <main>
      <header className="hero">
        <div className="noren" aria-hidden="true">
          {["築", "地", "珈", "琲"].map((c) => (<span className="panel" key={c}>{c}</span>))}
        </div>
        <h1>Warkop Tsukiji</h1>
        <p>Kopi tubruk, mi rebus, dan onigiri. Pilih menu, lalu kirim pesanan ke kasir.</p>
        <span className={`pill ${open ? "on" : "off"}`}>{open ? "Buka sekarang" : "Sedang tutup"}{hours?.on ? ` · ${hours.open}–${hours.close}` : ""}</span>
      </header>
      <Menu cats={menu} notice={notice ?? ""} closed={open ? "" : `Warkop sedang tutup. Buka ${hours?.open}–${hours?.close}.`} />
    </main>
  );
}
