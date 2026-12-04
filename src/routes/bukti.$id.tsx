import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { getBuktiFn } from "@/backend/fns";
import { Receipt } from "@/components/Receipt";
import { ErrorBox, Loading, PageTitle } from "@/components/states";
import type { BuktiData } from "@/lib/types";
import { verifyDistribution, type CheckState, type VerifyResult } from "@/lib/verify";

export const Route = createFileRoute("/bukti/$id")({
  head: () => ({
    meta: [
      { title: "Bukti distribusi — AidTrace Receipt" },
      {
        name: "description",
        content: "Verifikasi bukti distribusi bantuan lewat tautan penerima.",
      },
      // Tautan ini bersifat pribadi (dibagikan penerima), jangan diindeks mesin pencari.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Bukti,
});

const IKON: Record<CheckState, { Icon: typeof CheckCircle2; cls: string; sr: string }> = {
  ok: { Icon: CheckCircle2, cls: "text-success", sr: "lolos" },
  fail: { Icon: XCircle, cls: "text-destructive", sr: "gagal" },
  skip: { Icon: MinusCircle, cls: "text-muted-foreground", sr: "tidak berlaku" },
};

type Fase =
  | { t: "memuat" }
  | { t: "gagal"; pesan: string }
  | { t: "siap"; data: BuktiData; hasil: VerifyResult };

function Bukti() {
  const { id } = Route.useParams();
  const [fase, setFase] = useState<Fase>({ t: "memuat" });
  // Bagian # dibaca di browser saja, dan dibaca ulang bila berubah (mis. alamat disunting),
  // supaya hasil yang tampil selalu sesuai dengan tautan di kolom alamat.
  const [hash, setHash] = useState<string | null>(null);

  useEffect(() => {
    const baca = () => setHash(window.location.hash);
    baca();
    window.addEventListener("hashchange", baca);
    return () => window.removeEventListener("hashchange", baca);
  }, []);

  useEffect(() => {
    if (hash === null) return;
    let batal = false;
    setFase({ t: "memuat" });
    // Kode bukti ada di bagian # (tidak ikut terkirim ke server dan tidak tercatat di log akses).
    const kode = new URLSearchParams(hash.slice(1)).get("k") ?? "";
    if (!/^[0-9a-f]{32}$/.test(kode)) {
      setFase({
        t: "gagal",
        pesan: "Tautan bukti tidak lengkap. Minta penerima mengirim ulang tautannya.",
      });
      return;
    }
    (async () => {
      try {
        const data = await getBuktiFn({ data: { recordId: id, kode } });
        const hasil = await verifyDistribution(data.distribution, data.walletPenerima, data.admins);
        if (!batal) setFase({ t: "siap", data, hasil });
      } catch (e) {
        if (!batal)
          setFase({
            t: "gagal",
            pesan: e instanceof Error ? e.message : "Gagal memuat bukti.",
          });
      }
    })();
    return () => {
      batal = true;
    };
  }, [id, hash]);

  if (fase.t === "memuat") return <Loading text="Memeriksa bukti di devnet…" />;
  if (fase.t === "gagal")
    return (
      <div className="max-w-xl space-y-4">
        <PageTitle title="Bukti distribusi" />
        <ErrorBox>{fase.pesan}</ErrorBox>
        <Link to="/audit" className="underline underline-offset-4">
          Lihat Audit publik
        </Link>
      </div>
    );

  const { data, hasil } = fase;
  const lolos = hasil.verdict === "cocok";
  return (
    <div className="space-y-8">
      <PageTitle
        title={`Bukti ${data.distribution.recordId}`}
        sub="Dibuka lewat tautan dari penerima. Pemeriksaan dijalankan di browser Anda, langsung ke Solana devnet."
      />
      <div className="grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr]">
        <Receipt d={data.distribution} />
        <div>
          <div
            role="status"
            className={`border-l-4 p-4 ${
              lolos
                ? "border-success bg-success-soft text-success"
                : hasil.verdict === "tidak_cocok"
                  ? "border-destructive bg-destructive-soft text-destructive"
                  : "border-warning bg-warning-soft text-foreground"
            }`}
          >
            <p className="font-display text-xl font-bold">
              {lolos
                ? "Semua pemeriksaan lolos"
                : hasil.verdict === "tidak_cocok"
                  ? "Ada pemeriksaan yang gagal"
                  : "Pemeriksaan belum selesai"}
            </p>
            <p className="mt-1 text-sm">{hasil.summary}</p>
          </div>
          <ul className="mt-5 border-t border-foreground">
            {hasil.checks.map((c) => {
              const ic = IKON[c.state];
              return (
                <li key={c.label} className="dashed-rule flex gap-3 py-3 text-sm">
                  <ic.Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ic.cls}`} aria-hidden="true" />
                  <div>
                    <p className="font-medium">
                      {c.label} <span className="sr-only">({ic.sr})</span>
                    </p>
                    <p className="break-words text-muted-foreground">{c.detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 text-xs text-muted-foreground">
            Blockchain membuktikan data tidak diubah setelah dicatat. Ia tidak membuktikan uang
            sampai ke tangan penerima; itu dinyatakan penerima lewat konfirmasinya.
          </p>
        </div>
      </div>
    </div>
  );
}
