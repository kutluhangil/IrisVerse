# IrisVerse — Grafik, Render ve Gerçekçilik Geliştirme Planı

Bu plan, IrisVerse'ün özellikle göz bebeğinden içeri girildikten sonraki evren, gezegenler, kara delik ("öteki göz"), kristal geçit ve genel render hattını fotogerçekçi ve sinematik bir düzeye çıkarmak için hazırlanmıştır.

Tüm fazlar mevcut `low / medium / high / ultra` kalite kademelerine ve `Governor` 60 FPS bütçesine uyumlu kalır; mevcut 29 birim testi ve Chrome WebGL 2 E2E testleri (`tests/browser.ts`) korunur.

---

## Mevcut Render Hattı Teşhisi

Kod ve shader incelemesinde (`src/universe/cosmos.glsl.ts`, `src/universe/Universe.tsx`, `src/universe/passage.glsl.ts`, `src/universe/crystal.glsl.ts`, `src/fx/Post.tsx`, `src/fx/bake.ts`, `src/core/quality.ts`) öne çıkan 6 temel görsel darboğaz:

1. **Gezegen aydınlatması PBR değil**: `planetFragment` tek yönden basit Lambert + `pow(..., 42)` Phong specular kullanıyor; GGX microfacet BRDF, Fresnel-Schlick, yüzey pürüzlülük haritası ve terminator (gün/gece sınırı) Rayleigh kızıllığı yok.
2. **Yakın çekimde doku yumuşaklığı**: `noiseVolume(64)` yalnızca `64³` boyutunda. Gezegene odaklanıldığında (`3.5` yarıçap mesafe) trilinear interpolasyon yüzünden yüzeyler yumuşak/plastik görünüyor; gerçek vertex displacement (Echo hariç) yok.
3. **Bulut ve atmosfer düz katmanlı**: Viridian bulutları yüzey shader'ı içinde boyanıyor — ayrı dönen 3B bulut küresi ve yere düşen bulut gölgesi yok. `airFragment` ise tek renkli basit bir `BackSide` halo; fiziksel Rayleigh/Mie saçılımı ve aerial perspective yok.
4. **Halka ve kara delik derinliği sınırlı**: Amethyst halkası gezegene gölge düşürüyor ama gezegenin kendi gölgesi halkanın üzerine düşmüyor. Kara delik (`holeFragment`) tek düzlem kesişimli ince bir disk; 3B hacimsel kalınlık, blackbody sıcaklık gradyanı ve çift foton halkası yok. Armillary halkaları 2B düz şerit (`RingGeometry`).
5. **Nebula çözünürlüğü ve derinlik**: `high` kademesinde `nebulaScale = 0.34` + bulanıklaştıran `softenFragment`, uzay arka planını yer yer çamurlaştırıyor. Yakın alan 3B kozmik toz parçacıkları olmadığı için kamera hareketinde derinlik/ölçek hissi zayıf.
6. **Tone mapping ve post-processing**: `Finish` içindeki `shoulder = 0.72` eğrisi yüksek dinamik aralıklı lav, foton halkası ve nebula parlaklıklarında sinematik doygunluk geçişini yeterince korumuyor.

---

## Fazlı Uygulama Planı

### Faz 1 — Render Çekirdeği, Yüksek Detay Gürültü ve PBR Işık Kitaplığı
**Hedef:** Tüm evren shader'larının yaslanacağı fiziksel ışık, yüksek frekanslı prosedürel detay ve sinematik renk hattını kurmak.

- **`src/glsl/common.ts`**:
  - Fiziksel PBR yardımcı fonksiyonları: `ggxSpecular(n, v, l, roughness, f0)`, `fresnelSchlick`, `rayleighTwilight` (terminator gün batımı geçişi), `blackbody(t)` (fiziksel sıcaklık renk eğrisi — lav, yıldız ve akresyon diski için).
  - Yüksek frekanslı analitik detay gürültüsü (`detailNoise3` / 4-5 oktavlı hibrit `noise3` + hash tabanlı mikro-detay) — gezegenlere 3.5 yarıçap yaklaştığında bile jilet gibi yüzey dokusu.
- **`src/fx/bake.ts` & `src/core/quality.ts`**:
  - `high` ve `ultra` kademelerinde daha yüksek kaliteli prosedürel gürültü ve artırılmış detay bütçesi (`nebulaScale`, gezegen segment sayısı, star/shard bütçesi).
- **`src/fx/Post.tsx`**:
  - Göz bölümündeki cilt tonlarını koruyup (`uCosmos = 0`), uzaya geçildikçe (`uCosmos -> 1`) devreye giren **AgX-benzeri hibrit sinematik tone mapping**.
  - Uzayda parlak çekirdekler için dengeli HDR bloom + isteğe bağlı çok hafif anamorfik lens ışıltısı (göz sahnesini etkilemez).

**Doğrulama:** `npm run typecheck`, `npm test`, `npm run build`, `node tests/performance.ts` baz ölçüm.

---

### Faz 2 — Beş Gezegenin Fotogerçekçi Yeniden İnşası
**Hedef:** Gezegenleri plastik prosedürel kürelerden çıkıp sinematik, yakından incelenebilir dünyalara dönüştürmek.

- **Ortak Gezegen Motoru (`src/universe/Universe.tsx`, `src/universe/cosmos.glsl.ts`)**:
  - `high/ultra` kademesinde küre çözünürlüğü `96 -> 144` + gezegene özel kontrollü vertex displacement.
  - **Fiziksel Atmosfer (`airFragment` + yüzey içi aerial perspective)**:
    - Gündüz limb saçılımı + terminator'da kızıl/turuncu Rayleigh alacakaranlığı + kara delik yönünde Mie ileri saçılım parıltısı.
    - Yüzey kenarında atmosfer içinden geçiş renk harmanı (aerial perspective).
  - **Yerel yörünge mikro-detayı**: Her gezegenin ölçeğini hissettiren hafif yerel öğe (köz kıvılcımları, kutup aurorası, çoban uydusu vb.).
- **Gezegen Bazlı İyileştirmeler**:
  1. **Kor (`Ember`)**: Soğumuş pahoehoe bazalt kabuk kıvrımları, krater/kaldera kabartması, 3 katmanlı blackbody magma (beyaz-sarı çekirdek → turuncu → koyu kırmızı soğuyan kenar), akan lav animasyonu, alttan lav ışığıyla aydınlanan ince volkanik kül/duman katmanı.
  2. **Zümrüt (`Viridian`)**: Çok katmanlı batimetri (derin okyanus → turkuaz kıyı şelfi → kara biyomları → karlı dağ sırtları → kutup buzulu), okyanus mikro-dalga GGX güneş parıltısı, **ayrı dönen 3B bulut küresi + yüzeye düşen gerçek paralaks bulut gölgesi + gün batımı bulut kızıllığı**, gece tarafında sesle nabız atan organik biyolüminesans ağı ve kutup aurorası.
  3. **Ametist (`Amethyst`)**: Diferansiyel enlem rüzgârları, Kelvin-Helmholtz türbülanslı çoklu fırtına gözleri, bulut katmanı derinliği; **çift yönlü gerçek halka gölgesi** (gezegenin halka üzerine düşürdüğü keskin gölge + halkanın gezegene düşürdüğü Cassini/Encke yarıklı çok bantlı gölge), Mie ileri saçılımlı buz/toz halkaları ve halka içi ışıltı.
  4. **Ayna (`Mirror`)**: Gerçek **3B kristal faset çıkıntıları** (silüet artık düz yuvarlak değil keskin kesilmiş taş), **RGB kromatik dispersiyonlu kırılma** (R/G/B ayrı IOR), derin paralaks iç kristal damarları, altın kenar damarları ve Fresnel iç yansıma.
  5. **Yankı (`Echo`)**: Gerçek **anizotropik oluklu metal BRDF** (plak olukları ışıkta kelebek parlama verir), keskin kabartmalı ses olukları; `VoiceRing` için nokta bulutunun yanında ışıklı akışkan dalga şeridi (ribbon) ve taze ses anında parlama dalgası.

**Doğrulama:** Her 5 gezegene odaklanarak görsel kontrol + `node tests/browser.ts journey`.

---

### Faz 3 — Kara Delik ("Öteki Göz"), 3B Armillary Halkaları ve Kristal Kuşak
**Hedef:** Yolculuğun finalindeki kara deliği Interstellar/Gargantua kalitesinde, göz metaforunu koruyan bir odak noktasına dönüştürmek.

- **Volumetrik Kara Delik (`holeFragment` in `src/universe/cosmos.glsl.ts`)**:
  - Tek düzlem kesişimi yerine 3B dikey kalınlıklı çok katmanlı akresyon plazması.
  - Fiziksel blackbody sıcaklık gradyanı (iç ISCO kenarında mavi-beyaz sıcak plazma → altın-amber → dışta koyu kızıl toz) + iris lif dokusunun plazma girdabına organik kaynaşması.
  - Keskin **çift foton halkası** (n=1 ve n=2 Einstein halkası) ve daha belirgin relativistik Doppler renk/parlaklık kayması.
  - Merceklenen arka planda çok katmanlı yıldız yayları (Einstein halkası etrafında gerilen yıldızlar).
- **3B Armillary Halkaları (`Universe.tsx`, `cosmos.glsl.ts`)**:
  - Düz 2B `RingGeometry` yerine gerçek kalınlıklı pahlı 3B halka geometrisi, PBR pirinç metalikliği, derin oymalı derece çizgileri ve kara delik ışığından speküler yansıma.
- **Kristal Asteroit Kuşağı (`crystal.glsl.ts`, `geometry.ts`)**:
  - Çoklu kristal/kaya formu varyasyonu, kara delikten sıcak rim ışığı, kuşak boyunca ince kozmik toz izi.

**Doğrulama:** `core` (progress = 1) istasyonunda görsel ve FPS kontrolü.

---

### Faz 4 — Yüksek Çözünürlüklü Volumetrik Nebula ve Fiziksel Yıldız Alanı
**Hedef:** Uzay arka planını bulanık düşük çözünürlüklü sisten çıkarıp James Webb derinliğinde keskin ve katmanlı bir kozmosa dönüştürmek.

- **Nebula (`Universe.tsx`, `cosmos.glsl.ts`)**:
  - `nebulaScale` artışı (`high: 0.48`, `ultra: 0.60`), kenar koruyucu yumuşatma (`softenFragment` bilateral/smart filter) ve daha temiz dither.
  - Karanlık toz sütunları (dark dust lanes) + parlak iyonize gaz kenarları (rim-lit ionization fronts) + 2 adımlı kendi gölgelendirmesi (self-shadowing).
- **Yıldız Alanı & 3B Uzay Tozu (`geometry.ts`, `cosmos.glsl.ts`)**:
  - Gerçek O/B/A/F/G/K/M tayf sıcaklıklarına uygun yıldız renkleri ve büyüklük dağılımı.
  - Arka planda belirgin eğik galaktik toz/yıldız kuşağı.
  - Parlak yıldızlarda ince renkli Airy halkası + kromatik kırınım çizgileri.
  - Kamera etrafında süzülen, derinlik ve hareket ölçeği veren **3B yakın alan kozmik toz parçacıkları**.

**Doğrulama:** Uzayda serbest gezinme + `tests/performance.ts` ile nebula adım maliyeti kontrolü.

---

### Faz 5 — Kristal Geçit (Göz Bebeği Tüneli) Sinematik Derinliği
**Hedef:** Gözden uzaya geçişi sıradan bir tünelden çıkarıp nefes kesen, hacimsel bir optik yolculuğa çevirmek.

- **`src/universe/passage.glsl.ts` & `src/universe/crystal.glsl.ts`**:
  - Tünel duvarlarında çok katmanlı derinlik paralaksı ve lif normal haritası.
  - Uzak evrenden göz bebeğine doğru sızan **hacimsel ışık huzmeleri (volumetric light shafts / god-rays)**.
  - Büyüyen iris kristallerinde **RGB kromatik dispersiyon** (prizmatik ışık kırılması) ve zenginleştirilmiş prizma kümeleri.
  - Göz bebeği eşiğinde (`progress 0.42–0.62`) hafif hız çizgileri (warp motes) ve akıcı ışık adaptasyonu.

**Doğrulama:** `progress` 0.25 → 0.70 arası kesintisiz geçiş kontrolü + `journey` E2E testi.

---

### Faz 6 — Göz Mikro-Gerçekçiliği, Performans Ayarı ve Tam Doğrulama
**Hedef:** Gözün açılış sahnesini mevcut tüm piksel testlerini koruyarak daha da keskinleştirmek ve tüm sistemi 60 FPS'te mühürlemek.

- **`src/fx/bake.ts` & `src/eye/`**:
  - `detailTexture` çözünürlüğü `high/ultra`'da `1024 -> 2048` (iris lifleri yakın çekimde daha keskin).
  - `studioTexture` (kornea yansıması) kontrast ve pencere ışık detayının ince güçlendirilmesi (göz bebeğinin `< 3% lit` siyahlık testini bozmadan).
  - Alt kapak yaş menisküsü (tear meniscus) ve sklera mikro-nem parıltısı ince ayarı.
- **Tam Doğrulama Paketi**:
  - `npm run typecheck`
  - `npm test` (29/29 birim testi)
  - `npm run build`
  - `npm run test:browser` (tüm Chrome WebGL 2 grupları: `eye`, `mic`, `inputs`, `denied`, `journey`)
  - `node tests/performance.ts high` ve `ultra` (M6 üzerinde akıcı 60+ FPS doğrulaması)

---

## Önerilen Uygulama Sırası ve Öncelik

En büyük görsel farkı ilk andan görmek için **Faz 1 → Faz 2 (Gezegenler) → Faz 3 (Kara Delik & Halkalar) → Faz 4 (Nebula & Yıldızlar) → Faz 5 (Geçit) → Faz 6 (Göz & Tam Doğrulama)** sırası izlenir. Her faz sonunda canlı `localhost:5173` üzerinde görsel kontrol yapılıp sonraki faza geçilir.
