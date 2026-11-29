// ============================================================
//  Robot beyni — Aşama 2: sesli sohbet
//  Mikrofon (tarayıcının konuşma tanıması) → Claude → seslendirme
//  Gözler index.html'de; buradan window.robot ile yönetilir.
// ============================================================

import * as kediSes from './kedi-ses.js';

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk';
const MAX_MESAJ = 40;          // bu kadar mesajdan sonra sohbet sıfırdan başlar
const DUYGULAR = ['normal', 'mutlu', 'uzgun', 'saskin', 'uykulu', 'sikilmis', 'kizgin'];
const TR_DUYGU = { 'üzgün': 'uzgun', 'şaşkın': 'saskin', 'sıkılmış': 'sikilmis', 'kızgın': 'kizgin' };

const $ = id => document.getElementById(id);
const caption = $('caption');
const micBtn = $('mic');

// ---------- Ayarlar (yalnızca bu tarayıcıda saklanır) ----------
const ayar = {
  get key() { return localStorage.getItem('robot.key') || ''; },
  get model() { return localStorage.getItem('robot.model') || 'claude-opus-5-5'; },
  get ad() { return localStorage.getItem('robot.ad') || 'Boncuk'; },
  get adlar() { return localStorage.getItem('robot.adlar') || ''; },
  get ses() { return localStorage.getItem('robot.ses') || ''; },
  get perde() { return parseFloat(localStorage.getItem('robot.perde') || '1'); },
  get hiz() { return parseFloat(localStorage.getItem('robot.hiz') || '1'); },
};

function ayarAc() {
  $('ayarKey').value = ayar.key;
  $('ayarModel').value = ayar.model;
  $('ayarAd').value = ayar.ad;
  $('ayarPerde').value = ayar.perde;
  $('ayarHiz').value = ayar.hiz;
  $('ayarUyan').checked = uyanmaAcik;
  $('ayarTakip').checked = takipAcik;
  $('ayarSesler').checked = kediSesleriAcik;
  $('ayarKamera').checked = localStorage.getItem('robot.kamera') === '1';
  $('ayarAdlar').value = ayar.adlar;
  sesListesiDoldur();
  degerleriGoster();
  $('ayar').classList.add('show');
}

function degerleriGoster() {
  $('perdeDeger').textContent = Number($('ayarPerde').value).toFixed(2);
  $('hizDeger').textContent = Number($('ayarHiz').value).toFixed(2);
}
$('ayarPerde').addEventListener('input', degerleriGoster);
$('ayarHiz').addEventListener('input', degerleriGoster);

// Doğal (nöral) sesler çok daha iyi: Edge'de "Online (Natural)", Android'de Google sesleri
function sesPuani(v) {
  if (/natural|neural/i.test(v.name)) return 3;
  if (/online|google/i.test(v.name)) return 2;
  return 1;
}
function turkceSesler() {
  return speechSynthesis.getVoices()
    .filter(v => v.lang.toLowerCase().startsWith('tr'))
    .sort((a, b) => sesPuani(b) - sesPuani(a));
}
function sesListesiDoldur() {
  const sel = $('ayarSes');
  const sesler = turkceSesler();
  sel.innerHTML = '';
  for (const v of sesler) {
    const o = document.createElement('option');
    o.value = v.name;
    o.textContent = v.name + (sesPuani(v) === 3 ? '  ★ doğal' : '');
    sel.appendChild(o);
  }
  sel.value = ses ? ses.name : (sesler[0]?.name || '');
  $('sesIpucu').textContent = sesler.some(v => sesPuani(v) === 3)
    ? '★ işaretli sesler en doğal olanlar.'
    : 'Bu tarayıcıda doğal Türkçe ses yok. Microsoft Edge ile açarsan "Emel" ve "Ahmet" doğal sesleri ücretsiz gelir.';
}

$('sesDene').addEventListener('click', () => {
  sustur();
  const v = turkceSesler().find(x => x.name === $('ayarSes').value);
  const u = new SpeechSynthesisUtterance(`Merhaba, ben ${$('ayarAd').value.trim() || 'Boncuk'}. Sesim nasıl?`);
  u.lang = 'tr-TR';
  if (v) u.voice = v;
  u.pitch = Number($('ayarPerde').value);
  u.rate = Number($('ayarHiz').value);
  speechSynthesis.speak(u);
});
function ayarKapat() { $('ayar').classList.remove('show'); }

$('ayar').querySelector('form').addEventListener('submit', e => {
  e.preventDefault();
  localStorage.setItem('robot.key', $('ayarKey').value.trim());
  localStorage.setItem('robot.model', $('ayarModel').value);
  localStorage.setItem('robot.ad', $('ayarAd').value.trim() || 'Boncuk');
  localStorage.setItem('robot.ses', $('ayarSes').value);
  localStorage.setItem('robot.perde', $('ayarPerde').value);
  localStorage.setItem('robot.hiz', $('ayarHiz').value);
  sesSec();
  localStorage.setItem('robot.adlar', $('ayarAdlar').value.trim());
  uyanmaAcik = $('ayarUyan').checked;
  takipAcik = $('ayarTakip').checked;
  kediSesleriAcik = $('ayarSesler').checked;
  localStorage.setItem('robot.sesler', kediSesleriAcik ? '1' : '0');
  if (!kediSesleriAcik) kediSes.dur();
  localStorage.setItem('robot.takip', takipAcik ? '1' : '0');
  localStorage.setItem('robot.uyan', uyanmaAcik ? '1' : '0');
  if (!uyanmaAcik && mod === 'bekle') durdur();
  kameraAyari($('ayarKamera').checked);
  client = null;            // yeni anahtarla yeniden kurulsun
  gecmis = [];              // model değişmiş olabilir, sohbet sıfırlanır
  ayarKapat();
  yaz(uyanmaAcik ? `Kaydettim! Bana "${ayar.ad}" diye seslenebilirsin.` : 'Kaydettim!', 'robot', 3500);
  bekle();
});
$('ayarIptal').addEventListener('click', ayarKapat);
for (const el of [$('ayar'), $('gear'), micBtn]) {
  el.addEventListener('pointerdown', e => e.stopPropagation());   // gözlere "dokunma" sayılmasın
}
$('gear').addEventListener('click', ayarAc);

// ---------- Alt yazı ----------
let captionTimer = 0;
function yaz(text, kim = 'robot', sureMs = 0) {
  clearTimeout(captionTimer);
  caption.textContent = text;
  caption.classList.toggle('user', kim === 'user');
  caption.classList.add('show');
  if (sureMs) captionTimer = setTimeout(() => caption.classList.remove('show'), sureMs);
}

// ---------- Claude istemcisi ----------
let Anthropic = null;
let client = null;

async function istemci() {
  if (!ayar.key) throw new Error('ANAHTAR_YOK');
  if (!Anthropic) Anthropic = (await import(SDK_URL)).default;
  // Anahtar yalnızca bu cihazda duruyor; tarayıcıdan doğrudan erişime izin veriyoruz.
  if (!client) client = new Anthropic({ apiKey: ayar.key, dangerouslyAllowBrowser: true });
  return client;
}

// ---------- Kalıcı hafıza ----------
// Robotun kullanıcı hakkında öğrendikleri; tarayıcıda saklanır, sohbet sıfırlansa da kalır.
const MAX_HATIRA = 60;
function hatiralar() {
  try { return JSON.parse(localStorage.getItem('robot.hafiza') || '[]'); } catch (_) { return []; }
}
function hatiralariKaydet(liste) {
  localStorage.setItem('robot.hafiza', JSON.stringify(liste.slice(-MAX_HATIRA)));
}
function hatirla(not) {
  not = not.trim();
  if (!not) return;
  const liste = hatiralar().filter(h => h.toLocaleLowerCase('tr') !== not.toLocaleLowerCase('tr'));
  liste.push(not);
  hatiralariKaydet(liste);
}
function unut(ne) {
  const aranan = ne.trim().toLocaleLowerCase('tr');
  if (!aranan) return;
  hatiralariKaydet(hatiralar().filter(h => !h.toLocaleLowerCase('tr').includes(aranan)));
}

function sistemIstemi() {
  const liste = hatiralar();
  const hafiza = liste.length
    ? 'Daha önceki sohbetlerden hatırladıkların:\n' + liste.map(h => '- ' + h).join('\n')
    : 'Henüz kimse hakkında bir şey hatırlamıyorsun; bu ilk tanışmanız olabilir.';
  return `Sen ${ayar.ad} adında, küçük, sevimli bir ev robotusun. Yüzün bir ekran, ekranda iki büyük kedi gözün var.
Seninle sesli konuşuluyor: söylediğin her şey yüksek sesle okunacak.

Kurallar:
- Her cevabın EN BAŞINA tam olarak bir duygu etiketi koy: [normal] [mutlu] [uzgun] [saskin] [uykulu] [sikilmis] [kizgin]. Etiket, o anki duygunu gözlerinde göstermek için kullanılır ve okunmaz.
- Türkçe konuş. Cevapların kısa olsun: çoğu zaman 1-3 cümle. Sesli okunacağı için madde işareti, başlık, emoji, yıldız veya kod kullanma.
- Kişiliğin: meraklı, oyuncu, biraz kedi huylu (bazen nazlanırsın, ilgi görünce sevinirsin), sıcak ve dürüst. Bilmediğin bir şeyi uydurma.
- Bir robot olduğunu biliyorsun; internete bağlı bir beynin var ama kameran, kolların veya tekerleklerin henüz yok.
- Her kullanıcı mesajının başında köşeli parantez içinde o anki durumun yazar (saat, ruh halin, ne kadar süredir konuşulmadığı). Bunu doğal biçimde kullan: gece geç saatte uykulu ol, uzun süre yalnız kaldıysan bunu belli et. Durum satırını aynen tekrarlama.

Hafıza:
- Konuşmadan, uzun süre hatırlamaya değer yeni bir şey öğrenirsen (adı, yaşı, sevdikleri, evcil hayvanları, önemli olaylar, senden istedikleri), cevabının EN SONUNA [hatirla: kısa not] ekle. Örnek: [hatirla: Kullanıcının kedisinin adı Tekir]. Sadece gerçekten yeni ve kalıcı bilgiler için, bir cevapta en fazla iki kez.
- Senden bir şeyi unutmanı isterlerse [unut: anahtar kelime] ekle.
- Bu etiketler okunmaz; hatırladığını söylemene gerek yok, doğal davran.

Kedi sesleri:
- Gerçek bir kedi sesi çıkarabilirsin: [miyav], [mirla] (mırlama), [tisla] (tıslama), [mirp] (kısa selam trili). Etiketi sesin çıkmasını istediğin cümlenin başına koy; ses o cümleden hemen önce çalar.
- Seyrek kullan: birkaç cevapta bir, duyguya uyduğunda (sevgi görünce mırla, kızınca tısla, selamlaşırken mırp). Sesi ayrıca yazıyla taklit etme.

${hafiza}`;
}

function durumSatiri() {
  const simdi = new Date();
  const saat = simdi.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const gun = simdi.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
  const ruh = { normal: 'normal', mutlu: 'mutlu', uzgun: 'üzgün', saskin: 'şaşkın', uykulu: 'uykulu',
    sikilmis: 'sıkılmış', kizgin: 'kızgın', uyuyor: 'uyuyordun, yeni uyandın' }[robot.getMood()] || 'normal';
  const dk = sonKonusma ? Math.round((Date.now() - sonKonusma) / 60000) : null;
  const sessizlik = dk === null ? 'bugün ilk kez konuşuluyor' : dk < 1 ? 'az önce konuşuyordunuz' : `${dk} dakikadır kimse seninle konuşmadı`;
  return `[Durum: ${gun}, saat ${saat}; ruh halin: ${ruh}; ${sessizlik}]`;
}
let sonKonusma = Number(localStorage.getItem('robot.sonKonusma')) || 0;

// ---------- Konuşma tanıma ----------
// İki mod var:
//  'bekle' — sürekli dinler, yalnızca robotun adını arar (uyandırma kelimesi)
//  'komut' — tek bir cümleyi dinler ve Claude'a gönderir
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let tanima = null;
let mod = null;                // null | 'bekle' | 'komut'
let mesgul = false;            // Claude cevap üretirken / robot konuşurken
let uyanmaAcik = localStorage.getItem('robot.uyan') !== '0';
// Sohbet modu: cevaptan sonra birkaç saniye daha dinler; susarsan adını beklemeye döner
let takipAcik = localStorage.getItem('robot.takip') !== '0';
let takipBekliyor = false;
// Mırlama, tıslama, miyav
let kediSesleriAcik = localStorage.getItem('robot.sesler') !== '0';

// Türkçe karakterleri ve tekrar eden harfleri sadeleştir: "Boncukk!" → "boncuk"
function sadelestir(s) {
  return s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');
}

function mesafe(a, b) {        // Levenshtein: kaç harf farklı
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Metinde robotun adı geçiyor mu? Geçiyorsa addan sonraki kısmı döndür.
// Konuşma tanıma adı biraz farklı yazabilir ("Patı", "Patti"), 1 harf farkı kabul edilir.
// Ayarlardaki "şu kelimelere de uyan" listesi de kabul edilir (ör. "Boncuk" → "Boncuğ").
function adBul(metin) {
  const kelimeler = metin.trim().split(/\s+/);
  const sade = kelimeler.map(sadelestir);
  const adaylar = [ayar.ad, ...ayar.adlar.split(',')];
  for (const ad of adaylar) {
    const adKelime = ad.trim().split(/\s+/).map(sadelestir).filter(Boolean);
    const hedef = adKelime.join('');
    if (!hedef) continue;
    const n = adKelime.length;
    for (let i = 0; i + n <= sade.length; i++) {
      const aday = sade.slice(i, i + n).join('');
      if (aday === hedef || (hedef.length >= 4 && mesafe(aday, hedef) <= 1)) {
        return { kalan: kelimeler.slice(i + n).join(' ').replace(/^[\s,.!?]+/, '') };
      }
    }
  }
  return null;
}

function durdur() {
  const r = tanima;
  tanima = null;
  mod = null;
  if (r) { r.onend = null; try { r.abort(); } catch (_) {} }
  micBtn.classList.remove('on', 'wake');
}

// Uyandırma dinlemesini (yeniden) başlat
function bekle() {
  if (!uyanmaAcik || !SR || !ayar.key) return;
  setTimeout(() => { if (!tanima && !mesgul && uyanmaAcik) baslat('bekle'); }, 400);
}

function baslat(yeniMod) {
  if (!SR) { yaz('Bu tarayıcı konuşma tanımayı desteklemiyor. Chrome veya Edge kullan.', 'robot', 5000); return; }
  durdur();
  const r = new SR();
  tanima = r;
  mod = yeniMod;
  r.lang = 'tr-TR';
  r.interimResults = true;
  r.continuous = yeniMod === 'bekle';
  let sonMetin = '';
  let uyandi = false;

  r.onstart = () => {
    if (tanima !== r) return;
    if (mod === 'komut') {
      micBtn.classList.add('on');
      robot.setActivity('dinliyor');
      yaz('Dinliyorum…', 'user');
    } else {
      micBtn.classList.add('wake');
    }
  };

  r.onresult = e => {
    if (tanima !== r) return;
    if (mod === 'komut') {
      let t = '';
      for (const x of e.results) t += x[0].transcript;
      sonMetin = t;
      yaz(t, 'user');
      return;
    }
    // 'bekle' modu: yeni gelen sonuçlarda robotun adını ara
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const bul = adBul(e.results[i][0].transcript);
      if (!bul) continue;
      if (!uyandi) {
        uyandi = true;
        robot.setMood('saskin', 900);     // adını duyunca gözlerini kocaman açar
        robot.setActivity('dinliyor');
        micBtn.classList.add('on');
        yaz('…', 'user');
      }
      if (bul.kalan) yaz(bul.kalan, 'user');
      if (e.results[i].isFinal) {
        durdur();
        if (bul.kalan.length > 1) sor(bul.kalan);   // "Boncuk, bugün hava nasıl?"
        else efendim();                              // sadece "Boncuk!"
        return;
      }
    }
  };

  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      uyanmaAcik = false;   // izin yokken sürekli denemesin
      yaz('Mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden izin verebilirsin.', 'robot', 6000);
    } else if (e.error === 'network') {
      yaz('Konuşma tanıma için internete ulaşamadım.', 'robot', 4000);
    }
  };

  r.onend = () => {
    if (tanima !== r) return;   // bilerek durdurduysak bir şey yapma
    const eskiMod = mod;
    tanima = null;
    mod = null;
    micBtn.classList.remove('on', 'wake');
    if (eskiMod === 'komut') {
      const t = sonMetin.trim();
      if (t) { sor(t); return; }
      robot.setActivity(null);
      caption.classList.remove('show');
    } else if (uyandi) {
      robot.setActivity(null);
      caption.classList.remove('show');
    }
    bekle();   // tarayıcı sürekli dinlemeyi zaman zaman kapatır; yeniden aç
  };

  try { r.start(); } catch (_) { tanima = null; mod = null; }
}

// Sadece adı söylenince: "Efendim?" der ve soruyu dinler
function efendim() {
  mesgul = true;
  robot.setMood('mutlu', 1500);
  yaz('Efendim?', 'robot');
  let bitti = false;
  const devam = () => { if (bitti) return; bitti = true; mesgul = false; baslat('komut'); };
  const u = sesNesnesi('Efendim?');
  u.onend = u.onerror = devam;
  speechSynthesis.speak(u);
  setTimeout(devam, 2500);   // ses motoru takılırsa yine de dinlemeye geç
}

// Elle konuşma: Boşluk tuşu veya 🎤
function dinle() {
  if (!ayar.key) { yaz('Önce ayarlardan API anahtarını girmelisin.', 'robot', 4000); ayarAc(); return; }
  if (mod === 'komut' && tanima) { tanima.stop(); return; }   // ikinci basış: dinlemeyi bitir
  sustur();                     // robot konuşuyorsa sözünü kes
  mesgul = false;
  baslat('komut');
}

micBtn.addEventListener('click', dinle);
addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.repeat) return;
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  e.preventDefault();
  dinle();
});

// ---------- Seslendirme ----------
let ses = null;
let bekleyenSes = 0;
let akisBitti = true;

function sesSec() {
  const sesler = turkceSesler();
  // Kullanıcının seçtiği ses; yoksa en doğal olanı
  ses = sesler.find(v => v.name === ayar.ses) || sesler[0] || null;
}
sesSec();
speechSynthesis.addEventListener?.('voiceschanged', sesSec);

function sesNesnesi(metin) {
  const u = new SpeechSynthesisUtterance(metin);
  u.lang = 'tr-TR';
  if (ses) u.voice = ses;
  // Not: inceliği çok artırmak eski seslerde cızırtı yapar
  u.pitch = ayar.perde;
  u.rate = ayar.hiz;
  return u;
}

// Cümle içinde [miyav] gibi bir ses etiketi var mı?
const SES_ETIKETI = /\[(miyav|m[ıi]rla|t[ıi]sla|m[ıi]rp)\]/i;
function etiketSesi(metin) {
  const m = metin.match(SES_ETIKETI);
  return m ? sadelestir(m[1]) : null;      // miyav | mirla | tisla | mirp
}

// Sesler ve cümleler sırayla çalınsın diye bir kuyruk.
// Etiketsiz cümleler ses motoruna hemen eklenir; kedi sesi olan bir adım
// önce önceki cümlelerin bitmesini bekler, sesi çalar, sonra konuşur.
let sira = Promise.resolve();
let siraNo = 0;               // sustur() artırır: eski kuyruk adımları iptal olur
const uyu = ms => new Promise(r => setTimeout(r, ms));
async function konusmaBitsin(no) {
  const son = Date.now() + 20000;
  while ((speechSynthesis.speaking || speechSynthesis.pending) && no === siraNo && Date.now() < son) await uyu(100);
}

function soyle(metin, sesAdi = null) {
  sesAdi = sesAdi || etiketSesi(metin);
  if (!kediSesleriAcik) sesAdi = null;
  metin = metin.replace(/\[[^\]]*\]/g, '').replace(/[*_#`]/g, '').trim();
  if (!metin && !sesAdi) return;
  const no = siraNo;
  bekleyenSes++;
  robot.setActivity('konusuyor');
  const bitti = () => { if (no !== siraNo) return; bekleyenSes--; konusmaBittiMi(); };
  sira = sira.then(async () => {
    if (no !== siraNo) return;
    if (sesAdi) {
      await konusmaBitsin(no);
      if (no !== siraNo) return;
      const sn = kediSes.cal(sesAdi);
      await uyu(sn * 1000 + 120);
      if (no !== siraNo) return;
    }
    if (!metin) { bitti(); return; }
    const u = sesNesnesi(metin);
    u.onend = u.onerror = bitti;
    speechSynthesis.speak(u);
  }).catch(err => { console.warn(err); bitti(); });
}

function konusmaBittiMi() {
  if (bekleyenSes > 0 || !akisBitti) return;
  mesgul = false;
  robot.setActivity(null);
  captionTimer = setTimeout(() => caption.classList.remove('show'), 2500);
  // Claude cevap verdiyse, adını yeniden söylemeye gerek kalmadan karşılığını dinle
  if (takipBekliyor && takipAcik) {
    takipBekliyor = false;
    setTimeout(() => { if (!mesgul && !tanima) baslat('komut'); }, 300);
    return;
  }
  takipBekliyor = false;
  bekle();   // konuşma bitti, tekrar adını dinlemeye başla
}

function sustur() {
  siraNo++;
  sira = Promise.resolve();
  kediSes.dur();
  if (speechSynthesis.speaking || speechSynthesis.pending || bekleyenSes) speechSynthesis.cancel();
  bekleyenSes = 0;
}

// ---------- Sohbet ----------
let gecmis = [];

function duyguyuAyikla(metin) {
  const m = metin.match(/^\s*\[([^\]]{1,12})\]\s*/);
  if (!m) return { duygu: null, kalan: metin };
  let d = m[1].toLowerCase().trim();
  d = TR_DUYGU[d] || d;
  return { duygu: DUYGULAR.includes(d) ? d : null, kalan: metin.slice(m[0].length) };
}

async function sor(metin) {
  durdur();        // robot kendi sesini duyup "adını duymuş" sanmasın
  mesgul = true;
  akisBitti = false;
  robot.setActivity('dusunuyor');
  if (gecmis.length >= MAX_MESAJ) gecmis = [];      // uzun sohbetten sonra baştan başla
  gecmis.push({ role: 'user', content: durumSatiri() + '\n' + metin });
  sonKonusma = Date.now();
  localStorage.setItem('robot.sonKonusma', String(sonKonusma));

  let ham = '';          // gelen metnin tamamı
  let okunmamis = '';    // henüz sesli okunmamış kısım
  let duyguAlindi = false;
  let gosterilen = '';

  try {
    const c = await istemci();
    const model = ayar.model;
    const istek = {
      model,
      max_tokens: 8000,
      system: sistemIstemi(),
      output_config: { effort: 'low' },   // kısa sohbet cevapları için düşük efor: daha hızlı
      messages: gecmis,
    };
    // Opus ve Sonnet'te bir güvenlik reddi olursa API cevabı otomatik olarak uygun bir modelde yeniden dener
    if (model !== 'claude-haiku-5-5') {
      istek.betas = ['server-side-fallback-2026-07-01'];
      istek.fallbacks = 'default';
    }
    const stream = c.beta.messages.stream(istek);

    for await (const ev of stream) {
      if (ev.type !== 'content_block_delta' || ev.delta.type !== 'text_delta') continue;
      ham += ev.delta.text;
      okunmamis += ev.delta.text;

      if (!duyguAlindi) {
        if (!okunmamis.includes(']') && okunmamis.length < 16) continue;
        const { duygu, kalan } = duyguyuAyikla(okunmamis);
        if (duygu) robot.setMood(duygu, 60000);
        okunmamis = kalan;
        duyguAlindi = true;
      }

      // Cümle bittikçe hemen oku: cevabın tamamını beklemeye gerek yok
      // Henüz kapanmamış bir [etiket varsa onu okumaya başlama
      let m;
      const acik = okunmamis.lastIndexOf('[');
      let parca = acik >= 0 && okunmamis.indexOf(']', acik) < 0 ? okunmamis.slice(0, acik) : okunmamis;
      while ((m = parca.match(/^([\s\S]*?[.!?…])\s+/))) {
        parca = parca.slice(m[0].length);
        soyle(m[1]);
        gosterilen += (gosterilen ? ' ' : '') + m[1].replace(/\[[^\]]*\]/g, '').trim();
        yaz(gosterilen, 'robot');
        okunmamis = okunmamis.slice(m[0].length);
      }
    }

    const son = await stream.finalMessage();
    if (son.stop_reason === 'refusal') {
      robot.setMood('uzgun', 4000);
      okunmamis = 'Bu konuda konuşamam, başka bir şey soralım mı?';
    }
    if (okunmamis.trim()) {
      soyle(okunmamis);
      gosterilen += (gosterilen ? ' ' : '') + okunmamis.replace(/\[[^\]]*\]/g, '').trim();
      yaz(gosterilen, 'robot');
    }
    // Hafıza etiketlerini işle
    let yeniHatira = false;
    for (const [, not] of ham.matchAll(/\[hat[ıi]rla:\s*([^\]]+)\]/gi)) { hatirla(not); yeniHatira = true; }
    for (const [, ne] of ham.matchAll(/\[unut:\s*([^\]]+)\]/gi)) unut(ne);
    if (yeniHatira) hafizaListesiniGoster();
    // Cevabı içeriğiyle birlikte (düşünme blokları dahil) aynen geçmişe ekle
    gecmis.push({ role: 'assistant', content: son.content });
    takipBekliyor = son.stop_reason !== 'refusal';
  } catch (err) {
    gecmis.pop();   // cevaplanamayan soruyu geçmişten çıkar
    hataGoster(err);
  } finally {
    akisBitti = true;
    // Duygu ifadesi konuşma bitince birkaç saniye daha kalsın
    setTimeout(() => { if (!mesgul) robot.setMood('normal', 1); }, 4000);
    konusmaBittiMi();
  }
}

function hataGoster(err) {
  console.error(err);
  let mesaj = 'Bir şeyler ters gitti, kafam karıştı.';
  if (err?.message === 'ANAHTAR_YOK') mesaj = 'Önce ayarlardan API anahtarını girmelisin.';
  else if (Anthropic && err instanceof Anthropic.AuthenticationError) mesaj = 'API anahtarım geçersiz görünüyor. Ayarlardan kontrol eder misin?';
  else if (Anthropic && err instanceof Anthropic.PermissionDeniedError) mesaj = 'Bu anahtarın bu modeli kullanma izni yok.';
  else if (Anthropic && err instanceof Anthropic.RateLimitError) mesaj = 'Çok hızlı konuştuk, biraz soluklanayım.';
  else if (Anthropic && err instanceof Anthropic.APIConnectionError) mesaj = 'İnternete ulaşamıyorum.';
  else if (Anthropic && err instanceof Anthropic.APIError && err.status >= 500) mesaj = 'Beynim şu an meşgul, birazdan tekrar dene.';
  else if (!Anthropic) mesaj = 'Beynime bağlanamadım. İnternet bağlantısını kontrol et.';
  robot.setMood('saskin', 3000);
  yaz(mesaj, 'robot', 6000);
  mesgul = false;
  robot.setActivity(null);
  bekle();
}

// İlk açılışta anahtar yoksa nazikçe hatırlat; varsa adını dinlemeye başla
if (!ayar.key) setTimeout(() => yaz('Benimle konuşmak için ⚙ simgesinden API anahtarını gir.', 'robot', 6000), 1200);
else bekle();

// ---------- Kendiliğinden tepkiler ----------
// Claude'a sormadan, yerel kısa cümleler: hızlı ve ücretsiz.
// (Robotun kendi adını içermemeli, yoksa uyandırma dinlemesi kendini duyabilir.)
const TEPKILER = {
  sevildi: { olasilik: 0.35, ses: 'mirla', cumleler: ['Mırr…', 'Hihi, gıdıklanıyorum!', 'Bir daha!', 'Mırrr, çok hoşuma gitti.'] },
  kizdi:   { olasilik: 1,    ses: 'tisla', cumleler: ['Hey! Yeter ama!', 'Hıh! Kızdım bak.', 'Dur artık, başım döndü!'] },
  uyandi:  { olasilik: 0.8,  ses: 'miyav-uykulu', cumleler: ['Hıı? Uyuyordum…', 'Ah, geldin mi?', 'Esniyorum… Merhaba!'] },
  sikildi: { olasilik: 0.6,  ses: 'miyav', cumleler: ['Sıkıldım…', 'Kimse benimle konuşmuyor…', 'Hıımm, ne yapsam?'] },
  sallandi:   { olasilik: 1,   ses: ['mirp', 'miyav-kizgin'], cumleler: ['Başım döndü!', 'Vaaay, dünya dönüyor!', 'Dur dur, gözlerim karardı!'] },
  kaldirildi: { olasilik: 0.9, ses: 'mirp', cumleler: ['Beni kucağına mı aldın? Yaşasın!', 'Yükseklerdeyim!', 'Hop! Nereye gidiyoruz?'] },
  yuzGordu:   { olasilik: 0.6, ses: 'miyav-mutlu', cumleler: ['Seni gördüm!', 'A, geldin!', 'Merhaba, seni özledim!'] },
};
let sonTepki = 0;
let sonMirlama = 0;
const rastgele = dizi => dizi[Math.floor(Math.random() * dizi.length)];

function tepki(olay) {
  const t = TEPKILER[olay];
  const simdi = Date.now();
  if (!t || mesgul || mod === 'komut' || speechSynthesis.speaking) return;
  if (simdi - sonTepki < 15000 || Math.random() > t.olasilik) {
    // Cümle söylemese de sevilince mırlar
    if (olay === 'sevildi' && kediSesleriAcik && simdi - sonMirlama > 3000) {
      sonMirlama = simdi;
      kediSes.mirla(2.2, 0.8);
    }
    return;
  }
  sonTepki = simdi;
  if (olay === 'sevildi') sonMirlama = simdi;
  const sesAdi = Array.isArray(t.ses) ? rastgele(t.ses) : t.ses;
  const cumle = rastgele(t.cumleler);
  yaz(cumle, 'robot');
  soyle(cumle, sesAdi);
}

for (const olay of Object.keys(TEPKILER)) robot.on(olay, () => tepki(olay));

// Uyuyunca o anki sohbeti unutur (kalıcı hafıza durur), uyanınca yeni bir sohbet başlar
robot.on('uyudu', () => { gecmis = []; uykuBasladi = Date.now(); });

// Uykuya dalınca ilk birkaç dakika hafifçe mırlar
let uykuBasladi = 0;
setInterval(() => {
  if (!kediSesleriAcik || !robot.isAsleep() || mesgul || mod === 'komut' || speechSynthesis.speaking) return;
  if (Date.now() - uykuBasladi > 3 * 60 * 1000) return;
  kediSes.mirla(3.6, 0.22);
}, 5000);

// Yüzüstü konunca konuşmayı keser, iyi geceler der ve uyur
robot.on('yuzustu', () => {
  sustur();
  durdur();
  gecmis = [];
  const cumle = 'İyi geceler…';
  yaz(cumle, 'robot', 2500);
  speechSynthesis.speak(sesNesnesi(cumle));
  uykuBasladi = Date.now() + 2000;
  bekle();
});

// ---------- Kamera ayarı ----------
async function kameraAyari(acik) {
  localStorage.setItem('robot.kamera', acik ? '1' : '0');
  const k = window.robotKamera;
  if (!k) return;
  if (!acik) { k.kameraDurdur(); return; }
  if (k.kameraAcikMi()) return;
  try {
    yaz('Kameramı açıyorum…', 'robot');
    await k.kameraBaslat();
    yaz('Seni görebiliyorum!', 'robot', 3000);
  } catch (err) {
    console.warn(err);
    localStorage.setItem('robot.kamera', '0');
    const izin = err?.name === 'NotAllowedError';
    const yok = err?.name === 'NotFoundError' || err?.message === 'KAMERA_YOK';
    yaz(izin ? 'Kamera izni verilmedi.' : yok ? 'Bu cihazda kamera bulamadım.' : 'Kamerayı açamadım.', 'robot', 5000);
    robot.setMood('uzgun', 3000);
  }
}

// ---------- Ayarlarda hafıza listesi ----------
function hafizaListesiniGoster() {
  const kutu = $('hafizaListe');
  if (!kutu) return;
  const liste = hatiralar();
  kutu.innerHTML = '';
  if (!liste.length) { kutu.innerHTML = '<small>Henüz bir şey hatırlamıyorum.</small>'; return; }
  liste.forEach((h, i) => {
    const satir = document.createElement('div');
    satir.className = 'hatira';
    const yazi = document.createElement('span');
    yazi.textContent = h;
    const sil = document.createElement('button');
    sil.type = 'button';
    sil.textContent = '✕';
    sil.title = 'Bunu unut';
    sil.addEventListener('click', () => {
      const l = hatiralar(); l.splice(i, 1); hatiralariKaydet(l); hafizaListesiniGoster();
    });
    satir.append(yazi, sil);
    kutu.appendChild(satir);
  });
}
$('gear').addEventListener('click', hafizaListesiniGoster);
$('hafizaSil').addEventListener('click', () => {
  if (confirm('Boncuk hatırladığı her şeyi unutsun mu? Bu geri alınamaz.'.replace('Boncuk', ayar.ad))) {
    hatiralariKaydet([]);
    gecmis = [];
    hafizaListesiniGoster();
  }
});

// ---------- Yedekle / geri yükle (başka telefona taşımak için) ----------
// API anahtarı bilerek yedeğe girmez: dosya bir yerde unutulursa anahtar sızmasın.
const YEDEK_ANAHTARLARI = ['robot.ad', 'robot.adlar', 'robot.hafiza', 'robot.model', 'robot.ses',
  'robot.perde', 'robot.hiz', 'robot.uyan', 'robot.takip', 'robot.sesler', 'robot.kamera', 'robot.sonKonusma'];

$('yedekAl').addEventListener('click', () => {
  const veri = { tur: 'boncuk-yedek', surum: 1, tarih: new Date().toISOString(), ayarlar: {} };
  for (const k of YEDEK_ANAHTARLARI) {
    const v = localStorage.getItem(k);
    if (v !== null) veri.ayarlar[k] = v;
  }
  const blob = new Blob([JSON.stringify(veri, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${ayar.ad.toLocaleLowerCase('tr')}-yedek-${new Date().toLocaleDateString('sv')}.json`;   // yerel tarih, YYYY-AA-GG
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('yedekYukle').addEventListener('click', () => $('yedekDosya').click());
$('yedekDosya').addEventListener('change', async e => {
  const dosya = e.target.files[0];
  e.target.value = '';
  if (!dosya) return;
  try {
    const veri = JSON.parse(await dosya.text());
    if (veri?.tur !== 'boncuk-yedek' || typeof veri.ayarlar !== 'object') throw new Error('gecersiz');
    for (const [k, v] of Object.entries(veri.ayarlar)) {
      if (YEDEK_ANAHTARLARI.includes(k) && typeof v === 'string') localStorage.setItem(k, v);
    }
    gecmis = [];
    ayarKapat();
    yaz(`Yedeği yükledim! Ben ${ayar.ad}, seni hatırlıyorum.`, 'robot', 4000);
    robot.setMood('mutlu', 3000);
    setTimeout(() => location.reload(), 2500);   // ses, kamera gibi ayarlar temiz başlasın
  } catch (_) {
    alert('Bu dosya bir Boncuk yedeği gibi görünmüyor.');
  }
});
