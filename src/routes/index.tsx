import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Receipt } from "@/components/Receipt";
import { rupiah, useStore } from "@/lib/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AidTrace Receipt — Transparansi Bantuan Pendidikan" },
      {
        name: "description",
        content:
          "Setiap distribusi bantuan pendidikan tercatat dan dikonfirmasi langsung oleh penerimanya.",
      },
      { property: "og:title", content: "AidTrace Receipt — Transparansi Bantuan Pendidikan" },
      {
        property: "og:description",
        content:
          "Setiap distribusi bantuan pendidikan tercatat dan dikonfirmasi langsung oleh penerimanya.",
      },
    ],
  }),
  component: Landing,
});

const LANGKAH = [
  {
    n: "01",
    t: "Admin mencatat",
    d: "Nominal, tanggal, dan penerima diringkas jadi hash SHA-256 tanpa nama. Hash itu ditandatangani admin di Phantom lalu masuk ke devnet.",
  },
  {
    n: "02",
    t: "Penerima mengonfirmasi",
    d: "Penerima menyatakan dana diterima sesuai atau tidak, dari wallet miliknya sendiri. Konfirmasi dari wallet lain ditolak.",
  },
  {
    n: "03",
    t: "Siapa pun memeriksa",
    d: "Halaman Audit membaca transaksi langsung dari devnet: memo, hash, penanda tangan admin, dan konfirmasi penerima.",
  },
];

const DI_CHAIN = [
  "Hash SHA-256 dari data distribusi",
  "ID record (DIST-0001, dst.)",
  "Status konfirmasi: sesuai atau tidak sesuai",
  "Tanda tangan wallet admin dan penerima",
];
const DI_DB = [
  "Nama penerima",
  "Nominal, tanggal, dan periode",
  "Salt untuk menghitung hash",
  "Jejak audit tindakan admin",
];

function Landing() {
  const store = useStore();
  // Beranda = tampilan publik: yang belum tercatat di devnet (hanya terlihat admin) tidak dihitung.
  const ds = (store?.distributions ?? []).filter((d) => d.status !== "MENUNGGU_CHAIN");
  const latest = [...ds].sort((a, b) => b.recordId.localeCompare(a.recordId))[0] ?? null;
  const jenjang = latest
    ? store?.recipients.find((r) => r.recipientId === latest.recipientId)?.jenjang
    : undefined;
  const total = ds.reduce((s, d) => s + d.amount, 0);
  const sesuai = ds.filter((d) => d.status === "DIKONFIRMASI_SESUAI").length;
  const ready = !!store;

  return (
    <div className="space-y-20">
      <section className="grid items-start gap-12 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="pt-2">
          <p className="label-mono text-muted-foreground">AidTrace Receipt · Solana devnet</p>
          <h1 className="mt-5 text-5xl font-bold leading-[0.95] sm:text-6xl xl:text-7xl">
            Bantuan sampai. Buktinya bisa <span className="hl">dicek siapa saja</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            AidTrace mencatat setiap distribusi bantuan pendidikan (PIP, KIP Kuliah, beasiswa
            daerah) sebagai sidik jari digital di blockchain. Penerima mengonfirmasi dari wallet-nya
            sendiri. Auditor memeriksa tanpa login dan tanpa harus percaya pada admin.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild size="lg">
              <Link to="/audit">
                Lihat audit publik <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              to="/connect"
              className="font-medium underline decoration-2 underline-offset-4 hover:decoration-[var(--marker)]"
            >
              Masuk dengan wallet
            </Link>
          </div>
        </div>
        <div className="lg:pt-6">
          <Receipt d={latest} {...(jenjang ? { jenjang } : {})} />
          <p className="label-mono mt-4 text-muted-foreground">
            {ready && latest
              ? "Distribusi terbaru dari data publik"
              : ready
                ? "Belum ada distribusi tercatat"
                : "Memuat data publik…"}
          </p>
        </div>
      </section>

      <section aria-label="Angka saat ini" className="grid gap-8 sm:grid-cols-3">
        {[
          ["Total disalurkan", ready ? rupiah(total) : "—"],
          ["Distribusi tercatat", ready ? String(ds.length) : "—"],
          ["Dikonfirmasi sesuai", ready ? `${sesuai} dari ${ds.length}` : "—"],
        ].map(([k, v]) => (
          <div key={k} className="border-t-2 border-ink pt-3">
            <p className="label-mono text-muted-foreground">{k}</p>
            <p className="tnum mt-2 font-display text-4xl font-bold leading-none">{v}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="font-display text-3xl font-bold">Cara kerjanya</h2>
        <ol className="mt-6 border-t border-foreground">
          {LANGKAH.map((l) => (
            <li
              key={l.n}
              className="dashed-rule grid gap-x-8 gap-y-2 py-6 sm:grid-cols-[5rem_1fr_1.4fr]"
            >
              <span className="tnum font-display text-4xl font-bold leading-none text-muted-foreground">
                {l.n}
              </span>
              <h3 className="font-display text-xl font-bold leading-tight">{l.t}</h3>
              <p className="text-muted-foreground">{l.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-10 md:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl font-bold">
            Yang tercatat di blockchain, dan yang tidak
          </h2>
          <p className="mt-4 max-w-md text-muted-foreground">
            Blockchain membuktikan data tidak diubah diam-diam. Ia tidak membuktikan uang sampai ke
            tangan penerima; itu yang dijawab oleh konfirmasi penerima sendiri.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {[
            ["Di blockchain", DI_CHAIN],
            ["Di database (off-chain)", DI_DB],
          ].map(([judul, daftar]) => (
            <div key={judul as string}>
              <h3 className="label-mono border-b-2 border-ink pb-2">{judul as string}</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {(daftar as string[]).map((x) => (
                  <li key={x} className="dashed-rule pb-2">
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
