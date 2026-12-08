export type Item = { id: string; name: string; desc: string; price: number; img?: string; sold?: boolean; stock?: number };
export type Category = { title: string; items: Item[] };

export const menu: Category[] = [
  { title: "Kopi & teh", items: [
    { id: "k1", name: "Kopi tubruk Sumida", desc: "Tubruk pekat, ampas turun pelan di gelas.", price: 8000 },
    { id: "k2", name: "Kopi susu es Tsukiji", desc: "Susu, gula aren, es batu balok.", price: 15000 },
    { id: "k3", name: "Matcha susu", desc: "Matcha dingin dengan susu segar.", price: 18000 },
    { id: "k4", name: "Teh tarik hojicha", desc: "Teh panggang beraroma kacang, dikocok busa.", price: 16000 },
  ]},
  { title: "Mi & nasi", items: [
    { id: "m1", name: "Indomie rebus telur", desc: "Kuah panas, telur setengah matang, cabe rawit.", price: 12000 },
    { id: "m2", name: "Indomie goreng katsu", desc: "Mi goreng, ayam katsu, saus tonkatsu.", price: 20000 },
    { id: "m3", name: "Onigiri tuna mayo", desc: "Nasi kepal isi tuna, dibungkus nori.", price: 10000 },
    { id: "m4", name: "Onigiri sambal teri", desc: "Nasi kepal isi sambal teri pedas.", price: 9000 },
  ]},
  { title: "Cemilan", items: [
    { id: "c1", name: "Mendoan (3 pcs)", desc: "Tempe tipis setengah kering, cabe rawit.", price: 7000 },
    { id: "c2", name: "Karaage ayam", desc: "Ayam goreng renyah ala pasar ikan Tsukiji.", price: 16000 },
    { id: "c3", name: "Pisang bakar kinako", desc: "Pisang bakar, bubuk kinako, susu kental.", price: 14000 },
  ]},
];

export const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");
