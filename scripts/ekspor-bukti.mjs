// Mencetak tautan Solana Explorer (devnet) untuk semua distribusi yang sudah tercatat,
// dalam bentuk tabel Markdown siap tempel ke laporan (output Modul 6).
//
//   node --env-file=.env.local scripts/ekspor-bukti.mjs
//
// Hanya MEMBACA data publik (tanpa nama penerima, tanpa salt). Tidak menulis apa pun.
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL belum diatur. Jalankan dengan: node --env-file=.env.local scripts/ekspor-bukti.mjs");
  process.exit(1);
}

const explorer = (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });

try {
  const rows = await sql`
    select record_id, program, status, amount::bigint as amount, dist_signature, conf_signature
    from distributions
    where status <> 'MENUNGGU_CHAIN'
    order by record_id`;
  if (!rows.length) {
    console.log("Belum ada distribusi yang tercatat di devnet.");
  } else {
    console.log("| Record | Program | Status | Transaksi pencatatan | Transaksi konfirmasi |");
    console.log("| --- | --- | --- | --- | --- |");
    for (const r of rows) {
      const dist = r.dist_signature ? `[${r.dist_signature.slice(0, 8)}…](${explorer(r.dist_signature)})` : "—";
      const conf = r.conf_signature ? `[${r.conf_signature.slice(0, 8)}…](${explorer(r.conf_signature)})` : "—";
      console.log(`| ${r.record_id} | ${r.program} | ${r.status} | ${dist} | ${conf} |`);
    }
  }
} catch (e) {
  const pesan = e instanceof Error ? e.message : String(e);
  console.error("Gagal membaca database:", pesan);
  if (/tenant\/user .* not found|ENOTFOUND|timeout/i.test(pesan))
    console.error("Kemungkinan project Supabase gratis sedang di-pause. Buka dashboard Supabase dan klik Restore project.");
  process.exitCode = 1;
} finally {
  await sql.end();
}
