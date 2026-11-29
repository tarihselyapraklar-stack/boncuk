// ============================================================
//  Kamera ile yüz takibi
//  Ön kamerayı açar, MediaPipe yüz algılayıcıyla yüzü bulur
//  ve gözleri ona çevirir. Görüntü cihazdan çıkmaz: algılama
//  telefonun/bilgisayarın içinde yapılır.
// ============================================================

const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const ARALIK_MS = 120;      // saniyede ~8 kontrol: pil dostu

let video = null;
let akis = null;
let algilayici = null;
let zamanlayici = 0;
let baslatiliyor = false;

export function kameraAcikMi() { return !!akis; }

export async function kameraBaslat() {
  if (akis || baslatiliyor) return;
  baslatiliyor = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('KAMERA_YOK');
    akis = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
      audio: false,
    });
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = akis;
    await video.play();

    if (!algilayici) {
      const { FilesetResolver, FaceDetector } = await import(`${VISION}/vision_bundle.mjs`);
      const vision = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
      const ayarlar = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.5,
      });
      try { algilayici = await FaceDetector.createFromOptions(vision, ayarlar('GPU')); }
      catch (_) { algilayici = await FaceDetector.createFromOptions(vision, ayarlar('CPU')); }   // eski telefonlar
    }
    zamanlayici = setInterval(kontrolEt, ARALIK_MS);
  } catch (err) {
    kameraDurdur();
    throw err;
  } finally {
    baslatiliyor = false;
  }
}

export function kameraDurdur() {
  clearInterval(zamanlayici);
  zamanlayici = 0;
  if (akis) for (const iz of akis.getTracks()) iz.stop();
  akis = null;
  if (video) { video.srcObject = null; video = null; }
}

let sonZaman = 0;
function kontrolEt() {
  if (!algilayici || !video || video.readyState < 2 || document.hidden) return;
  const simdi = performance.now();
  if (simdi <= sonZaman) return;
  sonZaman = simdi;
  let sonuc;
  try { sonuc = algilayici.detectForVideo(video, simdi); } catch (_) { return; }
  const yuzler = sonuc?.detections || [];
  if (!yuzler.length) return;

  // Birden fazla yüz varsa en büyüğüne (en yakındakine) bak
  let enBuyuk = yuzler[0].boundingBox;
  for (const y of yuzler) if (y.boundingBox.width > enBuyuk.width) enBuyuk = y.boundingBox;
  const vw = video.videoWidth || 320, vh = video.videoHeight || 240;
  const cx = (enBuyuk.originX + enBuyuk.width / 2) / vw;
  const cy = (enBuyuk.originY + enBuyuk.height / 2) / vh;

  // Ön kamera görüntüsü aynalı değil: ekranın sağında duran biri görüntünün solunda çıkar
  robot.lookAt(-(cx * 2 - 1) * 1.2, (cy * 2 - 1) * 1.1);
}

// Ayar açıksa sayfa açılınca başlat
if (localStorage.getItem('robot.kamera') === '1') {
  kameraBaslat().catch(err => console.warn('Kamera açılamadı:', err));
}

// beyin.js ayarlardan açıp kapatabilsin diye
window.robotKamera = { kameraBaslat, kameraDurdur, kameraAcikMi };
