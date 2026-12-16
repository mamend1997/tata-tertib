'use strict';
/* =====================================================================
   RONDE 5 (tata-tertib) — tenant baru TANPA akun bawaan, menu akordeon,
   sidebar lipat dan notifikasi.
   Jalankan: node dev-tests/round5.js
   ===================================================================== */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'stt-r5-'));
const DB = path.join(TMP, 'main.sqlite');
const SAAS = path.join(TMP, 'saas.sqlite');
const PORT = 6100 + Math.floor(Math.random() * 700);
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0;
const fails = [];
const ok = (n, c, x) => {
  if (c) { pass++; console.log('  ✓ ' + n); }
  else { fail++; fails.push(n + (x !== undefined ? ' — ' + x : '')); console.log('  ✗ ' + n + (x !== undefined ? ' — ' + x : '')); }
};
function client() {
  let cookie = '';
  const req = async (p, opts = {}) => {
    const r = await fetch(BASE + p, {
      method: opts.method || 'GET',
      headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      redirect: 'manual'
    });
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : (r.headers.get('set-cookie') ? [r.headers.get('set-cookie')] : []);
    if (sc.length) {
      const map = new Map();
      for (const part of (cookie ? cookie.split('; ') : []).concat(sc.map(c => c.split(';')[0]))) {
        const i = part.indexOf('=');
        if (i > 0) map.set(part.slice(0, i), part.slice(i + 1));
      }
      cookie = [...map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const ct = r.headers.get('content-type') || '';
    let body = null;
    if (ct.includes('json')) body = await r.json().catch(() => null);
    else body = await r.text();
    return { status: r.status, body };
  };
  return { req, cookieOf: () => cookie };
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: DB, SAAS_DB_PATH: SAAS, APP_TIMEZONE: 'Asia/Jakarta', DEMO_SEED: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const log = [];
  srv.stdout.on('data', d => log.push(String(d)));
  srv.stderr.on('data', d => log.push('[err] ' + String(d)));
  try {
    for (let i = 0; i < 90; i++) {
      try { if ((await fetch(BASE + '/api/public/config')).ok) break; } catch (e) { }
      await new Promise(r => setTimeout(r, 250));
    }
    const su = client(), t2 = client();
    let r = await su.req('/api/super/login', { method: 'POST', body: { username: 'superadmin', password: 'superadmin123' } });
    ok('login Super Admin', r.status === 200, r.status + ' ' + JSON.stringify(r.body).slice(0, 120));

    /* ============ 1. TENANT BARU TANPA AKUN BAWAAN ============ */
    r = await su.req('/api/super/sekolah/simpan', {
      method: 'POST', body: {
        nama: 'SMP Negeri 5 Bersih', jenjang: 'SMP', alamat: 'Jl. Baru 5', kepala: 'Drs. Bersih',
        telp: '081200000009', email_admin: 'smp5@contoh.sch.id',
        admin_username: 'admin', admin_password: 'SandiBersih1', paket: 'basic', trial_hari: 7
      }
    });
    ok('buat sekolah baru', r.status === 200 && r.body.ok, JSON.stringify(r.body).slice(0, 200));
    const kode = r.body.tenant.kode;
    r = await t2.req('/api/login', { method: 'POST', body: { username: 'admin', password: 'SandiBersih1', kode } });
    ok('admin sekolah baru bisa masuk', r.status === 200 && r.body.scope === 'tenant', JSON.stringify(r.body).slice(0, 140));

    /* daftar akun dibaca dari panel Super Admin (paket uji coba belum membuka modul Pengguna) */
    r = await su.req('/api/super/sekolah/' + (await su.req('/api/super/sekolah')).body.rows.find(t => t.kode === kode).id);
    const admins = (r.body && r.body.admins) || [];
    ok('sekolah baru hanya punya SATU akun (admin dari form)', admins.length === 1, 'jumlah=' + admins.length + ' → ' + admins.map(a => a.username).join(','));
    ok('akun admin tercatat pada ringkasan sekolah (total pengguna = 1)',
      r.body.jumlah && r.body.jumlah.pengguna === 1, JSON.stringify(r.body.jumlah));
    ok('username akun admin sesuai formulir', admins[0] && admins[0].username === 'admin', admins[0] && admins[0].username);
    ok('akun admin aktif', admins[0] && Number(admins[0].aktif) === 1, admins[0] && admins[0].aktif);

    /* akun contoh bawaan (kepsek/guru/bk/…) TIDAK boleh bisa login lagi */
    const contoh = [['kepsek', 'kepsek123'], ['guru', 'guru123'], ['bk', 'bk123'], ['kesiswaan', 'kesiswaan123']];
    let bisaMasuk = [];
    for (const [u, p] of contoh) {
      const c2 = client();
      const rr = await c2.req('/api/login', { method: 'POST', body: { username: u, password: p, kode } });
      if (rr.status === 200) bisaMasuk.push(u);
    }
    ok('akun contoh bawaan tidak ada / tidak bisa login', bisaMasuk.length === 0, bisaMasuk.join(','));

    /* ============ 2. UI: AKORDEON, SIDEBAR LIPAT, NOTIFIKASI ============ */
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const ck = t2.cookieOf().split('; ').map(x => x.split('='));
    await ctx.addCookies(ck.map(([name, ...v]) => ({ name, value: v.join('='), domain: '127.0.0.1', path: '/' })));
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/');
    await page.waitForSelector('aside nav', { timeout: 15000 });

    const bell = page.locator('[data-notification-toggle]');
    ok('tombol notifikasi menggantikan tombol refresh', await bell.count() === 1);
    await bell.click();
    ok('notifikasi kosong menampilkan teks yang sesuai',
      (await page.locator('[data-notification-empty]').innerText()) === 'Belum ada notifikasi');
    await bell.click();
    const profileButton = page.locator('header').first().locator('button:has-text("Administrator")');
    await profileButton.click();
    ok('opsi Informasi aplikasi di menu profil dihilangkan',
      (await page.locator('header').first().innerText()).includes('Profil Akun') &&
      !(await page.locator('header').first().innerText()).includes('Informasi aplikasi'));
    await profileButton.click();

    r = await su.req('/api/super/pengumuman', {
      method: 'POST', body: { judul: 'Notifikasi Uji', isi: 'Pemberitahuan terbaru.', tipe: 'info', aktif: 1 }
    });
    ok('pengumuman uji tersimpan', r.status === 200, JSON.stringify(r.body).slice(0, 100));
    await page.reload();
    await page.waitForSelector('aside nav', { timeout: 15000 });
    await page.locator('[data-notification-toggle]').click();
    ok('dropdown menampilkan pengumuman terbaru',
      (await page.locator('[data-notification-item]').count()) === 1 &&
      (await page.locator('[data-notification-item]').innerText()).includes('Notifikasi Uji'));
    r = await su.req('/api/super/pengumuman', {
      method: 'POST', body: { judul: 'Notifikasi Baru Saat Terbuka', isi: 'Muncul tanpa muat ulang.', tipe: 'info', aktif: 1 }
    });
    ok('pengumuman baru tersimpan saat panel sekolah terbuka', r.status === 200);
    await page.waitForFunction(
      () => [...document.querySelectorAll('[data-notification-item]')]
        .some(item => item.innerText.includes('Notifikasi Baru Saat Terbuka')),
      null, { timeout: 20000 }
    );
    ok('notifikasi baru muncul otomatis tanpa muat ulang',
      (await page.locator('[data-notification-item]').count()) === 2);

    const groupBtns = page.locator('aside nav button[aria-expanded]');
    ok('setiap grup menu memakai tombol akordeon (aria-expanded)', (await groupBtns.count()) >= 4, 'n=' + await groupBtns.count());
    const groupStyle = await groupBtns.first().evaluate(el => ({
      fontSize: getComputedStyle(el).fontSize,
      letterSpacing: getComputedStyle(el).letterSpacing,
      groupGap: getComputedStyle(el.parentElement.nextElementSibling).marginTop
    }));
    ok('judul grup sidebar berukuran 13px dengan jarak huruf normal',
      groupStyle.fontSize === '13px' && groupStyle.letterSpacing === 'normal'
        && groupStyle.groupGap === '2px', JSON.stringify(groupStyle));

    // bawaan: seluruh grup terbuka agar semua menu langsung terlihat
    const nGroup = await groupBtns.count();
    let semuaTerbuka = true;
    for (let i = 0; i < nGroup; i++) if ((await groupBtns.nth(i).getAttribute('aria-expanded')) !== 'true') semuaTerbuka = false;
    ok('bawaan: semua grup menu terbuka (semua menu langsung terlihat)', semuaTerbuka);
    const bukaCount = async () => {
      let n = 0;
      for (let i = 0; i < await groupBtns.count(); i++) if ((await groupBtns.nth(i).getAttribute('aria-expanded')) === 'true') n++;
      return n;
    };
    // AKORDEON EKSKLUSIF: buka grup 2 → hanya grup itu yang terbuka
    await groupBtns.nth(1).click();
    await page.waitForTimeout(180);
    ok('klik judul grup membuka grup tersebut', (await groupBtns.nth(1).getAttribute('aria-expanded')) === 'true');
    ok('AKORDEON EKSKLUSIF: hanya SATU grup terbuka setelah diklik', (await bukaCount()) === 1, 'terbuka=' + await bukaCount());
    ok('grup yang sebelumnya terbuka ikut tertutup', (await groupBtns.nth(0).getAttribute('aria-expanded')) === 'false');
    // buka grup lain lagi → tetap hanya satu
    await groupBtns.nth(2).click();
    await page.waitForTimeout(180);
    ok('berpindah grup tetap menyisakan satu grup terbuka', (await bukaCount()) === 1
      && (await groupBtns.nth(2).getAttribute('aria-expanded')) === 'true'
      && (await groupBtns.nth(1).getAttribute('aria-expanded')) === 'false');
    // klik grup yang sama sekali lagi → semua terlipat
    await groupBtns.nth(2).click();
    await page.waitForTimeout(180);
    ok('klik grup yang sedang terbuka melipat semuanya', (await bukaCount()) === 0, 'terbuka=' + await bukaCount());

    // lipat sidebar → klik tombol lipat
    const lipat = page.locator('aside button[title*="Lipat menu samping"], aside button[title*="Tampilkan menu samping"]').first();
    ok('tombol lipat/tampilkan menu tersedia di desktop', await lipat.count() > 0);
    await lipat.click();
    await page.waitForTimeout(300);
    const widthCollapsed = await page.evaluate(() => document.querySelector('aside').getBoundingClientRect().width);
    ok('sidebar terlipat menjadi ikon saja (±78px)', widthCollapsed < 120, 'lebar=' + Math.round(widthCollapsed));
    const sidebarMotion = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('aside'));
      return { properties: style.transitionProperty, duration: parseFloat(style.transitionDuration) };
    });
    ok('sidebar memakai transisi lebar yang smooth',
      sidebarMotion.properties.includes('width') && sidebarMotion.duration >= 0.3, JSON.stringify(sidebarMotion));

    const collapsedLayout = await page.evaluate(() => {
      const aside = document.querySelector('aside');
      const asideRect = aside.getBoundingClientRect();
      const toggle = document.querySelector('[data-nav-collapse]')?.getBoundingClientRect();
      const firstItem = aside.querySelector('nav .nav-item')?.getBoundingClientRect();
      const groupHeaders = [...aside.querySelectorAll('nav > div > button')];
      const navItems = [...aside.querySelectorAll('nav .nav-item')];
      return toggle ? {
        brandingRemoved: !aside.querySelector('[data-sidebar-logo]')
          && !aside.innerText.includes('NPSN')
          && !aside.innerText.includes('SMP Negeri 5 Bersih'),
        centered: Math.abs((toggle.left + toggle.width / 2) - (asideRect.left + asideRect.width / 2)) < 2,
        compactGap: !!firstItem && firstItem.top - toggle.bottom < 20,
        noEmptyGroupRows: groupHeaders.length > 0 && groupHeaders.every(button => getComputedStyle(button).display === 'none')
          && navItems.length > 0
      } : null;
    });
    ok('logo, nama sekolah, dan NPSN tidak tampil di sidebar',
      !!collapsedLayout && collapsedLayout.brandingRemoved, JSON.stringify(collapsedLayout));
    ok('tombol lipat tetap terlihat dan berada di tengah sidebar terlipat',
      !!collapsedLayout && collapsedLayout.centered, JSON.stringify(collapsedLayout));
    ok('ikon menu pertama berjarak dekat dengan tombol minimize',
      !!collapsedLayout && collapsedLayout.compactGap, JSON.stringify(collapsedLayout));
    ok('judul grup tanpa ikon hilang dan menu mengisi sidebar terlipat',
      !!collapsedLayout && collapsedLayout.noEmptyGroupRows, JSON.stringify(collapsedLayout));
    ok('kontrol buka otomatis saat hover di sidebar dihilangkan',
      (await page.locator('aside input[type=checkbox]').count()) === 0 &&
      !(await page.locator('aside').innerText()).includes('Buka otomatis saat kursor mendekat'));
    await page.hover('aside');
    await page.waitForTimeout(450);
    const widthHover = await page.evaluate(() => document.querySelector('aside').getBoundingClientRect().width);
    ok('sidebar tetap terlipat saat kursor mendekat', widthHover < 120, 'lebar=' + Math.round(widthHover));

    // tampilkan lagi sidebar
    await page.locator('[data-nav-collapse]').click();
    await page.waitForTimeout(300);
    const widthBack = await page.evaluate(() => document.querySelector('aside').getBoundingClientRect().width);
    ok('sidebar dapat ditampilkan kembali', widthBack > 180, 'lebar=' + Math.round(widthBack));
    const expandedToggle = await page.evaluate(() => {
      const aside = document.querySelector('aside');
      const side = aside.getBoundingClientRect();
      const toggle = document.querySelector('[data-nav-collapse]').getBoundingClientRect();
      const firstGroup = aside.querySelector('nav > div > button')?.getBoundingClientRect();
      return {
        rightAligned: Math.abs(toggle.right - (side.right - 12)) < 3,
        separatedFromMenu: !!firstGroup && firstGroup.top - toggle.bottom >= 20
      };
    });
    ok('tombol minimize berada di kanan atas sidebar dengan jarak dari menu',
      expandedToggle.rightAligned && expandedToggle.separatedFromMenu, JSON.stringify(expandedToggle));

    // mobile: sidebar drawer tetap berfungsi
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok('tanpa overflow horizontal di mobile 390px', overflow <= 0, 'overflow=' + overflow);
    ok('tidak ada error JavaScript', errs.length === 0, errs.join(' | '));
    await browser.close();
  } catch (e) {
    console.error('FATAL', e);
    console.log(log.join('').slice(-2500));
    fail++;
  }
  console.log(`\n=== HASIL RONDE 5 tata-tertib: ${pass} lulus, ${fail} gagal ===`);
  if (fail) console.log('Gagal:\n- ' + fails.join('\n- '));
  srv.kill();
  process.exit(fail ? 1 : 0);
})();
