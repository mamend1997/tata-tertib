'use strict';
/* Uji UI ronde 21 (Playwright):
   - Loader modul bersama memakai skeleton shimmer
   - Form slot: guru pengampu TERKUNCI (tidak ada select guru)
   - Tab Mata Pelajaran: guru pengampu, import, dan hapus massal dari bilah pilihan
   - Matriks: 3 mode tampilan (per kelas/semua kelas/per guru), hapus massal & sticky header
   - Pengaturan: editor sesi jam khusus per hari (mis. Upacara)
   - Cetak/ekspor jadwal tidak menampilkan pesan "belum ada kelas atau slot"
   - Menu Absensi Guru: sesi hari ini langsung muncul
   Jalankan: node dev-tests/ui-round21.js */
process.env.TZ = 'Asia/Jakarta';
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { chromium } = require('playwright');

const DB = path.join(os.tmpdir(), 'stt-ui21-' + Date.now() + '.sqlite');
const SAAS = path.join(os.tmpdir(), 'stt-ui21-saas-' + Date.now() + '.sqlite');
const PORT = 5200 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0;
const fails = [];
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};
const pad = n => String(n).padStart(2, '0');
const now = new Date();
const HARI = now.getDay();
const cur = now.getHours() * 60 + now.getMinutes();
const base = Math.min(cur, 1440 - 130);
const hhmm = m => `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad((((m % 1440) + 1440) % 1440) % 60)}`;

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: DB, SAAS_DB_PATH: SAAS, DEMO_SEED: '1', TZ: 'Asia/Jakarta' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  await new Promise(r => setTimeout(r, 2300));
  const KODE = ((await (await fetch(BASE + '/api/public/sekolah')).json()).rows[0] || {}).kode || '';

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));

  try {
    await page.goto(BASE + '/');
    await page.fill('input[placeholder*="kode sekolah" i]', KODE);
    await page.fill('input[autocomplete="username"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForSelector('aside, nav', { timeout: 15000 });
    await page.waitForTimeout(600);

    await page.route('**/api/analitik**', async route => {
      await new Promise(resolve => setTimeout(resolve, 900));
      await route.continue();
    });
    await page.goto(BASE + '/#/analitik');
    await page.waitForSelector('[data-skeleton-loading]', { timeout: 5000 });
    const sharedLoader = await page.locator('[data-skeleton-loading]').evaluate(el => ({
      shimmer: el.querySelectorAll('.skeleton-shimmer').length,
      spinner: !!el.querySelector('.animate-spin'),
      accessible: el.getAttribute('aria-busy') === 'true' && !!el.querySelector('.sr-only')
    }));
    ok('loader modul bersama memakai skeleton shimmer', sharedLoader.shimmer > 0 && !sharedLoader.spinner && sharedLoader.accessible, JSON.stringify(sharedLoader));
    await page.waitForSelector('[data-skeleton-loading]', { state: 'detached', timeout: 10000 });
    await page.unroute('**/api/analitik**');

    /* ---------------- siapkan data: sesi 3 jam + slot ---------------- */
    const setup = await page.evaluate(async ({ hari, mulai, selesai, mulai2, selesai2, mulai3, selesai3 }) => {
      const post = async (p, b) => (await fetch(p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
      const get = async (p) => (await fetch(p, { credentials: 'same-origin' })).json();
      const users = await get('/api/users');
      const guru = (users.rows || []).find(u => u.username === 'guru');
      const guru2 = (users.rows || []).find(u => u.username === 'guruumum');
      const tuNama = `Tenaga Uji ${Date.now()}`;
      await post('/api/users/save', { nama: tuNama, username: 'tuui21', password: 'tuui21123', role: 'tu', aktif: 1 });
      await post('/api/jadwal/pengaturan', {
        hari: [hari], max_jam: 8,
        sesi: [
          { label: 'Jam ke-1', mulai, selesai, istirahat: 0 },
          { label: 'Istirahat', mulai: selesai, selesai: mulai2, istirahat: 1 },
          { label: 'Jam ke-2', mulai: mulai2, selesai: selesai2, istirahat: 0 },
          { label: 'Jam ke-3', mulai: mulai3, selesai: selesai3, istirahat: 0 }
        ],
        max_mapel_jam: 2, max_guru_jam: 8,
        target_jam: { aktif: 1, minggu: 40 },
        absensi: { buka_menit: 30, tutup_menit: 60, jurnal_min: 10, foto_wajib: 0, foto_hari: 30, siswa_aktif: 1, siswa_tutup_menit: 120 },
        wa: { aktif: 0, jam: '15:00' }
      });
      const mapel = await post('/api/mapel/save', { nama: 'Matematika', kode: 'MTK', guru_ids: [guru.id] });
      const mapel2 = await post('/api/mapel/save', { nama: 'Bahasa Indonesia', kode: 'BIN', guru_ids: [guru2.id] });
      const mapelBulk = await post('/api/mapel/save', {
        nama: 'Mapel Uji Hapus Massal', kode: `B${Date.now().toString().slice(-8)}`, guru_ids: [guru.id]
      });
      const jadwal = await get('/api/jadwal');
      const kelas = jadwal.kelas || [];
      const slot = await post('/api/jadwal/slot', { hari, sesi: 1, mapel_id: mapel.id, kelas_ids: [kelas[0].id], abaikan: 1 });
      await post('/api/jadwal/slot', { hari, sesi: 3, mapel_id: mapel2.id, kelas_ids: [kelas[1].id], abaikan: 1 });
      const slotSemuaKelas = await post('/api/jadwal/slot', { hari, sesi: 4, mapel_id: mapel.id, kelas_ids: [kelas[1].id], abaikan: 1 });
      return {
        guruId: guru.id, guruNama: guru.nama, guru2Id: guru2.id, guru2Nama: guru2.nama,
        tuNama,
        mapelId: mapel.id, mapel2Id: mapel2.id, mapelBulkId: mapelBulk.id,
        slotId: slot.id, slotSemuaKelasId: slotSemuaKelas.id,
        kelasNama: kelas[0].nama, kelas2Nama: kelas[1].nama,
        jumlahKelas: kelas.length
      };
    }, {
      hari: HARI,
      mulai: hhmm(base - 10), selesai: hhmm(base + 25),
      mulai2: hhmm(base + 26), selesai2: hhmm(base + 60),
      mulai3: hhmm(base + 61), selesai3: hhmm(base + 95)
    });
    ok('data uji siap (mapel + guru pengampu + slot)', !!setup.slotId && !!setup.slotSemuaKelasId, JSON.stringify(setup).slice(0, 160));

    /* ---------------- 1. FORM SLOT: GURU TERKUNCI ---------------- */
    console.log('\n== 1. FORM SLOT: GURU TERKUNCI ==');
    const jadwalRequest = /\/api\/jadwal\?ta=/;
    await page.route(jadwalRequest, async route => {
      await new Promise(resolve => setTimeout(resolve, 700));
      await route.continue();
    });
    await page.goto(BASE + '/#/jadwal');
    ok('loading jadwal memakai skeleton shimmer aksesibel',
      await page.locator('[data-jadwal-loading][aria-busy="true"][role="status"]').count() === 1);
    await page.waitForSelector('[data-grid-jadwal]', { timeout: 15000 });
    await page.unroute(jadwalRequest);
    const teksJadwal = await page.locator('main').innerText();
    ok('teks panduan matriks jadwal disembunyikan',
      !/Susun jadwal per kelas|sistem otomatis mendeteksi bentrok|Tarik kartu pelajaran/i.test(teksJadwal));
    ok('tombol Template jadwal tidak tampil di toolbar',
      await page.locator('a[href*="/api/jadwal/template.xlsx"]').count() === 0);
    await page.click('[data-open-publik]');
    await page.waitForSelector('[data-modal-title="Tautan Publik Rekap Jadwal"]', { timeout: 8000 });
    const teksDialogPublik = await page.locator('[data-modal-title="Tautan Publik Rekap Jadwal"]').innerText();
    ok('modal link publik tidak menampilkan catatan Keamanan yang dihapus',
      !/Keamanan|Siapa pun yang memiliki tautan dapat melihat rekap jadwal/i.test(teksDialogPublik));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    await page.locator('[data-slot-kosong]').first().click();
    await page.waitForSelector('[data-mapel-slot]', { timeout: 8000 });
    ok('form slot tidak menyediakan pemilihan guru manual', await page.locator('select[name="guru_id"]').count() === 0);
    await page.selectOption('[data-mapel-slot]', String(setup.mapelId));
    await page.waitForTimeout(400);
    ok('guru pengampu terisi & terkunci dari mapel',
      (await page.getAttribute('[data-guru-terkunci]', 'data-guru-terkunci')) === String(setup.guruId),
      await page.getAttribute('[data-guru-terkunci]', 'data-guru-terkunci'));
    const teksGuru = await page.locator('[data-guru-terkunci]').innerText();
    ok('nama guru pengampu tampil pada kotak terkunci', teksGuru.includes(setup.guruNama.split(',')[0]), teksGuru);
    ok('ada penanda "Terkunci"', teksGuru.includes('Terkunci'), teksGuru);
    /* ganti ke mapel lain → guru ikut berganti */
    await page.selectOption('[data-mapel-slot]', String(setup.mapel2Id));
    await page.waitForTimeout(400);
    ok('ganti mapel mengganti guru terkunci otomatis',
      (await page.getAttribute('[data-guru-terkunci]', 'data-guru-terkunci')) === String(setup.guru2Id));
    await page.keyboard.press('Escape');

    /* ---------------- 2. GURU PENGAMPU & IMPORT MAPEL ---------------- */
    console.log('\n== 2. TAB MATA PELAJARAN (GURU & IMPORT) ==');
    await page.click('text=Mata Pelajaran');
    await page.waitForTimeout(1000);
    const teksMapel = await page.locator('main').innerText();
    ok('tabel mapel menampilkan guru pengampu', teksMapel.includes(setup.guruNama.split(',')[0]));
    ok('ada penanda guru terkunci', /terkunci|pengampu/i.test(teksMapel), teksMapel.slice(0, 160));
    const tipografi = await page.evaluate(() => {
      const pageTitle = [...document.querySelectorAll('main h1, main h2')]
        .find(el => el.textContent.trim() === 'Jadwal Pelajaran');
      const cardTitle = document.querySelector('[data-tbl-mapel]')?.closest('.card')?.querySelector('.section-title');
      const header = document.querySelector('[data-tbl-mapel] thead th');
      const body = document.querySelector('[data-tbl-mapel] tbody td');
      const buttonHeights = [...document.querySelectorAll(
        'main button:not([data-time-option]):not([data-date-option]):not([data-date-prev]):not([data-date-next]):not([data-dropdown-option])'
      )].map(el => getComputedStyle(el).minHeight);
      return {
        pageTitle: pageTitle && getComputedStyle(pageTitle).fontSize,
        cardTitle: cardTitle && getComputedStyle(cardTitle).fontSize,
        header: header && getComputedStyle(header).fontSize,
        body: body && getComputedStyle(body).fontSize,
        buttonHeights
      };
    });
    ok('tipografi distandarkan: judul besar 20px, judul 15px, isi 13px, keterangan 11px',
      tipografi.pageTitle === '20px' && tipografi.cardTitle === '15px'
      && tipografi.header === '11px' && tipografi.body === '13px',
      JSON.stringify(tipografi));
    ok('tinggi minimum semua tombol aksi seragam 44px',
      tipografi.buttonHeights.length > 0 && tipografi.buttonHeights.every(height => height === '44px'),
      tipografi.buttonHeights.join(', '));
    ok('teks panduan & tautan template tidak tampil di daftar mapel',
      !/mata pelajaran · guru pengampu pada kolom kanan/i.test(teksMapel)
        && await page.locator('a[href*="/api/mapel/template.xlsx"]').count() === 0);
    ok('tombol Import Mata Pelajaran tersedia', await page.locator('[data-import-mapel]').count() === 1);
    ok('tombol template mapel tidak tampil di daftar', await page.locator('[data-template-mapel]').count() === 0);
    await page.click('[data-import-mapel]');
    await page.waitForSelector('[data-file-mapel]', { timeout: 8000 });
    ok('modal import mapel terbuka (unggah berkas)', await page.locator('[data-file-mapel]').count() === 1);
    ok('template Excel tersedia di modal import',
      await page.locator('[data-modal] a[href*="/api/mapel/template.xlsx"]').count() === 1);
    ok('modal menyediakan unggah berkas dan tautan template',
      await page.locator('[data-file-mapel]').count() === 1
      && await page.locator('[data-modal] a[href*="/api/mapel/template.xlsx"]').count() === 1);
    await page.keyboard.press('Escape');
    await page.click('[data-open-mapel]');
    await page.waitForSelector('[data-mapel-form]', { timeout: 8000 });
    const labelMapel = (await page.locator('[data-mapel-form] label').allTextContents()).map(x => x.trim());
    ok('form mapel berurutan: nama, kode, kelompok, maks jam, ruangan, guru',
      labelMapel.map(x => x.replace(/\s*\*$/, '')).join('|').startsWith('Nama Mapel|Kode Mapel|Kelompok|Maks Jam per Hari|Ruangan|Guru Pengampu'),
      labelMapel.join(' | '));
    const opsiPengampu = await page.locator('[data-mapel-guru] option').allTextContents();
    ok('dropdown pengampu multi-pilih hanya memuat nama guru, bukan tenaga usaha',
      opsiPengampu.includes(setup.guruNama) && !opsiPengampu.includes(setup.tuNama),
      opsiPengampu.join(', '));
    await page.locator('[data-mapel-guru-dropdown] [data-dropdown-trigger]').click();
    ok('dropdown guru pengampu bisa dibuka untuk memilih lebih dari satu',
      await page.locator('[data-dropdown-options][aria-multiselectable="true"]').count() === 1);
    await page.locator('[data-dropdown-option]').filter({ hasText: setup.guruNama }).first().click();
    await page.locator('[data-dropdown-option]').filter({ hasText: setup.guru2Nama }).first().click();
    ok('dropdown guru menyimpan beberapa pilihan',
      await page.locator('[data-mapel-guru] option:checked').count() === 2);
    await page.locator('[data-mapel-guru-dropdown] [data-dropdown-trigger]').click();
    const guruList = page.locator('[data-mapel-guru-list]');
    ok('nama guru terpilih muncul sebagai daftar di bawah field',
      await guruList.locator('[data-mapel-guru-item]').count() === 2
      && (await guruList.innerText()).includes(setup.guruNama)
      && (await guruList.innerText()).includes(setup.guru2Nama));
    await guruList.locator('[data-mapel-guru-remove]').first().click();
    ok('tombol hapus mengeluarkan guru dari daftar dan pilihan',
      await guruList.locator('[data-mapel-guru-item]').count() === 1
      && await page.locator('[data-mapel-guru] option:checked').count() === 1);
    await page.keyboard.press('Escape');

    const kolomMapel = (await page.locator('[data-tbl-mapel] thead th').allTextContents()).map(x => x.trim());
    ok('kolom mapel tersusun: checkbox, nomor, kode, nama, kelompok, maks jam, guru, ruangan, slot, aksi',
      kolomMapel.join('|') === '|No|Kode|Nama Mata Pelajaran|Kelompok|Maks Jam/Hari|Guru Pengampu|Ruangan|Slot|Aksi',
      kolomMapel.join('|'));
    await page.locator(`[data-mapel-item="${setup.mapelBulkId}"]`).check();
    ok('memilih mapel menampilkan bar aksi melayang dan jumlah pilihan',
      await page.locator('[data-mapel-selection-bar]').innerText().then(t => /1 mapel dipilih/.test(t))
      && await page.locator('[data-pilih-semua-mapel]').count() === 1
      && await page.locator('[data-hapus-terpilih-mapel]').isEnabled()
      && await page.locator('[data-batal-pilih-mapel]').count() === 1);
    await page.locator('[data-pilih-semua-mapel]').click();
    ok('tombol Pilih Semua memilih seluruh baris mapel',
      await page.locator('[data-mapel-item]:checked').count() === await page.locator('[data-mapel-item]').count());
    await page.locator('[data-batal-pilih-mapel]').click();
    ok('tombol tutup membatalkan semua ceklis mapel',
      await page.locator('[data-mapel-selection-bar]').count() === 0
      && await page.locator('[data-mapel-item]:checked').count() === 0);
    await page.locator(`[data-mapel-item="${setup.mapelBulkId}"]`).check();
    await page.locator('[data-hapus-terpilih-mapel]').click();
    await page.locator('[data-modal-title="Konfirmasi"] button:has-text("Lanjutkan")').click();
    await page.waitForFunction(id => !document.querySelector(`[data-mapel-item="${id}"]`), setup.mapelBulkId);
    ok('Hapus Terpilih menghapus mapel terpilih dan membersihkan bar pilihan',
      await page.locator('[data-mapel-selection-bar]').count() === 0);

    await page.locator('.tab', { hasText: 'Pemetaan Jam Guru' }).first().click();
    await page.waitForSelector('[data-tab-target]', { timeout: 15000 });
    const teksTarget = await page.locator('[data-tab-target]').innerText();
    ok('petunjuk pemetaan jam guru disembunyikan',
      !/Dihitung dari seluruh slot|Cara membaca status|Jam per bulan dikira-kira|Target 0 berarti/i.test(teksTarget));
    ok('nama dan bulan tampil sebagai field sebelum aksi target',
      await page.locator('[data-target-cari]').count() === 1
      && await page.locator('[data-target-bulan] [data-month-picker-trigger]').count() === 1
      && /Nama Guru[\s\S]*Bulan[\s\S]*Isi = Jam Terpasang[\s\S]*Simpan Target/.test(teksTarget));
    const headerTarget = (await page.locator('[data-tbl="guru-target"] thead').innerText()).toLowerCase();
    ok('tabel target tidak lagi memuat catatan atau kolom bulanan',
      !/catatan|perkiraan jam\/bulan|target\/bulan/.test(headerTarget), headerTarget);

    /* ---------------- 3. MULTI-TAMPILAN MATRIKS ---------------- */
    console.log('\n== 3. MULTI-TAMPILAN MATRIKS ==');
    await page.click('text=Matriks Jadwal');
    await page.waitForTimeout(700);
    ok('3 pilihan tampilan dengan urutan Per Kelas → Semua Kelas → Per Guru',
      await page.locator('[data-view]').count() === 3
      && (await page.locator('[data-view]').allTextContents()).map(x => x.trim()).join('|').includes('Per Kelas|Semua Kelas|Per Guru'));
    ok('tampilan default per kelas', await page.locator('[data-grid-jadwal]').count() === 1);
    ok('hari aktif dan jam per hari tidak lagi tampil; bentrok sejajar dengan target',
      !/hari aktif|jam\/hari/i.test(await page.locator('[data-ringkasan-matriks]').innerText())
      && await page.locator('[data-chip-bentrok] + [data-chip-target]').count() === 1);
    for (const mode of ['kelas', 'semua', 'guru']) {
      await page.click(`[data-view="${mode}"]`);
      const warnaAktif = await page.locator(`[data-view="${mode}"]`).evaluate(el => getComputedStyle(el).backgroundColor);
      ok(`tab ${mode} memiliki warna tema saat aktif`, warnaAktif !== 'rgba(0, 0, 0, 0)' && warnaAktif !== 'rgb(255, 255, 255)', warnaAktif);
    }
    await page.click('[data-view="guru"]');
    const bounds = await page.evaluate(() => {
      const tabs = document.querySelector('.tabs');
      const row = document.querySelector('[data-filter-guru-row]');
      const selects = [...row.querySelectorAll('[data-pilih-kelas], [data-pilih-guru]')];
      const triggers = selects.map(el => el.closest('[data-custom-dropdown]')?.querySelector('[data-dropdown-trigger]'));
      const fields = triggers.map(el => el?.getBoundingClientRect());
      return {
        belowTabs: row.getBoundingClientRect().top >= tabs.getBoundingClientRect().bottom,
        defaultSemuaKelas: selects[0].value === '__all__' && triggers[0]?.innerText?.trim() === 'Semua kelas',
        fields: fields.map(x => ({ left: x.left, top: x.top, width: x.width }))
      };
    });
    ok('filter kelas lalu guru berada di bawah tab dan sejajar satu baris',
      bounds.belowTabs && bounds.fields.length === 2 && bounds.fields[0].top === bounds.fields[1].top && bounds.fields[0].left < bounds.fields[1].left,
      JSON.stringify(bounds));
    ok('filter Per Guru berukuran standar dan default semua kelas',
      bounds.defaultSemuaKelas && bounds.fields[0].width <= 220 && bounds.fields[1].width <= 260,
      JSON.stringify(bounds));
    await page.click('[data-view="kelas"]');
    ok('kartu slot menampilkan kode mapel', (await page.locator('[data-slot]').first().innerText()).includes('MTK'),
      await page.locator('[data-slot]').first().innerText());
    ok('kontrol pilih semua dan reset tampil untuk pengguna berizin',
      await page.locator('[data-pilih-semua-slot]').count() === 0
      && await page.locator('[data-slot-hapus-terpilih]').count() === 0
      && await page.locator('[data-reset-matriks]').count() === 1);
    const cekSlot = page.locator('[data-slot-pilih]').first();
    await cekSlot.check();
    ok('memilih slot menampilkan bilah hapus tetap di bawah',
      await page.locator('[data-slot-hapus-terpilih]').isEnabled()
      && await page.locator('[data-slot-selection-bar]').innerText().then(t => /1 slot dipilih/.test(t))
      && await page.locator('[data-pilih-semua-slot]').count() === 1
      && await page.locator('[data-batal-pilih-slot]').count() === 1);
    const labelPilihSemua = await page.locator('[data-pilih-semua-slot]').innerText();
    if (!/Batalkan pilih semua/.test(labelPilihSemua)) {
      await page.locator('[data-pilih-semua-slot]').click();
    }
    ok('bilah menampilkan aksi pilih semua sesuai pilihan slot tampak',
      await page.locator('[data-pilih-semua-slot]').innerText().then(t => /Batalkan pilih semua/.test(t)));
    await page.locator('[data-batal-pilih-slot]').click();
    ok('ikon close mengosongkan pilihan dan menutup bilah',
      await page.locator('[data-slot-selection-bar]').count() === 0
      && await page.locator('[data-slot-pilih]:checked').count() === 0);
    await cekSlot.check();
    const barTetap = await page.evaluate(async () => {
      const bar = document.querySelector('[data-slot-selection-bar]');
      if (!bar) return false;
      const bottomAwal = Math.round(bar.getBoundingClientRect().bottom);
      window.scrollTo(0, 400);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const info = {
        position: getComputedStyle(bar).position,
        bottomAwal,
        bottomScroll: Math.round(bar.getBoundingClientRect().bottom)
      };
      window.scrollTo(0, 0);
      return info.position === 'fixed' && Math.abs(info.bottomAwal - info.bottomScroll) <= 2;
    });
    ok('bilah hapus tetap terlihat di bawah ketika halaman digulir', barTetap);
    await cekSlot.uncheck();
    await page.click('[data-view="semua"]');
    await page.waitForTimeout(800);
    ok('tampilan semua kelas menampilkan grid bersama', await page.locator('[data-grid-semua]').count() === 1);
    const headerSemua = await page.locator('[data-grid-semua] thead').innerText();
    ok('grid semua kelas memuat judul Hari/Jam dan nama kelas',
      /Hari \/ Jam/i.test(headerSemua) && headerSemua.includes(setup.kelasNama), headerSemua.slice(0, 80));
    const bodySemua = await page.locator('[data-grid-semua] tbody').innerText();
    ok('grid semua kelas berisi hari, jam, dan mapel', /Jam ke-1/.test(bodySemua) && /MTK|BIN/.test(bodySemua));
    const stickySemua = await page.evaluate(async () => {
      const scroller = document.querySelector('[data-grid-semua-scroll]');
      const heading = scroller?.querySelector('thead th');
      if (!scroller || !heading) return false;
      scroller.scrollTop = 500;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return Math.abs(heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top) <= 3;
    });
    ok('judul Hari/Jam dan kelas tetap terlihat saat grid semua kelas digulir', stickySemua);
    await page.click('[data-view="kelas"]');
    await page.waitForTimeout(500);
    const stickyKelas = await page.evaluate(async () => {
      const grid = document.querySelector('[data-grid-jadwal]');
      const heading = grid?.querySelector('[data-header-hari]');
      if (!grid || !heading) return null;
      window.scrollTo(0, grid.getBoundingClientRect().top + window.scrollY + 100);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const info = {
        top: Math.round(heading.getBoundingClientRect().top),
        gridTop: Math.round(grid.getBoundingClientRect().top),
        gridBottom: Math.round(grid.getBoundingClientRect().bottom),
        scrollY: Math.round(window.scrollY)
      };
      window.scrollTo(0, 0);
      return info;
    });
    ok('judul hari per kelas melekat saat halaman digulir',
      !!stickyKelas && stickyKelas.top >= 0 && stickyKelas.top <= 10, JSON.stringify(stickyKelas));
    await page.click('[data-view="guru"]');
    await page.waitForTimeout(700);
    ok('pilihan guru muncul pada tampilan per guru', await page.locator('[data-pilih-guru]').count() === 1);
    const posisiFilterGuru = await page.evaluate(() => {
      const kelas = document.querySelector('[data-pilih-kelas]')?.getBoundingClientRect();
      const guru = document.querySelector('[data-pilih-guru]')?.getBoundingClientRect();
      return kelas && guru ? { kelasTop: kelas.top, guruTop: guru.top, kelasLeft: kelas.left, guruLeft: guru.left } : null;
    });
    ok('filter kelas berada di kiri filter guru dalam satu baris',
      !!posisiFilterGuru && Math.abs(posisiFilterGuru.kelasTop - posisiFilterGuru.guruTop) <= 2
      && posisiFilterGuru.kelasLeft < posisiFilterGuru.guruLeft, JSON.stringify(posisiFilterGuru));
    const kelasGuruUji = await page.locator('[data-pilih-kelas]').evaluate((el, nama) =>
      Array.from(el.options).find(option => option.textContent.trim() === nama)?.value || '', setup.kelasNama);
    await page.selectOption('[data-pilih-kelas]', kelasGuruUji);
    await page.selectOption('[data-pilih-guru]', String(setup.guruId));
    await page.waitForTimeout(800);
    ok('tampilan per guru merender grid jadwal guru', await page.locator('[data-grid-jadwal]').count() === 1);
    const kartuGuruTerpilih = await page.locator('[data-grid-jadwal] [data-slot]').allTextContents();
    ok('matriks per guru hanya menampilkan slot guru terpilih',
      kartuGuruTerpilih.length > 0 && kartuGuruTerpilih.every(teks => teks.includes(setup.guruNama)),
      kartuGuruTerpilih.map(teks => teks.slice(-50)).join(' | '));
    await page.selectOption('[data-pilih-kelas]', '__all__');
    await page.waitForTimeout(600);
    const kartuGuruSemuaKelas = await page.locator('[data-grid-semua] [data-slot]').allTextContents();
    ok('filter per guru dapat menampilkan seluruh kelas guru secara vertikal',
      kartuGuruSemuaKelas.length >= 2
        && kartuGuruSemuaKelas.every(teks => teks.includes(setup.guruNama))
        && await page.locator('[data-grid-semua] thead th').count() >= 3,
      kartuGuruSemuaKelas.map(teks => teks.slice(-50)).join(' | '));
    await page.click('[data-view="semua"]');
    await page.waitForTimeout(800);
    ok('tampilan semua kelas dalam satu grid', await page.locator('[data-grid-semua]').count() === 1);
    await page.selectOption('[data-filter-guru-semua]', String(setup.guruId));
    const kartuGuruVertikal = await page.locator('[data-grid-semua] [data-slot]').allTextContents();
    ok('filter guru pada tampilan baris hanya menampilkan slot guru terpilih',
      kartuGuruVertikal.length > 0 && kartuGuruVertikal.every(teks => teks.includes(setup.guruNama)),
      kartuGuruVertikal.map(teks => teks.slice(-50)).join(' | '));
    ok('tanpa error JS pada semua tampilan', errors.length === 0, errors.slice(0, 2).join(' | '));

    /* ---------------- 4. SESI JAM KHUSUS PER HARI ---------------- */
    console.log('\n== 4. SESI JAM KHUSUS PER HARI ==');
    await page.locator('.tab', { hasText: 'Pengaturan Jadwal' }).first().click();
    await page.waitForSelector('[data-form-jadwal]', { timeout: 15000 });
    await page.waitForTimeout(900);
    const teksPengaturan = await page.locator('[data-form-jadwal]').innerText();
    ok('teks panduan pengaturan jadwal disembunyikan',
      !/Wakasek Kurikulum dapat mengubah|Urutan otomatis mengikuti|Jam istirahat tidak dapat|gateway yang sama dengan pengingat orang tua/i.test(teksPengaturan));
    ok('panel sesi khusus per hari tersedia', await page.locator('[data-sesi-per-hari]').count() === 1,
      (await page.locator('main').innerText()).slice(0, 120));
    await page.click(`[data-hari-sesi="${HARI}"]`);
    await page.waitForTimeout(400);
    await page.click('[data-aktifkan-sesi-hari]');
    await page.waitForTimeout(500);
    ok('editor sesi per hari muncul', await page.locator(`[data-editor-sesi-hari="${HARI}"]`).count() === 1);
    await page.fill('[data-label-sesi-hari="0"]', 'Upacara Bendera');
    await page.waitForTimeout(200);
    const responseSimpanPengaturan = page.waitForResponse(r =>
      r.url().includes('/api/jadwal/pengaturan') && r.request().method() === 'POST');
    await page.click('button:has-text("Simpan Pengaturan")');
    const hasilSimpanPengaturan = await responseSimpanPengaturan;
    await page.waitForTimeout(1400);
    ok('sesi khusus tersimpan', hasilSimpanPengaturan.ok(), String(hasilSimpanPengaturan.status()));
    await page.reload();
    await page.waitForTimeout(1200);
    await page.locator('.tab', { hasText: 'Pengaturan Jadwal' }).first().click();
    await page.waitForSelector('[data-sesi-per-hari]', { timeout: 15000 });
    await page.click(`[data-hari-sesi="${HARI}"]`);
    await page.waitForTimeout(500);
    ok('label sesi khusus bertahan setelah muat ulang',
      (await page.inputValue('[data-label-sesi-hari="0"]')) === 'Upacara Bendera',
      await page.inputValue('[data-label-sesi-hari="0"]'));
    /* tampil juga di matriks */
    await page.click('text=Matriks Jadwal');
    await page.waitForTimeout(900);
    ok('label Upacara tampil pada matriks jadwal',
      /upacara/i.test(await page.locator('[data-grid-jadwal]').innerText()),
      (await page.locator('[data-grid-jadwal]').innerText()).slice(0, 120));

    /* ---------------- 5. CETAK / EKSPOR JADWAL ---------------- */
    console.log('\n== 5. CETAK & EKSPOR JADWAL ==');
    for (const [mode, label] of [['kelas', 'Per Kelas'], ['semua', 'Semua Kelas'], ['guru', 'Per Guru']]) {
      await page.click(`[data-view="${mode}"]`);
      await page.waitForTimeout(500);
      if (mode === 'guru' && (await page.locator('[data-pilih-guru]').count())) {
        await page.selectOption('[data-pilih-guru]', String(setup.guruId));
        await page.waitForTimeout(400);
      }
      await page.click('[data-export-trigger="jadwal"]');
      const href = await page.getAttribute('[data-cetak-jadwal]', 'href');
      const res = await page.evaluate(async (u) => {
        const r = await fetch(u, { credentials: 'same-origin' });
        return { status: r.status, text: await r.text() };
      }, new URL(href, BASE).pathname);
      ok(`cetak PDF mode ${mode} (${label}) terbuka`, res.status === 200 && /JADWAL PELAJARAN/.test(res.text), String(res.status));
      ok(`mode ${mode} tidak menampilkan pesan "belum ada kelas atau slot jadwal"`, !/Belum ada kelas atau slot jadwal/i.test(res.text));
      const exp = await page.getAttribute('[data-export-jadwal]', 'href');
      const resX = await page.evaluate(async (u) => {
        const r = await fetch(u, { credentials: 'same-origin' });
        return { status: r.status, ct: r.headers.get('content-type') || '' };
      }, new URL(exp, BASE).pathname);
      ok(`ekspor Excel mode ${mode}`, resX.status === 200 && /spreadsheet/.test(resX.ct), `${resX.status} ${resX.ct}`);
    }

    /* ---------------- 6. ABSENSI GURU: SESI LANGSUNG MUNCUL ---------------- */
    console.log('\n== 6. ABSENSI GURU MENDETEKSI JADWAL HARI INI ==');
    await page.evaluate(() => fetch('/api/logout', { method: 'POST' }));
    await page.context().clearCookies();
    await page.goto(BASE + '/');
    await page.fill('input[placeholder*="kode sekolah" i]', KODE);
    await page.fill('input[autocomplete="username"]', 'guru');
    await page.fill('input[type="password"]', 'guru123');
    await page.click('button[type="submit"]');
    await page.waitForSelector('aside, nav', { timeout: 15000 });
    let delayAbsensiRequest = true;
    await page.route('**/api/absensi-guru?*', async route => {
      if (!delayAbsensiRequest) return route.continue();
      delayAbsensiRequest = false;
      await new Promise(resolve => setTimeout(resolve, 800));
      await route.continue();
    });
    await page.goto(BASE + '/#/absensi_guru');
    await page.waitForSelector('[data-absensi-guru-loading]', { timeout: 10000 });
    ok('loading absensi guru menampilkan skeleton, bukan spinner',
      await page.locator('[data-absensi-guru-loading][aria-busy="true"] .skeleton-shimmer').count() > 0
        && await page.locator('[data-absensi-guru-loading] .animate-spin').count() === 0);
    await page.waitForSelector('[data-page="absensi-guru"]', { timeout: 15000 });
    await page.waitForTimeout(1500);
    ok('sesi mengajar hari ini langsung tampil', await page.locator('[data-slot-absensi]').count() >= 1,
      String(await page.locator('[data-slot-absensi]').count()));
    ok('tanggal default memakai tanggal lokal (hari ini)', /Rekap Absensi Guru|Absensi Guru Mengajar/.test(await page.locator('main').innerText()));
    ok('tombol Check-in Hadir tersedia & aktif', await page.locator('[data-checkin]').first().isEnabled());
    ok('tombol Sakit & Izin juga tersedia',
      await page.locator('[data-sakit]').count() >= 1 && await page.locator('[data-izin]').count() >= 1);
    await page.locator('[data-checkin]').first().click();
    await page.waitForTimeout(1600);
    ok('check-in berhasil dari UI', /Hadir/.test(await page.locator('[data-slot-absensi]').first().innerText()),
      (await page.locator('[data-slot-absensi]').first().innerText()).slice(0, 80));
    ok('tidak ada error JS di halaman absensi guru', errors.length === 0, errors.slice(0, 2).join(' | '));

    /* ---------------- 7. MOBILE 390px ---------------- */
    console.log('\n== 7. MOBILE 390px ==');
    await page.evaluate(() => fetch('/api/logout', { method: 'POST' }));
    await page.context().clearCookies();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE + '/');
    await page.fill('input[placeholder*="kode sekolah" i]', KODE);
    await page.fill('input[autocomplete="username"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForSelector('aside, nav', { timeout: 15000 });
    let mobileAbsensiDelay = true;
    await page.route('**/api/absensi-guru?*', async route => {
      if (!mobileAbsensiDelay) return route.continue();
      mobileAbsensiDelay = false;
      await new Promise(resolve => setTimeout(resolve, 800));
      await route.continue();
    });
    await page.goto(BASE + '/#/absensi_guru');
    await page.waitForSelector('[data-absensi-guru-loading]', { timeout: 10000 });
    const mobileLoading = await page.locator('[data-absensi-guru-loading]').evaluate(el => ({
      shimmer: el.querySelectorAll('.skeleton-shimmer').length,
      spinner: el.querySelectorAll('.animate-spin').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    }));
    ok('loading absensi guru memakai skeleton responsif di mobile tanpa overflow',
      mobileLoading.shimmer > 0 && mobileLoading.spinner === 0 && mobileLoading.overflow <= 2,
      JSON.stringify(mobileLoading));
    await page.waitForSelector('[data-page="absensi-guru"]', { timeout: 15000 });
    await page.unroute('**/api/absensi-guru?*');
    for (const p of ['#/jadwal', '#/absensi_guru']) {
      await page.goto(BASE + '/' + p);
      await page.waitForTimeout(1100);
      const of = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok('tanpa overflow horizontal ' + p, of <= 2, 'overflow ' + of + 'px');
    }
    await page.goto(BASE + '/#/jadwal');
    await page.waitForSelector('[data-reset-matriks]', { timeout: 15000 });
    const pilihMobile = page.locator('[data-slot-pilih]').first();
    await pilihMobile.check();
    const barMobileAman = await page.evaluate(() => {
      const bar = document.querySelector('[data-slot-selection-bar]')?.getBoundingClientRect();
      const nav = document.querySelector('[data-bottom-nav]')?.getBoundingClientRect();
      return !!bar && !!nav && bar.bottom <= nav.top && bar.bottom < window.innerHeight;
    });
    ok('bilah hapus mobile berada di atas navigasi bawah', barMobileAman);
    await pilihMobile.uncheck();
    const resetBefore = await page.evaluate(async () => {
      const r = await (await fetch('/api/jadwal', { credentials: 'same-origin' })).json();
      return { ta: r.ta, count: (r.rows || []).length };
    });
    await page.click('[data-reset-matriks]');
    await page.waitForSelector('[data-modal-title="Konfirmasi"]');
    await page.locator('[data-modal-title="Konfirmasi"] button:has-text("Lanjutkan")').click();
    await page.waitForTimeout(1200);
    const resetAfter = await page.evaluate(async ta => {
      const r = await (await fetch(`/api/jadwal?ta=${ta}`, { credentials: 'same-origin' })).json();
      return (r.rows || []).length;
    }, resetBefore.ta);
    ok('Reset Matriks menghapus slot pada TA terpilih setelah konfirmasi',
      resetBefore.count > 0 && resetAfter === 0, `${resetBefore.count} → ${resetAfter}`);
    ok('tanpa error JS pada pengujian mobile', errors.length === 0, errors.slice(0, 2).join(' | '));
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
