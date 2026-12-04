// Header keamanan HTTP untuk semua respons server (Modul 6: perbaikan keamanan).
// Sengaja tanpa Content-Security-Policy: wallet adapter dan Phantom memakai skrip inline
// dan iframe; CSP yang ketat perlu diuji bersama alur wallet dulu (lihat docs/MODUL-6.md).

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  // Cegah browser menebak tipe konten (mis. menjalankan teks sebagai skrip).
  "x-content-type-options": "nosniff",
  // Cegah halaman ditanam di iframe situs lain (clickjacking pada tombol tanda tangan).
  "x-frame-options": "DENY",
  // Jangan bocorkan URL lengkap (mis. /distribusi/DIST-0001) ke situs tujuan.
  "referrer-policy": "strict-origin-when-cross-origin",
  // Web ini tidak butuh kamera, mikrofon, atau lokasi.
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

/**
 * Salinan respons dengan header keamanan; header yang sudah diatur aplikasi tidak ditimpa.
 * Jawaban server function (/_serverFn/) bergantung pada siapa yang bertanya (cookie sesi), jadi
 * tidak boleh disimpan cache bersama (proxy atau CDN) lalu disajikan ke orang lain.
 */
export function withSecurityHeaders(res: Response, request?: Request): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  if (request && new URL(request.url).pathname.startsWith("/_serverFn/"))
    headers.set("cache-control", "private, no-store");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
