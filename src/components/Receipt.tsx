import { rupiah, STATUS_LABEL, type Distribution } from "@/lib/store";
import { explorerUrl } from "@/services/blockchainService";

const short = (h: string) => (h.length > 18 ? `${h.slice(0, 10)}…${h.slice(-6)}` : h);

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="dashed-rule flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="label-mono shrink-0 text-muted-foreground">{k}</dt>
      <dd className="tnum min-w-0 truncate text-right font-mono text-[13px]">{children}</dd>
    </div>
  );
}

/**
 * Struk satu distribusi. Hanya memakai data publik: tanpa nama penerima,
 * hanya ID penerima, jenjang, program, nominal, status, dan hash.
 */
export function Receipt({ d, jenjang }: { d: Distribution | null; jenjang?: string }) {
  const sesuai = d?.status === "DIKONFIRMASI_SESUAI";
  const tidak = d?.status === "DIKONFIRMASI_TIDAK_SESUAI";
  const stampTone = sesuai
    ? "border-success text-success"
    : tidak
      ? "border-destructive text-destructive"
      : "border-foreground text-foreground";
  return (
    <div className="receipt-wrap">
      <article className="receipt px-6 pt-6" aria-label="Contoh struk distribusi">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="font-display text-lg font-bold leading-none">AidTrace</p>
            <p className="label-mono mt-1.5 text-muted-foreground">Tanda terima distribusi</p>
          </div>
          <p className="label-mono text-right text-muted-foreground">
            No.
            <br />
            <span className="text-foreground">{d?.recordId ?? "DIST-····"}</span>
          </p>
        </header>

        <dl className="mt-5 border-t border-dashed border-foreground/30">
          <Row k="Penerima">{d?.anonim ? "Anonim" : (d?.recipientId ?? "REC-····")}</Row>
          <Row k="Program">{d?.program ?? "—"}</Row>
          <Row k="Jenjang">{d?.jenjang ?? jenjang ?? "—"}</Row>
          <Row k="Tanggal">{d?.date ?? "—"}</Row>
          <Row k="Periode">{d?.period ?? "—"}</Row>
        </dl>

        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="label-mono text-muted-foreground">Nominal</p>
            <p className="tnum font-display text-3xl font-bold leading-none">
              {d ? rupiah(d.amount) : "Rp —"}
            </p>
          </div>
          {d && (
            <span
              className={`label-mono -rotate-3 rounded-sm border-2 px-2 py-1.5 ${stampTone}`}
              aria-label={`Status: ${STATUS_LABEL[d.status]}`}
            >
              {STATUS_LABEL[d.status]}
            </span>
          )}
        </div>

        <dl className="mt-5 border-t border-dashed border-foreground/30">
          <Row k="Hash">{d?.hash ? short(d.hash) : d ? "dikunci di devnet" : "—"}</Row>
          <Row k="Transaksi">
            {d?.distSignature ? (
              <a
                className="underline underline-offset-2 hover:text-primary"
                href={explorerUrl(d.distSignature)}
                target="_blank"
                rel="noreferrer"
              >
                {d.distSignature.slice(0, 8)}…
              </a>
            ) : (
              "belum ada"
            )}
          </Row>
        </dl>
        <p className="label-mono pt-4 text-center text-muted-foreground">
          {d?.anonim ? "Identitas penerima tidak ditampilkan" : "Nama penerima tidak dicetak"}
        </p>
      </article>
    </div>
  );
}
