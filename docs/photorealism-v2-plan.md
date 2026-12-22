# IrisVerse V2 — Fotogerçekçi İnsan Gözü ve Sinematik Evren Geliştirme Planı

Bu plan, IrisVerse'ün hem açılış sahnesindeki **insan gözü (çerçeve, deri, göz pınarı, su hattı, kirpikler, sklera, kornea merceği ve iris)** hem de gözün içine girildikten sonraki **uzay, geçit, kara delik ve 5 gezegen** katmanlarını "AI/shader-art" görünümünden çıkarıp **Unreal MetaHuman / Pixar Eye / NASA-Interstellar VFX** gerçekçiliğine taşımak için hazırlanmıştır.

---

## 1. Mevcut Sürümün Dürüst Görsel Teşhisi

Ekran görüntüsü denetiminde (açık göz, bakış, yarım kırpma, kapalı kapak, iris yakın çekimi ve 5 gezegen) gerçekçiliği bozan 6 temel neden:

1. **İris insan gözü değil, yapay çiçek/mandala çıkartması (`reference/eye.webp`)**: Gerçek insan gözü anatomisi (pupillary ruff, zikzaklı collarette halkası, 3B örgü stroma/trabeculae lifleri, Fuchs kriptleri, kasılma kıvrımları ve yumuşak optik limbus) yok.
2. **Kornea merceği yansıması çizgi film gibi**: `src/fx/bake.ts` içindeki `studioTexture()` siyah çubuk dallı dikdörtgen bir kutu çiziyor ve bu kutu tam göz bebeğinin üstünde yapay duruyor. Fiziksel `IOR = 1.376` ön kamara kırılması, **korneal kaustik odaklama** ve gerçekçi yumuşak pencere/stüdyo HDRI yansıması yok.
3. **Göz çerçevesi ve derisi simli/plastik + kapalı kapak düz kahverengi zımpara**:
   - Mevcut fotoğraftaki aşırı keskin turuncu-bronz simli cilt parıltıları + `lidFragment`'taki `tw` sparkle deriyi simli makyaj/plastik gibi gösteriyor.
   - İç göz pınarındaki ıslak pembe-kırmızı **lacrimal caruncle** eksik (karanlık boşluk kalıyor).
   - Alt kapak su hattı (**waterline / tear meniscus**) yumuşak ıslak pembe mukoza yerine sert ince mavi-beyaz 2B çizgi gibi duruyor.
   - Kapalı göz kapağında (`eye-closed`) üst kapak katlanma gölgesi, cilt altı ışık geçişi (**Subsurface Scattering — SSS**) ve doğal deri altı ton geçişi eksik.
4. **Kirpikler ve sklera**:
   - Alt kirpikler ten üstüne yapışmış siyah tel tarak dişleri gibi duruyor; doğal 2–3 sıralı kök dizilimi, 3–5 tellik hafif kümeleşme (clumping) ve arkadan ışıklı yarı saydam uçlar (Marschner TT) yok.
   - Sklera damarları aşırı kalın ve turuncu boyanmış gibi duruyor; göz akında ıslak konjonktiva saydamlığı ve köşe pembe SSS geçişi zayıf.
5. **Gezegenler hâlâ prosedürel/oyuncak hissi veriyor**:
   - Düşük çözünürlüklü 3B gürültüyle üretilen kıtalar, lav çatlakları ve renkli mozaik fasetler gerçek jeoloji (hidrolik erozyon, gerçek krater havzaları, uydu bulut siklonları, Cassini gaz bantları) hissini vermiyor.
   - Atmosfer halkaları gerçek gezegen atmosferine göre aşırı kalın/neon halo gibi görünüyor.
6. **Uzay renk paleti aşırı neon ve yıldızlar iri**:
   - Yoğun neon pembe/mor/turkuaz nebula ve büyük bulanık yıldız topları sahneyi sinematik uzay yerine duvar kâğıdı gibi gösteriyor.

---

## 2. Araştırma Bulguları (Referans Alınan Endüstri Teknikleri)

- **Unreal Engine MetaHuman Eye & Pixar Eye Shader**:
  - Çok katmanlı anatomi: içbükey iris/pupilla tabanı + `IOR = 1.376` şeffaf kornea kubbesi + ayrı **tear line (`eye_edge`)** gözyaşı menisküsü şeridi + yüksek SSS'li **lacrimal caruncle** iç köşe dokusu.
  - **Corneal Caustics**: Kornea kubbesinden giren ışığın irisin karşı tarafında dinamik, sıcak bir hilal kaustik odaklaması oluşturması.
  - **Iris Parallax Occlusion Mapping (POM)**: 8–12 adımlı gerçek 3B lif/kript derinliği, ayrı renklendirilmiş **collarette** ve yumuşak mavi-gri saçılımlı **limbus** geçişi.
  - **Pre-Integrated Skin SSS + Thin Eyelid Translucency**: İnce göz kapağı kenarında sıcak hemoglobin kırmızısı ışık geçişi, gözenek/mikro-kırışıklık normali + yağ/mat pürüzlülük haritası.
  - **Marschner Hair/Lash Modeli**: R (birincil yansıma) + TT (arkadan ışıklı yarı saydam sıcak kenar) + TRT (ikincil yansıma) ile tel gibi değil canlı kirpikler.
- **NASA / Solar System Scope CC0 + Bruneton Fiziksel Uzay Render'ı**:
  - Saf düşük frekanslı 3B noise yerine **yüksek çözünürlüklü (2K/4K) PBR gezegen haritaları** (gerçek uydu/erozyon topografyası, albedo, normal/bump, ocean specular, ayrı dönen bulut haritası, gece ışıkları).
  - Kalın neon halo yerine yüzeyin %3–5'i inceliğinde, fiziksel Rayleigh + Mie faz fonksiyonlu keskin atmosfer şeridi.
  - İğne ucu keskinliğinde yüksek dinamik aralıklı yıldız alanı + bastırılmış, derin karanlıklı James Webb / Interstellar nebula paleti.

---

## 3. Fazlı Geliştirme Planı (V2)

### Faz 1 — Fotogerçekçi İnsan Gözü Varlık & Doku Hattı
**Hedef:** AI çiçekli/simli kaynak dokuların yerine %100 gerçekçi insan gözü anatomisine uygun yüksek çözünürlüklü PBR haritalar üretmek.

- **İnsan İrisi Haritaları (`2048×2048` albedo + height/POM + collarette/limbus maskesi)**:
  - Gerçek insan irisi anatomisi: koyu kadife **pupillary ruff**, kabarık zikzaklı **collarette**, derin 3B radial **trabeculae/stroma** lifleri, koyu **Fuchs kriptleri**, konsantrik **kasılma kıvrımları (contraction furrows)** ve doğal melanin renk dağılımı.
  - Kozmik katman artık yüzeyde yapay çıkartma gibi durmaz; **irisin derin stroma liflerinin altında gizlenir** ve yalnızca sesle veya içeri doğru kaydırırken organik biçimde parlayarak uyanır.
- **Temizlenmiş Cilt, Kapak ve Göz Pınarı PBR Haritaları (`scripts/bake-textures.py`, `scripts/bake-lid.py`)**:
  - Aşırı keskin/simli AI artefaktlarının giderilmesi, gözenek ve ince deri çizgisi normal/roughness haritası üretimi.
  - **Sklera haritası (`2048×2048`)**: Doğal fildişi-beyaz ton, köşelere doğru ince kademeli pembe vasküler sıcaklık, kalın turuncu çizgiler yerine çok ince gerçekçi kırmızı-pembe kılcal damar ağı.
- **Gerçekçi Stüdyo/Pencere HDRI (`src/fx/bake.ts`)**:
  - Siyah çubuk dallı kutu pencerenin tamamen kaldırılması; yerine yumuşak kenarlı yüksek dinamik aralıklı gerçekçi pencere + yumuşak stüdyo dolgu ışığı (catchlight göz bebeğinin üstüne değil doğal üst-sağ kornea kubbesine oturur).

---

### Faz 2 — İnsan Gözü Merceği (Kornea Optiği), 3B İris POM ve Sklera SSS
**Hedef:** Göz küresini ve merceğini yakından bakıldığında bile gerçek insan gözünden ayırt edilemeyecek optik doğruluğa ulaştırmak.

- **Kornea Merceği (`src/eye/iris.glsl.ts`, `src/eye/surface.glsl.ts`)**:
  - Fiziksel `IOR = 1.376` ön kamara kırılması + göz döndükçe iris kenarında gerçekçi optik büyüme ve derinlik kayması.
  - **Dinamik Korneal Kaustik**: Ana ışık kaynağının karşı tarafında irisin liflerini sıcak, gerçekçi biçimde aydınlatan odaklanmış ışık hilali.
  - **Çift Purkinje Yansıması**: Parlak, keskin birincil kornea yansıması + göz bebeği/mercek derinliğinden gelen çok hafif, sıcak ikincil iç yansıma (göz bebeğini bozmadan optik derinlik verir).
  - **Gerçekçi Limbus**: Skleranın korneanın üzerine yarı saydam kaydığı, hafif mavi-gri saçılımlı doğal geçiş.
- **3B İris Derinliği (8–12 Adımlı POM)**:
  - Yükseklik haritası üzerinde gerçek parallax occlusion + kendi kendine mikro-gölgelendirme (stroma liflerinin yan yüzleri ışığı yakalar, kript çukurları karanlık kalır).
  - Ses/alkışla göz bebeği açılırken liflerin elastik sıkışması ve alt katmandaki altın/kozmik enerjinin lif aralarından doğal sızması.
- **Sklera SSS & Islak Konjonktiva**:
  - Göz akında kırmızımsı doku altı saçılımı (SSS), üst kapak ve kirpiklerden düşen yumuşak ortam gölgesi, doğal ince konjonktiva nem parıltısı.

---

### Faz 3 — Göz Çerçevesi, Göz Derisi SSS, Göz Pınarı (Caruncle), Gözyaşı Menisküsü ve Kirpikler
**Hedef:** Gözü çevreleyen deri, kapak, iç köşe ve kirpikleri gerçek makro portre fotoğrafı kalitesine çekmek.

- **Göz Derisi & Kapak Shader'ı (`src/eye/surface.glsl.ts`, `src/eye/geometry.ts`)**:
  - Yapay glitter/sim (`tw` sparkle) tamamen kaldırılır.
  - **Pre-Integrated Skin SSS + İnce Kapak Yarı Saydamlığı**: Kapak kenarına doğru incelen deride sıcak kırmızımsı ışık geçişi.
  - **Kapalı Kapak Gerçekçiliği**: Tek renk düz kahverengi zımpara görünümü yerine gerçekçi üst kapak katlanma çizgisi (palpebral crease) gölgesi, göz küresinin alttan yaptığı yumuşak hacim ışığı, çok ölçekli deri gözenekleri + ince yatay kapak kırışıklıkları ve doğal sebum/yağ mikro-parıltısı (çift loblu cilt specular: geniş mat lob + ince ıslak yağ lobu).
- **İç Göz Pınarı (`Lacrimal Caruncle` & `Plica Semilunaris`)**:
  - Medial canthus bölgesinde yüksek SSS'li, ıslak, pembe-kırmızı anatomik doku ve yumuşak geçişli gölge.
- **3B Gözyaşı Menisküsü ve Su Hattı (`Waterline / Tear Line`)**:
  - Sert mavi-beyaz 2B çizgi kaldırılır; yerine alt ve üst kapak iç kenarında **ıslak pembe meibomian kenarı** + göz küresiyle kapağı birleştiren ince, kavisli, `roughness ~ 0.02` **3B gözyaşı menisküsü şeridi** (kırpma sırasında kapakla birlikte hareket eder).
- **Doğal Kirpikler (Marschner + Clumping)**:
  - Fotoğraftaki donuk çift kirpik izlerinin temizlenmesi; 2–3 kademeli kök satırı, 3–5 tellik organik **kümeleşme (clumping)**, kök-uç kalınlık ve eğrilik çeşitliliği.
  - **Marschner R + TT gölgelendirme**: Köşelerde sıcak koyu kahve ışık geçirgenliği + makro lens alan derinliğine göre kirpik uçlarında doğal yumuşama.

---

### Faz 4 — Fotogerçekçi 5 Gezegen (2K/4K Gerçek PBR Haritalar + İnce Fiziksel Atmosfer)
**Hedef:** Gezegenleri prosedürel "oyuncak/shader" görünümünden çıkarıp NASA/sinema VFX düzeyine taşımak.

- **Yüksek Çözünürlüklü PBR Gezegen Haritaları (`public/textures/planets/*.webp`)**:
  - Açık kaynak CC0 / NASA uydu verilerinden veya yüksek çözünürlüklü jeolojik fırınlama betiğinden üretilmiş 2K/4K equirectangular PBR haritalar (albedo, normal/height, roughness/specular, cloud alpha, night/emissive).
- **Fiziksel İnce Atmosfer (`airFragment` yeniden yazımı)**:
  - Şişkin neon halo yerine gerçek gezegen ölçeğine uygun **ince (%3–5 kalınlık), keskin Rayleigh mavi/kehribar atmosfer bandı**, gün batımı kızıllığı ve güneş tarafında ince Mie parıltısı.
- **5 Gezegenin Sinematik Yeniden Tasarımı**:
  1. **Zümrüt (Viridian)**: Gerçekçi yüksek çözünürlüklü kıta-okyanus PBR dokusu, ince okyanus güneş yansıması, yüksek çözünürlüklü ayrı dönen 3B uydu bulut küresi + yumuşak bulut gölgesi, ince gerçekçi mavi atmosfer, gece yüzünde ince sıcak-turkuaz biyolüminesans ağı.
  2. **Kor (Ember)**: Gerçekçi yüksek çözünürlüklü kraterli/erozyonlu koyu bazalt/volkanik kabuk + çok ince, derin tektonik yarıklardan sızan gerçekçi blackbody magma + ince kül dumanı.
  3. **Ametist (Amethyst)**: Cassini/Jüpiter kalitesinde yüksek çözünürlüklü türbülanslı gaz bantları + fırtına ovaları, ince yarı saydam buz halkası + çift yönlü keskin gezegen/halka gölgeleri.
  4. **Ayna (Mirror)**: Renkli mozaik görünümü yerine **koyu obsidiyen-buzul kuvars** (çatlaklı buzul yüzeyi + ince prizmatik kırılma + karanlık ayna yansımaları + sesle parlayan ince altın damarlar).
  5. **Yankı (Echo)**: Hassas işlenmiş koyu fırçalanmış titanyum/grafit küre + ince, keskin optik ses dalgası halkası (kağıt şerit hissi olmadan, lazer inceliğinde ışık çizgisi + mikro parçacıklar).

---

### Faz 5 — Sinematik Uzay Estetiği (Interstellar / James Webb Paleti), Kara Delik ve Geçit
**Hedef:** Aşırı neon pembe/mor duvar kâğıdı görünümünü sinematik, gerçekçi ve görkemli derin uzaya dönüştürmek.

- **Gerçekçi Yıldız Alanı**: Dev bulanık beyaz toplar kaldırılır; **iğne ucu keskinliğinde** binlerce soluk yıldız + çok az sayıda gerçekçi tayf renkli parlak yıldız + ince Samanyolu toz kuşağı.
- **Sinematik Nebula Paleti**: Aşırı doygun neon pembe/mor yerine derin uzay siyahı, sıcak kahverengi-kehribar kozmik toz bulutları, derin lacivert derinlik ve ince altın/mavi iyonize kenarlar.
- **Kara Delik ("Öteki Göz") & İnce Metalik Halkalar**:
  - Saf siyah olay ufku, jilet keskinliğinde ince foton halkası, sıcak gerçekçi Interstellar plazma akresyon diski (yeni insan irisi dokusuyla organik bütünleşen).
  - Armillary halkalarının kalın sarı ızgara görünümünden kurtarılıp **ince, zarif, koyu antika pirinç/titanyum astronomi halkalarına** çekilmesi.
- **Göz Bebeği Geçidi**: Gerçekçi insan irisi liflerinin göz bebeğine yaklaştıkça derin karanlık optik bir tünele, oradan yıldızlara akıcı biçimde açılması.

---

### Faz 6 — Makro Kamera Optiği, Performans ve Tam Doğrulama
- **Göz Sahnesi Makro Alan Derinliği**: İris ve kornea jilet gibi netken, çok yakın kirpik uçları ve burun kenarında doğal makro lens yumuşaklığı.
- **Test ve Performans Güncellemesi**:
  - `tests/browser.ts` piksel eşiklerinin yeni gerçekçi insan gözüne göre güncellenmesi (göz kapağı tam kapanma, göz bebeği siyahlığı, sesle genişleme, geri kaydırma doğruluğu korunur).
  - `npm run typecheck`, `npm test` (29/29), `npm run build`, `npm run test:browser` ve `node tests/performance.ts` (60+ FPS) tam doğrulama.
