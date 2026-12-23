import { Color } from 'three'
import type { Lang } from '../ui/text.ts'
import type { FocusId, PlanetId } from '../universe/catalog.ts'
import { shared } from './uniforms.ts'

export type EyeId = 'hazel' | 'sapphire' | 'amber' | 'violet' | 'heterochromia'
export const EYE_IDS: readonly EyeId[] = ['hazel', 'sapphire', 'amber', 'violet', 'heterochromia']

export interface WorldSkin {
  name: Record<Lang, string>
  note: Record<Lang, string>
  telemetry: Record<Lang, readonly [string, string][]>
  air: readonly [number, number, number]
  /** Color grade multiplied onto the planet's base albedo (1,1,1 = canonical Hazel look). */
  surfaceTint: readonly [number, number, number]
  /** Hue accent for fissures, aurora, rings, plasma & Chladni waves. */
  accentTint: readonly [number, number, number]
}

export interface EyeRealm {
  id: EyeId
  /** 0 Kerr Black Hole, 1 Cryo-Pulsar, 2 Helios Supergiant + Dyson, 3 Quantum White Hole, 4 Binary Black Holes. */
  coreKind: 0 | 1 | 2 | 3 | 4
  eyeName: Record<Lang, string>
  realmName: Record<Lang, string>
  irisFile: string
  dataFile: string
  thumbFile: string
  skinTint: readonly [number, number, number]
  lashTint: readonly [number, number, number]
  scleraTint: readonly [number, number, number]
  goldLight: readonly [number, number, number]
  tintA: readonly [number, number, number]
  tintB: readonly [number, number, number]
  tintC: readonly [number, number, number]
  armillaryTint: readonly [number, number, number]
  core: {
    name: Record<Lang, string>
    note: Record<Lang, string>
    telemetry: Record<Lang, readonly [string, string][]>
  }
  worlds: Record<PlanetId, WorldSkin>
  audio: {
    sub: number
    chords: Record<FocusId | 'space', readonly [number, number, number]>
    chimes: readonly number[]
  }
}

export const realms: Record<EyeId, EyeRealm> = {
  hazel: {
    id: 'hazel',
    coreKind: 0,
    eyeName: { tr: 'Zümrüt Ela', en: 'Emerald Hazel' },
    realmName: { tr: 'Obsidyen Tekillik', en: 'Obsidian Singularity' },
    irisFile: 'textures/iris.webp',
    dataFile: 'textures/iris-data.webp',
    thumbFile: 'textures/eyes/hazel-thumb.webp',
    skinTint: [1.0, 1.0, 1.0],
    lashTint: [1.0, 1.0, 1.0],
    scleraTint: [1.0, 1.0, 1.0],
    goldLight: [1.0, 0.62, 0.22],
    tintA: [1.0, 0.66, 0.28],
    tintB: [0.24, 0.82, 0.96],
    tintC: [0.10, 0.16, 0.30],
    armillaryTint: [0.76, 0.54, 0.28],
    core: {
      name: { tr: 'Öteki Göz', en: 'The Other Eye' },
      note: {
        tr: 'Işığı büken tekillik. Çok yaklaşırsan bir sonraki göze geçersin.',
        en: 'A light-bending singularity. Dive close to emerge through the next eye.',
      },
      telemetry: {
        tr: [['Tür', 'Kerr-Schwarzschild'], ['Disk', 'Akresyon + 2 jet'], ['Foton halkası', 'n=1 & n=2']],
        en: [['Class', 'Kerr-Schwarzschild'], ['Disc', 'Accretion + 2 jets'], ['Photon ring', 'n=1 & n=2']],
      },
    },
    worlds: {
      ember: {
        name: { tr: 'Kor', en: 'Ember' },
        note: { tr: 'Kalın sesler çatlaklarını parlatır ve köz püskürtür.', en: 'Low notes light its fissures and lift embers.' },
        telemetry: {
          tr: [['Tür', 'Volkanik bazalt'], ['Yüzey', '1.480 K'], ['Rezonans', 'Bas · 40–180 Hz']],
          en: [['Class', 'Volcanic basalt'], ['Surface', '1,480 K'], ['Resonance', 'Bass · 40–180 Hz']],
        },
        air: [1.0, 0.36, 0.10],
        surfaceTint: [1.0, 1.0, 1.0],
        accentTint: [1.0, 0.45, 0.12],
      },
      viridian: {
        name: { tr: 'Zümrüt', en: 'Viridian' },
        note: { tr: 'Konuşunca gece yüzü ışıldar; bulutlarında şimşek çakar.', en: 'Its night side glows as you speak; storms flash in its clouds.' },
        telemetry: {
          tr: [['Tür', 'Okyanus ötegezegeni'], ['Yüzey', '289 K'], ['Uydu', '1 (tutulmalı)']],
          en: [['Class', 'Oceanic exoplanet'], ['Surface', '289 K'], ['Moon', '1 (eclipsing)']],
        },
        air: [0.15, 0.85, 0.80],
        surfaceTint: [1.0, 1.0, 1.0],
        accentTint: [0.08, 0.92, 0.78],
      },
      amethyst: {
        name: { tr: 'Ametist', en: 'Amethyst' },
        note: { tr: 'Buz kayalarıyla dolu halkaları şıklatmayla dalgalanır.', en: 'Its icy ring boulders ripple on every snap.' },
        telemetry: {
          tr: [['Tür', 'Halkalı gaz devi'], ['Halkalar', 'Cassini & Encke'], ['Uydu', 'Çoban uydu']],
          en: [['Class', 'Ringed gas giant'], ['Rings', 'Cassini & Encke'], ['Moon', 'Shepherd moon']],
        },
        air: [0.60, 0.30, 1.0],
        surfaceTint: [1.0, 1.0, 1.0],
        accentTint: [0.95, 0.68, 0.44],
      },
      mirror: {
        name: { tr: 'Ayna', en: 'Mirror' },
        note: { tr: 'İrisindeki kristallerle aynı taştan; evreni kırarak yansıtır.', en: 'Cut from the iris stone; refracts the cosmos around it.' },
        telemetry: {
          tr: [['Tür', 'Obsidyen kristal'], ['Kırılma', 'RGB prizma'], ['Rezonans', 'Tiz & şıklatma']],
          en: [['Class', 'Obsidian crystal'], ['Refraction', 'RGB prism'], ['Resonance', 'Treble & snaps']],
        },
        air: [0.60, 0.85, 1.0],
        surfaceTint: [1.0, 1.0, 1.0],
        accentTint: [1.0, 0.68, 0.28],
      },
      echo: {
        name: { tr: 'Yankı', en: 'Echo' },
        note: { tr: 'Halkası senin sesin; yüzeyi ses dalgalarıyla titrer.', en: 'Its ring is your voice; Chladni waves ripple across its shell.' },
        telemetry: {
          tr: [['Tür', 'Akustik titanyum'], ['Desen', '3B Chladni'], ['Hafıza', 'Canlı ses izi']],
          en: [['Class', 'Acoustic titanium'], ['Pattern', '3D Chladni'], ['Memory', 'Live voice trace']],
        },
        air: [1.0, 0.70, 0.35],
        surfaceTint: [1.0, 1.0, 1.0],
        accentTint: [1.0, 0.68, 0.26],
      },
    },
    audio: {
      sub: 36.71,
      chords: {
        space: [73.42, 110.0, 164.81],
        ember: [55.0, 82.41, 116.54],
        viridian: [65.41, 98.0, 146.83],
        amethyst: [61.74, 92.5, 185.0],
        mirror: [82.41, 164.81, 246.94],
        echo: [73.42, 110.0, 220.0],
        core: [36.71, 73.42, 110.0],
      },
      chimes: [293.66, 329.63, 440.0, 587.33, 659.25, 880.0],
    },
  },

  sapphire: {
    id: 'sapphire',
    coreKind: 1,
    eyeName: { tr: 'Buzul Safir', en: 'Glacial Sapphire' },
    realmName: { tr: 'Kriyo-Pulsar', en: 'Cryo-Pulsar' },
    irisFile: 'textures/eyes/sapphire-iris.webp',
    dataFile: 'textures/eyes/sapphire-data.webp',
    thumbFile: 'textures/eyes/sapphire-thumb.webp',
    skinTint: [0.97, 0.99, 1.05],
    lashTint: [0.76, 0.80, 0.88],
    scleraTint: [0.97, 0.99, 1.03],
    goldLight: [0.38, 0.86, 1.0],
    tintA: [0.44, 0.88, 1.0],
    tintB: [0.76, 0.92, 1.0],
    tintC: [0.04, 0.14, 0.30],
    armillaryTint: [0.78, 0.86, 0.96],
    core: {
      name: { tr: 'Kriyo-Pulsar', en: 'Cryo-Pulsar' },
      note: {
        tr: 'Hızla dönen manyetik nötron yıldızı. Yaklaşırsan sonraki göze geçersin.',
        en: 'A rapidly spinning magnetic neutron star. Dive close to slip into the next eye.',
      },
      telemetry: {
        tr: [['Tür', 'Milisaniye pulsarı'], ['Manyetik alan', '10¹² Gauss'], ['Işınlar', 'İkiz kutup feneri']],
        en: [['Class', 'Millisecond pulsar'], ['Magnetosphere', '10¹² Gauss'], ['Beams', 'Twin polar lighthouse']],
      },
    },
    worlds: {
      ember: {
        name: { tr: 'Buzul', en: 'Glacia' },
        note: { tr: 'Çatlak buz kabuğu altında kriyo-volkanik turkuaz yarıklar parlar.', en: 'Cryo-volcanic turquoise vents glow beneath fractured glacial crust.' },
        telemetry: {
          tr: [['Tür', 'Kriyo-volkanik'], ['Yüzey', '112 K'], ['Aktivite', 'Buz plazma gayzeri']],
          en: [['Class', 'Cryo-volcanic'], ['Surface', '112 K'], ['Activity', 'Ice-plasma geysers']],
        },
        air: [0.24, 0.86, 1.0],
        surfaceTint: [0.58, 0.86, 1.18],
        accentTint: [0.20, 0.92, 1.0],
      },
      viridian: {
        name: { tr: 'Borealis', en: 'Borealis' },
        note: { tr: 'Kutup ışıklarıyla sarılı buz okyanusu ve tutulmalı buz uydusu.', en: 'Frozen archipelago draped in polar auroras and an icy moon.' },
        telemetry: {
          tr: [['Tür', 'Arktik okyanus'], ['Yüzey', '238 K'], ['Aurora', 'Sürekli manyetik']],
          en: [['Class', 'Arctic ocean'], ['Surface', '238 K'], ['Aurora', 'Continuous magnetic']],
        },
        air: [0.36, 0.94, 0.96],
        surfaceTint: [0.76, 0.96, 1.15],
        accentTint: [0.32, 0.96, 1.0],
      },
      amethyst: {
        name: { tr: 'Kuvars', en: 'Quartz' },
        note: { tr: 'Gümüş-safir buz halkalı soğuk dev ve 850 buzul kaya parçası.', en: 'Silver-sapphire ice giant encircled by 850 drifting glacial boulders.' },
        telemetry: {
          tr: [['Tür', 'Buz devi'], ['Halkalar', 'Safir kristal kuşağı'], ['Uydu', 'Buzul çoban']],
          en: [['Class', 'Ice giant'], ['Rings', 'Sapphire crystal belt'], ['Moon', 'Glacial shepherd']],
        },
        air: [0.46, 0.78, 1.0],
        surfaceTint: [0.68, 0.88, 1.20],
        accentTint: [0.56, 0.88, 1.0],
      },
      mirror: {
        name: { tr: 'Kırık Ayna', en: 'Frost Mirror' },
        note: { tr: 'Elmas buz yüzeyi pulsar ışınlarını prizmatik maviye kırar.', en: 'Diamond-ice facets refract pulsar beams into crisp arctic prisms.' },
        telemetry: {
          tr: [['Tür', 'Safir elmas kabuk'], ['Kırılma', 'Kutup prizması'], ['Yansıma', '94% albedo']],
          en: [['Class', 'Sapphire-ice crust'], ['Refraction', 'Arctic prism'], ['Reflectance', '94% albedo']],
        },
        air: [0.72, 0.94, 1.0],
        surfaceTint: [0.80, 0.96, 1.18],
        accentTint: [0.52, 0.92, 1.0],
      },
      echo: {
        name: { tr: 'Kutup Yankısı', en: 'Cryo-Echo' },
        note: { tr: 'Fırçalanmış platin-krom akustik küre; sesin buz dalgalarına dönüşür.', en: 'Brushed platinum-chrome sphere sculpting your voice into ice waves.' },
        telemetry: {
          tr: [['Tür', 'Platin rezonatör'], ['Desen', 'Kriyo Chladni'], ['Hafıza', 'Kristal yankı']],
          en: [['Class', 'Platinum resonator'], ['Pattern', 'Cryo Chladni'], ['Memory', 'Crystal echo']],
        },
        air: [0.58, 0.88, 1.0],
        surfaceTint: [0.84, 0.94, 1.12],
        accentTint: [0.42, 0.90, 1.0],
      },
    },
    audio: {
      sub: 34.65, // C#1
      chords: {
        space: [69.30, 103.83, 164.81],
        ember: [61.74, 92.50, 138.59],
        viridian: [69.30, 110.0, 164.81],
        amethyst: [73.42, 110.0, 185.0],
        mirror: [103.83, 164.81, 277.18],
        echo: [82.41, 123.47, 207.65],
        core: [34.65, 69.30, 138.59],
      },
      chimes: [277.18, 329.63, 415.30, 554.37, 659.25, 830.61],
    },
  },

  amber: {
    id: 'amber',
    coreKind: 2,
    eyeName: { tr: 'Kehribar Ateş', en: 'Molten Amber' },
    realmName: { tr: 'Helios & Dyson', en: 'Helios & Dyson' },
    irisFile: 'textures/eyes/amber-iris.webp',
    dataFile: 'textures/eyes/amber-data.webp',
    thumbFile: 'textures/eyes/amber-thumb.webp',
    skinTint: [1.06, 0.96, 0.87],
    lashTint: [1.14, 0.92, 0.78],
    scleraTint: [1.01, 0.99, 0.96],
    goldLight: [1.0, 0.72, 0.24],
    tintA: [1.0, 0.68, 0.20],
    tintB: [1.0, 0.34, 0.12],
    tintC: [0.22, 0.08, 0.04],
    armillaryTint: [0.96, 0.74, 0.30],
    core: {
      name: { tr: 'Helios & Dyson', en: 'Helios & Dyson' },
      note: {
        tr: 'Kaynayan süperdev yıldız ve antik altın Dyson halkaları. Yaklaşırsan sonraki göze geçersin.',
        en: 'A boiling golden supergiant encircled by ancient Dyson rings. Dive close for the next eye.',
      },
      telemetry: {
        tr: [['Tür', 'Süperdev yıldız'], ['Yapı', 'Parçalı Dyson halkası'], ['Korona', '5.800 K plazma']],
        en: [['Class', 'Golden supergiant'], ['Structure', 'Segmented Dyson rings'], ['Corona', '5,800 K plasma']],
      },
    },
    worlds: {
      ember: {
        name: { tr: 'Ignis', en: 'Ignis' },
        note: { tr: 'Güneş fırtınalarıyla beslenen beyaz-altın magmalı ateş dünyası.', en: 'White-gold magma world superheated by relentless solar flares.' },
        telemetry: {
          tr: [['Tür', 'Hiper-volkanik'], ['Yüzey', '2.150 K'], ['Atmosfer', 'Sülfür köz fırtınası']],
          en: [['Class', 'Hyper-volcanic'], ['Surface', '2,150 K'], ['Atmosphere', 'Sulfur ash storm']],
        },
        air: [1.0, 0.56, 0.14],
        surfaceTint: [1.16, 0.94, 0.76],
        accentTint: [1.0, 0.72, 0.18],
      },
      viridian: {
        name: { tr: 'Vaha', en: 'Dune' },
        note: { tr: 'Altın çöl kıtaları, sıcak zümrüt denizler ve güneş tutulması.', en: 'Golden desert continents, warm emerald seas and solar eclipses.' },
        telemetry: {
          tr: [['Tür', 'Çöl-vaha dünyası'], ['Yüzey', '326 K'], ['İklim', 'Sıcak toz fırtınası']],
          en: [['Class', 'Desert-oasis world'], ['Surface', '326 K'], ['Climate', 'Warm dust storms']],
        },
        air: [1.0, 0.68, 0.30],
        surfaceTint: [1.18, 0.96, 0.72],
        accentTint: [1.0, 0.74, 0.24],
      },
      amethyst: {
        name: { tr: 'Pyros', en: 'Pyros' },
        note: { tr: 'Kızıl-kehribar fırtına bantlı sıcak dev ve bakır toz halkaları.', en: 'Crimson-amber storm giant wrapped in glowing copper-dust rings.' },
        telemetry: {
          tr: [['Tür', 'Sıcak Jüpiter'], ['Halkalar', 'Bakır silikat'], ['Uydu', 'Güneş çobanı']],
          en: [['Class', 'Hot Jupiter'], ['Rings', 'Copper silicate'], ['Moon', 'Solar shepherd']],
        },
        air: [1.0, 0.44, 0.18],
        surfaceTint: [1.22, 0.88, 0.66],
        accentTint: [1.0, 0.58, 0.18],
      },
      mirror: {
        name: { tr: 'Solis', en: 'Solis' },
        note: { tr: 'Altın damarlı bronz obsidyen kabuğu Helios ışığını odaklar.', en: 'Gold-veined bronze obsidian facets focusing Helios starlight.' },
        telemetry: {
          tr: [['Tür', 'Bronz obsidyen'], ['Damarlar', 'Erimiş altın'], ['Rezonans', 'Güneş harmonisi']],
          en: [['Class', 'Bronze obsidian'], ['Veins', 'Molten gold'], ['Resonance', 'Solar harmonic']],
        },
        air: [1.0, 0.78, 0.38],
        surfaceTint: [1.16, 0.92, 0.72],
        accentTint: [1.0, 0.78, 0.28],
      },
      echo: {
        name: { tr: 'Flare', en: 'Flare' },
        note: { tr: 'Yanık bronz-altın akustik küre; sesin ateşten halkalara kazınır.', en: 'Burnished bronze acoustic sphere etching your voice in solar gold.' },
        telemetry: {
          tr: [['Tür', 'Bronz rezonatör'], ['Desen', 'Altın Chladni'], ['Hafıza', 'Güneş rüzgârı izi']],
          en: [['Class', 'Bronze resonator'], ['Pattern', 'Golden Chladni'], ['Memory', 'Solar wind trace']],
        },
        air: [1.0, 0.62, 0.22],
        surfaceTint: [1.14, 0.92, 0.74],
        accentTint: [1.0, 0.64, 0.18],
      },
    },
    audio: {
      sub: 36.71, // D1 Phrygian
      chords: {
        space: [73.42, 110.0, 155.56],
        ember: [73.42, 77.78, 110.0],
        viridian: [73.42, 110.0, 146.83],
        amethyst: [65.41, 98.0, 155.56],
        mirror: [92.50, 146.83, 220.0],
        echo: [73.42, 116.54, 174.61],
        core: [36.71, 73.42, 110.0],
      },
      chimes: [293.66, 311.13, 392.0, 440.0, 587.33, 622.25],
    },
  },

  violet: {
    id: 'violet',
    coreKind: 3,
    eyeName: { tr: 'Ametist Menekşe', en: 'Amethyst Violet' },
    realmName: { tr: 'Kuantum Beyaz Delik', en: 'Quantum White Hole' },
    irisFile: 'textures/eyes/violet-iris.webp',
    dataFile: 'textures/eyes/violet-data.webp',
    thumbFile: 'textures/eyes/violet-thumb.webp',
    skinTint: [0.98, 0.96, 1.04],
    lashTint: [0.80, 0.78, 0.88],
    scleraTint: [0.99, 0.98, 1.03],
    goldLight: [0.82, 0.56, 1.0],
    tintA: [0.78, 0.46, 1.0],
    tintB: [0.22, 0.94, 0.98],
    tintC: [0.14, 0.05, 0.26],
    armillaryTint: [0.68, 0.56, 0.88],
    core: {
      name: { tr: 'Kuantum Beyaz Delik', en: 'Quantum White Hole' },
      note: {
        tr: 'Işığı ve zamanı dışa püskürten ters tekillik. Yaklaşırsan sonraki göze geçersin.',
        en: 'A reverse singularity radiating light outward. Dive close to cross into the next eye.',
      },
      telemetry: {
        tr: [['Tür', 'Ters tekillik'], ['Ufuk', 'Dışa mercekleme'], ['Jetler', 'Morötesi kuantum']],
        en: [['Class', 'Reverse singularity'], ['Horizon', 'Outward lensing'], ['Jets', 'Ultraviolet quantum']],
      },
    },
    worlds: {
      ember: {
        name: { tr: 'Eter', en: 'Aether' },
        note: { tr: 'Karanlık kuvars çatlaklarından mor-pembe plazma kıvılcımları yükselir.', en: 'Violet-magenta plasma sparks ascend through dark quartz rifts.' },
        telemetry: {
          tr: [['Tür', 'Plazma kuvars'], ['Yüzey', '1.620 K'], ['Işıma', 'İyonize mor']],
          en: [['Class', 'Plasma quartz'], ['Surface', '1,620 K'], ['Emission', 'Ionized violet']],
        },
        air: [0.88, 0.32, 1.0],
        surfaceTint: [0.92, 0.76, 1.18],
        accentTint: [0.90, 0.34, 1.0],
      },
      viridian: {
        name: { tr: 'Lumina', en: 'Lumina' },
        note: { tr: 'Gece okyanusları camgöbeği ve macenta biyolüminesansla parlar.', en: 'Night oceans blaze with cyan and magenta bioluminescent reefs.' },
        telemetry: {
          tr: [['Tür', 'Biyolüminesan okyanus'], ['Yüzey', '294 K'], ['Parıltı', 'Camgöbeği-macenta']],
          en: [['Class', 'Bioluminescent ocean'], ['Surface', '294 K'], ['Glow', 'Cyan-magenta']],
        },
        air: [0.46, 0.78, 1.0],
        surfaceTint: [0.96, 0.84, 1.18],
        accentTint: [0.82, 0.36, 1.0],
      },
      amethyst: {
        name: { tr: 'Vesper', en: 'Vesper' },
        note: { tr: 'Lavanta-çivit fırtınalı gaz devi ve morötesi parlak buz halkaları.', en: 'Lavender-indigo storm giant ringed with ultraviolet ice bands.' },
        telemetry: {
          tr: [['Tür', 'Eterik gaz devi'], ['Halkalar', 'Morötesi buz'], ['Uydu', 'Lila çoban']],
          en: [['Class', 'Ethereal gas giant'], ['Rings', 'Ultraviolet ice'], ['Moon', 'Lilac shepherd']],
        },
        air: [0.78, 0.40, 1.0],
        surfaceTint: [0.96, 0.82, 1.24],
        accentTint: [0.84, 0.48, 1.0],
      },
      mirror: {
        name: { tr: 'Prizma', en: 'Prism' },
        note: { tr: 'Kuantum beyaz deliğin ışığını saf spektral gökkuşağına böler.', en: 'Splits white-hole radiance into vivid spectral rainbow beams.' },
        telemetry: {
          tr: [['Tür', 'Kuantum kristal'], ['Kırılma', 'Tam spektrum'], ['Rezonans', 'Harmonik tiz']],
          en: [['Class', 'Quantum crystal'], ['Refraction', 'Full spectrum'], ['Resonance', 'Harmonic treble']],
        },
        air: [0.80, 0.62, 1.0],
        surfaceTint: [0.96, 0.86, 1.20],
        accentTint: [0.78, 0.52, 1.0],
      },
      echo: {
        name: { tr: 'Harmonik', en: 'Harmonic' },
        note: { tr: 'Menekşe-titanyum akustik küre; sesin camgöbeği-lila dalgalar çizer.', en: 'Violet-titanium sphere drawing your voice in cyan-lilac cymatics.' },
        telemetry: {
          tr: [['Tür', 'Eter rezonatörü'], ['Desen', 'Kuantum Chladni'], ['Hafıza', 'Spektral iz']],
          en: [['Class', 'Aether resonator'], ['Pattern', 'Quantum Chladni'], ['Memory', 'Spectral trace']],
        },
        air: [0.74, 0.50, 1.0],
        surfaceTint: [0.96, 0.86, 1.16],
        accentTint: [0.76, 0.48, 1.0],
      },
    },
    audio: {
      sub: 46.25, // F#1 Lydian
      chords: {
        space: [92.50, 138.59, 185.0],
        ember: [92.50, 123.47, 185.0],
        viridian: [92.50, 146.83, 207.65],
        amethyst: [82.41, 138.59, 207.65],
        mirror: [116.54, 185.0, 277.18],
        echo: [92.50, 138.59, 233.08],
        core: [46.25, 92.50, 185.0],
      },
      chimes: [369.99, 415.30, 466.16, 523.25, 622.25, 739.99],
    },
  },

  heterochromia: {
    id: 'heterochromia',
    coreKind: 4,
    eyeName: { tr: 'Sektörel İkiz', en: 'Sectoral Twin' },
    realmName: { tr: 'İkiz Tekillik', en: 'Binary Singularity' },
    irisFile: 'textures/eyes/heterochromia-iris.webp',
    dataFile: 'textures/eyes/heterochromia-data.webp',
    thumbFile: 'textures/eyes/heterochromia-thumb.webp',
    skinTint: [1.01, 0.98, 0.94],
    lashTint: [0.92, 0.88, 0.84],
    scleraTint: [1.0, 1.0, 1.0],
    goldLight: [0.96, 0.72, 0.44],
    tintA: [1.0, 0.58, 0.18],
    tintB: [0.22, 0.76, 1.0],
    tintC: [0.08, 0.10, 0.22],
    armillaryTint: [0.84, 0.76, 0.62],
    core: {
      name: { tr: 'İkiz Tekillik', en: 'Binary Singularity' },
      note: {
        tr: 'Safir ve kehribar iki kara delik birbirinin etrafında dans ediyor. Yaklaş ve başa dön.',
        en: 'Twin sapphire and amber black holes locked in orbital dance. Dive close to loop back.',
      },
      telemetry: {
        tr: [['Tür', 'İkili kara delik'], ['Köprü', 'Relativistik plazma'], ['Ufuk', 'Çift çekim dalgası']],
        en: [['Class', 'Binary black hole'], ['Bridge', 'Relativistic plasma'], ['Horizon', 'Dual gravity waves']],
      },
    },
    worlds: {
      ember: {
        name: { tr: 'Paradoks', en: 'Paradox' },
        note: { tr: 'Bir yarısı erimiş magma, diğer yarısı soğuk safir plazma çatlaklı dünya.', en: 'Split world of molten amber lava fissures and cold sapphire plasma.' },
        telemetry: {
          tr: [['Tür', 'İki kutuplu kabuk'], ['Yüzey', '190–1.540 K'], ['Denge', 'Ateş & buz']],
          en: [['Class', 'Dual-phase crust'], ['Surface', '190–1,540 K'], ['Balance', 'Fire & ice']],
        },
        air: [0.98, 0.52, 0.34],
        surfaceTint: [1.02, 0.98, 1.06],
        accentTint: [1.0, 0.56, 0.22],
      },
      viridian: {
        name: { tr: 'İkizler', en: 'Gemini' },
        note: { tr: 'İki renkli şafak ve gün batımı altında parlayan çift atmosferli okyanus.', en: 'Dual-toned twilight oceans caught between sapphire and amber skies.' },
        telemetry: {
          tr: [['Tür', 'Çift alacakaranlık'], ['Yüzey', '284 K'], ['Gök', 'Safir & kehribar']],
          en: [['Class', 'Dual twilight'], ['Surface', '284 K'], ['Sky', 'Sapphire & amber']],
        },
        air: [0.34, 0.78, 1.0],
        surfaceTint: [0.96, 0.98, 1.08],
        accentTint: [0.28, 0.84, 1.0],
      },
      amethyst: {
        name: { tr: 'Janus', en: 'Janus' },
        note: { tr: 'İç halkası altın, dış halkası safir iki tonlu dev gezegen.', en: 'Two-toned ringed giant with inner golden dust and outer sapphire ice.' },
        telemetry: {
          tr: [['Tür', 'Çift tonlu dev'], ['Halkalar', 'Altın & safir'], ['Uydu', 'İkiz çoban']],
          en: [['Class', 'Bi-toned giant'], ['Rings', 'Gold & sapphire'], ['Moon', 'Twin shepherd']],
        },
        air: [0.58, 0.64, 1.0],
        surfaceTint: [0.96, 0.94, 1.12],
        accentTint: [0.46, 0.76, 1.0],
      },
      mirror: {
        name: { tr: 'Ayrım', en: 'Split' },
        note: { tr: 'İki çarpışan galaksinin zıt ışığını aynı anda yansıtan ayna küre.', en: 'Mirrors both colliding galaxies in contrasting sapphire and gold.' },
        telemetry: {
          tr: [['Tür', 'İkili kristal'], ['Kırılma', 'Çift kutuplu'], ['Yansıma', 'Safir / kehribar']],
          en: [['Class', 'Dual crystal'], ['Refraction', 'Bipolar prism'], ['Reflection', 'Sapphire / amber']],
        },
        air: [0.56, 0.82, 1.0],
        surfaceTint: [1.0, 0.98, 1.06],
        accentTint: [0.42, 0.82, 1.0],
      },
      echo: {
        name: { tr: 'Düet', en: 'Duet' },
        note: { tr: 'Sol yarısı buz mavisi, sağ yarısı kehribar yankılanan stereo dünya.', en: 'Stereo acoustic world echoing in contrasting sapphire and amber waves.' },
        telemetry: {
          tr: [['Tür', 'Stereo rezonatör'], ['Desen', 'İkili Chladni'], ['Hafıza', 'Çift fazlı iz']],
          en: [['Class', 'Stereo resonator'], ['Pattern', 'Dual Chladni'], ['Memory', 'Bi-phase trace']],
        },
        air: [0.96, 0.68, 0.42],
        surfaceTint: [1.0, 0.98, 1.04],
        accentTint: [0.96, 0.62, 0.28],
      },
    },
    audio: {
      sub: 55.0, // A1 minor
      chords: {
        space: [55.0, 82.41, 130.81],
        ember: [55.0, 82.41, 123.47],
        viridian: [65.41, 98.0, 164.81],
        amethyst: [55.0, 98.0, 146.83],
        mirror: [82.41, 130.81, 196.0],
        echo: [55.0, 110.0, 164.81],
        core: [41.20, 55.0, 110.0],
      },
      chimes: [220.0, 261.63, 329.63, 392.0, 440.0, 659.25],
    },
  },
}

const tmpColor = new Color()

/** Pushes all shader uniforms for a realm instantaneously (0 ms shader recompile). */
export function applyRealmUniforms(id: EyeId) {
  const r = realms[id]
  shared.uCoreKind.value = r.coreKind
  shared.uGoldLight.value.copy(tmpColor.setRGB(...r.goldLight))
  shared.uRealmTintA.value.copy(tmpColor.setRGB(...r.tintA))
  shared.uRealmTintB.value.copy(tmpColor.setRGB(...r.tintB))
  shared.uRealmTintC.value.copy(tmpColor.setRGB(...r.tintC))
  shared.uSkinTint.value.copy(tmpColor.setRGB(...r.skinTint))
  shared.uLashTint.value.copy(tmpColor.setRGB(...r.lashTint))
  shared.uScleraTint.value.copy(tmpColor.setRGB(...r.scleraTint))
  shared.uArmillaryTint.value.copy(tmpColor.setRGB(...r.armillaryTint))
}

export function nextEyeId(id: EyeId): EyeId {
  const idx = EYE_IDS.indexOf(id)
  return EYE_IDS[(idx + 1) % EYE_IDS.length]
}

export function prevEyeId(id: EyeId): EyeId {
  const idx = EYE_IDS.indexOf(id)
  return EYE_IDS[(idx - 1 + EYE_IDS.length) % EYE_IDS.length]
}
