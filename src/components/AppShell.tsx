import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import type { ReactNode } from "react";
import { Home, LayoutDashboard, Users, FilePlus2, Search, Wallet, Inbox, Tags } from "lucide-react";
import { useWallet, signOut } from "@/lib/wallet";
import { ChatWidget } from "@/components/ChatWidget";

type Item = {
  to:
    | "/"
    | "/audit"
    | "/connect"
    | "/admin"
    | "/admin/penerima"
    | "/admin/program"
    | "/admin/catat"
    | "/penerima";
  label: string;
  icon: typeof Home;
};

function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex flex-col leading-none">
      <span className="font-display text-xl font-bold tracking-tight">AidTrace</span>
      {!compact && <span className="label-mono mt-1.5 text-sidebar-primary">Receipt · devnet</span>}
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { wallet, role, needsLogin } = useWallet();
  const nav = useNavigate();
  // Setelah keluar selalu kembali ke Beranda, apa pun halaman & peran sebelumnya.
  const doSignOut = async () => {
    // Pindah ke Beranda dulu, baru hapus sesi — supaya penjaga halaman terbatas
    // tidak sempat mengalihkan ke halaman Masuk.
    await nav({ to: "/" });
    await signOut();
    toast.success("Anda sudah keluar");
  };
  const items: Item[] =
    role === "admin"
      ? [
          { to: "/admin", label: "Dashboard", icon: LayoutDashboard },
          { to: "/admin/penerima", label: "Penerima", icon: Users },
          { to: "/admin/program", label: "Program", icon: Tags },
          { to: "/admin/catat", label: "Catat", icon: FilePlus2 },
          { to: "/audit", label: "Audit", icon: Search },
        ]
      : role === "penerima"
        ? [
            { to: "/penerima", label: "Bantuan saya", icon: Inbox },
            { to: "/audit", label: "Audit", icon: Search },
            { to: "/connect", label: "Wallet", icon: Wallet },
          ]
        : [
            { to: "/", label: "Beranda", icon: Home },
            { to: "/audit", label: "Audit", icon: Search },
            { to: "/connect", label: "Hubungkan", icon: Wallet },
          ];
  const roleLabel = role === "admin" ? "Admin" : role === "penerima" ? "Penerima" : "Publik";

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 bg-sidebar text-sidebar-foreground">
        <Link to="/" className="px-6 pt-7 pb-8">
          <Wordmark />
        </Link>
        <nav className="flex-1 space-y-0.5" aria-label="Menu utama">
          {items.map((it) => (
            <Link
              key={it.to}
              to={it.to}
              activeOptions={{ exact: true }}
              className="flex items-center gap-3 border-l-2 border-transparent px-6 py-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{
                className:
                  "border-sidebar-primary bg-sidebar-accent text-sidebar-accent-foreground",
              }}
            >
              <it.icon className="h-4 w-4" aria-hidden="true" /> {it.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-2.5 border-t border-sidebar-border px-6 py-5 text-xs">
          <div className="flex items-center gap-2">
            <span className="label-mono text-sidebar-foreground/60">Peran</span>
            <span className="label-mono rounded-sm bg-sidebar-primary px-1.5 py-1 text-sidebar-primary-foreground">
              {roleLabel}
            </span>
          </div>
          {wallet ? (
            <>
              <div className="break-all font-mono text-[11px] text-sidebar-foreground/70">
                {wallet.slice(0, 6)}…{wallet.slice(-4)}
              </div>
              {needsLogin && (
                <Link to="/connect" className="block font-semibold text-sidebar-primary underline">
                  Masuk dengan wallet
                </Link>
              )}
              <button
                onClick={() => void doSignOut()}
                className="text-sidebar-foreground/75 underline underline-offset-2 hover:text-sidebar-foreground"
              >
                Keluar
              </button>
            </>
          ) : (
            <Link
              to="/connect"
              className="text-sidebar-foreground/75 underline underline-offset-2 hover:text-sidebar-foreground"
            >
              Hubungkan wallet
            </Link>
          )}
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col pb-16 md:ml-60 md:pb-0">
        <header className="flex items-center justify-between bg-sidebar px-4 py-3 text-sidebar-foreground md:hidden">
          <Link to="/">
            <Wordmark compact />
          </Link>
          <span className="flex items-center gap-3">
            <span className="label-mono rounded-sm bg-sidebar-primary px-1.5 py-1 text-sidebar-primary-foreground">
              {roleLabel}
            </span>
            {wallet && (
              <button onClick={() => void doSignOut()} className="text-xs underline">
                Keluar
              </button>
            )}
          </span>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 md:px-10 md:py-12">
          {children}
        </main>
        <footer className="label-mono border-t px-4 py-3 text-center text-muted-foreground">
          Bukti tercatat di Solana devnet · jaringan uji, tanpa uang sungguhan
        </footer>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card md:hidden"
        aria-label="Menu utama (HP)"
      >
        {items.map((it) => (
          <Link
            key={it.to}
            to={it.to}
            activeOptions={{ exact: true }}
            className="flex flex-1 flex-col items-center gap-0.5 border-t-2 border-transparent py-2 text-[11px] text-muted-foreground"
            activeProps={{ className: "border-ink text-foreground font-semibold" }}
          >
            <it.icon className="h-5 w-5" aria-hidden="true" /> {it.label}
          </Link>
        ))}
      </nav>
      <ChatWidget role={role} />
    </div>
  );
}
