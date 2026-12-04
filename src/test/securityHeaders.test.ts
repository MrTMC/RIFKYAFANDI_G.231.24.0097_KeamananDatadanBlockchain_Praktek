import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS, withSecurityHeaders } from "@/lib/securityHeaders";

describe("withSecurityHeaders", () => {
  it("menambah semua header keamanan tanpa mengubah isi dan status", async () => {
    const res = withSecurityHeaders(
      new Response("<p>halo</p>", { status: 404, headers: { "content-type": "text/html" } }),
    );
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(k)).toBe(v);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("text/html");
    expect(await res.text()).toBe("<p>halo</p>");
  });
  it("tidak menimpa header yang sudah diatur aplikasi", () => {
    const res = withSecurityHeaders(
      new Response("x", { headers: { "x-frame-options": "SAMEORIGIN" } }),
    );
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });
  it("melarang iframe dan sniffing", () => {
    expect(SECURITY_HEADERS["x-frame-options"]).toBe("DENY");
    expect(SECURITY_HEADERS["x-content-type-options"]).toBe("nosniff");
  });

  it("jawaban server function tidak boleh disimpan cache bersama; halaman biasa tidak diubah", () => {
    const fn = withSecurityHeaders(
      new Response("{}"),
      new Request("https://contoh.test/_serverFn/abc123", { method: "POST" }),
    );
    expect(fn.headers.get("cache-control")).toBe("private, no-store");
    const halaman = withSecurityHeaders(
      new Response("x"),
      new Request("https://contoh.test/audit"),
    );
    expect(halaman.headers.get("cache-control")).toBeNull();
  });
});
