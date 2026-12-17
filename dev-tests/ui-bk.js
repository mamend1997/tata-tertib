'use strict';
/* Uji UI (Playwright) modul baru: rekap absensi, kanal aduan, layanan BK,
   asesmen BK & pengaturan soal, serta halaman publik aduan/asesmen.
   Jalankan: node dev-tests/ui-bk.js */
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { chromium } = require('playwright');

const DB = path.join(os.tmpdir(), 'stt-uibk-' + Date.now() + '.sqlite');
const SAAS = path.join(os.tmpdir(), 'stt-uibk-saas-' + Date.now() + '.sqlite');
const PORT = 5100 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0;
const fails = [];
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: DB, SAAS_DB_PATH: SAAS, DEMO_SEED: '1', TZ: 'Asia/Jakarta' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  await new Promise(r => setTimeout(r, 2200));
  const KODE = ((await (await fetch(BASE + '/api/public/sekolah')).json()).rows[0] || {}).kode || '';

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  try {
    await page.goto(BASE + '/');
    await page.fill('input[placeholder*="kode sekolah" i]', KODE);
    await page.fill('input[autocomplete="username"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForSelector('aside, nav', { timeout: 15000 });
    await page.waitForTimeout(700);

    /* siapkan data absensi (mapel, jadwal hari ini, sesi, presensi) lewat API
       agar rekap & peringkat memiliki isi. */
    const wib = new Date(Date.now() + 7 * 3600 * 1000);
    const TODAY = wib.toISOString().slice(0, 10);
    const HARI = wib.getUTCDay();
    const hhmm = d => String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
    const mulai = hhmm(new Date(Date.now() + 7 * 3600 * 1000 - 30 * 60000));
    const selesai = hhmm(new Date(Date.now() + 7 * 3600 * 1000 + 60 * 60000));
    const setup = await page.evaluate(async ({ today, hari, mulai, selesai }) => {
      const post = async (p, b) => (await fetch(p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
      const get = async (p) => (await fetch(p, { credentials: 'same-origin' })).json();
      const users = await get('/api/users');
      const guru = (users.rows || []).find(u => u.role === 'guru');
      const mapel = await post('/api/mapel/save', { nama: 'Matematika', kode: 'MTK' });
      await post('/api/jadwal/pengaturan', {
        hari: [hari], max_jam: 8,
        sesi: [{ label: 'Jam 1', mulai, selesai, istirahat: 0 }],
        max_mapel_jam: 2, max_guru_jam: 8,
        absensi: { buka_menit: 30, tutup_menit: 60, jurnal_min: 15, foto_wajib: 0, foto_hari: 30, siswa_tutup_menit: 180 },
        wa: { aktif: 0, jam: '15:00' }
      });
      const siswa = await get('/api/siswa?limit=8');
      const rows = siswa.rows || [];
      const kelasId = rows[0].kelas_id;
      const slot = await post('/api/jadwal/slot', { hari, sesi: 1, mapel_id: mapel.id, guru_id: guru.id, kelas_ids: [kelasId], abaikan: 1 });
      const sesi = await post('/api/absensi-siswa/sesi', { jadwal_id: slot.id, tanggal: today });
      const items = rows.slice(0, 5).map((s, i) => ({
        siswa_id: s.id, status: ['A', 'B', 'S', 'I', 'H'][i], keterangan: i < 4 ? 'catatan' : ''
      }));
      await post('/api/absensi-siswa/simpan', { sesi_id: sesi.sesi.id, items });
      return { kelasId, jumlah: rows.length, sesi: sesi.sesi.id, jadwalId: slot.id, guruId: guru.id,
        siswa: rows.slice(0, 4).map(x => ({ id: x.id, nama: x.nama, nisn: x.nisn || x.nis, kelas_id: x.kelas_id, tanggal_lahir: x.tanggal_lahir })) };
    }, { today: TODAY, hari: HARI, mulai, selesai });
    ok('data absensi uji siap', !!setup.kelasId && !!setup.sesi, JSON.stringify(setup));

    /* ---------- rekap absensi guru ---------- */
    console.log('\n== REKAP ABSENSI GURU ==');
    await page.goto(BASE + '/#/rekap_absensi_guru');
    await page.waitForSelector('[data-page="rekap-absensi-guru"]', { timeout: 12000 });
    await page.waitForTimeout(700);
    ok('judul halaman rekap absensi guru', (await page.textContent('h2'))?.includes('Rekap Absensi Guru'));
    ok('filter periode & tanggal tersedia', await page.locator('[data-periode]').count() > 0);
    ok('filter guru & mapel tersedia',
      await page.locator('[data-filter-guru]').count() > 0 && await page.locator('[data-filter-mapel]').count() > 0);
    ok('satu tombol Export membuka pilihan Excel & PDF', await page.locator('[data-export-trigger="rekap-absensi-guru"]').count() === 1);
    await page.locator('[data-export-trigger="rekap-absensi-guru"]').click();
    ok('menu Export menyediakan Excel & PDF/Cetak',
      await page.locator('[data-export-guru]').count() === 1 && await page.locator('[data-cetak-guru]').count() === 1);
    const mapelCell = page.locator('[data-rekap-mapel]').first();
    ok('font kolom Mata Pelajaran berukuran 13px',
      await mapelCell.count() === 0 || await mapelCell.evaluate(el => getComputedStyle(el).fontSize === '13px'));
    ok('semua teks tabel ringkasan guru seragam 13px',
      await page.locator('[data-tbl="rekap-guru"]').evaluate(table =>
        [...table.querySelectorAll('*')].every(el => getComputedStyle(el).fontSize === '13px')));
    ok('urutan KPI, tab, filter, dan tabel rekap guru',
      await page.evaluate(() => {
        const pageEl = document.querySelector('[data-page="rekap-absensi-guru"]');
        const y = cls => pageEl.querySelector(cls)?.getBoundingClientRect().top ?? Infinity;
        return y('.order-1') < y('.tabs.order-2') && y('.tabs.order-2') < y('.order-3')
          && y('.order-3') < y('[data-tbl="rekap-guru"]');
      }));
    ok('tab Hapus Riwayat guru diganti seleksi pada tabel',
      await page.locator('[data-tab-hapus-guru]').count() === 0);
    const guruCek = page.locator('[data-pilih-guru]:not(:disabled)').first();
    if (await guruCek.count()) {
      await guruCek.check();
      await page.waitForSelector('[data-bulk-hapus-guru]', { timeout: 5000 });
      ok('bar melayang guru menampilkan pilih semua, hapus, dan close',
        await page.locator('[data-pilih-semua-guru-bulk]').count() === 1
          && await page.locator('[data-hapus-guru-terpilih]').count() === 1
          && await page.locator('[data-batal-pilih-guru]').count() === 1);
      ok('bar guru tetap menempel saat halaman digulir',
        await page.locator('[data-bulk-hapus-guru]').evaluate(el => getComputedStyle(el).position === 'fixed'));
      const jumlahCekGuru = await page.locator('[data-pilih-guru]:not(:disabled)').count();
      const awalCekGuru = await page.locator('[data-pilih-guru]:checked').count();
      if (awalCekGuru !== jumlahCekGuru) await page.locator('[data-pilih-semua-guru-bulk]').click();
      ok('Pilih Semua memilih semua guru yang dapat dihapus',
        await page.locator('[data-pilih-guru]:checked').count() === jumlahCekGuru);
      await page.locator('[data-batal-pilih-guru]').click();
      ok('close membatalkan pilihan guru', await page.locator('[data-bulk-hapus-guru]').count() === 0);
    }
    await page.locator('.tab').filter({ hasText: 'Rincian & Jurnal Mengajar' }).click();
    await page.waitForSelector('[data-tbl="detail-guru"]', { timeout: 5000 });
    ok('isi tabel Rincian & Jurnal Mengajar seragam 13px',
      await page.locator('[data-tbl="detail-guru"]').evaluate(table =>
        [...table.querySelectorAll('*')].every(el => getComputedStyle(el).fontSize === '13px')));
    await page.locator('.tab').filter({ hasText: 'Ringkasan per Guru' }).click();
    const rekapHariIni = await page.evaluate(async () =>
      (await fetch('/api/rekap/absensi-guru?periode=harian').then(r => r.json())));
    const barisBelum = (rekapHariIni.rows || []).find(r => Number(r.jadwal_id) === Number(setup.jadwalId));
    const ringkasanGuru = (rekapHariIni.guru || []).find(g => Number(g.guru_id) === Number(setup.guruId));
    ok('jadwal hari ini yang belum selesai tercatat sebagai Belum Dicatat, bukan Alpha',
      barisBelum?.status === 'belum' && Number(ringkasanGuru?.A) === 0 && Number(ringkasanGuru?.belum) === 1,
      JSON.stringify({ status: barisBelum?.status, A: ringkasanGuru?.A, belum: ringkasanGuru?.belum }));
    const headerRekap = await page.locator('[data-tbl="rekap-guru"] thead').innerText();
    ok('ringkasan memisahkan kolom Alpha dan Belum Dicatat',
      /Alpha/i.test(headerRekap) && /Belum Dicatat/i.test(headerRekap), headerRekap);
    await page.locator('[data-tab="peringkat"]').click();
    await page.waitForSelector('[data-ranking-guru-card]', { timeout: 5000 });
    ok('tab peringkat ketidakhadiran guru tersedia',
      await page.locator('[data-ranking-guru-card]').count() === 4);
    await page.locator('[data-tab="guru"]').click();
    await page.selectOption('[data-periode]', 'tahun');
    await page.waitForTimeout(800);
    ok('ganti periode memuat ulang tanpa error', errors.length === 0, errors.join(' | '));
    ok('KPI total mapel per hari tampil', (await page.textContent('body'))?.includes('Total Mapel / Hari'));

    /* ---------- rekap absensi siswa ---------- */
    console.log('\n== REKAP ABSENSI SISWA ==');
    await page.goto(BASE + '/#/rekap_absensi_siswa');
    await page.waitForSelector('[data-page="rekap-absensi-siswa"]', { timeout: 12000 });
    await page.waitForTimeout(800);
    ok('tab per kelas / per siswa / peringkat / WA', await page.locator('.tab').count() >= 4);
    ok('urutan KPI, tab, filter, dan tabel rekap siswa',
      await page.evaluate(() => {
        const pageEl = document.querySelector('[data-page="rekap-absensi-siswa"]');
        const y = cls => pageEl.querySelector(cls)?.getBoundingClientRect().top ?? Infinity;
        return y('.order-1') < y('.tabs.order-2') && y('.tabs.order-2') < y('.order-3')
          && y('.order-3') < y('[data-tbl="rekap-siswa"]');
      }));
    await page.locator('[data-export-trigger="rekap-absensi-siswa"]').click();
    ok('satu menu Export menyediakan Excel & PDF/Cetak untuk rekap siswa',
      await page.locator('[data-export-siswa]').count() === 1 && await page.locator('[data-cetak-siswa]').count() === 1);
    await page.locator('[data-export-trigger="rekap-absensi-siswa"]').click();
    await page.selectOption('[data-filter-kelas]', String(setup.kelasId));
    await page.click('text=Terapkan Filter');
    await page.waitForTimeout(900);
    ok('tabel rekap siswa tampil', await page.locator('[data-tbl="rekap-siswa"]').count() > 0,
      (await page.textContent('body'))?.slice(0, 120));
    ok('isi tabel rekap siswa seragam 13px',
      await page.locator('[data-tbl="rekap-siswa"]').evaluate(table =>
        [...table.querySelectorAll('*')].every(el => getComputedStyle(el).fontSize === '13px')));
    ok('tab Hapus Riwayat tidak ditampilkan',
      await page.locator('[data-tab="hapus"]').count() === 0);
    ok('bar pilihan tersembunyi sebelum memilih siswa',
      await page.locator('[data-bulk-rekap-siswa]').count() === 0);
    const cekSiswa = page.locator('[data-tbl="rekap-siswa"] [data-pilih-siswa]').first();
    if (await cekSiswa.count()) {
      await cekSiswa.check();
      await page.waitForSelector('[data-bulk-rekap-siswa]', { timeout: 5000 });
      ok('bar melayang siswa menyediakan Pilih Semua, Hapus Terpilih, dan close',
        await page.locator('[data-rekap-pilih-semua]').count() === 1
          && await page.locator('[data-rekap-hapus-terpilih]').count() === 1
          && await page.locator('[data-rekap-pilih-close]').count() === 1);
      const jumlahCekSiswa = await page.locator('[data-tbl="rekap-siswa"] [data-pilih-siswa]').count();
      await page.locator('[data-rekap-pilih-semua]').click();
      ok('Pilih Semua memilih seluruh baris ringkasan yang tampil',
        await page.locator('[data-tbl="rekap-siswa"] [data-pilih-siswa]:checked').count() === jumlahCekSiswa);
      await page.locator('[data-rekap-pilih-close]').click();
    }
    await page.click('[data-tab="kelas"]');
    await page.waitForTimeout(500);
    ok('filter pencarian kelas memakai label Cari / Pilih Siswa',
      await page.locator('.label').filter({ hasText: 'Cari / Pilih Siswa' }).count() === 1);
    await page.click('[data-tab="peringkat"]');
    await page.waitForTimeout(1000);
    const rankingLabels = await Promise.all(['Hadir', 'Sakit', 'Izin', 'Alpha', 'Bolos']
      .map(label => page.locator('[data-rekap-status-stats="peringkat"]').getByText(label, { exact: true }).count()));
    ok('tab peringkat memakai lima kartu status absensi yang sama',
      await page.locator('[data-rekap-status-stats="peringkat"] .kpi').count() === 5
        && rankingLabels.every(count => count > 0));
    ok('peringkat memuat 4 tabel kategori',
      await page.locator('[data-ranking]').count() === 4, String(await page.locator('[data-ranking]').count()));
    await page.click('[data-tab="whatsapp"]');
    await page.waitForSelector('[data-wa-kelas-jam]', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(800);
    ok('pengaturan jam pengiriman & hari kerja tampil',
      await page.locator('[data-wa-kelas-jam]').count() > 0 && (await page.textContent('body'))?.includes('Hari Pengiriman'));
    ok('tabel pemetaan nomor wali kelas', await page.locator('[data-tbl="wali-kelas"]').count() > 0);
    ok('tombol pratinjau & kirim sekarang', await page.locator('[data-wa-kirim]').count() > 0);
    await page.click('[data-wa-preview]');
    await page.waitForSelector('[data-preview-rekap]', { timeout: 12000 }).catch(async () => console.log('[debug]', (await page.textContent('body')).slice(-400)));
    ok('pratinjau pesan rekap per kelas muncul', await page.locator('[data-preview-rekap]').count() > 0);
    await page.keyboard.press('Escape');

    /* ---------- kanal aduan ---------- */
    console.log('\n== KANAL ADUAN KEKERASAN ==');
    await page.goto(BASE + '/#/aduan');
    await page.waitForSelector('[data-page="kanal-aduan"]', { timeout: 12000 });
    await page.waitForTimeout(1200);
    ok('judul & panduan kanal aduan', (await page.textContent('body'))?.includes('Kanal Aduan Kekerasan') &&
      (await page.textContent('body'))?.includes('Hanya Anda yang bisa membaca aduan untuk Anda'));
    ok('QR aduan tampil (SVG)', await page.locator('[data-qr-aduan] svg').count() > 0);
    ok('kotak link aduan terisi', (await page.inputValue('[data-link-aduan]')).includes('/aduan/'));
    ok('tombol bagikan/unduh/salin/reset', await page.locator('[data-unduh-qr]').count() > 0 &&
      await page.locator('[data-reset-qr]').count() > 0 && await page.locator('[data-salin-link]').count() > 0);
    ok('input nomor layanan kesehatan jiwa & Unit PPA',
      await page.locator('[data-aduan-keswa]').count() > 0 && await page.locator('[data-aduan-ppa]').count() > 0);
    await page.fill('[data-aduan-keswa]', '119 ext 8');
    await page.fill('[data-aduan-ppa]', '0812-9999-0000');
    await page.click('[data-simpan-layanan]');
    await page.waitForTimeout(700);
    ok('nomor layanan tersimpan via UI', (await page.inputValue('[data-aduan-keswa]')) === '119 ext 8');
    ok('tab status aduan dengan penghitung (4)', await page.locator('[data-status-aduan]').count() === 4);
    ok('tombol Unduh Excel hijau tersedia', (await page.textContent('body'))?.includes('Unduh Excel'));

    /* ---------- program layanan BK ---------- */
    console.log('\n== PROGRAM LAYANAN BK ==');
    await page.goto(BASE + '/#/bk_layanan');
    await page.waitForSelector('[data-page="program-bk"]', { timeout: 12000 });
    await page.waitForTimeout(700);
    ok('judul & deskripsi Program Layanan BK', (await page.textContent('body'))?.includes('Program Layanan BK') &&
      (await page.textContent('body'))?.includes('bimbingan konseling komprehensif'));
    ok('tab kategori layanan (semua + 3)', await page.locator('[data-kategori-bk]').count() === 4);
    await page.click('[data-catat-layanan]');
    await page.waitForSelector('[data-jenis-layanan]', { timeout: 8000 });
    ok('modal Catat Layanan terbuka', await page.locator('[data-jenis-layanan]').count() > 0);
    const opsiJenis = await page.locator('[data-jenis-layanan] option').count();
    ok('dropdown jenis layanan berkelompok (13+ jenis)', opsiJenis >= 13, String(opsiJenis));
    await page.selectOption('[data-jenis-layanan]', { label: 'Bimbingan Klasikal' });
    await page.waitForTimeout(300);
    ok('sasaran kelas muncul untuk bimbingan klasikal', await page.locator('[data-kelas-bk]').count() > 0);
    await page.selectOption('[data-jenis-layanan]', { label: 'Mediasi' });
    await page.waitForTimeout(300);
    ok('sasaran siswa muncul untuk mediasi', await page.locator('[data-multi-picker]').count() > 0);
    await page.fill('[data-topik-bk]', 'Berkelahi di kantin');
    await page.selectOption('[data-jenis-layanan]', { label: 'Mediasi' });
    /* pilih satu siswa lewat pencarian picker */
    await page.fill('[data-multi-input]', 'Ahmad');
    await page.waitForTimeout(600);
    if (await page.locator('[data-multi-picker] [data-pick]').count() > 0) {
      await page.locator('[data-multi-picker] [data-pick]').first().click();
    }
    await page.click('[data-simpan-layanan-bk]');
    await page.waitForTimeout(1200);
    ok('layanan BK tersimpan lewat UI', (await page.textContent('body'))?.includes('Berkelahi di kantin'),
      (await page.textContent('body'))?.slice(0, 120));

    /* pengaturan tanda tangan */
    await page.click('text=Pengaturan Tanda Tangan');
    await page.waitForTimeout(500);
    ok('modal pengaturan tanda tangan & jenis layanan terbuka', (await page.textContent('body'))?.includes('Jenis Layanan (dapat diedit)'));
    await page.keyboard.press('Escape');

    /* ---------- asesmen BK ---------- */
    console.log('\n== ASESMEN SISWA BK ==');
    await page.goto(BASE + '/#/asesmen');
    await page.waitForSelector('[data-page="asesmen-bk"]', { timeout: 12000 });
    await page.waitForTimeout(1200);
    ok('judul Asesmen Siswa dan dropdown export tampil tanpa tombol lama',
      (await page.locator('h2').first().textContent()) === 'Asesmen Siswa'
        && await page.locator('[data-export-trigger="asesmen"]').count() === 1
        && await page.locator('button:has-text("Pengaturan Soal")').count() === 0
        && await page.locator('button:has-text("Muat Ulang")').count() === 0
        && !(await page.textContent('body')).includes('Histori aman saat bank soal diubah'));
    await page.locator('[data-export-trigger="asesmen"]').click();
    ok('export asesmen menyediakan Excel dan PDF',
      await page.locator('[data-export-asesmen]').count() === 1 && await page.locator('[data-cetak-asesmen]').count() === 1);
    await page.keyboard.press('Escape');
    ok('4 kartu instrumen asesmen', await page.locator('[data-instrumen]').count() === 4);
    ok('tautan asesmen & QR tampil', (await page.inputValue('[data-link-asesmen]')).includes('/asesmen/'));
    ok('QR asesmen tampil', await page.locator('[data-link-asesmen]').count() > 0 && await page.locator('svg').count() > 0);
    ok('tombol reset QR & unduh', await page.locator('[data-rotate-link]').count() > 0 && await page.locator('[data-unduh-qr-asesmen]').count() > 0);
    await page.click('[data-instrumen="riasec"]');
    await page.waitForTimeout(800);
    ok('ganti instrumen ke RIASEC', (await page.textContent('body'))?.includes('RIASEC'));
    ok('empty state analisis sebelum ada hasil', (await page.textContent('body'))?.includes('Belum ada hasil asesmen'));

    /* ---------- pengaturan soal ---------- */
    console.log('\n== PENGATURAN SOAL ASESMEN ==');
    await page.goto(BASE + '/#/asesmen_soal');
    await page.waitForSelector('[data-page="asesmen-soal"]', { timeout: 12000 });
    await page.waitForTimeout(900);
    ok('tab 4 instrumen soal', await page.locator('[data-instrumen-soal]').count() === 4);
    ok('tabel bank soal AKPD (28 butir)', await page.locator('[data-tbl="bank-soal"] tbody tr').count() === 28,
      String(await page.locator('[data-tbl="bank-soal"] tbody tr').count()));
    ok('select kategori analisis per butir', await page.locator('[data-butir-kategori]').count() === 28);
    const sebelum = await page.locator('[data-tbl="bank-soal"] tbody tr').count();
    await page.click('[data-tambah-butir]');
    await page.waitForTimeout(300);
    ok('tambah butir baris baru', await page.locator('[data-tbl="bank-soal"] tbody tr').count() === sebelum + 1);
    await page.fill('[data-butir-teks="' + sebelum + '"]', 'Saya ingin mengikuti kegiatan pengembangan diri di sekolah');
    await page.click('[data-simpan-bank-soal]');
    await page.waitForTimeout(1200);
    ok('simpan & perbarui bank soal berhasil versi naik',
      (await page.textContent('body'))?.includes(`Versi bank soal saat ini: 2`),
      (await page.textContent('body'))?.match(/Versi bank soal saat ini: \d+/)?.[0] || '');
    ok('judul Soal Asesmen dan import soal tersedia',
      (await page.locator('h2').first().textContent()) === 'Soal Asesmen'
        && await page.locator('[data-import-soal]').count() === 1
        && await page.locator('[data-simpan-bank-soal]').count() === 1);
    await page.click('[data-import-soal]');
    ok('popup import menyediakan Template Excel dan pemilih berkas',
      await page.locator('[data-template-soal]').count() === 1
        && await page.locator('[data-pilih-berkas-soal]').count() === 1
        && /\/api\/asesmen\/template\.xlsx/.test(await page.getAttribute('[data-template-soal]', 'href') || ''));
    await page.keyboard.press('Escape');

    /* ---------- halaman publik (aduan & asesmen) ---------- */
    console.log('\n== HALAMAN PUBLIK ==');
    const aduanLink = await page.evaluate(async () => {
      const r = await fetch('/api/aduan', { credentials: 'same-origin' });
      const j = await r.json();
      return j.link.url;
    });
    const aduanPath = new URL(aduanLink).pathname;
    await page.goto(BASE + aduanPath);
    await page.waitForSelector('[data-form-aduan]', { timeout: 12000 });
    ok('halaman aduan publik menampilkan form autocomplete',
      await page.locator('[data-form-aduan] [data-input-nama-siswa]').count() === 1);
    ok('teks panduan aduan & kolom nama manual dihapus',
      !/Aduanmu akan dibaca oleh|Identitasmu hanya dapat dibaca|Kamu juga bisa melapor langsung|Isi data dirimu dengan benar|Data yang kamu tulis bersifat rahasia|Minimal 20 karakter|Tulis sedetail mungkin|Bila kamu dalam bahaya|Nama tidak ada di daftar\? Tulis manual/.test(await page.textContent('body') || '')
        && await page.locator('[data-aduan-nama]').count() === 0);
    ok('halaman aduan publik menampilkan nomor layanan',
      (await page.textContent('body'))?.includes('119 ext 8'));
    const sAduan = setup.siswa[0];
    await page.fill('[data-input-nama-siswa]', sAduan.nama.slice(0, 3));
    await page.waitForSelector(`[data-pick="${sAduan.id}"]`, { timeout: 8000 });
    await page.locator(`[data-pick="${sAduan.id}"]`).click();
    const dobAduan = String(sAduan.tanggal_lahir).slice(0, 10);
    await page.locator('[data-aduan-dob]').locator('xpath=..').locator('[data-date-picker-trigger]').click();
    ok('kalender tanggal lahir menyediakan pilihan bulan & tahun',
      await page.locator('[data-date-picker-popover] [data-date-month]').count() === 1
        && await page.locator('[data-date-picker-popover] [data-date-year]').count() === 1);
    const [tahunAduan, bulanAduan] = dobAduan.split('-');
    await page.locator('[data-date-month]').selectOption(String(Number(bulanAduan) - 1));
    await page.locator('[data-date-year]').selectOption(tahunAduan);
    await page.locator(`[data-date-option="${dobAduan}"]`).click();
    ok('tanggal lahir publik dipilih dari kalender', await page.locator('[data-aduan-dob]').inputValue() === dobAduan);
    await page.fill('[data-aduan-kronologi]', 'Saya mendapat perlakuan tidak menyenangkan dari teman sekelas saat jam istirahat.');
    await page.click('[data-kirim-aduan]');
    await page.waitForSelector('[data-aduan-sukses]', { timeout: 12000 }).catch(() => {});
    ok('siswa dapat mengirim aduan lewat halaman publik', await page.locator('[data-aduan-sukses]').count() > 0,
      (await page.textContent('body'))?.slice(0, 160));
    const asesmenLink = await (async () => {
      await page.goto(BASE + '/#/asesmen');
      await page.waitForSelector('[data-page="asesmen-bk"]', { timeout: 12000 });
      await page.waitForTimeout(900);
      await page.click('[data-instrumen="kesulitan"]');
      await page.waitForTimeout(900);
      return page.inputValue('[data-link-asesmen]');
    })();
    const asesmenPath = new URL(asesmenLink).pathname;
    await page.goto(BASE + asesmenPath);
    await page.waitForSelector('[data-identitas-asesmen]', { timeout: 12000 });
    ok('halaman asesmen publik: autocomplete nama + tanggal lahir',
      await page.locator('[data-input-nama-siswa]').count() > 0 && await page.locator('[data-asesmen-dob]').count() > 0);
    ok('petunjuk pengerjaan tampil', (await page.textContent('body'))?.length > 100);
    const sAsesmen = setup.siswa[1];
    await page.fill('[data-input-nama-siswa]', sAsesmen.nama);
    await page.waitForSelector('[data-pick]', { timeout: 8000 }).catch(() => {});
    const pickAsesmen = page.locator(`[data-pick="${sAsesmen.id}"]`);
    if (await pickAsesmen.count()) await pickAsesmen.click();
    else await page.locator('[data-pick]').first().click();
    await page.waitForTimeout(300);
    const dobAsesmen = String(sAsesmen.tanggal_lahir).slice(0, 10);
    await page.locator('[data-asesmen-dob]').locator('xpath=..').locator('[data-date-picker-trigger]').click();
    ok('kalender tanggal lahir asesmen memakai kontrol bulan & tahun',
      await page.locator('[data-date-picker-popover] [data-date-month]').count() === 1
        && await page.locator('[data-date-picker-popover] [data-date-year]').count() === 1);
    const [tahunAsesmen, bulanAsesmen] = dobAsesmen.split('-');
    await page.locator('[data-date-month]').selectOption(String(Number(bulanAsesmen) - 1));
    await page.locator('[data-date-year]').selectOption(tahunAsesmen);
    await page.locator(`[data-date-option="${dobAsesmen}"]`).click();
    ok('tanggal lahir asesmen dipilih dari kalender', await page.locator('[data-asesmen-dob]').inputValue() === dobAsesmen);
    await page.click('[data-cek-identitas]');
    await page.waitForSelector('[data-daftar-soal]', { timeout: 12000 }).catch(() => {});
    ok('verifikasi identitas membuka daftar pernyataan', await page.locator('[data-daftar-soal]').count() > 0,
      (await page.textContent('body'))?.slice(0, 160));
    ok('jumlah pernyataan sesuai instrumen (15)', await page.locator('[data-soal]').count() === 15);
    const ceklis = page.locator('[data-soal] input[type="checkbox"]');
    await ceklis.nth(0).check();
    await ceklis.nth(3).check();
    await ceklis.nth(7).check();
    await page.click('[data-kirim-asesmen]');
    await page.waitForSelector('[data-asesmen-sukses]', { timeout: 15000 }).catch(() => {});
    ok('siswa dapat menyelesaikan asesmen lewat halaman publik', await page.locator('[data-asesmen-sukses]').count() > 0,
      (await page.textContent('body'))?.slice(0, 160));

    /* ---------- portal cek poin: autocomplete nama ---------- */
    const portalSlug = await page.evaluate(async () => (await (await fetch('/api/public/sekolah')).json()).rows?.[0]?.portal_slug);
    await page.goto(BASE + '/' + portalSlug + '/portal-siswa');
    await page.waitForSelector('[data-input-nama-siswa]', { timeout: 12000 });
    const sPortal = setup.siswa[2];
    await page.fill('[data-input-nama-siswa]', sPortal.nama.slice(0, 2));
    await page.waitForTimeout(350);
    ok('autocomplete cek poin menunggu 3 huruf', await page.locator('[data-pick]').count() === 0);
    await page.fill('[data-input-nama-siswa]', sPortal.nama.slice(0, 3));
    await page.waitForSelector(`[data-pick="${sPortal.id}"]`, { timeout: 8000 });
    ok('dropdown cek poin muncul saat mengetik 3 huruf',
      await page.locator(`[data-pick="${sPortal.id}"]`).count() === 1);

    /* ---------- tanggal lahir siswa (tambah & ubah) ---------- */
    await page.goto(BASE + '/#/siswa');
    await page.waitForSelector('[data-tour-id="btn-tambah-siswa"]', { timeout: 12000 });
    await page.click('[data-tour-id="btn-tambah-siswa"]');
    await page.waitForSelector('[data-modal-title="Tambah Siswa"]');
    const modalCorners = await page.locator('[data-modal] > div > div').evaluate(el => {
      const style = getComputedStyle(el);
      return style.overflowX === 'hidden' && style.overflowY === 'hidden'
        && parseFloat(style.borderBottomLeftRadius) > 0
        && style.borderBottomLeftRadius === style.borderBottomRightRadius;
    });
    ok('modal membatasi footer agar mengikuti sudut rounded', modalCorners);
    ok('form tambah siswa memakai kalender tanggal lahir bulan & tahun',
      await page.locator('[data-modal-title="Tambah Siswa"] [data-date-picker-trigger]').count() === 1);
    await page.locator('[data-modal-title="Tambah Siswa"] button:has-text("Batal")').click();
    await page.locator('[data-siswa-table] button[title="Ubah"]').first().click();
    await page.waitForSelector('[data-modal-title="Ubah Data Siswa"]');
    ok('form ubah siswa memakai kalender tanggal lahir bulan & tahun',
      await page.locator('[data-modal-title="Ubah Data Siswa"] [data-date-picker-trigger]').count() === 1);
    await page.locator('[data-modal-title="Ubah Data Siswa"] button:has-text("Batal")').click();

    /* ---------- mobile tanpa overflow ---------- */
    console.log('\n== MOBILE 390px ==');
    const pagesMobile = ['#/rekap_absensi_guru', '#/rekap_absensi_siswa', '#/aduan', '#/bk_layanan', '#/asesmen', '#/asesmen_soal'];
    for (const p of pagesMobile) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(BASE + '/' + p);
      await page.waitForTimeout(800);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok('tanpa overflow horizontal ' + p, overflow <= 2, 'overflow ' + overflow + 'px');
      await page.setViewportSize({ width: 1366, height: 900 });
    }
    ok('tidak ada error JavaScript di seluruh halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fail++; fails.push('exception: ' + e.message);
    console.error(e);
  } finally {
    await browser.close();
    srv.kill();
    try { fs.unlinkSync(DB); } catch (e) {}
    try { fs.unlinkSync(SAAS); } catch (e) {}
  }

  console.log(`\n=== ${pass} lulus, ${fail} gagal ===`);
  if (fails.length) {
    console.log('GAGAL:');
    fails.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }
  process.exit(0);
})();
