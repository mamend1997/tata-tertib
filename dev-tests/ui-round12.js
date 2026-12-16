'use strict';
/* Uji UI ronde 12 (Playwright): `node dev-tests/ui-round12.js`
   Lokasi manual, input multi-siswa, kategori hapus masal, riwayat di dashboard,
   WhatsApp masal + riwayat pengirim, dan menu Masukan & Kendala. */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');

const DB = path.join(os.tmpdir(), 'stt-ui12-' + Date.now() + '.sqlite');
const PORT = 5480 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT}`;
let KODE = '';
let pass = 0, fail = 0;
const fails = [];
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; fails.push(n + (x ? ' — ' + x : '')); console.log('  ✗ ' + n + (x ? ' — ' + x : '')); } };

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: DB, DEMO_SEED: '1' }, stdio: ['ignore', 'pipe', 'pipe']
  });
  srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  await new Promise(r => setTimeout(r, 1800));
  KODE = (((await (await fetch(BASE + '/api/public/sekolah')).json()).rows[0]) || {}).kode || '';

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 980 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  try {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.fill('input[autocomplete="username"]', 'admin');
    await page.fill('input[autocomplete="current-password"]', 'admin123');
    await page.fill('input[placeholder*="kode sekolah"]', KODE);
    await page.click('button[type="submit"]');
    await page.waitForSelector('text=Distribusi Status Disiplin', { timeout: 20000 });
    await page.keyboard.press('Escape');
    const sidebarText = await page.locator('aside').innerText();
    ok('kartu Portal Siswa di sidebar dihilangkan',
      !sidebarText.includes('Bagikan tautan portal') && !sidebarText.includes('Buka Portal'));

    console.log('\n== KALENDER KEDISIPLINAN: PEMILIH BULAN CUSTOM ==');
    await page.click('aside nav button:has-text("Kalender Disiplin")');
    await page.waitForSelector('text=Kalender Bulanan', { timeout: 10000 });
    await page.waitForSelector('[data-day]', { timeout: 10000 });
    ok('petunjuk kalender yang diminta dihilangkan',
      !(await page.locator('main').innerText()).includes('Peta kejadian pelanggaran & prestasi per hari'));
    const calendarAlignment = await page.evaluate(() => {
      const cell = document.querySelector('[data-day]');
      if (!cell) return null;
      return {
        items: getComputedStyle(cell).alignItems,
        text: getComputedStyle(cell).textAlign,
        number: getComputedStyle(cell.querySelector('span')).textAlign
      };
    });
    ok('angka tanggal rata tengah',
      !!calendarAlignment && calendarAlignment.items === 'center' && calendarAlignment.text === 'center' &&
      calendarAlignment.number === 'center', JSON.stringify(calendarAlignment));
    const pageAnimation = await page.locator('main .page-motion > div > *').first().evaluate(el => getComputedStyle(el).animationName);
    ok('konten halaman memakai animasi slide yang halus', pageAnimation === 'pageSlideIn', pageAnimation);
    const filterPos = await page.evaluate(() => {
      const main = document.querySelector('main');
      const kelas = main.querySelector('[data-custom-dropdown]')?.getBoundingClientRect();
      const bulan = main.querySelector('[data-month-picker]')?.getBoundingClientRect();
      return kelas && bulan ? { topDiff: Math.abs(kelas.top - bulan.top), kelasLeft: kelas.left, bulanLeft: bulan.left } : null;
    });
    ok('filter kelas dan bulan sebaris dengan kelas lebih dulu',
      !!filterPos && filterPos.topDiff <= 2 && filterPos.kelasLeft < filterPos.bulanLeft, JSON.stringify(filterPos));
    await page.click('[data-month-picker-trigger]');
    ok('pemilih bulan kalender memakai tampilan custom',
      await page.locator('[data-month-picker-popover] [data-month-option]').count() === 12);
    await page.click('[data-month-picker-popover] [aria-pressed="true"]');
    ok('pilihan bulan kalender menutup popover',
      await page.locator('[data-month-picker-popover]').count() === 0);

    console.log('\n== DETEKSI DINI: PETUNJUK DIHILANGKAN ==');
    await page.click('aside nav button:has-text("Deteksi Dini")');
    await page.waitForSelector('text=Siswa dengan Peringatan Dini', { timeout: 10000 });
    const deteksiText = await page.locator('main').innerText();
    const deteksiCopy = [
      'Sistem memantau akumulasi poin pelanggaran',
      'Bagaimana peringatan dihitung?',
      'Diurutkan dari poin 14 hari terbesar',
      'Tidak ada siswa yang menembus ambang Siaga/Waspada pada periode ini.',
      'kejadian terakhir',
      'Tidak ada catatan pelanggaran dalam periode deteksi.'
    ];
    ok('keterangan deteksi dini yang diminta dihilangkan',
      deteksiCopy.every(text => !deteksiText.includes(text))
      && !deteksiText.includes('Riwayat Pelanggaran 14 Hari Terakhir'));

    console.log('\n== INPUT KEJADIAN: URUTAN FIELD & KOMPONEN BARU ==');
    await page.click('aside nav button:has-text("Kejadian")');
    await page.waitForSelector('text=Form Input Kejadian');
    await page.click('[data-time-picker-trigger]');
    await page.waitForSelector('[data-time-picker-popover]');
    const timeOption = page.locator('[data-time-option]').first();
    const transformBeforeHover = await timeOption.evaluate(el => getComputedStyle(el).transform);
    await timeOption.hover();
    await page.waitForTimeout(220);
    const transformOnHover = await timeOption.evaluate(el => getComputedStyle(el).transform);
    ok('angka pada pemilih jam tidak bergerak saat pointer hover', transformBeforeHover === transformOnHover,
      `${transformBeforeHover} → ${transformOnHover}`);
    const timeOptionBox = await timeOption.boundingBox();
    await page.mouse.move(timeOptionBox.x + timeOptionBox.width / 2, timeOptionBox.y + timeOptionBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(80);
    const transformOnPress = await timeOption.evaluate(el => getComputedStyle(el).transform);
    await page.mouse.up();
    ok('angka pada pemilih jam tidak bergerak saat ditekan', transformBeforeHover === transformOnPress,
      `${transformBeforeHover} → ${transformOnPress}`);
    await page.waitForSelector('[data-time-minute-input]');
    ok('dial menit menampilkan 60 garis penanda', await page.locator('[data-time-minute-tick]').count() === 60);
    ok('dial menit menyediakan pengaturan presisi dan tombol ±1',
      await page.locator('[data-time-minute-precision]').count() === 1
      && await page.locator('[data-time-minute-step="-1"]').count() === 1
      && await page.locator('[data-time-minute-step="1"]').count() === 1);
    await page.locator('[data-time-minute-input]').fill('25');
    ok('angka menit di bawah penanda aktif tidak tampil ganda',
      await page.locator('[data-time-minute-marker]').innerText() === '25'
      && await page.locator('[data-time-option="25"]').count() === 0);
    await page.locator('[data-time-minute-input]').fill('23');
    await page.locator('[data-time-minute-step="1"]').click();
    ok('tombol +1 mengubah menit secara presisi', await page.locator('[data-time-minute-input]').inputValue() === '24');
    await page.locator('[data-time-minute-step="-1"]').click();
    ok('tombol -1 mengubah menit secara presisi', await page.locator('[data-time-minute-input]').inputValue() === '23');
    const face = await page.locator('[data-time-clock-face]').boundingBox();
    const minuteAngle = 37 * 6 - 90;
    await page.mouse.click(face.x + face.width / 2 + Math.cos(minuteAngle * Math.PI / 180) * face.width * 0.36,
      face.y + face.height / 2 + Math.sin(minuteAngle * Math.PI / 180) * face.height * 0.36);
    ok('klik pada dial memilih menit tepat, bukan hanya kelipatan lima',
      await page.locator('[data-time-minute-marker]').innerText() === '37');
    await page.keyboard.press('Escape');
    const kejadianText = await page.locator('main').innerText();
    ok('judul halaman, info tahun pelajaran, dan tombol Riwayat Aktivitas disembunyikan',
      !kejadianText.includes('Input Kejadian & Poin Siswa') &&
      !/\bTP\s+\d{4}\/\d{4}\b/.test(kejadianText) &&
      (await page.locator('main [data-go-riwayat="1"]').count()) === 0);
    ok('field "Judul Kejadian" dihapus', (await page.locator('form label:has-text("Judul Kejadian")').count()) === 0);
    ok('jenis temuan berbentuk tombol (bukan dropdown)',
      (await page.locator('[data-jenis-opt="pelanggaran"]').count()) === 1 &&
      (await page.locator('[data-jenis-opt="prestasi"]').count()) === 1);
    ok('pemilih siswa memakai dropdown dan tetap mendukung multi pilih',
      (await page.locator('[data-multi-picker]').count()) === 1 &&
      (await page.locator('[data-student-select]').count()) === 1 &&
      (await page.locator('[data-multi-input]').count()) === 0);
    ok('kategori hanya memakai satu dropdown tanpa field pencarian terpisah',
      (await page.locator('[data-kategori-search]').count()) === 0 &&
      (await page.locator('[data-kategori-select]').count()) === 1);
    const kategoriPlaceholder = await page.locator('[data-kategori-select] option[value=""]').first().innerText();
    ok('placeholder dropdown kategori tanpa jumlah kategori', kategoriPlaceholder === 'Pilih kategori', kategoriPlaceholder);
    const dropdownTextPos = await page.evaluate(() => {
      const lokasiSelect = document.querySelector('[data-lokasi-select]');
      const kategoriSelect = document.querySelector('[data-kategori-select]');
      const lokasi = lokasiSelect?.closest('[data-custom-dropdown]')?.querySelector('[data-dropdown-trigger] span');
      const kategori = kategoriSelect?.closest('[data-custom-dropdown]')?.querySelector('[data-dropdown-trigger] span');
      return lokasi && kategori ? Math.abs(lokasi.getBoundingClientRect().left - kategori.getBoundingClientRect().left) : null;
    });
    ok('teks lokasi sejajar dengan dropdown kategori',
      dropdownTextPos !== null && dropdownTextPos <= 2, String(dropdownTextPos));
    ok('petunjuk pengisian dan kolom panduan dihilangkan',
      (await page.locator('text=Opsional — boleh dikosongkan.').count()) === 0 &&
      (await page.locator('text=Panduan Pengisian').count()) === 0);

    /* urutan field: tanggal → siswa → lokasi → jenis → kategori */
    const urutan = await page.evaluate(() => {
      const f = document.querySelector('form[data-form="kejadian"]');
      const marks = [
        ['tanggal', f.querySelector('[data-field="tanggal"]')],
        ['siswa', f.querySelector('[data-multi-picker]')],
        ['lokasi', f.querySelector('[data-lokasi-select]')],
        ['jenis', f.querySelector('[data-jenis-field]')],
        ['kategori', f.querySelector('[data-kategori-field]')],
        ['keterangan', f.querySelector('[data-field="keterangan"]')]
      ];
      const pos = marks.map(([k, el]) => [k, el ? el.compareDocumentPosition(el.getRootNode().body) && el.getBoundingClientRect().top : -1]);
      return pos.sort((a, b) => a[1] - b[1]).map(x => x[0]);
    });
    ok('urutan field sesuai permintaan', JSON.stringify(urutan) === JSON.stringify(['tanggal', 'siswa', 'lokasi', 'jenis', 'kategori', 'keterangan']), JSON.stringify(urutan));

    console.log('\n== LOKASI "LAINNYA" → INPUT MANUAL ==');
    await page.selectOption('[data-lokasi-select]', { label: 'Lainnya' });
    await page.waitForSelector('[data-lokasi-manual]');
    ok('memilih Lainnya memunculkan input manual', await page.locator('[data-lokasi-manual]').isVisible());
    await page.fill('[data-lokasi-manual]', 'Belakang Lab Komputer');

    console.log('\n== SIMPAN MULTI-SISWA ==');
    const siswa = await page.evaluate(async () => {
      const r = await fetch((window.__BASE__ || '') + '/api/siswa-options?limit=5');
      return ((await r.json()).rows || []).map(s => ({ id: s.id, nama: s.nama }));
    });
    await page.locator('[data-student-select]').selectOption(String(siswa[0].id));
    await page.locator('[data-student-select]').selectOption(String((siswa[1] || siswa[0]).id));
    ok('dua siswa terpilih (chip)', (await page.locator('[data-chip-list] span').count()) >= 2);
    await page.locator('[data-kategori-select]').selectOption({ index: 1 });
    await page.click('[data-save="kejadian"]');
    await page.waitForTimeout(1400);
    ok('tersimpan untuk lebih dari satu siswa',
      (await page.locator('text=/Tercatat untuk \\d+ siswa/').count()) > 0, 'toast tidak muncul');
    await page.click('aside nav button:has-text("Kalender Disiplin")');
    await page.waitForSelector('text=Kalender Bulanan', { timeout: 10000 });
    await page.waitForSelector('[data-day]', { timeout: 10000 });
    const badgeCentered = await page.evaluate(() => {
      const cell = [...document.querySelectorAll('[data-day]')].find(day => day.querySelector('span.rounded-md'));
      const badge = cell?.querySelector('span.flex');
      return !!cell && !!badge && getComputedStyle(badge).justifyContent === 'center';
    });
    ok('badge jumlah pel/pres di kalender rata tengah', badgeCentered);

    console.log('\n== DASHBOARD: RIWAYAT AKTIVITAS & HAPUS MASAL ==');
    await page.click('aside nav button:has-text("Dashboard")');
    await page.waitForSelector('text=Riwayat Aktivitas Siswa', { timeout: 15000 });
    const rowAnimation = await page.locator('[data-tbl="riwayat"] tbody tr').first().evaluate(el => getComputedStyle(el).animationName);
    ok('baris data ikut memakai animasi slide', rowAnimation === 'pageSlideIn', rowAnimation);
    ok('tabel riwayat tersedia', (await page.locator('[data-tbl="riwayat"]').count()) === 1);
    ok('kolom pelapor ada', (await page.locator('[data-tbl="riwayat"] th:has-text("Pelapor")').count()) === 1);
    const pelapor = await page.locator('[data-tbl="riwayat"] tbody tr td[data-pelapor]').first().innerText();
    ok('nama pelapor terisi', String(pelapor).trim().length > 1, pelapor);
    ok('lokasi manual ikut tampil di riwayat', (await page.locator('text=Belakang Lab Komputer').count()) > 0);
    ok('bar aksi riwayat tersembunyi sebelum memilih', await page.locator('[data-riwayat-bulkbar]').count() === 0);
    await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]').first().check();
    ok('bar aksi melayang muncul setelah memilih riwayat',
      await page.locator('[data-riwayat-bulkbar]').count() === 1
        && await page.locator('[data-riwayat-hapus]').isEnabled()
        && await page.locator('[data-riwayat-close]').count() === 1);
    const totalRow = await page.locator('[data-tbl="riwayat"] tbody tr').count();
    await page.click('[data-riwayat-all]');
    ok('Pilih Semua mencentang seluruh baris',
      (await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]:checked').count()) === totalRow,
      `${await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]:checked').count()}/${totalRow}`);
    await page.click('[data-riwayat-close]');
    ok('tombol tutup menyembunyikan bar dan membersihkan pilihan',
      await page.locator('[data-riwayat-bulkbar]').count() === 0
        && await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]:checked').count() === 0);
    await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]').first().check();
    await page.click('[data-riwayat-all]');
    ok('pilih semua mencentang seluruh baris',
      (await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]:checked').count()) === totalRow,
      `${await page.locator('[data-tbl="riwayat"] tbody input[type="checkbox"]:checked').count()}/${totalRow}`);
    await page.click('[data-riwayat-hapus]');
    await page.waitForSelector('[data-modal-title="Konfirmasi"]');
    await page.locator('[data-modal-title="Konfirmasi"] button:has-text("Lanjutkan")').click();
    await page.waitForTimeout(1500);
    ok('baris riwayat berkurang setelah hapus masal',
      (await page.locator('[data-tbl="riwayat"] tbody tr').count()) < totalRow);

    console.log('\n== KATEGORI: CEKLIS & HAPUS TERPILIH ==');
    /* navigasi langsung */
    await page.goto(BASE + '/#/kategori', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-kategori-item]', { timeout: 20000 });
    ok('bar pilihan massal tersembunyi sebelum kategori dipilih', await page.locator('[data-kategori-bulk-bar]').count() === 0);
    await page.locator('[data-kategori-item]').first().check();
    ok('penghitung terpilih berubah', (await page.locator('[data-kategori-count]').innerText()).trim() === '1');
    ok('bar pilihan menampilkan pilih semua, hapus, dan close',
      await page.locator('[data-kategori-all]').count() === 1
        && await page.locator('[data-kategori-hapus]').count() === 1
        && await page.locator('[data-kategori-close]').count() === 1);
    await page.locator('[data-kategori-all]').click();
    const semuaKat = await page.locator('[data-kategori-item]').count();
    ok('pilih semua mencentang semua kategori',
      (await page.locator('[data-kategori-item]:checked').count()) === semuaKat, String(semuaKat));
    await page.locator('[data-kategori-all]').click();
    ok('batalkan pilih semua mengosongkan pilihan', await page.locator('[data-kategori-item]:checked').count() === 0);

    console.log('\n== DATA SISWA: AKSI PILIHAN & RIWAYAT WHATSAPP ==');
    await page.click('aside nav button:has-text("Data Siswa")');
    await page.waitForSelector('text=Daftar Siswa');
    await page.waitForTimeout(700);
    ok('aksi WA masal disembunyikan dari toolbar Data Siswa', await page.locator('[data-wa-massal]').count() === 0);
    ok('kartu riwayat WhatsApp + info jeda ada',
      (await page.locator('text=Riwayat Pengiriman WhatsApp').count()) > 0 &&
      (await page.locator('text=/Penguncian jeda/').count()) > 0);
    /* kirim satu pesan lewat tombol per baris agar riwayat terisi */
    await page.locator('[data-tbl="wa-log"], table.tbl').first().waitFor({ state: 'attached' });
    const waBtn = page.locator('table.tbl tbody button[title*="WhatsApp"]').first();
    if (await waBtn.count()) {
      await waBtn.click();
      await page.waitForTimeout(1200);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
    }
    ok('kolom tanggal/waktu/akun pengirim pada riwayat',
      (await page.locator('th:has-text("Akun Pengirim")').count()) >= 1,
      'kolom riwayat WA tidak ditemukan');

    console.log('\n== PENGATURAN: TAB WHATSAPP GATEWAY ==');
    await page.click('aside nav button:has-text("Pengaturan")');
    await page.waitForTimeout(500);
    await page.click('.tab:has-text("WhatsApp Gateway")');
    await page.waitForTimeout(500);
    ok('form gateway tampil', (await page.locator('[data-wa-url]').count()) === 1);
    ok('setelan jeda WA (24 jam) tampil', (await page.inputValue('[data-wa-cooldown]')) === '24');
    ok('setelan jeda input kejadian tampil', (await page.locator('[data-input-cooldown]').count()) === 1);
    ok('template pesan dapat diedit', (await page.locator('[data-wa-template]').count()) === 1);

    console.log('\n== MASUKAN & KENDALA ==');
    await page.click('aside nav button:has-text("Masukan & Kendala"):not(:has-text("User"))');
    await page.waitForSelector('text=Kirim Masukan / Kendala');
    await page.locator('form[data-form="feedback"] textarea').fill('Uji otomatis: mohon tambahkan filter bulan pada laporan.');
    await page.click('[data-save="feedback"]');
    await page.waitForTimeout(1200);
    ok('masukan terkirim & tampil pada daftar', (await page.locator('text=Uji otomatis: mohon tambahkan filter').count()) > 0);
    ok('aksi rekap, label rahasia, catatan identitas, dan muat ulang disembunyikan',
      await page.locator('button:has-text("Rekap Semua Masukan")').count() === 0
        && await page.locator('text=Bersifat rahasia').count() === 0
        && await page.locator('text=/Nama, jabatan, dan role Anda otomatis dicatat/').count() === 0
        && await page.locator('main button:has-text("Muat ulang")').count() === 0);
    ok('menu Masukan & Kendala User tidak tampil di navigasi',
      await page.locator('aside nav button:has-text("Masukan & Kendala User")').count() === 0);

    console.log('\n== MOBILE 390px ==');
    await page.setViewportSize({ width: 390, height: 820 });
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok('halaman rekap tanpa overflow horizontal', overflow <= 2, String(overflow));
    await page.click('aside nav button:has-text("Kejadian")').catch(async () => {
      await page.click('button[aria-label="Menu"]');
      await page.click('aside nav button:has-text("Kejadian")');
    });
    await page.waitForTimeout(700);
    const ov2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok('form kejadian mobile tanpa overflow', ov2 <= 2, String(ov2));

    ok('tanpa error JavaScript', errors.length === 0, errors.slice(0, 2).join(' | '));
  } catch (e) {
    fail++; fails.push('EXCEPTION: ' + e.message);
    console.error(e);
  } finally {
    await browser.close();
    srv.kill();
    try { fs.unlinkSync(DB); } catch (e) { /* abaikan */ }
  }

  console.log(`\n=== HASIL UI RONDE 12: ${pass} lulus, ${fail} gagal ===`);
  if (fails.length) { console.log('Gagal:'); fails.forEach(f => console.log('- ' + f)); process.exitCode = 1; }
})();
