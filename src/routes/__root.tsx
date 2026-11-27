import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { useHydrated } from "@tanstack/react-router";
// Provider wallet hanya dimuat di browser. Di bundle server (SSR) cabang import
// dibuang agar web3.js tidak ikut ter-bundle ke server Cloudflare.
const SolanaProvider = lazy(() =>
  import.meta.env.SSR
    ? Promise.resolve({ default: ({ children }: { children: ReactNode }) => <>{children}</> })
    : import("@/components/SolanaProvider"),
);

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AppShell } from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { initStore } from "@/lib/store";

const btn =
  "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="max-w-md">
        <p className="label-mono text-muted-foreground">Error 404</p>
        <h1 className="mt-3 font-display text-6xl font-bold leading-none">
          Struk ini <span className="hl">tidak ketemu</span>.
        </h1>
        <p className="mt-4 text-muted-foreground">
          Halaman yang Anda cari tidak ada atau sudah dipindahkan. Cek alamatnya, atau mulai lagi
          dari beranda.
        </p>
        <div className="mt-6">
          <Link to="/" className={btn}>
            Ke beranda
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="max-w-md">
        <p className="label-mono text-destructive">Terjadi kesalahan</p>
        <h1 className="mt-3 font-display text-4xl font-bold leading-tight">
          Halaman ini gagal dimuat.
        </h1>
        <p className="mt-4 text-muted-foreground">
          Ada yang salah di sisi kami. Coba muat ulang, atau kembali ke beranda.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className={btn}
          >
            Coba lagi
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Ke beranda
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "AidTrace Receipt" },
      { name: "description", content: "Prototipe transparansi distribusi bantuan pendidikan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    void initStore();
  }, []);
  const hydrated = useHydrated();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      {hydrated ? (
        <Suspense
          fallback={
            <AppShell>
              <Outlet />
            </AppShell>
          }
        >
          <SolanaProvider>
            <AppShell>
              <Outlet />
            </AppShell>
          </SolanaProvider>
        </Suspense>
      ) : (
        <AppShell>
          <Outlet />
        </AppShell>
      )}
      {/* Di atas, agar tidak tertutup navigasi bawah di HP. */}
      <Toaster richColors position="top-center" />
    </QueryClientProvider>
  );
}
