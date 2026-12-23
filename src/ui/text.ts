import type { MicError } from '../audio/engine.ts'
import type { Chapter } from '../core/store.ts'
import type { QualityMode } from '../core/quality.ts'

export type Lang = 'tr' | 'en'
interface Copy {
  enter: string
  loading: string
  micOn: string
  micAsking: string
  micLive: string
  micOff: string
  retry: string
  private: string
  errors: Record<MicError | 'lost', string>
  microphone: string
  silent: (name: string) => string
  silentTry: string
  demo: string
  sounds: {
    soft: string
    loud: string
    snap: string
    clap: string
    auto: string
    stop: string
    soundscapeOn: string
    soundscapeOff: string
    loadMusic: string
    pauseMusic: string
    resumeMusic: string
    stopMusic: string
  }
  heard: { snap: string; clap: string; beat: string; loud: string }
  settings: string
  quality: string
  tiers: Record<QualityMode, string>
  tune: string
  tuneHint: string
  tuneQuiet: string
  tuneSpeak: string
  tuneDone: string
  tuneFailed: string
  cancel: string
  chapters: Record<Chapter, string>
  journey: string
  eyes: string
  planets: string
  leave: string
  home: string
  drag: string
  echoPulse: string
  tour: string
  tourStop: string
  capture: string
  hideHud: string
  showHud: string
  dropAudio: string
  zoomIn: string
  zoomOut: string
  noWebgl: string
  lost: string
  reload: string
  language: string
}
export const text: Record<Lang, Copy> = {
  tr: {
    enter: 'İçeri girmek için kaydır',
    loading: 'Göz uyanıyor',
    micOn: 'Mikrofonu aç',
    micAsking: 'İzin bekleniyor',
    micLive: 'Dinliyor',
    micOff: 'Mikrofonu kapat',
    retry: 'Yeniden dene',
    private: 'Ses cihazında analiz edilir, kaydedilmez.',
    errors: {
      denied: 'Mikrofon izni kapalı. Adres çubuğundan izin verebilir ya da sesleri deneyebilirsin.',
      missing: 'Mikrofon bulunamadı. Bir mikrofon bağla ya da sesleri dene.',
      busy: 'Mikrofonu başka bir uygulama kullanıyor. Onu kapatıp yeniden dene.',
      insecure: 'Mikrofon yalnızca https ya da localhost üzerinde açılır.',
      unsupported: 'Bu tarayıcı ses analizini desteklemiyor. Sesleri yine de deneyebilirsin.',
      failed: 'Mikrofon açılamadı. Yeniden dene.',
      lost: 'Mikrofon bağlantısı kesildi.',
      embedded: 'Bu pencere mikrofona izin vermiyor. Sayfayı Chrome’da aç.',
    },
    microphone: 'Mikrofon',
    silent: (name) => `${name} hiç ses göndermiyor. Kapalı, sessizde ya da laptop kapağı inik olabilir.`,
    silentTry: 'Başka bir mikrofon seç:',
    demo: 'Ses & Müzik',
    sounds: {
      soft: 'Konuş',
      loud: 'Yüksek sesle konuş',
      snap: 'Parmak şıklat',
      clap: 'Alkışla',
      auto: 'Gösteriyi başlat',
      stop: 'Gösteriyi durdur',
      soundscapeOn: 'Uzay ambiyansı: Açık',
      soundscapeOff: 'Uzay ambiyansı: Kapalı',
      loadMusic: 'Müzik yükle (MP3/WAV)',
      pauseMusic: 'Duraklat',
      resumeMusic: 'Devam et',
      stopMusic: 'Durdur',
    },
    heard: { snap: 'Şıklatma', clap: 'Alkış', beat: 'Ritim', loud: 'Yüksek ses' },
    settings: 'Ayarlar',
    quality: 'Görüntü kalitesi',
    tiers: { auto: 'Otomatik', low: 'Düşük', medium: 'Orta', high: 'Yüksek', ultra: 'Ultra' },
    tune: 'Odaya göre ayarla',
    tuneHint: 'Mikrofon açıkken 12 saniye sürer.',
    tuneQuiet: 'Birkaç saniye sessiz kal',
    tuneSpeak: 'Şimdi normal sesinle konuş',
    tuneDone: 'Ayarlandı',
    tuneFailed: 'Sesin yeterince duyulmadı. Yaklaşıp yeniden dene.',
    cancel: 'Vazgeç',
    chapters: { eye: 'Göz', iris: 'İris', passage: 'Geçit', universe: 'Evren', core: 'Öteki göz' },
    journey: 'Yolculuk',
    eyes: 'Gözler',
    planets: 'Gezegenler',
    leave: 'Ayrıl',
    home: 'Göze dön',
    drag: 'Sürükle dön · Yukarı kaydır yakınlaş',
    echoPulse: 'Yankı dalgası gönder',
    tour: 'Otopilot tur',
    tourStop: 'Turu durdur',
    capture: 'PNG kaydet',
    hideHud: 'Arayüzü gizle',
    showHud: 'Arayüzü göster',
    dropAudio: 'Evreni müziğinle canlandırmak için ses dosyasını bırak',
    zoomIn: 'Yakınlaş',
    zoomOut: 'Uzaklaş',
    noWebgl: 'Bu deneyim WebGL 2 gerektiriyor. Tarayıcında donanım hızlandırmayı aç ya da başka bir tarayıcı dene.',
    lost: 'Ekran kartı bağlantısı koptu.',
    reload: 'Yeniden yükle',
    language: 'Switch to English',
  },
  en: {
    enter: 'Scroll to go inside',
    loading: 'The eye is waking',
    micOn: 'Turn on microphone',
    micAsking: 'Waiting for permission',
    micLive: 'Listening',
    micOff: 'Turn off microphone',
    retry: 'Try again',
    private: 'Sound is analysed on your device and never recorded.',
    errors: {
      denied: 'Microphone access is off. Allow it from the address bar, or try the sounds.',
      missing: 'No microphone found. Connect one, or try the sounds.',
      busy: 'Another app is using the microphone. Close it and try again.',
      insecure: 'The microphone only opens over https or on localhost.',
      unsupported: 'This browser cannot analyse sound. You can still try the sounds.',
      failed: 'The microphone could not be opened. Try again.',
      lost: 'The microphone was disconnected.',
      embedded: 'This window does not allow microphones. Open the page in Chrome.',
    },
    microphone: 'Microphone',
    silent: (name) => `${name} sends no sound at all. It may be off, muted, or inside a closed laptop.`,
    silentTry: 'Choose another microphone:',
    demo: 'Sound & Music',
    sounds: {
      soft: 'Speak',
      loud: 'Speak loudly',
      snap: 'Snap',
      clap: 'Clap',
      auto: 'Start the show',
      stop: 'Stop the show',
      soundscapeOn: 'Space ambience: On',
      soundscapeOff: 'Space ambience: Off',
      loadMusic: 'Load music (MP3/WAV)',
      pauseMusic: 'Pause',
      resumeMusic: 'Resume',
      stopMusic: 'Stop',
    },
    heard: { snap: 'Snap', clap: 'Clap', beat: 'Beat', loud: 'Loud voice' },
    settings: 'Settings',
    quality: 'Picture quality',
    tiers: { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' },
    tune: 'Tune to this room',
    tuneHint: 'Takes 12 seconds with the microphone on.',
    tuneQuiet: 'Stay quiet for a few seconds',
    tuneSpeak: 'Now speak in your normal voice',
    tuneDone: 'Tuned',
    tuneFailed: 'Your voice was too faint. Move closer and try again.',
    cancel: 'Cancel',
    chapters: { eye: 'Eye', iris: 'Iris', passage: 'Passage', universe: 'Universe', core: 'The other eye' },
    journey: 'Journey',
    eyes: 'Eyes',
    planets: 'Planets',
    leave: 'Leave',
    home: 'Back to the eye',
    drag: 'Drag to orbit · Scroll up to zoom in',
    echoPulse: 'Send echo pulse',
    tour: 'Autopilot tour',
    tourStop: 'Stop tour',
    capture: 'Save PNG',
    hideHud: 'Hide HUD',
    showHud: 'Show HUD',
    dropAudio: 'Drop an audio file to drive the cosmos with your music',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    noWebgl: 'This experience needs WebGL 2. Turn on hardware acceleration or try another browser.',
    lost: 'The connection to the graphics card was lost.',
    reload: 'Reload',
    language: 'Türkçeye geç',
  },
}
