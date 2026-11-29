// ============================================================
//  Kedi sesleri: mırlama, tıslama, miyav, "mırp?"
//  Ses dosyası yok: hepsi Web Audio ile anında sentezlenir.
//  İnternetsiz çalışır ve her seferinde biraz farklı duyulur.
// ============================================================

let ctx = null;
let ana = null;            // ana ses düğmesi
let calanlar = [];         // durdurulabilsinler diye çalan kaynaklar

// Tarayıcılar sesi ancak bir dokunuştan sonra açmaya izin verir
function hazirla() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    ana = ctx.createGain();
    ana.gain.value = 0.55;
    ana.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
addEventListener('pointerdown', hazirla);
addEventListener('keydown', hazirla);

const rast = (a, b) => a + Math.random() * (b - a);

function gurultu(sure) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sure), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const k = ctx.createBufferSource();
  k.buffer = b;
  return k;
}

function kaydet(...kaynaklar) {
  calanlar.push(...kaynaklar);
  kaynaklar[0].onended = () => { calanlar = calanlar.filter(k => !kaynaklar.includes(k)); };
}

// ---------- Mırlama ----------
// Alçak frekanslı hışırtı, saniyede ~25 kez titreşir; nefes alıp verirken ritmi değişir.
export function mirla(sure = 2.6, siddet = 1) {
  if (!hazirla()) return 0;
  const t0 = ctx.currentTime;
  const kaynak = gurultu(sure);
  const filtre = ctx.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.value = 260;
  filtre.Q.value = 1.2;

  // Titreşim (AM): gain = 0.55 + 0.45 * sin(2π·25·t)
  const titresim = ctx.createGain();
  titresim.gain.value = 0.55;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rast(23, 28);
  const lfoDerinlik = ctx.createGain();
  lfoDerinlik.gain.value = 0.45;
  lfo.connect(lfoDerinlik).connect(titresim.gain);

  // Nefes zarfı: nefes verirken güçlü, alırken daha hafif ve tiz
  const zarf = ctx.createGain();
  zarf.gain.setValueAtTime(0, t0);
  const nefes = 1.25;
  for (let t = 0, i = 0; t < sure; t += nefes, i++) {
    const veriyor = i % 2 === 0;
    const tepe = (veriyor ? 0.9 : 0.55) * siddet;
    zarf.gain.linearRampToValueAtTime(tepe, t0 + t + 0.25);
    zarf.gain.linearRampToValueAtTime(tepe * 0.8, t0 + Math.min(sure, t + nefes) - 0.2);
    zarf.gain.linearRampToValueAtTime(0.05, t0 + Math.min(sure, t + nefes));
    filtre.frequency.setValueAtTime(veriyor ? 240 : 330, t0 + t);
  }
  zarf.gain.linearRampToValueAtTime(0, t0 + sure);

  // Alçak geçiren filtre gürültünün çoğunu yuttuğu için ses burada yükseltilir
  const yukselt = ctx.createGain();
  yukselt.gain.value = 5;
  kaynak.connect(filtre).connect(titresim).connect(zarf).connect(yukselt).connect(ana);
  kaynak.start(t0); lfo.start(t0);
  kaynak.stop(t0 + sure); lfo.stop(t0 + sure);
  kaydet(kaynak, lfo);
  return sure;
}

// ---------- Tıslama ----------
export function tisla(sure = 0.9) {
  if (!hazirla()) return 0;
  const t0 = ctx.currentTime;
  const kaynak = gurultu(sure);
  const yuksek = ctx.createBiquadFilter();
  yuksek.type = 'highpass';
  yuksek.frequency.value = 2200;
  const bant = ctx.createBiquadFilter();
  bant.type = 'bandpass';
  bant.frequency.setValueAtTime(rast(4500, 5500), t0);
  bant.frequency.linearRampToValueAtTime(rast(6000, 7000), t0 + sure);
  bant.Q.value = 0.6;
  const zarf = ctx.createGain();
  zarf.gain.setValueAtTime(0, t0);
  zarf.gain.linearRampToValueAtTime(1.0, t0 + 0.04);     // ani "pşş"
  zarf.gain.linearRampToValueAtTime(0.7, t0 + 0.15);
  zarf.gain.linearRampToValueAtTime(0.6, t0 + sure - 0.2);
  zarf.gain.linearRampToValueAtTime(0, t0 + sure);
  kaynak.connect(yuksek).connect(bant).connect(zarf).connect(ana);
  kaynak.start(t0);
  kaynak.stop(t0 + sure);
  kaydet(kaynak);
  return sure;
}

// ---------- Miyav ----------
// Testere dişi ses + iki formant filtresi: "m-i-a-u" ağız şekli zamanla değişir.
// tur: 'normal' | 'mutlu' (tiz, kısa) | 'uykulu' (pes, yavaş) | 'kizgin' (pes, uzun "mrraav")
export function miyav(tur = 'normal') {
  if (!hazirla()) return 0;
  const ayar = {
    normal: { perde: 1.0, sure: 0.62 },
    mutlu:  { perde: 1.25, sure: 0.45 },
    uykulu: { perde: 0.8, sure: 0.85 },
    kizgin: { perde: 0.7, sure: 1.0 },
  }[tur] || { perde: 1, sure: 0.62 };
  const p = ayar.perde * rast(0.93, 1.07);
  const sure = ayar.sure;
  const t0 = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(420 * p, t0);
  osc.frequency.linearRampToValueAtTime(760 * p, t0 + sure * 0.3);
  osc.frequency.linearRampToValueAtTime(640 * p, t0 + sure * 0.6);
  osc.frequency.linearRampToValueAtTime(380 * p, t0 + sure);

  // Hafif titreme
  const vib = ctx.createOscillator();
  vib.frequency.value = 6;
  const vibD = ctx.createGain();
  vibD.gain.value = 12 * p;
  vib.connect(vibD).connect(osc.frequency);

  // Formantlar: i (300/2300) → a (850/1300) → u (380/800)
  const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
  for (const f of [f1, f2]) { f.type = 'bandpass'; f.Q.value = 6; }
  f1.frequency.setValueAtTime(300, t0);
  f1.frequency.linearRampToValueAtTime(850, t0 + sure * 0.45);
  f1.frequency.linearRampToValueAtTime(380, t0 + sure);
  f2.frequency.setValueAtTime(2300, t0);
  f2.frequency.linearRampToValueAtTime(1300, t0 + sure * 0.45);
  f2.frequency.linearRampToValueAtTime(800, t0 + sure);
  const g2 = ctx.createGain();
  g2.gain.value = 0.6;

  // "m" ile başlar: önce kapalı, sonra açılır
  const zarf = ctx.createGain();
  zarf.gain.setValueAtTime(0, t0);
  zarf.gain.linearRampToValueAtTime(0.35, t0 + 0.06);
  zarf.gain.linearRampToValueAtTime(1.0, t0 + sure * 0.3);
  zarf.gain.linearRampToValueAtTime(0.7, t0 + sure * 0.75);
  zarf.gain.linearRampToValueAtTime(0, t0 + sure);

  const cikis = ctx.createGain();
  cikis.gain.value = 1.4;
  osc.connect(f1).connect(zarf);
  osc.connect(f2).connect(g2).connect(zarf);
  zarf.connect(cikis).connect(ana);
  osc.start(t0); vib.start(t0);
  osc.stop(t0 + sure); vib.stop(t0 + sure);
  kaydet(osc, vib);
  return sure;
}

// ---------- "Mırp?" ----------
// Kedilerin selam verirken çıkardığı kısa, yükselen tril.
export function mirp() {
  if (!hazirla()) return 0;
  const sure = 0.3;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(380, t0);
  osc.frequency.exponentialRampToValueAtTime(rast(700, 820), t0 + sure);
  const tril = ctx.createGain();
  tril.gain.value = 0.6;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 32;
  const lfoD = ctx.createGain();
  lfoD.gain.value = 0.4;
  lfo.connect(lfoD).connect(tril.gain);
  const filtre = ctx.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.value = 1800;
  const zarf = ctx.createGain();
  zarf.gain.setValueAtTime(0, t0);
  zarf.gain.linearRampToValueAtTime(0.9, t0 + 0.04);
  zarf.gain.linearRampToValueAtTime(0.6, t0 + sure * 0.7);
  zarf.gain.linearRampToValueAtTime(0, t0 + sure);
  osc.connect(tril).connect(filtre).connect(zarf).connect(ana);
  osc.start(t0); lfo.start(t0);
  osc.stop(t0 + sure); lfo.stop(t0 + sure);
  kaydet(osc, lfo);
  return sure;
}

export function dur() {
  for (const k of calanlar) { try { k.stop(); } catch (_) {} }
  calanlar = [];
}

// Etiket adıyla çal; süreyi saniye olarak döndürür
export function cal(ad) {
  switch (ad) {
    case 'mirla': return mirla();
    case 'tisla': return tisla();
    case 'miyav': return miyav('normal');
    case 'miyav-mutlu': return miyav('mutlu');
    case 'miyav-uykulu': return miyav('uykulu');
    case 'miyav-kizgin': return miyav('kizgin');
    case 'mirp': return mirp();
    default: return 0;
  }
}
