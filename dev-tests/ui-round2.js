'use strict';
/* Uji UI fitur ronde lanjutan (Playwright): `node dev-tests/ui-round2.js` */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');

const DB = path.join(os.tmpdir(), 'stt-ui2-' + Date.now() + '.sqlite');
const PORT = 5000 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT}`;
let KODE = '';
let PSLUG = '';
let pass = 0, fail = 0;
const fails = [];
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; fails.push(n + (x ? ' — ' + x : '')); console.log('  ✗ ' + n + (x ? ' — ' + x : '')); } };

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: DB, DEMO_SEED: '1' }, stdio: ['ignore', 'pipe', 'pipe']
  });
  srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  await new Promise(r => setTimeout(r, 1800));
  const sek0 = ((await (await fetch(BASE + '/api/public/sekolah')).json()).rows[0] || {});
  KODE = sek0.kode || '';
  PSLUG = sek0.portal_slug || '';

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  try {
    console.log('\n== LOGIN BERSIH ==');
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    ok('halaman login tanpa daftar akun contoh', (await page.locator('text=Akun contoh').count()) === 0 && (await page.locator('text=admin / admin123').count()) === 0);
    await page.fill('input[autocomplete="username"]', 'admin');
    await page.fill('input[autocomplete="current-password"]', 'admin123');
    await page.fill('input[placeholder*="kode sekolah"]', KODE);
    await page.click('button[type="submit"]');
    await page.waitForSelector('text=Distribusi Status Disiplin', { timeout: 20000 });

    const strukturMenu = await page.evaluate(() => {
      const groups = [...document.querySelectorAll('aside nav > div')];
      return groups.map(group => ({
        title: group.querySelector(':scope > button')?.innerText.trim(),
        items: [...group.querySelectorAll('.nav-item span')].map(item => item.innerText.trim())
      }));
    });
    ok('judul grup dan urutannya sesuai permintaan',
      strukturMenu.map(group => group.title).join('|')
        === 'Utama|Akademik|Bimbingan Konseling|Laporan|Data Master|Pengaturan|Layanan',
      strukturMenu.map(group => group.title).join(', '));
    const utama = strukturMenu.find(group => group.title === 'Utama')?.items || [];
    const akademik = strukturMenu.find(group => group.title === 'Akademik')?.items || [];
    const bk = strukturMenu.find(group => group.title === 'Bimbingan Konseling')?.items || [];
    const master = strukturMenu.find(group => group.title === 'Data Master')?.items || [];
    const pengaturan = strukturMenu.find(group => group.title === 'Pengaturan')?.items || [];
    ok('Buku Penghubung berada setelah Input Kejadian di Utama',
      utama.indexOf('Buku Penghubung') === utama.indexOf('Kejadian & Poin') + 1,
      utama.join(', '));
    ok('urutan menu Akademik sesuai susunan baru',
      akademik.slice(0, 8).join('|') === [
        'Absensi Guru Mapel', 'Absensi Siswa', 'Guru Piket & Pengganti',
        'Monitoring KBM', 'Jadwal Pelajaran', 'Kalender Akademik',
        'Rekap Absensi Guru', 'Rekap Absensi Siswa'
      ].join('|'),
      akademik.join(', '));
    ok('Tindak Lanjut berada setelah Program Layanan BK',
      bk.indexOf('Tindak Lanjut') === bk.indexOf('Program Layanan BK') + 1,
      bk.join(', '));
    ok('Data Pegawai tepat setelah Data Siswa',
      master.indexOf('Identitas Sekolah') === 0
        && master.indexOf('Data Pegawai') === master.indexOf('Data Siswa') + 1,
      master.join(', '));
    ok('Lokasi & Sanksi di Data Master setelah Kategori Poin',
      master.indexOf('Lokasi & Sanksi') === master.indexOf('Kategori Poin') + 1,
      master.join(', '));
    ok('Soal Asesmen berada tepat di bawah Kategori Poin pada Data Master',
      master.indexOf('Soal Asesmen') === master.indexOf('Lokasi & Sanksi') + 1
        && !bk.includes('Soal Asesmen'),
      `Data Master: ${master.join(', ')}; BK: ${bk.join(', ')}`);
    ok('Tahun Pelajaran menjadi menu terakhir di Data Master',
      master[master.length - 1] === 'Tahun Pelajaran'
        && !pengaturan.includes('Tahun Pelajaran')
        && !pengaturan.includes('Identitas Sekolah')
        && !pengaturan.includes('Lokasi & Sanksi')
        && !pengaturan.includes('Rekap Absensi & WA'),
      `Data Master: ${master.join(', ')}; Pengaturan: ${pengaturan.join(', ')}`);
    ok('Log Aktivitas menjadi menu terakhir di Pengaturan',
      /Log Aktivitas/.test(pengaturan[pengaturan.length - 1] || ''), pengaturan.join(', '));
    ok('submenu Pengaturan berisi kontrol aplikasi tanpa menu yang dipindahkan',
      pengaturan.indexOf('Branding Aplikasi') === 0
        && pengaturan.indexOf('WhatsApp Gateway') > 0
        && pengaturan.includes('Kotak Sampah')
        && !pengaturan.includes('Reset Tahun Ajaran')
        && !pengaturan.includes('Jenjang & Tingkat Kelas'),
      pengaturan.join(', '));
    const navSearch = page.locator('[data-nav-search]');
    ok('pencarian menu berada di samping kontrol lipat sidebar', await navSearch.count() === 1);
    await navSearch.fill('data pegawai');
    ok('pencarian menu menyaring daftar secara langsung',
      await page.locator('[data-nav-key="pengguna"]').count() === 1
        && await page.locator('[data-nav-key="siswa"]').count() === 0);
    await navSearch.fill('');
    await page.click('[data-nav-key="pengaturan_wa"]');
    await page.waitForSelector('main h2:has-text("WhatsApp Gateway")');
    ok('submenu Pengaturan membuka halaman tab tanpa tab bar duplikat',
      await page.locator('main .tabs').count() === 0);

    console.log('\n== DASHBOARD: ALERT & ANALITIK ==');
    ok('banner peringatan berkedip tampil', await page.locator('.alert-blink').isVisible());
    const menuBaru = ['Buku Penghubung', 'Tindak Lanjut', 'Analitik Pola'];
    for (const m of menuBaru) {
      ok('menu "' + m + '" ada di sidebar', (await page.locator(`aside nav button:has-text("${m}")`).count()) > 0);
    }
    ok('tombol Profil Akun tidak lagi tampil di sidebar',
      (await page.locator('aside button:has-text("Profil Akun")').count()) === 0);
    const footerText = await page.locator('footer.no-print').innerText();
    ok('footer tidak menampilkan kode sekolah atau paket tenant',
      !footerText.includes('Kode sekolah') && !footerText.includes('Paket Lifetime'));
    const navAnimasi = await page.locator('[data-nav-submenu="Akademik"]').evaluate(el => ({
      duration: getComputedStyle(el).transitionDuration,
      property: getComputedStyle(el).transitionProperty
    }));
    ok('submenu sidebar menggunakan animasi slide',
      navAnimasi.duration.includes('0.3s') && navAnimasi.property.includes('grid-template-rows'), JSON.stringify(navAnimasi));
    ok('kartu pola hari rawan', (await page.locator('text=Pola Hari Rawan').count()) > 0);
    ok('kartu rekomendasi sanksi otomatis', (await page.locator('text=Rekomendasi Sanksi Otomatis').count()) > 0);
    await page.waitForTimeout(600);
    const popup = await page.locator('text=Peringatan Dini — Siswa Siaga & Kritis').count();
    ok('pop-up peringatan Siaga/Kritis muncul', popup > 0);
    if (popup) await page.keyboard.press('Escape');

    console.log('\n== BULK ACTION SISWA ==');
    await page.click('aside nav button:has-text("Data Siswa")');
    await page.waitForSelector('text=Daftar Siswa');
    await page.waitForTimeout(600);
    ok('filter Data Siswa satu baris: nama, kelas, aktif, status, terapkan',
      await page.evaluate(() => {
        const row = document.querySelector('[data-filter-siswa]');
        if (!row) return false;
        const children = [...row.children];
        const items = [
          children[0]?.querySelector('input'),
          ...children.slice(1, 4).map(child => child.querySelector('[data-dropdown-trigger]')),
          children[4]?.matches('button') ? children[4] : children[4]?.querySelector('button')
        ];
        if (items.length !== 5 || items.some(item => !item)) return false;
        const rects = items.map(item => item.getBoundingClientRect());
        return rects.every((rect, index) => !index || rects[index - 1].left < rect.left)
          && Math.max(...rects.map(rect => rect.top + rect.height / 2))
            - Math.min(...rects.map(rect => rect.top + rect.height / 2)) < 3;
      }));
    const checks = page.locator('[data-siswa-table] tbody input[type="checkbox"]');
    ok('checkbox per baris tersedia', (await checks.count()) > 10, String(await checks.count()));
    ok('bar pilihan tersembunyi sebelum siswa dipilih', await page.locator('[data-siswa-bulk-bar]').count() === 0);
    await checks.nth(0).check();
    await page.waitForSelector('[data-siswa-bulk-bar]');
    await checks.nth(1).check();
    ok('bar aksi menyediakan pilih semua, pindah kelas, hapus, dan close',
      await page.locator('[data-siswa-all]').count() === 1
        && await page.locator('[data-pindah-kelas-open]').count() === 1
        && await page.locator('[data-hapus-siswa-terpilih]').count() === 1
        && await page.locator('[data-tutup-pilihan-siswa]').count() === 1);
    ok('menghitung baris terpilih', (await page.locator('[data-siswa-count]').innerText()).trim() === '2');
    const total = await checks.count();
    await page.locator('[data-siswa-all]').click();
    ok('pilih semua mencentang seluruh baris', await checks.evaluateAll(els => els.filter(el => el.checked).length === els.length)
      && total === await checks.count());
    await page.locator('[data-siswa-all]').click();
    ok('batal pilih semua mengosongkan pilihan', await page.locator('[data-siswa-bulk-bar]').count() === 0
      && await checks.evaluateAll(els => els.every(el => !el.checked)));

    // pindah kelas terpilih melalui modal tujuan
    await checks.nth(0).check();
    await checks.nth(1).check();
    await page.locator('[data-pindah-kelas-open]').click();
    await page.waitForSelector('[data-modal-title^="Pindahkan"]');
    await page.locator('[data-kelas-tujuan] [data-dropdown-trigger]').click();
    await page.locator('[data-dropdown-option]').nth(2).click();
    await page.locator('[data-konfirmasi-pindah-kelas]').click();
    await page.waitForTimeout(1100);
    ok('pindah kelas masal berhasil (notifikasi)', (await page.locator('text=dipindahkan ke').count()) > 0);

    console.log('\n== DATA KELAS: AKSI PILIHAN ==');
    await page.click('[data-nav-key="kelas"]');
    await page.waitForSelector('[data-kelas-table]');
    ok('tombol Jenjang & Tingkat Kelas berada setelah Import Excel',
      await page.locator('[data-import-kelas]').evaluate(el =>
        !!(el.compareDocumentPosition(document.querySelector('[data-open-tingkat]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    await page.click('[data-open-tingkat]');
    await page.waitForSelector('[data-modal-title="Jenjang & Tingkat Kelas"] [data-tingkat-form]');
    ok('dialog Jenjang & Tingkat memuat pengaturan dan kenaikan kelas',
      await page.locator('[data-modal-title="Jenjang & Tingkat Kelas"] [data-kenaikan-preview]').count() === 1);
    await page.keyboard.press('Escape');
    const kelasChecks = page.locator('[data-kelas-select]');
    ok('checkbox per kelas tersedia', await kelasChecks.count() > 0);
    await kelasChecks.first().check();
    await page.waitForSelector('[data-kelas-bulk-bar]');
    ok('bar kelas menyediakan pilih semua, hapus, dan close',
      await page.locator('[data-kelas-all]').count() === 1
        && await page.locator('[data-kelas-delete]').count() === 1
        && await page.locator('[data-kelas-close]').count() === 1);
    await page.locator('[data-kelas-all]').click();
    ok('pilih semua memilih seluruh kelas',
      await kelasChecks.evaluateAll(els => els.every(el => el.checked)));
    await page.locator('[data-kelas-close]').click();
    ok('close mengosongkan pilihan kelas',
      await page.locator('[data-kelas-bulk-bar]').count() === 0
        && await kelasChecks.evaluateAll(els => els.every(el => !el.checked)));

    // detail siswa: riwayat pembinaan + sanksi
    await page.click('[data-nav-key="siswa"]');
    await page.waitForTimeout(500);
    await page.locator('table.tbl tbody tr').first().locator('button').first().click();
    await page.waitForTimeout(900);
    ok('modal siswa memuat riwayat pembinaan', (await page.locator('text=Riwayat Pembinaan / Tindak Lanjut').count()) > 0);
    ok('modal siswa memuat rekomendasi sanksi', (await page.locator('text=Rekomendasi sanksi otomatis').count()) > 0);
    await page.keyboard.press('Escape');

    console.log('\n== IMPORT AKUN GURU & HAPUS MASAL ==');
    await page.click('aside nav button:has-text("Data Pegawai")');
    await page.waitForSelector('main h2:has-text("Data Pegawai")');
    ok('judul halaman menggunakan Data Pegawai',
      await page.locator('main h2').first().innerText() === 'Data Pegawai');
    ok('Matriks Hak Akses tidak tampil di halaman utama',
      await page.locator('main').innerText().then(text => !text.includes('Matriks Hak Akses per Role')));
    ok('tombol Hak Akses berada di header',
      await page.locator('[data-open-hak-akses]').count() === 1);
    await page.click('[data-open-hak-akses]');
    await page.waitForSelector('[data-modal-title="Matriks Hak Akses per Role"]');
    ok('tombol Hak Akses membuka matriks dalam modal',
      await page.locator('[data-matriks-hak-akses]').count() === 1);
    await page.locator('[data-modal-title="Matriks Hak Akses per Role"] button[aria-label="Tutup"]').click();
    await page.waitForSelector('[data-modal-title="Matriks Hak Akses per Role"]', { state: 'detached' });
    await page.waitForSelector('text=Daftar Akun');
    ok('tombol Import Akun tanpa template terpisah',
      await page.locator('button:has-text("Import Akun")').count() === 1
        && await page.locator('a:has-text("Template")').count() === 0);
    const userChecks = page.locator('[data-users-table] tbody input[type="checkbox"]');
    ok('checkbox baris akun tersedia', (await userChecks.count()) > 5, String(await userChecks.count()));
    const selectableChecks = page.locator('[data-users-table] tbody input[type="checkbox"]:not(:disabled)');
    await selectableChecks.first().check();
    await page.waitForSelector('[data-users-bulk-bar]');
    ok('bar akun menampilkan pilih semua, hapus terpilih, dan close',
      await page.locator('[data-users-all]').count() === 1
        && await page.locator('[data-users-delete]').count() === 1
        && await page.locator('[data-users-close]').count() === 1);
    await page.locator('[data-users-all]').click();
    ok('pilih semua memilih seluruh akun yang dapat dihapus',
      await selectableChecks.evaluateAll(els => els.filter(el => el.checked).length === els.length));
    await page.locator('[data-users-close]').click();
    ok('close menyembunyikan bar dan membatalkan pilihan',
      await page.locator('[data-users-bulk-bar]').count() === 0);
    await page.click('button:has-text("Import Akun")');
    await page.waitForSelector('text=Import Akun Pengguna / Pegawai dari Excel');
    ok('template tersedia di dalam popup import',
      await page.locator('[data-modal-title="Import Akun Pengguna / Pegawai dari Excel"] a:has-text("Template Excel")').count() === 1);
    await page.keyboard.press('Escape');

    console.log('\n== PROFIL AKUN ==');
    await page.click('[data-user-menu-toggle]');
    await page.click('[data-profile-open]');
    await page.waitForSelector('[data-modal-title="Profil Akun"]');
    await page.waitForSelector('text=Kartu Identitas');
    const profilModalText = await page.locator('[data-modal-title="Profil Akun"]').innerText();
    ok('profil akun terbuka sebagai pop-up tanpa teks panduan yang dihilangkan',
      profilModalText.includes('Ubah Kata Sandi') && profilModalText.includes('Data Akun')
      && !profilModalText.includes('Keamanan akun')
      && !profilModalText.includes('Gunakan kombinasi huruf, angka, dan simbol')
      && !profilModalText.includes('Foto otomatis dikompres'));
    const namaInput = page.locator('form input').first();
    await namaInput.fill('Administrator Sistem');
    await page.click('button:has-text("Simpan Profil")');
    await page.waitForTimeout(1000);
    ok('simpan profil berhasil', (await page.locator('text=Profil akun diperbarui').count()) > 0);
    await page.locator('[data-modal-title="Profil Akun"] button[aria-label="Tutup"]').click();

    console.log('\n== TINDAK LANJUT ==');
    await page.click('aside nav button:has-text("Tindak Lanjut")');
    await page.waitForSelector('text=Catat Hasil Pendekatan');
    ok('filter Riwayat Pembinaan satu baris: pencarian, status, terapkan',
      await page.evaluate(() => {
        const row = document.querySelector('[data-filter-tindak-lanjut]');
        if (!row) return false;
        const children = [...row.children];
        const items = [
          children[0]?.querySelector('input'),
          children[1]?.querySelector('[data-dropdown-trigger]'),
          children[2]?.matches('button') ? children[2] : children[2]?.querySelector('button')
        ];
        if (items.some(item => !item)) return false;
        const rects = items.map(item => item.getBoundingClientRect());
        return rects[0].left < rects[1].left && rects[1].left < rects[2].left
          && Math.max(...rects.map(rect => rect.top + rect.height / 2))
            - Math.min(...rects.map(rect => rect.top + rect.height / 2)) < 3;
      }));
    ok('form tindak lanjut lengkap', (await page.locator('text=Jenis Pendekatan / Metode').count()) > 0 &&
      (await page.locator('text=Status Penanganan').count()) > 0 &&
      (await page.locator('text=Sesi Berikutnya').count()) > 0);
    await page.locator('form select').first().selectOption({ index: 1 });
    await page.locator('form textarea').fill('Pendekatan uji otomatis: siswa berkomitmen memperbaiki kehadiran.');
    await page.click('button:has-text("Simpan Catatan")');
    await page.waitForTimeout(1200);
    ok('catatan tersimpan dan muncul di riwayat', (await page.locator('text=Pendekatan uji otomatis').count()) > 0);

    console.log('\n== BUKU PENGHUBUNG ==');
    await page.click('aside nav button:has-text("Buku Penghubung")');
    await page.waitForSelector('text=Catat Temuan Cepat');
    ok('buku penghubung menyembunyikan tanggal/jam dan tetap menampilkan lokasi',
      (await page.locator('text=Jam Temuan').count()) === 0
      && (await page.locator('form[data-form="jurnal"] [data-field="tanggal"]').count()) === 0
      && (await page.locator('form[data-form="jurnal"] [data-field="jam"]').count()) === 0
      && (await page.locator('text=Lokasi Temuan').count()) > 0
      && (await page.locator('[data-go-riwayat]').count()) === 0
      && (await page.locator('text=Temuan Hari Ini').count()) === 0
      && (await page.locator('form[data-form="jurnal"] [data-student-select]').count()) === 1
      && (await page.locator('form[data-form="jurnal"] [data-student-picker]').count()) === 0
      && (await page.locator('form[data-form="jurnal"] [data-kategori-search]').count()) === 0
      && (await page.locator('form[data-form="jurnal"] [data-kategori-select]').count()) === 1);
    ok('judul Buku Penghubung Digital dihilangkan',
      await page.locator('main h2:has-text("Buku Penghubung Digital")').count() === 0);
    ok('form Buku Penghubung memakai lebar penuh dan font field 13px',
      await page.locator('form[data-form="jurnal"]').evaluate(form => {
        const card = form.closest('.card');
        const main = form.closest('main');
        const fields = [...form.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, select, button.input')]
          .filter(el => el.getBoundingClientRect().width > 10 && el.getBoundingClientRect().height > 10);
        return !!card && !!main && card.getBoundingClientRect().width >= main.clientWidth - 4
          && fields.length > 0 && fields.every(el => getComputedStyle(el).fontSize === '13px');
      }));
    /* Siswa dan kategori memakai satu dropdown seperti Input Kejadian. */
    const siswaJurnal = await page.evaluate(async () => {
      const r = await fetch((window.__BASE__ || '') + '/api/siswa-options?limit=3');
      const j = await r.json();
      return (j.rows || [])[0] || null;
    });
    await page.locator('form [data-student-select]').selectOption(String(siswaJurnal.id));
    await page.locator('form [data-kategori-select]').selectOption({ index: 1 });
    await page.locator('form [data-lokasi-select]').selectOption({ index: 1 });
    await page.locator('form textarea').fill('Temuan uji: atribut tidak lengkap saat gerbang');
    await page.click('button:has-text("Simpan & Teruskan ke Poin Siswa")');
    await page.waitForTimeout(1300);
    ok('temuan tercatat + rekomendasi', (await page.locator('text=siswa tercatat').count()) > 0 ||
      (await page.locator('text=poin tercatat').count()) > 0);

    await page.click('aside nav button:has-text("Kejadian & Poin")');
    await page.waitForSelector('form[data-form="kejadian"]');
    ok('form Input Kejadian memakai lebar penuh dan font field 13px',
      await page.locator('form[data-form="kejadian"]').evaluate(form => {
        const card = form.closest('.card');
        const main = form.closest('main');
        const fields = [...form.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, select, button.input')]
          .filter(el => el.getBoundingClientRect().width > 10 && el.getBoundingClientRect().height > 10);
        return !!card && !!main && card.getBoundingClientRect().width >= main.clientWidth - 4
          && fields.length > 0 && fields.every(el => getComputedStyle(el).fontSize === '13px');
      }));
    await page.click('aside nav button:has-text("Buku Penghubung")');
    await page.waitForSelector('form[data-form="jurnal"]');

    console.log('\n== ANALITIK POLA ==');
    await page.click('aside nav button:has-text("Analitik Pola")');
    await page.waitForSelector('text=Analitik Pola & Tren Pelanggaran');
    const analitikText = await page.locator('main').innerText();
    ok('ringkasan teks analitik dihilangkan', ![
      'Olahan otomatis data pelanggaran', 'kejadian pelanggaran', 'Hari Paling Rawan',
      'Jam Paling Rawan', 'Lokasi Paling Rawan', 'Jumlah kejadian pelanggaran tiap hari',
      'Jam 06.00–18.00', 'Lokasi diambil dari field lokasi',
      'Bentuk pelanggaran yang paling sering muncul', 'Diatur Administrator di Pengaturan',
      'Kontribusi tiap kelas terhadap poin pelanggaran', 'Lengkapi data untuk analitik lebih akurat',
      'kejadian belum memiliki jam', 'kejadian belum memiliki lokasi', 'Data lama tetap terhitung'
    ].some(t => analitikText.includes(t)));
    ok('grafik hari & jam dirender', (await page.locator('text=Distribusi per Hari').count()) > 0 &&
      (await page.locator('text=Distribusi per Jam').count()) > 0);
    const batangAnalitik = page.locator('[data-chart-bar]').first();
    if (await batangAnalitik.count()) {
      await batangAnalitik.hover();
      ok('hover batang analitik menampilkan rincian tooltip',
        await batangAnalitik.locator('[data-chart-tooltip]').isVisible());
      ok('batang analitik memakai animasi naik dan zoom hover',
        await batangAnalitik.locator('.analytic-bar').evaluate(el =>
          getComputedStyle(el).animationName === 'analytic-bar-rise'
          && getComputedStyle(el).transitionProperty.includes('transform')));
    }

    console.log('\n== PENGATURAN: LOKASI & SANKSI ==');
    await page.click('[data-nav-key="pengaturan_identitas"]');
    await page.waitForTimeout(400);
    ok('field Wakasek Kesiswaan pada Identitas Sekolah', (await page.locator('text=Wakasek Kesiswaan').count()) > 0 &&
      (await page.locator('text=Nama Wakasek Kesiswaan').count()) > 0);
    ok('catatan tanda tangan cetak disembunyikan',
      !(await page.locator('main').innerText()).includes('Tanda tangan cetak menggunakan data resmi'));
    await page.click('[data-nav-key="pengaturan_menu"]');
    await page.waitForTimeout(350);
    ok('catatan menu tersembunyi disembunyikan',
      !(await page.locator('main').innerText()).includes('Menu yang disembunyikan tetap dapat diakses'));
    await page.click('[data-nav-key="pengaturan_backup"]');
    await page.waitForTimeout(500);
    const backupText = await page.locator('main').innerText();
    ok('Audit Data Tersembunyi tidak tampil di Backup & Restore',
      !backupText.includes('Audit Data Tersembunyi'));
    ok('panduan backup yang diminta dihapus tidak tampil',
      !backupText.includes('Berkas berisi seluruh tabel')
        && !backupText.includes('Backup adalah arsip satu arah')
        && !backupText.includes('Membutuhkan izin Lihat'));
    await page.click('[data-nav-key="pengaturan_tahun"]');
    await page.waitForSelector('[data-reset-ta-open]');
    await page.click('[data-reset-ta-open]');
    await page.waitForSelector('[data-modal-title="Reset Tahun Ajaran"]');
    await page.waitForFunction(() =>
      document.querySelector('[data-modal-title="Reset Tahun Ajaran"]')?.innerText.includes('Konfirmasi Reset'));
    ok('Reset Tahun Ajaran dibuka dari halaman Tahun Pelajaran',
      await page.locator('[data-modal-title="Reset Tahun Ajaran"]').locator('text=Konfirmasi Reset').count() === 1);
    await page.keyboard.press('Escape');
    await page.click('[data-nav-key="kelas"]');
    await page.click('[data-open-tingkat]');
    await page.waitForSelector('[data-modal-title="Jenjang & Tingkat Kelas"] [data-tingkat-form]');
    ok('pengaturan jenjang dan tingkat dibuka dari Data Kelas',
      await page.locator('[data-modal-title="Jenjang & Tingkat Kelas"] [data-kenaikan-preview]').count() === 1);
    await page.keyboard.press('Escape');
    await page.click('[data-nav-key="pengaturan_lokasi"]');
    await page.waitForTimeout(500);
    ok('editor daftar lokasi', (await page.locator('text=Daftar Lokasi Kejadian').count()) > 0);
    ok('editor aturan sanksi', (await page.locator('text=Aturan Sanksi Otomatis').count()) > 0);
    ok('pengaturan buku penghubung', (await page.locator('text=Buku Penghubung Digital').count()) > 0);

    console.log('\n== LAPORAN: KOLOM SANKSI & POLA ==');
    await page.click('aside nav button:has-text("Laporan & Surat")');
    await page.waitForSelector('[data-tbl="laporan-rekap"]');
    await page.waitForSelector('table.tbl thead th');
    await page.waitForTimeout(900);
    ok('kolom rekomendasi sanksi di rekap', (await page.locator('th:has-text("Rekomendasi Sanksi")').count()) > 0);
    ok('ringkasan tampil sebelum filter pencarian',
      await page.locator('[data-total-laporan]').evaluate(el =>
        !!(el.compareDocumentPosition(document.querySelector('[data-filter-laporan]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    ok('judul rekap dan panel pola waktu/tempat dihilangkan',
      await page.locator('main').innerText().then(text =>
        !text.includes('Rekapitulasi Poin Murid') && !text.includes('Pola Waktu & Tempat Pelanggaran')));
    const laporanText = await page.locator('main').innerText();
    ok('panduan tambahan Laporan & Surat dihilangkan', ![
      'Rekapitulasi poin seluruh siswa', 'Filter berlaku untuk tampilan',
      'Kop surat otomatis dari Identitas Sekolah', 'Ringkasan analitik — detail lengkap',
      'Kehadiran + catatan pelanggaran/prestasi + ringkasan asesmen BK',
      'Portofolio', 'Tersedia tombol ekspor', 'Format Cetak & Tanda Tangan',
      'Semua dokumen siap kertas A4 / F4', 'Surat Peringatan Otomatis',
      'Data siswa & poin terisi otomatis dari sistem', 'Cara membuat surat',
      'Nomor surat dibuat otomatis'
    ].some(t => laporanText.includes(t)) &&
      await page.locator('[data-export-trigger="laporan"]').count() === 1 &&
      await page.locator('[data-ke-rekap-bulanan]').count() === 0);
    ok('filter laporan berurutan cari nama, kelas, status; tanpa Terapkan',
      await page.locator('[data-filter-laporan] button:has-text("Terapkan")').count() === 0
      && await page.evaluate(() => {
        const getRect = selector => {
          const el = document.querySelector(selector);
          const trigger = el?.matches('select') ? el.parentElement?.querySelector('[data-dropdown-trigger]') : el;
          return trigger?.getBoundingClientRect();
        };
        const rects = [
          getRect('[data-filter-cari]'),
          getRect('select[data-filter-kelas-laporan]'),
          getRect('select[data-filter-status-laporan]')
        ];
        return rects.every(Boolean) && rects[0].left < rects[1].left && rects[1].left < rects[2].left;
      }));
    await page.fill('[data-filter-cari]', '__tidak_ada_hasil_uji__');
    await page.waitForSelector('text=Tidak ada data', { timeout: 5000 });
    ok('pencarian langsung memfilter tanpa Enter atau Terapkan',
      await page.locator('table.tbl').count() === 0);
    await page.fill('[data-filter-cari]', '');
    await page.waitForSelector('table.tbl', { timeout: 5000 });
    ok('kartu pintasan Rekap Bulanan dihapus dari Laporan & Surat',
      await page.locator('[data-ke-rekap-bulanan]').count() === 0);
    ok('satu dropdown Export memuat PDF, Excel, Word',
      await page.locator('[data-export-trigger="laporan"]').count() === 1
      && await page.locator('[data-export-options]').count() === 0);
    await page.click('[data-export-trigger="laporan"]');
    ok('pilihan format ekspor tersedia',
      await page.locator('[data-export-options] [data-export-laporan-pdf]').count() === 1
      && await page.locator('[data-export-options] [data-export-laporan-excel]').count() === 1
      && await page.locator('[data-export-options] [data-export-laporan-word]').count() === 1);
    await page.keyboard.press('Escape');
    ok('pilihan kertas dihilangkan dan tombol Export tersedia',
      (await page.locator('text=Kertas A4').count()) === 0
      && (await page.locator('text=Kertas F4 / Legal').count()) === 0
      && await page.evaluate(() => {
        const title = [...document.querySelectorAll('h2')].find(el => el.textContent.includes('Laporan Poin & Surat'));
        const header = title?.parentElement?.parentElement;
        const buttons = [...(header?.querySelectorAll('button') || [])];
        if (buttons.length !== 1) return false;
        const rects = buttons.map(button => button.getBoundingClientRect());
        return rects.length === 1 && rects[0].width > 0;
      }));

    console.log('\n== LOG AKTIVITAS: FILTER OTOMATIS ==');
    await page.goto(BASE + '/#/audit', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Log Aktivitas Sistem');
    ok('kolom cari dan modul sejajar tanpa tombol Terapkan',
      await page.locator('[data-filter-audit] [data-cari-audit]').count() === 1
      && await page.locator('[data-filter-audit] [data-modul-audit]').count() === 1
      && await page.locator('[data-filter-audit] button:has-text("Terapkan")').count() === 0);
    ok('tombol Hapus Riwayat ada di samping filter Semua modul',
      await page.locator('[data-hapus-audit]').count() === 1
        && await page.locator('[data-hapus-audit]').isEnabled());
    await page.fill('[data-cari-audit]', '__tidak_ada_hasil_uji__');
    await page.waitForSelector('text=Belum ada aktivitas', { timeout: 5000 });
    ok('pencarian nama/detail memfilter otomatis tanpa Enter',
      await page.locator('[data-tbl="audit"]').count() === 0);
    await page.fill('[data-cari-audit]', '');
    await page.waitForSelector('[data-tbl="audit"]', { timeout: 5000 });
    const modulAudit = page.locator('[data-modul-audit]');
    const opsiModulAudit = await modulAudit.locator('option').nth(1).getAttribute('value');
    if (opsiModulAudit) {
      await modulAudit.selectOption(opsiModulAudit);
      await page.waitForTimeout(500);
      ok('pemilihan modul langsung memfilter tabel',
        await page.locator('[data-tbl="audit"] tbody tr').count() > 0
        && await page.locator('[data-tbl="audit"] tbody tr').evaluateAll((rows, modul) =>
          rows.every(row => row.children[3]?.textContent.trim() === modul), opsiModulAudit));
    }
    await page.locator('select[data-modul-audit]').selectOption('');
    await page.waitForTimeout(350);
    await page.click('[data-hapus-audit]');
    await page.waitForSelector('[data-modal-title="Konfirmasi"]');
    await page.locator('[data-modal-title="Konfirmasi"] button:has-text("Lanjutkan")').click();
    await page.waitForFunction(() => [...document.querySelectorAll('[data-tbl="audit"] tbody tr')]
      .some(row => row.children[3]?.textContent.trim() === 'audit'
        && row.children[2]?.textContent.trim() === 'BERSIHKAN'), null, { timeout: 10000 });
    ok('hapus riwayat membersihkan log dan menyisakan catatan audit penghapusan',
      await page.locator('[data-tbl="audit"] tbody tr').count() === 1);

    console.log('\n== GURU PIKET: TOOLBAR & DROPDOWN ==');
    await page.goto(BASE + '/#/guru_pengganti', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-page="guru-pengganti"]', { timeout: 10000 });
    ok('toolbar hanya menampilkan tanggal tanpa navigasi atau muat ulang',
      await page.locator('[data-tanggal-pengganti]').count() === 1
      && await page.locator('[data-hari-sebelum], [data-hari-berikut]').count() === 0
      && await page.locator('[data-page="guru-pengganti"] button:has-text("Muat Ulang")').count() === 0);
    const filterSlotLayout = await page.evaluate(() => {
        const row = document.querySelector('[data-filter-slot-controls]');
        if (!row) return { ok: false };
        const items = [row.querySelector('[data-cari-pengganti]'), ...row.querySelectorAll('[data-dropdown-trigger]')];
        if (items.length !== 3 || items.some(item => !item)) return { ok: false, count: items.length };
        const rects = items.map(item => item.getBoundingClientRect());
        const centers = rects.map(rect => rect.top + rect.height / 2);
        return {
          ok: rects[0].left < rects[1].left && rects[1].left < rects[2].left
            && Math.max(...centers) - Math.min(...centers) < 3,
          rects: rects.map(rect => ({ x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width) })),
          row: Math.round(row.getBoundingClientRect().width), scroll: row.scrollWidth
        };
      });
    ok('filter slot satu baris berurutan pencarian, kelas, guru',
      filterSlotLayout.ok, JSON.stringify(filterSlotLayout));
    if (await page.locator('[data-filter-slot-kelas]').count()) {
      await page.locator('[data-filter-slot-kelas]').locator('xpath=..').locator('[data-dropdown-trigger]').click();
      await page.waitForSelector('[data-dropdown-popover]', { timeout: 5000 });
      ok('dropdown terjangkar ke field dan tidak keluar viewport',
        await page.evaluate(() => {
          const trigger = document.querySelector('[data-filter-slot-kelas]')?.parentElement?.querySelector('[data-dropdown-trigger]')?.getBoundingClientRect();
          const menu = document.querySelector('[data-dropdown-popover]')?.getBoundingClientRect();
          return !!trigger && !!menu && menu.left >= 8 && menu.right <= innerWidth - 8
            && menu.top >= 8 && menu.bottom <= innerHeight - 8
            && (Math.abs(menu.bottom - trigger.top - 6) <= 2 || Math.abs(menu.top - trigger.bottom - 6) <= 2);
        }));
      await page.keyboard.press('Escape');
    }

    console.log('\n== PORTAL PUBLIK ==');
    const b2 = await chromium.launch();
    const p2 = await (await b2.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    p2.on('pageerror', e => errors.push('PORTAL: ' + e.message));
    await p2.goto(BASE + '/' + PSLUG + '/portal-siswa', { waitUntil: 'networkidle' });
    ok('tombol "Masuk Aplikasi" dihapus dari portal', (await p2.locator('text=Masuk Aplikasi').count()) === 0);
    ok('teks promosi portal mandiri dihapus', (await p2.locator('text=Portal Cek Poin Mandiri').count()) === 0);
    ok('deskripsi portal dan kartu promosi dihapus',
      (await p2.locator('text=Masukkan nama lengkap dan tanggal lahir untuk melihat rekap poin').count()) === 0
      && (await p2.locator('text=Total pelanggaran, prestasi, dan poin bersih').count()) === 0
      && (await p2.locator('text=Aman · Pantau · Perhatian · Kritis · Siaga · Waspada').count()) === 0
      && (await p2.locator('text=Seluruh catatan kejadian ditampilkan transparan').count()) === 0
      && (await p2.locator('text=Gunakan tanggal lahir yang terdaftar di sekolah').count()) === 0
      && (await p2.locator('text=Data poin bersifat pribadi').count()) === 0);
    ok('kartu portal tidak menutupi header', await p2.evaluate(() => {
      const header = document.querySelector('.portal-hero')?.getBoundingClientRect();
      const content = document.querySelector('main > div > .card')?.getBoundingClientRect();
      return !!header && !!content && content.top >= header.bottom;
    }));
    const ovf = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok('portal mobile tanpa overflow horizontal', ovf <= 2, 'overflow=' + ovf);
    await p2.close();
    await b2.close();

    console.log('\n== MOBILE: MENU BARU ==');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await page.click('header button[aria-label="Menu"]');
    await page.waitForTimeout(400);
    ok('menu baru tampil di drawer mobile', (await page.locator('aside nav button:has-text("Buku Penghubung")').count()) > 0);
    await page.click('aside nav button:has-text("Buku Penghubung")');
    await page.waitForTimeout(900);
    const ovf2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok('buku penghubung mobile tanpa overflow', ovf2 <= 2, 'overflow=' + ovf2);

    console.log('\n== TANPA ERROR JS ==');
    const real = errors.filter(e => !/favicon|404 \(Not Found\)|net::ERR|Failed to load resource/.test(e));
    ok('tidak ada error JavaScript', real.length === 0, real.slice(0, 3).join(' | '));
  } catch (e) {
    fail++;
    fails.push('EXCEPTION: ' + e.message);
    console.error(e);
  } finally {
    await browser.close();
    srv.kill('SIGKILL');
    ['', '-wal', '-shm'].forEach(s => { try { fs.unlinkSync(DB + s); } catch (e) {} });
  }
  console.log(`\n=== HASIL UI RONDE 2: ${pass} lulus, ${fail} gagal ===`);
  if (fail) { console.log('Gagal:\n- ' + fails.join('\n- ')); process.exit(1); }
})();
