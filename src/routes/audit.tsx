import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { verifyAll } from "@/lib/verify";
import { Label } from "@/components/ui/label";
import { STATUS_LABEL, rupiah, useStore, useStoreError, type Status } from "@/lib/store";
import { useWallet } from "@/lib/wallet";
import { explorerUrl } from "@/services/blockchainService";
import { Empty, ErrorBox, Loading, PageTitle, StatusBadge, selectCls } from "@/components/states";
import { Stat } from "@/components/Stat";
import { VerifyButton } from "@/components/VerifyButton";

export const Route = createFileRoute("/audit")({
  head: () => ({
    meta: [
      { title: "Audit — AidTrace Receipt" },
      {
        name: "description",
        content:
          "Angka transparansi dan bukti on-chain setiap distribusi bantuan. Identitas penerima dilindungi.",
      },
      { property: "og:title", content: "Audit — AidTrace Receipt" },
      {
        property: "og:description",
        content:
          "Angka transparansi dan bukti on-chain setiap distribusi bantuan. Identitas penerima dilindungi.",
      },
    ],
  }),
  component: Audit,
});

const STATUSES = (Object.keys(STATUS_LABEL) as Status[]).filter((s) => s !== "MENUNGGU_CHAIN");

function Audit() {
  const store = useStore();
  const err = useStoreError();
  const { role } = useWallet();
  const [prog, setProg] = useState("");
  const [stat, setStat] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  if (err) return <ErrorBox>{err}</ErrorBox>;
  if (!store) return <Loading />;

  // Audit hanya memuat distribusi yang sudah tercatat di devnet (yang menunggu transaksi
  // adalah urusan admin di Dashboard). Angka dihitung server, bukan dari baris di bawah.
  const all = store.distributions.filter((d) => d.status !== "MENUNGGU_CHAIN");
  const rows = all.filter((d) => (!prog || d.program === prog) && (!stat || d.status === stat));
  const rg = store.ringkasan;
  const dikonfirmasi =
    (rg.perStatus.DIKONFIRMASI_SESUAI ?? 0) + (rg.perStatus.DIKONFIRMASI_TIDAK_SESUAI ?? 0);
  const bad = rg.perStatus.DIKONFIRMASI_TIDAK_SESUAI ?? 0;
  // Wallet penerima hanya ada di data admin dan pemilik; baris anonim memakai pemeriksaan on-chain.
  const walletOf = new Map(store.recipients.map((r) => [r.recipientId, r.walletAddress]));
  const busy = progress !== null && progress.done < progress.total;
  const checkAll = () =>
    void verifyAll(
      rows.map((d) => ({ d, wallet: walletOf.get(d.recipientId) ?? null })),
      store.admins,
      (done, total) => setProgress({ done, total }),
    );

  const catatan =
    role === "admin"
      ? "Tampilan admin: semua distribusi tampil lengkap dan bisa diverifikasi penuh."
      : role === "penerima"
        ? "Distribusi Anda ditandai “Anda” dan bisa diverifikasi penuh. Distribusi penerima lain tampil anonim, jadi hanya bisa dicek on-chain."
        : "Tampilan publik: identitas penerima tidak ditampilkan. Setiap distribusi bisa dicek buktinya di blockchain. Verifikasi penuh hanya untuk admin, pemilik, atau pemegang tautan bukti dari penerima.";

  return (
    <div className="space-y-6">
      <PageTitle title="Audit" sub={catatan} />
      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-3">
        <Stat label="Total disalurkan" value={rupiah(rg.totalNominal)} />
        <Stat
          label="Dikonfirmasi penerima"
          value={`${rg.jumlah ? Math.round((dikonfirmasi / rg.jumlah) * 100) : 0}%`}
          tone="success"
        />
        <Stat label="Laporan tidak sesuai" value={String(bad)} tone="danger" />
      </div>

      {rg.perProgram.length > 0 && (
        <div>
          <p className="label-mono border-b-2 border-ink pb-2">Per program</p>
          <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {rg.perProgram.map((p) => (
              <li key={p.program} className="dashed-rule flex items-baseline justify-between py-2">
                <span className="font-medium">{p.program}</span>
                <span className="tnum font-mono text-sm text-muted-foreground">
                  {p.jumlah}× · {rupiah(p.nominal)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="fp">Program</Label>
          <select
            id="fp"
            className={selectCls}
            value={prog}
            onChange={(e) => setProg(e.target.value)}
          >
            <option value="">Semua program</option>
            {(store?.programs ?? []).map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fs">Status</Label>
          <select
            id="fs"
            className={selectCls}
            value={stat}
            onChange={(e) => setStat(e.target.value)}
          >
            <option value="">Semua status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={checkAll} disabled={busy || rows.length === 0}>
          <ShieldCheck className="h-4 w-4" />{" "}
          {busy ? "Memverifikasi…" : `Verifikasi semua (${rows.length})`}
        </Button>
        {progress && (
          <div
            className="flex items-center gap-2 min-w-48 flex-1 max-w-sm"
            role="status"
            aria-live="polite"
          >
            <Progress value={(progress.done / Math.max(progress.total, 1)) * 100} className="h-2" />
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {progress.done}/{progress.total}
            </span>
          </div>
        )}
        <p className="basis-full text-xs text-muted-foreground">
          Verifikasi membaca transaksi langsung dari Solana devnet. Pada distribusi yang tampil
          anonim, yang diperiksa: format memo, penanda tangan admin, dan konfirmasi di chain. Pada
          distribusi lengkap, ditambah kecocokan hash dengan data dan wallet penerima.
        </p>
      </div>
      {rows.length === 0 ? (
        all.length === 0 ? (
          <Empty title="Belum ada distribusi tercatat">
            Distribusi akan muncul di sini setelah admin mencatatnya dan transaksinya terbaca di
            devnet.
          </Empty>
        ) : (
          <Empty title="Tidak ada data">Ubah filter untuk melihat distribusi lain.</Empty>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="border-b border-foreground bg-muted text-left text-muted-foreground">
              <tr>
                {[
                  "Record",
                  "Penerima",
                  "Program",
                  "Jenjang",
                  "Nominal",
                  "Tanggal",
                  "Status",
                  "Explorer",
                  "Verifikasi",
                ].map((h) => (
                  <th key={h} className="label-mono whitespace-nowrap px-4 py-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((d) => (
                <tr key={d.recordId}>
                  <td className="px-4 py-3 font-mono whitespace-nowrap">{d.recordId}</td>
                  <td className="px-4 py-3 font-mono whitespace-nowrap">
                    {d.anonim ? (
                      <span className="text-muted-foreground">Anonim</span>
                    ) : role === "penerima" ? (
                      <>
                        {d.recipientId}{" "}
                        <span className="label-mono rounded-sm bg-marker px-1.5 py-1 text-ink">
                          Anda
                        </span>
                      </>
                    ) : (
                      d.recipientId
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{d.program}</td>
                  <td className="px-4 py-3">{d.jenjang ?? "—"}</td>
                  <td className="tnum px-4 py-3 whitespace-nowrap">{rupiah(d.amount)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{d.date}</td>
                  <td className="px-4 py-3">
                    <StatusBadge s={d.status} />
                  </td>
                  <td className="px-4 py-3">
                    {d.distSignature && (
                      <a
                        className="text-primary underline whitespace-nowrap"
                        href={explorerUrl(d.distSignature)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {d.distSignature.slice(0, 8)}…
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <VerifyButton d={d} size="sm" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
