import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { STATUS_LABEL, useStore, type Status } from "@/lib/store";
import { useWallet } from "@/lib/wallet";

export function Loading({ text = "Memuat data…" }: { text?: string }) {
  return (
    <div
      role="status"
      className="label-mono flex items-center justify-center gap-2 py-16 text-muted-foreground"
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {text}
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-input bg-card/60 px-6 py-10">
      <p className="label-mono text-muted-foreground">Kosong</p>
      <p className="mt-2 font-display text-lg font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-prose text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 border-l-4 border-destructive bg-destructive-soft p-4 text-sm text-destructive"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> <div>{children}</div>
    </div>
  );
}
export function Warn({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 border-l-4 border-warning bg-warning-soft p-3 text-sm text-foreground"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />{" "}
      <div>{children}</div>
    </div>
  );
}
/**
 * Penjaga halaman terbatas — tidak menampilkan halaman "khusus …", langsung mengalihkan:
 *  - belum masuk / sudah keluar      → halaman Masuk (/connect)
 *  - masuk sebagai peran lain        → halamannya sendiri (/admin atau /penerima)
 * Saat halaman dimuat ulang, Phantom butuh sesaat untuk tersambung kembali; selama ada
 * sesi di server kita tunggu sebentar agar tidak salah mengalihkan.
 */
export function NoAccess(_props: { need: "Admin" | "Penerima" }) {
  const { role, wallet } = useWallet();
  const data = useStore();
  const nav = useNavigate();
  const hasSession = !!data?.session;
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const target =
    role === "admin"
      ? "/admin"
      : role === "penerima"
        ? "/penerima"
        : hasSession && !wallet && !waited
          ? null // tunggu Phantom tersambung ulang
          : "/connect";
  useEffect(() => {
    if (target) void nav({ to: target, replace: true });
  }, [target, nav]);
  return <Loading text="Mengalihkan…" />;
}

export function StatusBadge({ s }: { s: Status }) {
  // Gaya stempel: kotak bergaris, huruf mono. Menunggu = garis putus-putus (belum final).
  const cls =
    s === "DIKONFIRMASI_SESUAI"
      ? "border-success text-success"
      : s === "DIKONFIRMASI_TIDAK_SESUAI"
        ? "border-destructive text-destructive"
        : s === "TERCATAT"
          ? "border-foreground text-foreground"
          : "border-dashed border-muted-foreground text-muted-foreground";
  return (
    <span
      className={`label-mono inline-flex items-center whitespace-nowrap rounded-sm border px-1.5 py-1 ${cls}`}
    >
      {STATUS_LABEL[s]}
    </span>
  );
}
export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-3xl font-bold leading-tight md:text-4xl">{title}</h1>
      {sub && <p className="mt-2 max-w-prose text-muted-foreground">{sub}</p>}
    </div>
  );
}
export const selectCls =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
