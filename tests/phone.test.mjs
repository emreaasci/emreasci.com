import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

const APPS = [
  'about', 'experience', 'contact',
  'intime-ik', 'adilpazar', 'yeni-nesil-ik', 'nika-ik',
  'intime-takip', 'zaferzone', 'nikachat', 'nikaconnect', 'nikaphone', 'waddle',
];
const PROJECTS = APPS.slice(3);

// <tag ... attr="value"> ile açılan bloğun tamamını (iç içe aynı etiketleri sayarak) döndürür
function block(attr, value) {
  const start = html.indexOf(`${attr}="${value}"`);
  if (start < 0) return '';
  const open = html.lastIndexOf('<', start);
  const tag = html.slice(open + 1).match(/^\w+/)[0];
  let depth = 0;
  const re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
  re.lastIndex = open;
  for (let m; (m = re.exec(html)); ) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index + m[0].length);
  }
  return '';
}

test('masa sahnesi: tepeden kare ve telefon arayüzü', () => {
  assert.match(html, /id="desk"/);
  assert.match(html, /class="story"/);
  assert.match(html, /<img[^>]+class="desk__plate"[^>]+src="assets\/desk\/pov\.webp"/);
  assert.match(html, /id="phone-ui"/);
});

test('ana ekranda tüm uygulama ikonları doğru sırada: projeler ızgarada, kişisel üçü dock\'ta', () => {
  const ids = (b) => [...b.matchAll(/data-app="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids(block('class', 'home__grid')), PROJECTS);
  assert.deepEqual(ids(block('class', 'home__dock')), APPS.slice(0, 3));
  const home = block('class', 'home');
  for (const id of APPS) assert.match(home, new RegExp(`<button[^>]+data-app="${id}"`), `${id} buton değil`);
});

const phoneCss = readFileSync(join(root, 'css/phone-ui.css'), 'utf8');
// CSS'teki bir seçicinin kural gövdesi (ilk eşleşme)
const rule = (sel) => {
  const at = phoneCss.indexOf(`${sel} {`);
  return at < 0 ? '' : phoneCss.slice(at, phoneCss.indexOf('}', at));
};

test('gerçek iPhone ana ekranı: Dynamic Island, buzlu dock, arama kutusu', () => {
  const ui = block('id', 'phone-ui');
  assert.match(ui, /<div class="phone-ui__island" aria-hidden="true"><\/div>/, 'Dynamic Island yok');
  assert.match(rule('.phone-ui__island'), /z-index/, 'ada kilit ekranının ve uygulamaların altında kalıyor');
  assert.match(rule('.home__dock'), /backdrop-filter/, 'dock buzlu cam değil');
  // Dock'ta etiket görünmez ama ekran okuyucu ve dil değişimi için yerinde kalır
  assert.match(rule('.home__dock .app-icon__label'), /clip/, 'dock etiketleri görünüyor ya da tamamen silinmiş');
  assert.match(block('class', 'home'), /class="home__search"[^>]*>[\s\S]*data-i18n="phone\.search">Ara</, 'arama kutusu yok');
  assert.match(readFileSync(join(root, 'js/i18n.js'), 'utf8'), /'phone\.search': 'Search'/);
});

test('iOS\'ta olmayan şeyler yok: ipucu yazısı, bulanık ana ekran, ana ekranda ev çubuğu', () => {
  assert.ok(!/home__hint|phone\.hint/.test(html + readFileSync(join(root, 'js/i18n.js'), 'utf8') + phoneCss), '"Bir uygulamaya dokun" kalmış');
  assert.ok(!/blur/.test(rule('.home::before')), 'ana ekran duvar kağıdı hâlâ bulanık');
  assert.match(phoneCss, /\.phone-ui\.is-unlocked:not\(\.has-app\) \.phone-ui__homebar \{[^}]*opacity:\s*0/, 'ana ekranda ev çubuğu görünüyor');
});

test('ekran camı: üstte tıklamayı engellemeyen hafif parlama', () => {
  const glass = rule('.phone-ui::after');
  assert.match(glass, /pointer-events:\s*none/);
  assert.match(glass, /linear-gradient/);
  assert.match(glass, /z-index/);
});

test('uygulama, dock\'taki ikonundan da büyüyerek açılır', () => {
  const js = readFileSync(join(root, 'js/phone-ui.js'), 'utf8');
  const origin = js.slice(js.indexOf('const originFor'), js.indexOf('function openApp'));
  // Dock kendi konumlandırma kabı; ikonun yeri telefona kadar tüm üst kaplar toplanarak bulunur
  assert.match(origin, /offsetParent/);
  assert.match(origin, /while \(/, 'yalnız bir üst kap sayılıyor; dock ikonları yanlış yerden açılır');
});

test('her ikonun bir uygulama ekranı var', () => {
  for (const id of APPS) assert.ok(block('data-app-screen', id), `${id} ekranı yok`);
});

test('proje uygulamaları doğrudan bilgi sayfası açar', () => {
  for (const slug of PROJECTS) {
    const app = block('data-app-screen', slug);
    assert.match(app, new RegExp(`data-i18n="projects\\.${slug}\\.desc"`), `${slug}: açıklama yok`);
    assert.match(app, /class="app__body"/, `${slug}: bilgi gövdesi yok`);
    assert.ok(!/data-tab=|data-screen=|data-shots/.test(app), `${slug}: eski arayüz/sekme kalmış`);
  }
});

test('mağazadaki uygulamalar gerçek ikonlarını kullanır', () => {
  const home = block('class', 'home__grid');
  for (const slug of ['intime-ik', 'adilpazar', 'yeni-nesil-ik', 'nika-ik', 'intime-takip', 'zaferzone', 'nikachat', 'waddle']) {
    const src = `assets/icons/${slug}.webp`;
    assert.ok(existsSync(join(root, src)), `${src} yok`);
    assert.match(block('data-app', slug), new RegExp(`src="${src}"`), `${slug}: ana ekran ikonu gerçek değil`);
    assert.match(block('data-app-screen', slug), new RegExp(`src="${src}"`), `${slug}: bilgi sayfası ikonu gerçek değil`);
  }
  assert.ok(home);
});

test('hakkımda: rakamlar ve avatar', () => {
  const about = block('data-app-screen', 'about');
  assert.deepEqual([...about.matchAll(/data-count="([^"]+)"/g)].map((m) => m[1]), ['20', '10', '2', '9']);
  assert.match(about, /src="assets\/desk\/avatar\.webp"/);
});

test('iletişim uygulaması linkleri', () => {
  const contact = block('data-app-screen', 'contact');
  for (const s of ['mailto:emreaasci@gmail.com', 'linkedin.com/in/emreaasci', 'github.com/emreaasci']) {
    assert.ok(contact.includes(s), `${s} eksik`);
  }
});

test('eski bölümler kaldırıldı', () => {
  for (const id of ['intro', 'experience', 'projects', 'skills', 'education', 'projects-phone']) {
    assert.ok(!html.includes(`id="${id}"`), `#${id} hâlâ var`);
  }
});

test('masa katmanı 13 uygulamayı içerir, üst bar ve başlık dışında kalır', () => {
  const desk = block('id', 'desk-layer');
  assert.equal([...desk.matchAll(/data-app-screen="/g)].length, APPS.length);
  assert.ok(!desk.includes('class="header"'), 'üst bar masanın içine düşmüş');
  assert.ok(!desk.includes('class="hero__copy"'), 'başlık masanın içine düşmüş');
  const hero = block('class', 'hero');
  assert.ok(hero.includes('id="desk-layer"') && hero.includes('class="header"'));
});

import vm from 'node:vm';
function loadLock() {
  const window = {};
  vm.runInNewContext(readFileSync(join(root, 'js/phone-ui.js'), 'utf8'), { window, Intl });
  return window.PhoneLock;
}

test('kilit ekranı telefonun içinde, ana ekranın üstünde', () => {
  const ui = block('id', 'phone-ui');
  const lock = block('id', 'lock-screen');
  assert.ok(lock, 'kilit ekranı yok');
  assert.ok(ui.includes('id="lock-screen"'));
  assert.match(lock, /class="lock__time"/);
  assert.match(lock, /class="lock__date"/);
  assert.match(lock, /data-i18n="lock\.hint"/);
  assert.match(lock, /<button[^>]+class="lock__unlock"/, 'klavye ile açmak için düğme yok');
});

test('formatLockDate: TR ve EN', () => {
  const { formatLockDate } = loadLock();
  const d = new Date(2026, 10, 1, 21, 5); // 1 Kasım 2026, Pazar
  // iOS kilit ekranındaki kısa biçim
  assert.equal(formatLockDate(d, 'tr'), '1 Kas Paz');
  assert.equal(formatLockDate(d, 'en'), 'Sun, Nov 1');
});

test('formatClock: iki haneli saat', () => {
  const { formatClock } = loadLock();
  assert.equal(formatClock(new Date(2026, 10, 1, 9, 5)), '09:05');
  assert.equal(formatClock(new Date(2026, 10, 1, 21, 40)), '21:40');
});

test('shouldUnlock: mesafe ya da hız eşiği', () => {
  const { shouldUnlock } = loadLock();
  const H = 870;
  assert.equal(shouldUnlock(-300, 0, H), true, 'ekranın üçte birinden fazla');
  assert.equal(shouldUnlock(-100, 0, H), false, 'kısa ve yavaş');
  assert.equal(shouldUnlock(-80, -0.9, H), true, 'kısa ama hızlı fırlatma');
  assert.equal(shouldUnlock(40, -2, H), false, 'aşağı çekmek açmaz');
});

test('duvar kağıdı: kilit ve ana ekran aynı görseli kullanır, kilitte bildirim yok', () => {
  const css = readFileSync(join(root, 'css/phone-ui.css'), 'utf8');
  assert.ok(existsSync(join(root, 'assets/desk/wallpaper.webp')));
  const uses = css.match(/url\("?\.\.\/assets\/desk\/wallpaper\.webp"?\)/g) || [];
  assert.ok(uses.length >= 1, 'duvar kağıdı CSS\'te kullanılmıyor');
  assert.ok(!block('id', 'lock-screen').includes('class="note"'), 'kilitte eski bildirimler kalmış');
});

test('telefon sahnesi bittikten sonra footer hemen gelmez: bekleme payı', () => {
  const css = readFileSync(join(root, 'css/phone-ui.css'), 'utf8');
  assert.match(css, /\.story \{[^}]*--hold:\s*\d+svh/, '.story için --hold yok');
  assert.match(css, /\.story \{[^}]*height:\s*calc\(380svh \+ var\(--hold\)\)/);
  assert.match(css, /\.story__end \{[^}]*height:\s*calc\(100svh \+ var\(--hold\)\)/, '#desk linki beklemenin başına gitmeli');
  assert.match(readFileSync(join(root, 'js/hero.js'), 'utf8'), /hold/, 'ilerleme hesabı beklemeyi düşmüyor');
});

test('Waddle: Hakkında sayfasında yeni sekmede açılan gizlilik politikası', () => {
  const app = block('data-app-screen', 'waddle');
  assert.match(app, /<a[^>]+href="apps\/waddle\/privacy\/"[^>]+target="_blank"/, 'gizlilik linki yeni sekmede açılmıyor');
  assert.match(app, /data-i18n="phone\.privacy"/);
  const page = readFileSync(join(root, 'apps/waddle/privacy/index.html'), 'utf8');
  for (const s of ['lang="en"', 'emreaasci@gmail.com', 'WeatherKit', 'GeoNames', 'Expo', '90']) {
    assert.ok(page.includes(s), `gizlilik metninde ${s} yok`);
  }
  assert.match(page, /id="tr"/, 'Türkçe bölüm yok');
  assert.match(page, /href="\/"/, 'siteye dönüş linki yok');
});

test('Waddle gizlilik: anonim kullanım verisi iki dilde anlatılır, "analiz yok" çelişkisi kalmaz', () => {
  const page = readFileSync(join(root, 'apps/waddle/privacy/index.html'), 'utf8');
  const en = page.slice(page.indexOf('id="en"'), page.indexOf('id="tr"'));
  const tr = page.slice(page.indexOf('id="tr"'));
  assert.match(en, /<h3>2\.6 Anonymous usage data/);
  assert.match(tr, /<h3>2\.6 Anonim kullanım verisi/);
  assert.match(en, /<h3>2\.7 Crash reports/);
  assert.match(tr, /<h3>2\.7 Çökme raporları/);
  for (const s of ['deleted after 400 days at most', '“Anonymous usage data”', 'IP addresses are not stored']) assert.ok(en.includes(s), `EN: ${s} yok`);
  for (const s of ['en geç 400 gün sonra silinir', '“Anonim kullanım verisi”', 'IP adresi saklanmaz']) assert.ok(tr.includes(s), `TR: ${s} yok`);
  // saklama süreleri tablosu ve haklar bölümü de güncel olmalı
  assert.match(en, /<td>Anonymous usage data<\/td><td>Server<\/td><td>[^<]*400 days/);
  assert.match(tr, /<td>Anonim kullanım verisi<\/td><td>Sunucu<\/td><td>[^<]*400 gün/);
  // eski "hiç analiz yok" iddiaları artık doğru değil
  for (const s of ['no analytics tools', 'No analytics, statistics', 'analiz aracı ya da izleme', 'Analiz, istatistik']) assert.ok(!page.includes(s), `çelişen ifade kalmış: ${s}`);
  assert.ok(!page.includes('1 November 2026') && !page.includes('1 Kasım 2026'), 'yürürlük tarihi güncellenmemiş');
});

test('Waddle gizlilik: efekt akıcılığı (FPS) özeti 2.6 içinde iki dilde anlatılır', () => {
  const page = readFileSync(join(root, 'apps/waddle/privacy/index.html'), 'utf8');
  const sec = (id, from, to) => { const s = page.slice(page.indexOf(`id="${id}"`)); return s.slice(s.indexOf(from), s.indexOf(to)); };
  const en = sec('en', '<h3>2.6', '<h3>2.7');
  const tr = sec('tr', '<h3>2.6', '<h3>2.7');
  for (const s of ['frames per second', 'daily summary', 'anonymous install identifier', 'deleted after 400 days']) assert.ok(en.includes(s), `EN 2.6: ${s} yok`);
  for (const s of ['saniyedeki kare sayısı', 'günlük özet', 'anonim kurulum kimliğiyle', 'Ayarlar’daki anahtar kapatıldığında hemen silinir']) assert.ok(tr.includes(s), `TR 2.6: ${s} yok`);
  assert.ok(page.includes('5 December 2026') && page.includes('5 Aralık 2026'), 'yürürlük tarihi güncellenmemiş');
});

test('Waddle: Hakkında sayfasında gizliliğin altında yeni sekmede açılan destek linki', () => {
  const app = block('data-app-screen', 'waddle');
  assert.match(app, /<a[^>]+href="apps\/waddle\/support\/"[^>]+target="_blank"/, 'destek linki yok ya da yeni sekmede açılmıyor');
  assert.ok(app.indexOf('apps/waddle/support/') > app.indexOf('apps/waddle/privacy/'), 'destek gizliliğin altında değil');
  assert.match(app, /data-i18n="phone\.support"/);
  assert.match(readFileSync(join(root, 'js/i18n.js'), 'utf8'), /'phone\.support': 'Support'/);
});

test('Waddle: yayında, App Store linki gizlilik ve destekten önce ayrı grupta', () => {
  const app = block('data-app-screen', 'waddle');
  const store = 'https://apps.apple.com/tr/app/waddle-hava-durumu/id6825917665?l=tr';
  assert.match(app, new RegExp(`<a[^>]+href="${store.replace(/[.?/]/g, '\\$&')}"[^>]+target="_blank" rel="noopener">App Store<`), 'App Store linki yok');
  const i = app.indexOf(store);
  assert.ok(i < app.indexOf('apps/waddle/privacy/'), 'App Store gizlilikten sonra');
  assert.ok(app.lastIndexOf('<ul class="ios-group">', i) !== app.lastIndexOf('<ul class="ios-group">', app.indexOf('apps/waddle/privacy/')), 'mağaza linki gizlilikle aynı grupta');
});

test('Waddle: App Store destek sayfası, önce Türkçe sonra İngilizce', () => {
  const page = readFileSync(join(root, 'apps/waddle/support/index.html'), 'utf8');
  const tr = page.indexOf('id="tr"'), en = page.indexOf('id="en"');
  assert.ok(tr > 0 && en > tr, 'Türkçe bölüm İngilizceden önce değil');
  assert.match(page, /href="#tr"/, 'Türkçe bölüme atlama linki yok');
  assert.match(page, /href="#en"/, 'İngilizce bölüme atlama linki yok');
  assert.match(page, /href="\/"/, 'siteye dönüş linki yok');
  assert.ok(!page.includes('[E-POSTA]'), 'e-posta yer tutucusu kalmış');
  assert.equal((page.match(/href="mailto:emreaasci@gmail\.com"/g) || []).length, 2, 'her bölümde e-posta linki yok');
  assert.equal((page.match(/href="https:\/\/emreasci\.com\/apps\/waddle\/privacy\/"/g) || []).length, 2, 'gizlilik linki eksik');
  assert.equal((page.match(/<h3>/g) || []).length, 14, 'her dilde 7 soru olmalı');
  for (const s of ['Waddle Destek', 'Sık sorulan sorular', 'Waddle Support', 'Frequently asked questions', 'WeatherKit', 'Havaya uy', 'Match the weather']) {
    assert.ok(page.includes(s), `destek metninde ${s} yok`);
  }
});


test('ekran fotoğraftaki telefona oturur: kasa ile ekran arasında ince siyah çerçeve kalır', () => {
  // İçerik neredeyse metal kasaya kadar uzanıyordu; gerçek iPhone'da ~8px siyah çerçeve görünür
  const inset = +rule('.phone-ui').match(/clip-path:\s*inset\((\d+)px/)[1];
  assert.ok(inset >= 7, `çerçeve ${inset}px`);
});

test('durum çubuğu ve ada birlikte aşağıda, aynı hizada', () => {
  const px = (r, prop) => +r.match(new RegExp(`\\b${prop}:\\s*(\\d+)px`))[1];
  const island = rule('.phone-ui__island'), status = rule('.phone-ui__status');
  assert.ok(px(island, 'top') > 11, 'ada yukarıda kalmış');
  // Adanın ortası durum çubuğu satırının ortasıyla aynı
  assert.equal(px(island, 'top') + px(island, 'height') / 2, px(status, 'top') + px(status, 'height') / 2);
});

test('duvar kağıdı: kilitte gerçek iPhone gibi neredeyse olduğu gibi, ana ekranda biraz karartılmış', () => {
  // Fotoğraf zaten koyu ve sisli; gerçek kilit ekranında üstüne karartma yok
  const a = +rule('.lock').match(/rgba\(\d+, \d+, \d+, ([\d.]+)\)/)[1];
  assert.ok(a <= 0.2, `kilit karartması ${a}`);
  const b = +rule('.home::before').match(/brightness\(([\d.]+)\)/)[1];
  assert.ok(b >= 0.7 && b <= 0.85, `ana ekran parlaklığı ${b}`);
  // Saat iOS gibi duvar kağıdının renginden: sisin açık camgöbeği, eski çizimin moru değil
  assert.ok(!/138, 160, 255/.test(rule('.lock__time')), 'saat hâlâ eski duvar kağıdının renginde');
});

test('kilit saati gerçek iPhone gibi: uzun ve dar yazı tipi, uzatılmış değil', () => {
  // Gerçek kilit ekranında "23:13" ekran genişliğinin ~%80'i, rakamlar ekran yüksekliğinin ~%22'si
  assert.match(html, /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Roboto\+Flex:[^"]*wdth[^"]*&text=0123456789:/, 'yalnız rakamları içeren dar yazı tipi yüklenmiyor');
  const time = rule('.lock__time');
  assert.match(time, /font-family:\s*"Roboto Flex"/);
  assert.match(time, /font-stretch:\s*25%/);
  assert.ok(!/scaleY/.test(time), 'saat hâlâ dikey uzatılıyor; yatay çizgiler kalınlaşıyordu');
});

test('kilit ekranında "yukarı kaydır" yazısı görünmez, klavyeyle odaklanınca çıkar', () => {
  assert.match(rule('.lock__unlock'), /clip/, 'ipucu yazısı hâlâ görünüyor');
  assert.match(phoneCss, /\.lock__unlock:focus-visible \{/, 'klavyeyle odaklanınca görünmüyor');
  assert.match(rule('.lock__btn'), /width:\s*54px/, 'el feneri ve kamera düğmeleri gerçek boyutta değil');
});

test('durum çubuğu gerçek iPhone kadar kalın: saat ve simgeler', () => {
  assert.match(rule('.phone-ui__status'), /font-weight:\s*700/, 'saat ince kalıyor');
  const status = block('class', 'phone-ui__status');
  // Wi-Fi yayları ve sinyal çubukları gerçekteki gibi kalın
  assert.match(status, /class="sb-wifi"[\s\S]*stroke-width="2\.6"/, 'Wi-Fi yayları ince');
  assert.match(status, /class="sb-signal" viewBox="0 0 19 12"/, 'sinyal çubukları ince');
});
