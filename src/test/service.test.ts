// @vitest-environment node
// Uji integrasi logika server terhadap Postgres sungguhan.
// Jalan hanya jika TEST_DATABASE_URL diatur, mis.:
//   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/aidtrace_test npm test
import { readFileSync } from "node:fs";
import bs58 from "bs58";
import postgres from "postgres";
import nacl from "tweetnacl";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildLoginMessage, newNonce } from "@/lib/loginMessage";
import { confMemo, distMemo } from "@/lib/memo";
import type { ChainTx } from "@/backend/solanaRpc";
import { createSessionToken, readSessionToken } from "@/backend/session";
import {
  cancelDistribution,
  createProgram,
  finalizeConfirmation,
  finalizeDistribution,
  getBukti,
  loadData,
  prepareDistribution,
  saveRecipient,
  setProgramActive,
  verifyLogin,
  type ChainReader,
} from "@/backend/service";

const URL = process.env["TEST_DATABASE_URL"];
const d = URL ? describe : describe.skip;

const kp = () => {
  const k = nacl.sign.keyPair();
  return { pub: bs58.encode(k.publicKey), secret: k.secretKey };
};
const ADMIN = kp();
const PENERIMA = kp();
const LAIN = kp();
const HOST = "aidtrace.example";

// Blockchain tiruan
const chain = new Map<string, ChainTx>();
const read: ChainReader = async (sig) => chain.get(sig) ?? null;
let n = 0;
const putTx = (memo: string, signer: string, failed = false) => {
  const sig = bs58.encode(nacl.randomBytes(64)) + String(n++).padStart(0, "");
  chain.set(sig, { memo, feePayer: signer, signers: [signer], failed, blockTime: 1 });
  return sig;
};

let sql: ReturnType<typeof postgres>;

d("server: login, peran, distribusi, konfirmasi", () => {
  beforeAll(async () => {
    sql = postgres(URL!, { onnotice: () => {}, max: 2 });
    await sql.unsafe("drop schema public cascade; create schema public;");
    await sql.unsafe(readFileSync("supabase/schema.sql", "utf8"));
    process.env["ADMIN_WALLETS"] = ADMIN.pub;
  });
  afterAll(async () => {
    await sql?.end();
  });
  beforeEach(() => chain.clear());

  const signLogin = (
    who: { pub: string; secret: Uint8Array },
    over: Partial<{ domain: string; issuedAt: string; nonce: string }> = {},
  ) => {
    const message = buildLoginMessage({
      domain: over.domain ?? HOST,
      wallet: who.pub,
      nonce: over.nonce ?? newNonce(),
      issuedAt: over.issuedAt ?? new Date().toISOString(),
    });
    const signature = bs58.encode(
      nacl.sign.detached(new TextEncoder().encode(message), who.secret),
    );
    return { message, signature };
  };

  it("login sah → wallet; nonce tidak bisa dipakai ulang", async () => {
    const m = signLogin(ADMIN);
    expect(await verifyLogin(sql, m, HOST)).toBe(ADMIN.pub);
    await expect(verifyLogin(sql, m, HOST)).rejects.toThrow(/sudah pernah dipakai/);
  });

  it("login ditolak: domain lain, kedaluwarsa, tanda tangan wallet lain", async () => {
    await expect(
      verifyLogin(sql, signLogin(ADMIN, { domain: "phishing.example" }), HOST),
    ).rejects.toThrow(/domain lain/);
    const old = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await expect(verifyLogin(sql, signLogin(ADMIN, { issuedAt: old }), HOST)).rejects.toThrow(
      /kedaluwarsa/,
    );
    const forged = signLogin(ADMIN);
    forged.signature = signLogin(LAIN).signature;
    await expect(verifyLogin(sql, forged, HOST)).rejects.toThrow(/tidak cocok/);
  });

  it("token sesi: sah, dipalsukan, kedaluwarsa", async () => {
    const secret = "x".repeat(40);
    const t = await createSessionToken(ADMIN.pub, Date.now(), secret);
    expect(await readSessionToken(t, Date.now(), secret)).toBe(ADMIN.pub);
    expect(
      // ubah karakter PERTAMA tanda tangan (6 bit bermakna). Karakter terakhir base64url hanya
      // membawa 4 bit bermakna, sehingga mengubahnya kadang menghasilkan byte yang sama.
      await readSessionToken(
        t.replace(/\.(.)/, (_m, c: string) => `.${c === "A" ? "B" : "A"}`),
        Date.now(),
        secret,
      ),
    ).toBeNull();
    expect(await readSessionToken(t, Date.now() + 9 * 3600 * 1000, secret)).toBeNull();
    expect(await readSessionToken(t, Date.now(), "y".repeat(40))).toBeNull();
  });

  it("hanya admin yang bisa menambah penerima; wallet admin & duplikat ditolak (T2)", async () => {
    const base = {
      nama: "Budi",
      jenjang: "SD",
      program: "PIP",
      walletAddress: PENERIMA.pub,
      aktif: true,
    };
    await expect(saveRecipient(sql, LAIN.pub, base)).rejects.toThrow(/khusus Admin/);
    await expect(
      saveRecipient(sql, ADMIN.pub, { ...base, walletAddress: ADMIN.pub }),
    ).rejects.toThrow(/Wallet admin/);
    await expect(
      saveRecipient(sql, ADMIN.pub, { ...base, walletAddress: "bukan-wallet" }),
    ).rejects.toThrow(/tidak valid/);
    expect(await saveRecipient(sql, ADMIN.pub, base)).toBe("REC-0001");
    await expect(saveRecipient(sql, ADMIN.pub, { ...base, nama: "Siti" })).rejects.toThrow(
      /sudah dipakai/,
    );
  });

  it("publik tidak melihat nama; penerima melihat namanya sendiri; admin melihat semua", async () => {
    const pub = await loadData(sql, null);
    expect(pub.session).toBeNull();
    expect(pub.recipients).toEqual([]); // tamu tidak menerima daftar penerima sama sekali
    const me = await loadData(sql, PENERIMA.pub);
    expect(me.session?.role).toBe("penerima");
    expect(me.recipients).toHaveLength(1);
    expect(me.recipients[0]!.nama).toBe("Budi");
    const adm = await loadData(sql, ADMIN.pub);
    expect(adm.session?.role).toBe("admin");
    expect(adm.recipients[0]!.nama).toBe("Budi");
  });

  it("alur distribusi: prepare → transaksi devnet diverifikasi server → tercatat", async () => {
    const input = {
      recipientId: "REC-0001",
      program: "PIP",
      amount: 450000,
      date: "2026-10-20",
      period: "2026 Semester 2",
    };
    await expect(prepareDistribution(sql, PENERIMA.pub, input)).rejects.toThrow(/khusus Admin/);
    const { recordId, hash } = await prepareDistribution(sql, ADMIN.pub, input);
    expect(recordId).toBe("DIST-0001");

    // menunggu chain: tidak terlihat publik, terlihat admin
    expect((await loadData(sql, null)).distributions).toHaveLength(0);
    expect((await loadData(sql, ADMIN.pub)).distributions[0]!.status).toBe("MENUNGGU_CHAIN");

    // T11: memo benar tetapi ditandatangani wallet bukan admin
    const fake = putTx(distMemo(recordId, hash), LAIN.pub);
    await expect(
      finalizeDistribution(sql, ADMIN.pub, { recordId, signature: fake }, read),
    ).rejects.toThrow(/tidak ditandatangani/);
    // memo dengan hash lain
    const wrong = putTx(distMemo(recordId, "0".repeat(64)), ADMIN.pub);
    await expect(
      finalizeDistribution(sql, ADMIN.pub, { recordId, signature: wrong }, read),
    ).rejects.toThrow(/tidak sesuai/);
    // transaksi gagal di chain
    const failed = putTx(distMemo(recordId, hash), ADMIN.pub, true);
    await expect(
      finalizeDistribution(sql, ADMIN.pub, { recordId, signature: failed }, read),
    ).rejects.toThrow(/gagal/);
    // transaksi tidak ditemukan
    await expect(
      finalizeDistribution(sql, ADMIN.pub, { recordId, signature: "1".repeat(88) }, read),
    ).rejects.toThrow(/belum ditemukan/);

    const ok = putTx(distMemo(recordId, hash), ADMIN.pub);
    await finalizeDistribution(sql, ADMIN.pub, { recordId, signature: ok }, read);
    const pub = await loadData(sql, null);
    expect(pub.distributions[0]).toMatchObject({ recordId, status: "TERCATAT", distSignature: ok });
    await expect(
      finalizeDistribution(sql, ADMIN.pub, { recordId, signature: ok }, read),
    ).rejects.toThrow(/sudah tercatat/);
  });

  it("distribusi ganda untuk penerima, program, dan periode yang sama ditolak", async () => {
    const input = {
      recipientId: "REC-0001",
      program: "PIP",
      amount: 450000,
      date: "2026-10-21",
      period: "Periode Ganda",
    };
    await prepareDistribution(sql, ADMIN.pub, input);
    // record pertama masih menunggu transaksi: pesan harus mengarahkan admin ke solusinya
    await expect(prepareDistribution(sql, ADMIN.pub, input)).rejects.toThrow(
      /sudah punya distribusi PIP[\s\S]*kirim atau batalkan dulu di Dashboard/,
    );
    // huruf besar/kecil dan jumlah berbeda tidak melewati aturan
    await expect(
      prepareDistribution(sql, ADMIN.pub, { ...input, period: "periode ganda", amount: 1 }),
    ).rejects.toThrow(/sudah punya distribusi/);
    // pengaman balapan: bila dua permintaan lolos pemeriksaan aplikasi bersamaan, INDEKS UNIK
    // di database yang menolak yang kedua (dicoba langsung tanpa lewat pemeriksaan aplikasi).
    const ambil = async () =>
      (
        await sql<{ record_id: string }[]>`
        select record_id from distributions where period = 'Periode Ganda'`
      )[0]!.record_id;
    const ada = await ambil();
    const tiruan = sql`
      insert into distributions (record_id, recipient_id, program, amount, date, period, salt, hash, created_by)
      select 'DIST-9999', recipient_id, program, amount, date, upper(period), salt, hash, created_by
      from distributions where record_id = ${ada}`;
    await expect(tiruan).rejects.toMatchObject({ constraint_name: "distributions_periode_uniq" });
    // setelah dibatalkan, periode itu boleh dicatat lagi
    await cancelDistribution(sql, ADMIN.pub, ada);
    await prepareDistribution(sql, ADMIN.pub, input);
    await cancelDistribution(sql, ADMIN.pub, await ambil());
  });

  it("konfirmasi: hanya penerima pemilik; T1 wallet admin ditolak; status tersimpan", async () => {
    const recordId = "DIST-0001";
    const [row] = await sql<
      { hash: string }[]
    >`select hash from distributions where record_id = ${recordId}`;
    const hash = row!.hash;
    const sigAdmin = putTx(confMemo(recordId, hash!, "SESUAI"), ADMIN.pub);
    await expect(
      finalizeConfirmation(
        sql,
        ADMIN.pub,
        { recordId, status: "SESUAI", actualAmount: 0, signature: sigAdmin },
        read,
      ),
    ).rejects.toThrow(/khusus Penerima/);
    const sigLain = putTx(confMemo(recordId, hash!, "SESUAI"), LAIN.pub);
    await expect(
      finalizeConfirmation(
        sql,
        PENERIMA.pub,
        { recordId, status: "SESUAI", actualAmount: 0, signature: sigLain },
        read,
      ),
    ).rejects.toThrow(/tidak ditandatangani/);
    await expect(
      finalizeConfirmation(
        sql,
        PENERIMA.pub,
        { recordId, status: "TIDAK_SESUAI", actualAmount: 450000, signature: sigLain },
        read,
      ),
    ).rejects.toThrow(/pilih "Sesuai"/);

    const sig = putTx(confMemo(recordId, hash!, "TIDAK_SESUAI"), PENERIMA.pub);
    await finalizeConfirmation(
      sql,
      PENERIMA.pub,
      { recordId, status: "TIDAK_SESUAI", actualAmount: 300000, signature: sig },
      read,
    );
    const pub = await loadData(sql, null);
    // tamu: status dan tanda tangan terlihat, tetapi nominal yang dilaporkan diterima TIDAK
    expect(pub.distributions[0]).toMatchObject({
      status: "DIKONFIRMASI_TIDAK_SESUAI",
      confSignature: sig,
      anonim: true,
    });
    expect(pub.distributions[0]).not.toHaveProperty("actualAmount");
    // pemilik dan admin melihat nominal yang dilaporkan
    expect((await loadData(sql, PENERIMA.pub)).distributions[0]).toMatchObject({
      actualAmount: 300000,
    });
    expect((await loadData(sql, ADMIN.pub)).distributions[0]).toMatchObject({
      actualAmount: 300000,
    });
  });

  it("penerima A tidak menerima, melihat, atau memakai data penerima B", async () => {
    // Penerima B + satu distribusi miliknya yang tercatat di chain
    const B = kp();
    const idB = await saveRecipient(sql, ADMIN.pub, {
      nama: "Sari Rahasia",
      jenjang: "SMP",
      program: "PIP",
      walletAddress: B.pub,
      aktif: true,
    });
    const { recordId, hash } = await prepareDistribution(sql, ADMIN.pub, {
      recipientId: idB,
      program: "PIP",
      amount: 777000,
      date: "2026-11-01",
      period: "Periode B",
    });
    await finalizeDistribution(
      sql,
      ADMIN.pub,
      { recordId, signature: putTx(distMemo(recordId, hash), ADMIN.pub) },
      read,
    );
    const salt = (
      await sql<{ salt: string }[]>`select salt from distributions where record_id = ${recordId}`
    )[0]!.salt;

    // 1. A mencoba mengonfirmasi distribusi B dengan tanda tangan A sendiri: ditolak server
    const sigA = putTx(confMemo(recordId, hash, "SESUAI"), PENERIMA.pub);
    await expect(
      finalizeConfirmation(
        sql,
        PENERIMA.pub,
        { recordId, status: "SESUAI", actualAmount: 0, signature: sigA },
        read,
      ),
    ).rejects.toThrow(/bukan milik wallet Anda/);

    // 2. B melapor "tidak sesuai" dengan nominal yang dirahasiakan dari pihak lain
    const sigB = putTx(confMemo(recordId, hash, "TIDAK_SESUAI"), B.pub);
    await finalizeConfirmation(
      sql,
      B.pub,
      { recordId, status: "TIDAK_SESUAI", actualAmount: 111111, signature: sigB },
      read,
    );

    // 3. Data yang SAMPAI KE BROWSER penerima A dan tamu tidak memuat apa pun milik B
    const bocor = [idB, B.pub, salt, hash, "111111", "Sari Rahasia"];
    for (const [nama, dataA] of [
      ["penerima A", await loadData(sql, PENERIMA.pub)],
      ["tamu", await loadData(sql, null)],
    ] as const) {
      const json = JSON.stringify(dataA);
      for (const rahasia of bocor)
        expect(json, `${nama} tidak boleh memuat ${rahasia}`).not.toContain(rahasia);
      const barisB = dataA.distributions.find((d) => d.recordId === recordId)!;
      expect(barisB).toMatchObject({ anonim: true, recipientId: "anonim", amount: 777000 });
      for (const f of ["salt", "hash", "createdBy", "actualAmount"] as const)
        expect(barisB).not.toHaveProperty(f);
    }
    // A hanya mendapat catatan penerimanya sendiri, dan baris A sendiri tetap lengkap
    const dataA = await loadData(sql, PENERIMA.pub);
    expect(dataA.recipients.map((r) => r.recipientId)).toEqual(["REC-0001"]);
    expect(dataA.distributions.find((d) => d.recipientId === "REC-0001")).toHaveProperty("salt");

    // 4. Admin tetap melihat semuanya lengkap
    const adm = await loadData(sql, ADMIN.pub);
    expect(adm.distributions.find((d) => d.recordId === recordId)).toMatchObject({
      recipientId: idB,
      salt,
      actualAmount: 111111,
    });

    // 5. Angka transparansi sama untuk semua peran (dihitung server)
    const [rA, rT, rAdm] = [dataA.ringkasan, (await loadData(sql, null)).ringkasan, adm.ringkasan];
    expect(rA).toEqual(rT);
    expect(rA).toEqual(rAdm);
    expect(rA.perStatus.DIKONFIRMASI_TIDAK_SESUAI).toBe(2);

    // 6. Tautan bukti: hanya dengan kode (salt) yang benar; galat sama untuk id salah dan kode salah
    const bukti = await getBukti(sql, recordId, salt);
    expect(bukti.walletPenerima).toBe(B.pub);
    expect(bukti.distribution).toMatchObject({
      recipientId: idB,
      salt,
      hash,
      actualAmount: 111111,
    });
    expect(bukti.distribution).not.toHaveProperty("createdBy");
    expect(JSON.stringify(bukti)).not.toContain("Sari Rahasia");
    const salah = await getBukti(sql, recordId, "0".repeat(32)).catch((e: Error) => e.message);
    const takAda = await getBukti(sql, "DIST-9999", "0".repeat(32)).catch((e: Error) => e.message);
    expect(salah).toMatch(/tidak valid atau sudah tidak berlaku/);
    expect(takAda).toBe(salah);
    await expect(getBukti(sql, recordId, "bukan-kode")).rejects.toThrow(/tidak valid/);
    await expect(getBukti(sql, "'; DROP TABLE x;--", salt)).rejects.toThrow(/tidak valid/);

    // 7. Distribusi yang belum tercatat tidak bisa dibuka lewat tautan, walau kode benar
    const pend = await prepareDistribution(sql, ADMIN.pub, {
      recipientId: idB,
      program: "PIP",
      amount: 5000,
      date: "2026-11-02",
      period: "Periode pending",
    });
    const saltPend = (
      await sql<
        { salt: string }[]
      >`select salt from distributions where record_id = ${pend.recordId}`
    )[0]!.salt;
    await expect(getBukti(sql, pend.recordId, saltPend)).rejects.toThrow(/tidak valid/);
    await cancelDistribution(sql, ADMIN.pub, pend.recordId);
  });

  it("batal hanya untuk distribusi yang belum tercatat; jejak audit tersimpan", async () => {
    const { recordId } = await prepareDistribution(sql, ADMIN.pub, {
      recipientId: "REC-0001",
      program: "PIP",
      amount: 100000,
      date: "2026-10-21",
      period: "P",
    });
    await cancelDistribution(sql, ADMIN.pub, recordId);
    await expect(cancelDistribution(sql, ADMIN.pub, "DIST-0001")).rejects.toThrow(/belum tercatat/);
    const logs = await sql<{ action: string }[]>`select action from audit_log order by id`;
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining([
        "login",
        "recipient.create",
        "distribution.prepare",
        "distribution.record",
        "distribution.confirm",
        "distribution.cancel",
      ]),
    );
  });

  it("program: admin menambah & menonaktifkan; nonaktif tidak bisa dipakai data baru", async () => {
    expect((await loadData(sql, null)).programs.map((p) => p.name)).toEqual([
      "PIP",
      "KIP Kuliah",
      "Beasiswa Daerah",
    ]);
    await expect(createProgram(sql, PENERIMA.pub, "Beasiswa Prestasi")).rejects.toThrow(
      /khusus Admin/,
    );
    await expect(createProgram(sql, ADMIN.pub, "x")).rejects.toThrow(/2–40 karakter/);
    await expect(createProgram(sql, ADMIN.pub, "A|B memo")).rejects.toThrow(/2–40 karakter/);
    expect(await createProgram(sql, ADMIN.pub, "  Beasiswa   Prestasi ")).toBe("Beasiswa Prestasi");
    await expect(createProgram(sql, ADMIN.pub, "beasiswa prestasi")).rejects.toThrow(/sudah ada/);

    // REC-0001 terdaftar dengan program PIP → distribusi WAJIB ber-program PIP.
    const dist = {
      recipientId: "REC-0001",
      program: "PIP",
      amount: 750000,
      date: "2026-10-22",
      period: "2026",
    };
    await expect(
      prepareDistribution(sql, ADMIN.pub, { ...dist, program: "Beasiswa Prestasi" }),
    ).rejects.toThrow(/sesuai data penerima \(REC-0001: PIP\)/);
    await expect(
      prepareDistribution(sql, ADMIN.pub, { ...dist, program: "Tidak Ada" }),
    ).rejects.toThrow(/sesuai data penerima/);
    const { recordId } = await prepareDistribution(sql, ADMIN.pub, dist);
    await cancelDistribution(sql, ADMIN.pub, recordId);

    // PIP dinonaktifkan: distribusi baru untuk penerima PIP ditolak, penerima lama ber-program
    // PIP tetap bisa diubah datanya, tetapi penerima baru tidak bisa memakai PIP.
    await expect(setProgramActive(sql, PENERIMA.pub, "PIP", false)).rejects.toThrow(/khusus Admin/);
    await setProgramActive(sql, ADMIN.pub, "PIP", false);
    await expect(prepareDistribution(sql, ADMIN.pub, dist)).rejects.toThrow(/nonaktif/);
    expect(
      await saveRecipient(sql, ADMIN.pub, {
        recipientId: "REC-0001",
        nama: "Budi S.",
        jenjang: "SD",
        program: "PIP",
        walletAddress: PENERIMA.pub,
        aktif: true,
      }),
    ).toBe("REC-0001");
    await expect(
      saveRecipient(sql, ADMIN.pub, {
        nama: "Ani",
        jenjang: "SMP",
        program: "PIP",
        walletAddress: LAIN.pub,
        aktif: true,
      }),
    ).rejects.toThrow(/nonaktif/);
    await setProgramActive(sql, ADMIN.pub, "PIP", true);

    // Program yang sudah dipakai tidak bisa dihapus / diganti nama (dijaga database).
    await expect(sql`delete from programs where name = 'PIP'`).rejects.toThrow(/foreign key/);
    await expect(sql`update programs set name = 'PIP2' where name = 'PIP'`).rejects.toThrow(
      /foreign key/,
    );
    const logs = await sql<{ action: string }[]>`select action from audit_log`;
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining(["program.create", "program.deactivate", "program.activate"]),
    );
  });

  it("migrasi: database versi lama (CHECK 3 program) bisa diperbarui dengan schema.sql", async () => {
    const schema = readFileSync("supabase/schema.sql", "utf8");
    const check = "check (program in ('PIP','KIP Kuliah','Beasiswa Daerah'))";
    const old = schema
      .replace(/create table if not exists programs[\s\S]*?on conflict do nothing;/, "")
      .replaceAll("references programs(name) on update restrict on delete restrict", check)
      .replace(/-- Migrasi untuk database[\s\S]*?end \$\$;/, "")
      .replace("alter table programs      enable row level security;", "")
      .replace("admins, programs, recipients", "admins, recipients");
    expect(old).not.toContain("programs");
    await sql.unsafe("drop schema public cascade; create schema public;");
    await sql.unsafe(old);
    await sql`insert into recipients (recipient_id, nama, jenjang, program, wallet)
              values ('REC-0001', 'Lama', 'SD', 'KIP Kuliah', ${PENERIMA.pub})`;
    await sql.unsafe(schema);
    await sql.unsafe(schema); // aman dijalankan ulang
    const cons = await sql<{ conname: string }[]>`
      select conname from pg_constraint where conname like '%program%' order by conname`;
    expect(cons.map((c) => c.conname)).toEqual(
      expect.arrayContaining(["distributions_program_fkey", "recipients_program_fkey"]),
    );
    expect(cons.map((c) => c.conname)).not.toContain("recipients_program_check");
    expect(await createProgram(sql, ADMIN.pub, "Bantuan Yayasan")).toBe("Bantuan Yayasan");
    await sql`update recipients set program = 'Bantuan Yayasan' where recipient_id = 'REC-0001'`;
    await expect(
      sql`update recipients set program = 'Asal' where recipient_id = 'REC-0001'`,
    ).rejects.toThrow(/foreign key/);
  });
  it("schema.sql aman dijalankan ulang meski database sudah punya distribusi ganda lama", async () => {
    const schema = readFileSync("supabase/schema.sql", "utf8");
    await sql.unsafe("drop schema public cascade; create schema public;");
    await sql.unsafe(schema);
    await sql`insert into recipients (recipient_id, nama, jenjang, program, wallet)
              values ('REC-0001', 'Lama', 'SD', 'PIP', ${PENERIMA.pub})`;
    // meniru database lama: indeks unik belum ada, lalu terlanjur ada dua distribusi yang sama
    await sql.unsafe("drop index distributions_periode_uniq");
    const ins = (id: string) => sql`
      insert into distributions (record_id, recipient_id, program, amount, date, period, salt, hash, created_by)
      values (${id}, 'REC-0001', 'PIP', 1000, '2026-01-01', '2026 Semester 1',
              ${"a".repeat(32)}, ${"b".repeat(64)}, ${ADMIN.pub})`;
    await ins("DIST-0001");
    await ins("DIST-0002");
    await expect(sql.unsafe(schema)).resolves.toBeDefined(); // tidak error
    const indeks = () =>
      sql`select 1 from pg_indexes where indexname = 'distributions_periode_uniq'`;
    expect(await indeks()).toHaveLength(0); // dilewati; data lama tidak disentuh
    expect((await sql`select count(*)::int as n from distributions`)[0]!["n"]).toBe(2);
    // setelah dirapikan, menjalankan ulang skema membuat indeksnya
    await sql`delete from distributions where record_id = 'DIST-0002'`;
    await sql.unsafe(schema);
    expect(await indeks()).toHaveLength(1);
  });
});
