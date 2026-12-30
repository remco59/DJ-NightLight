// NightLight motion graphics templates. A template is a reusable, locked
// animated layout (like a Premiere MOGRT) with a small set of editable fields
// and controlled style options. The Remotion side lives in
// remotion/motion-templates.tsx and must implement every key listed here.

import { isLucideIcon, type LucideIconName } from './lucide-icons'

export const MOTION_TEMPLATE_KEYS = [
  'gig-announcement',
  'recap-intro',
  'review',
  'upcoming-gigs',
  'logo-sting',
  'lower-third',
  'hype-title',
  'photo-drop',
  'clip-recap',
  'neon-logo-reveal',
  'lightning-banner',
  'electric-gig-poster',
  'now-playing',
  'bolt-transition',
  'neon-outro',
  'wait-for-it',
  'wait-for-it-lower-third',
  'year-intro',
  'year-stats',
  'year-tour',
  'year-reel',
  'year-moment',
  'year-change',
] as const
export type MotionTemplateKey = typeof MOTION_TEMPLATE_KEYS[number]

export const MOTION_ACCENTS = {
  'neon-purple': { label: 'Neon Purple', accent: '#a855f7', soft: '#d8b4fe', glow: '#7c3aed' },
  // Matches the NightLight logo: white-to-violet type, violet neon rules.
  'ultraviolet': { label: 'Ultraviolet', accent: '#9d5cff', soft: '#eadcff', glow: '#6d28d9' },
  'hot-pink': { label: 'Hot Pink', accent: '#ff2d95', soft: '#ffb3d9', glow: '#db2777' },
  'electric-blue': { label: 'Electric Blue', accent: '#38bdf8', soft: '#bae6fd', glow: '#0284c7' },
  'sunset': { label: 'Sunset', accent: '#ff8d58', soft: '#ffc2a4', glow: '#ea580c' },
  'mono': { label: 'Mono', accent: '#ffffff', soft: '#d7d3dc', glow: '#71717a' },
  // Holiday styles: besides their colours they decorate every template, see festive-art.ts.
  'christmas': { label: 'Kerst', accent: '#ef3340', soft: '#ffe2a8', glow: '#b3121f' },
  'new-year': { label: 'Oud & Nieuw', accent: '#fbbf24', soft: '#fff1c4', glow: '#b7700a' },
} as const
export type MotionAccent = keyof typeof MOTION_ACCENTS
export const MOTION_ACCENT_KEYS = Object.keys(MOTION_ACCENTS) as MotionAccent[]

export const ENTRANCE_ANIMATIONS = {
  'none': 'Geen',
  'fade': 'Fade',
  'fade-slide-up': 'Fade + Slide Up',
  'zoom': 'Zoom In',
  'whip': 'Whip',
  'glitch': 'Glitch',
} as const
export type EntranceAnimation = keyof typeof ENTRANCE_ANIMATIONS
export const ENTRANCE_ANIMATION_KEYS = Object.keys(ENTRANCE_ANIMATIONS) as EntranceAnimation[]

export const EXIT_ANIMATIONS = {
  'none': 'Geen',
  'fade': 'Fade Out',
  'slide-down': 'Fade + Slide Down',
  'zoom-out': 'Zoom Out',
  'whip': 'Whip',
  'glitch': 'Glitch',
} as const
export type ExitAnimation = keyof typeof EXIT_ANIMATIONS
export const EXIT_ANIMATION_KEYS = Object.keys(EXIT_ANIMATIONS) as ExitAnimation[]

/** How a template treats the footage behind it; strength is set per item. */
export const BACKDROP_STYLES = {
  dim: 'Donker',
  blur: 'Blur',
  gradient: 'Gradient',
} as const
export type BackdropStyle = keyof typeof BACKDROP_STYLES
export const BACKDROP_STYLE_KEYS = Object.keys(BACKDROP_STYLES) as BackdropStyle[]

export type TemplateFieldKind = 'text' | 'textarea' | 'list' | 'asset' | 'assets' | 'icon' | 'select'

/**
 * One input of a structured list row. Rows are stored as "a | b | c"; `slot`
 * is the position in that string, so new columns can be appended without
 * breaking saved rows. Columns are listed in the order the editor shows them.
 */
export type TemplateColumn = {
  key: string
  label: string
  slot: number
  maxLength: number
  placeholder?: string
  /** Takes the full width of the row in the editor. */
  wide?: boolean
}

export type TemplateField = {
  key: string
  label: string
  kind: TemplateFieldKind
  maxLength?: number
  maxItems?: number
  placeholder?: string
  /** Edit each list row as separate inputs instead of one text field. */
  columns?: TemplateColumn[]
  /** Choices of a `select` field: stored value → label. */
  options?: Record<string, string>
  /** What items saved before this `select` existed show; unset = the template default. */
  unset?: string
  /** Only offered while another `select` field has one of these values. */
  showWhen?: { key: string, values: string[] }
  /** For `assets`: the list prop that holds each clip's start point in seconds. */
  startsKey?: string
}

/** Upcoming Gigs rows: "date | title | place | day | time"; day and time are optional. */
export const GIG_ROW_COLUMNS: TemplateColumn[] = [
  { key: 'day', label: 'Dag', slot: 3, maxLength: 6, placeholder: 'ZA' },
  { key: 'date', label: 'Datum', slot: 0, maxLength: 12, placeholder: '06 DEC' },
  { key: 'time', label: 'Tijd', slot: 4, maxLength: 16, placeholder: '22:00' },
  { key: 'title', label: 'Titel', slot: 1, maxLength: 50, placeholder: 'Club Nova', wide: true },
  { key: 'place', label: 'Plaats', slot: 2, maxLength: 50, placeholder: 'Amsterdam', wide: true },
]

/** Jaar in Cijfers rows: "value | label"; the number in the value counts up. */
export const STAT_ROW_COLUMNS: TemplateColumn[] = [
  { key: 'value', label: 'Getal', slot: 0, maxLength: 8, placeholder: '24' },
  { key: 'label', label: 'Label', slot: 1, maxLength: 24, placeholder: 'GIGS' },
]

/** Jaar Tour rows: "date | gig | place"; place is optional. */
export const TOUR_ROW_COLUMNS: TemplateColumn[] = [
  { key: 'date', label: 'Datum', slot: 0, maxLength: 12, placeholder: '06 DEC' },
  { key: 'place', label: 'Plaats', slot: 2, maxLength: 30, placeholder: 'Amsterdam' },
  { key: 'title', label: 'Gig', slot: 1, maxLength: 40, placeholder: 'Club Nova', wide: true },
]

export type TemplateFieldValue = string | string[]
export type TemplateProps = Record<string, TemplateFieldValue>

export type MotionTemplateDefinition = {
  key: MotionTemplateKey
  label: string
  description: string
  category: 'Aankondigen' | 'Titels' | 'Merk' | 'Terugblik' | 'Jaaroverzicht'
  /** Now a choice inside another template: saved items keep working, new ones are not offered. */
  replacedBy?: MotionTemplateKey
  defaultDurationSeconds: number
  defaultAccent: MotionAccent
  defaultEntrance: EntranceAnimation
  defaultExit: ExitAnimation
  /** Default darkening (0–1) of the footage behind the template; adjustable per item. */
  defaultBackdrop: number
  fields: TemplateField[]
  defaults: TemplateProps
}

const text = (key: string, label: string, maxLength = 120, placeholder?: string): TemplateField => ({ key, label, kind: 'text', maxLength, placeholder })
/** A Lucide icon the user can swap, or hide with an empty value. */
const icon = (key: string, label: string): TemplateField => ({ key, label, kind: 'icon' })
/** A fixed set of choices. Number-like keys are listed in ascending order. */
const select = (key: string, label: string, options: Record<string, string>, unset?: string): TemplateField => ({ key, label, kind: 'select', options, unset })
/** A field that only applies to some choices of another field. */
const when = (key: string, values: string[], field: TemplateField): TemplateField => ({ ...field, showWhen: { key, values } })

/** The neon look tilts and crackles; the calm one stands straight and still, so big moments stand out more. */
const LOOK_FIELD = select('look', 'Uitstraling', { neon: 'Neon', calm: 'Rustig' }, 'neon')

/** Fields shared by both Wait For It layouts; the lower third can also show just the number. */
const waitFields = (clocks: Record<string, string> = {}): TemplateField[] => [
  text('title', 'Tekst', 30),
  select('clock', 'Klok', { ...clocks, countdown: 'Aftellen in de ring (3-2-1)', clock: 'Wijzerklok', stopwatch: 'Stopwatch' }, 'clock'),
  select('ticks', 'Aantal tikken', { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 8: '8', 10: '10' }),
  select('ending', 'Einde', { flash: 'Flits op de drop', cut: 'Harde cut' }),
]

export const MOTION_TEMPLATES: Record<MotionTemplateKey, MotionTemplateDefinition> = {
  'gig-announcement': {
    key: 'gig-announcement',
    label: 'Gig Announcement',
    description: 'Logo bovenaan, de datum groot tussen de neonlijnen of in de ring van het logo, met tijd, locatie, een eventuele B2B en een knop.',
    category: 'Aankondigen',
    defaultDurationSeconds: 6,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade-slide-up',
    defaultExit: 'fade',
    defaultBackdrop: 0.45,
    fields: [
      select('layout', 'Layout', { banner: 'Datum tussen neonlijnen', poster: 'Datum in de ring' }, 'banner'),
      text('headline', 'Kop', 60),
      text('venue', 'Locatie', 60),
      text('date', 'Datum', 40),
      text('guest', 'Met / B2B', 40, 'B2B OPTIMIST'),
      text('time', 'Tijd', 40),
      icon('timeIcon', 'Icoon tijd'),
      text('location', 'Plaats', 60),
      icon('venueIcon', 'Icoon locatie'),
      text('cta', 'CTA', 60),
      icon('ctaIcon', 'Icoon CTA'),
    ],
    defaults: {
      layout: 'banner',
      headline: 'DIT WEEKEND',
      venue: 'CLUB NOVA',
      date: 'ZAT 26 APR',
      guest: '',
      time: '22:00 - 04:00',
      timeIcon: 'clock',
      location: 'Amsterdam',
      venueIcon: 'map-pin',
      cta: 'TOT DAN',
      ctaIcon: 'arrow-right',
    },
  },
  'recap-intro': {
    key: 'recap-intro',
    label: 'Recap Intro',
    description: 'Openingstitel voor een aftermovie, met een glitchende kop en de bogen van het logo.',
    category: 'Terugblik',
    defaultDurationSeconds: 3,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'zoom',
    defaultExit: 'whip',
    defaultBackdrop: 0.35,
    fields: [
      text('kicker', 'Bovenregel', 40),
      text('headline', 'Kop', 60),
      text('meta', 'Datum / locatie', 80),
    ],
    defaults: { kicker: 'TERUGBLIK', headline: 'WAT EEN AVOND', meta: 'CLUB NOVA · 26.04' },
  },
  'review': {
    key: 'review',
    label: 'Review',
    description: 'Klantreview met sterren, quote en bron. Kies er een uit je ontvangen reviews en licht de kernwoorden uit.',
    category: 'Terugblik',
    defaultDurationSeconds: 5.5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade-slide-up',
    defaultExit: 'fade',
    defaultBackdrop: 0.5,
    fields: [
      text('rating', 'Sterren', 10),
      { key: 'quote', label: 'Review', kind: 'textarea', maxLength: 220, placeholder: 'Wat zei de klant?' },
      text('highlight', 'Uitlichten', 60, 'geen moment leeg'),
      text('source', 'Bron', 80, 'Bruiloft · Groningen'),
      LOOK_FIELD,
    ],
    defaults: {
      rating: '★★★★★',
      quote: 'Dansvloer heeft letterlijk geen moment leeg gestaan.',
      highlight: 'geen moment leeg',
      source: 'Bruiloft · Groningen',
      look: 'calm',
    },
  },
  'upcoming-gigs': {
    key: 'upcoming-gigs',
    label: 'Upcoming Gigs',
    description: 'Agenda met maximaal zes data onder een kop tussen de lijnen van het logo.',
    category: 'Aankondigen',
    defaultDurationSeconds: 6,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade-slide-up',
    defaultExit: 'fade',
    defaultBackdrop: 0.5,
    fields: [
      text('headline', 'Kop', 40),
      text('kicker', 'Bovenregel', 40),
      { key: 'gigs', label: 'Gigs', kind: 'list', maxItems: 6, maxLength: 160, columns: GIG_ROW_COLUMNS },
      select('highlight', 'Eerste gig', { yes: 'Uitlichten', no: 'Gelijk aan de rest' }, 'no'),
      icon('dateIcon', 'Icoon datum'),
      icon('timeIcon', 'Icoon tijd'),
      icon('placeIcon', 'Icoon plaats'),
      text('cta', 'CTA', 60),
      icon('ctaIcon', 'Icoon CTA'),
    ],
    defaults: {
      headline: 'BINNENKORT',
      kicker: 'DJ NIGHTLIGHT',
      gigs: [
        '06 DEC | Eredivisie Dames | VC Sneek | ZO | 20:00',
        '17 DEC | Tjas & Skeuvel | Collabo | DO | 21:00',
        '27 DEC | ’T Portiertje | Uitgeest | ZO | 16:00',
      ],
      highlight: 'yes',
      dateIcon: 'calendar',
      timeIcon: 'clock',
      placeIcon: 'map-pin',
      cta: 'BOEK NU',
      ctaIcon: 'arrow-right',
    },
  },
  'logo-sting': {
    key: 'logo-sting',
    label: 'DJ NightLight Logo Sting',
    description: 'Je logo bouwt zich snel op met een bliksemflits: het woordmerk met golfvorm, of het ronde embleem. Voor intro’s en outro’s.',
    category: 'Merk',
    defaultDurationSeconds: 2.5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'zoom',
    defaultExit: 'fade',
    defaultBackdrop: 0.4,
    fields: [
      select('logo', 'Logo', { wordmark: 'Woordmerk', emblem: 'Rond embleem' }, 'wordmark'),
      when('logo', ['wordmark'], text('title', 'Bovenregel', 40)),
      text('tagline', 'Tagline', 60),
    ],
    defaults: { logo: 'wordmark', title: 'DJ', tagline: 'MAKEN · DRAAIEN · DELEN' },
  },
  'lower-third': {
    key: 'lower-third',
    label: 'Lower Third',
    description: 'Een naam groot tussen de neonlijnen met een rol eronder, met of zonder logo. Ook in een rustige versie.',
    category: 'Titels',
    defaultDurationSeconds: 4,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'whip',
    defaultExit: 'whip',
    defaultBackdrop: 0,
    fields: [
      text('title', 'Titel', 50),
      text('subtitle', 'Ondertitel', 70),
      LOOK_FIELD,
      select('logo', 'Logo', { hide: 'Zonder logo', show: 'Met logo' }, 'show'),
    ],
    defaults: { title: 'DJ NIGHTLIGHT', subtitle: 'Live in Club Nova', look: 'neon', logo: 'hide' },
  },
  'hype-title': {
    key: 'hype-title',
    label: 'Hype Title',
    description: 'Grote woorden die op de beat binnenkomen: gestapeld, één woord tegelijk of als banner tussen neonlijnen.',
    category: 'Titels',
    defaultDurationSeconds: 3,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'glitch',
    defaultExit: 'zoom-out',
    defaultBackdrop: 0.35,
    fields: [
      select('mode', 'Stijl', { stack: 'Gestapeld', single: 'Eén woord tegelijk', banner: 'Banner met neonlijnen' }, 'stack'),
      { key: 'lines', label: 'Regels (één per rij)', kind: 'list', maxItems: 4, maxLength: 30, placeholder: 'HARDER' },
    ],
    defaults: { mode: 'stack', lines: ['GOEIE MUZIEK', 'HARDER', 'SAMEN'] },
  },
  'photo-drop': {
    key: 'photo-drop',
    label: 'Photo Drop',
    description: 'Polaroids die één voor één op een stapel vallen, met een elektrische rand en een bijschrift.',
    category: 'Terugblik',
    defaultDurationSeconds: 3,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade-slide-up',
    defaultExit: 'fade',
    defaultBackdrop: 0.35,
    fields: [
      { key: 'photo', label: 'Foto', kind: 'asset' },
      { key: 'photos', label: 'Meer foto’s voor de stapel', kind: 'assets', maxItems: 4 },
      text('caption', 'Bijschrift', 60),
    ],
    defaults: { photo: '', photos: [], caption: 'MUZIEK · MENSEN · BETERE DAGEN' },
  },
  'clip-recap': {
    key: 'clip-recap',
    label: 'Clip Recap',
    description: '3–5 foto’s of clips aan elkaar gemonteerd met bliksemflitsen en een titel tussen de lijnen van het logo.',
    category: 'Terugblik',
    defaultDurationSeconds: 6,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade',
    defaultExit: 'fade',
    defaultBackdrop: 0,
    fields: [
      text('title', 'Titel', 50),
      { key: 'media', label: 'Media (3–5)', kind: 'assets', maxItems: 5, startsKey: 'mediaStarts' },
    ],
    defaults: { title: 'GISTERAVOND', media: [], mediaStarts: [] },
  },
  'neon-logo-reveal': {
    key: 'neon-logo-reveal',
    replacedBy: 'logo-sting',
    label: 'Neon Logo Reveal',
    description: 'Je echte logo bouwt zich op: de ring tekent zich, letters knallen erin, de bliksem slaat in, bogen knetteren.',
    category: 'Merk',
    defaultDurationSeconds: 3.5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'none',
    defaultExit: 'fade',
    defaultBackdrop: 0.45,
    fields: [
      text('tagline', 'Tagline', 50),
    ],
    defaults: { tagline: 'DJ · LIVE · ENERGIE' },
  },
  'lightning-banner': {
    key: 'lightning-banner',
    replacedBy: 'hype-title',
    label: 'Lightning Banner',
    description: 'Je titel tussen de neonlijnen van het logo, met de bliksem en bogen.',
    category: 'Titels',
    defaultDurationSeconds: 4,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'none',
    defaultExit: 'whip',
    defaultBackdrop: 0.4,
    fields: [
      text('title', 'Titel', 24),
      text('subtitle', 'Ondertitel', 60),
    ],
    defaults: { title: 'VANAVOND LIVE', subtitle: 'DJ NIGHTLIGHT OP DE DECKS' },
  },
  'electric-gig-poster': {
    key: 'electric-gig-poster',
    replacedBy: 'gig-announcement',
    label: 'Electric Gig Poster',
    description: 'Logo bovenaan, de datum als held in de ring van het logo, met kop, locatie, tijd en een knop.',
    category: 'Aankondigen',
    defaultDurationSeconds: 6,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'none',
    defaultExit: 'fade',
    defaultBackdrop: 0.5,
    fields: [
      text('headline', 'Kop', 30),
      text('day', 'Dag', 4),
      text('month', 'Maand', 10),
      text('venue', 'Locatie', 50),
      icon('venueIcon', 'Icoon locatie'),
      text('time', 'Tijd', 30),
      icon('timeIcon', 'Icoon tijd'),
      text('cta', 'CTA', 40),
      icon('ctaIcon', 'Icoon CTA'),
    ],
    defaults: {
      headline: 'DEZE ZATERDAG',
      day: '26',
      month: 'APR',
      venue: 'CLUB NOVA · AMSTERDAM',
      venueIcon: 'map-pin',
      time: '22:00 – 04:00',
      timeIcon: 'clock',
      cta: 'TICKETS VIA BIO',
      ctaIcon: 'arrow-right',
    },
  },
  'now-playing': {
    key: 'now-playing',
    label: 'Now Playing',
    description: 'Track-ID met de titel groot tussen de neonlijnen, de artiest eronder, live EQ-balken en eventueel de hoesfoto.',
    category: 'Titels',
    defaultDurationSeconds: 5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'whip',
    defaultExit: 'whip',
    defaultBackdrop: 0,
    fields: [
      text('label', 'Label', 24),
      text('track', 'Track', 60),
      text('artist', 'Artiest', 40),
      select('hero', 'Groot in beeld', { track: 'Track', artist: 'Artiest' }, 'artist'),
      { key: 'cover', label: 'Hoesfoto (optioneel)', kind: 'asset' },
    ],
    defaults: { label: 'NU TE HOREN', track: 'Midnight Voltage (Extended Mix)', artist: 'DJ NIGHTLIGHT', hero: 'track', cover: '' },
  },
  'bolt-transition': {
    key: 'bolt-transition',
    label: 'Bolt Transition',
    description: 'De bliksem van het logo slaat in met bogen en een flits die een overgang verbergt.',
    category: 'Merk',
    defaultDurationSeconds: 1,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'none',
    defaultExit: 'none',
    defaultBackdrop: 0,
    fields: [
      text('word', 'Flitswoord (optioneel)', 14),
    ],
    defaults: { word: '' },
  },
  'neon-outro': {
    key: 'neon-outro',
    label: 'Neon Outro',
    description: 'Eindkaart met het echte logo. Kies wat de kijker moet doen: je volgende gig zien, boeken of volgen.',
    category: 'Merk',
    defaultDurationSeconds: 4,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'none',
    defaultExit: 'fade',
    defaultBackdrop: 0.5,
    fields: [
      select('variant', 'Doel', { headline: 'Alleen een kop', gig: 'Volgende gig', book: 'Boeken', follow: 'Volgen' }, 'headline'),
      text('headline', 'Kop', 24),
      when('variant', ['gig'], text('gigDate', 'Datum', 24)),
      when('variant', ['gig'], text('gigPlace', 'Locatie', 60)),
      when('variant', ['book'], text('bookCta', 'Knop', 30)),
      when('variant', ['follow'], text('followCta', 'Knop', 30)),
      text('handle', 'Handle', 40),
      icon('handleIcon', 'Icoon handle'),
      text('website', 'Website', 50),
      icon('websiteIcon', 'Icoon website'),
    ],
    defaults: {
      variant: 'headline',
      headline: 'ALTIJD FEEST!',
      gigDate: 'ZAT 26 APR',
      gigPlace: 'CLUB NOVA · AMSTERDAM',
      bookCta: 'BOEK JE FEEST',
      followCta: 'VOLG MIJ',
      handle: 'dj_nightlight',
      handleIcon: 'instagram',
      website: 'DJNIGHTLIGHT.NL',
      websiteIcon: 'globe',
    },
  },
  'wait-for-it': {
    key: 'wait-for-it',
    label: 'Wait For It',
    description: 'Telt in de ring van het logo af naar de drop, met cijfers of een klok en je tekst eronder. De flits aan het eind verbergt je overgang.',
    category: 'Titels',
    defaultDurationSeconds: 3,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'zoom',
    defaultExit: 'none',
    defaultBackdrop: 0.45,
    fields: [
      ...waitFields(),
      text('dropWord', 'Dropwoord (bij flits)', 14, 'NU!'),
    ],
    defaults: { title: 'WAIT FOR IT...', clock: 'countdown', ticks: '3', ending: 'flash', dropWord: '' },
  },
  'wait-for-it-lower-third': {
    key: 'wait-for-it-lower-third',
    label: 'Wait For It Lower Third',
    description: 'Een groot aftellend cijfer onderin beeld, met de tekst ernaast tussen de neonlijnen. Je clip blijft zichtbaar tot de drop.',
    category: 'Titels',
    defaultDurationSeconds: 3,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'whip',
    defaultExit: 'none',
    defaultBackdrop: 0,
    fields: waitFields({ number: 'Groot cijfer (3-2-1)' }),
    defaults: { title: 'WAIT FOR IT...', clock: 'number', ticks: '3', ending: 'cut' },
  },
  'year-intro': {
    key: 'year-intro',
    label: 'Jaar Intro',
    description: 'Opening van je jaaroverzicht: de cijfers van het jaar rollen als een teller en klappen één voor één vast.',
    category: 'Jaaroverzicht',
    defaultDurationSeconds: 3.5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade',
    defaultExit: 'whip',
    defaultBackdrop: 0.45,
    fields: [
      text('kicker', 'Bovenregel', 30),
      text('year', 'Jaar', 4, '2026'),
      text('title', 'Titel', 24),
    ],
    defaults: { kicker: 'DIT WAS', year: '2026', title: 'JAAROVERZICHT' },
  },
  'year-stats': {
    key: 'year-stats',
    label: 'Jaar in Cijfers',
    description: 'Maximaal vier cijfers van je jaar die optellen, zoals gigs, plaatsen en uren muziek.',
    category: 'Jaaroverzicht',
    defaultDurationSeconds: 5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade',
    defaultExit: 'fade',
    defaultBackdrop: 0.5,
    fields: [
      text('headline', 'Kop', 24),
      { key: 'stats', label: 'Cijfers', kind: 'list', maxItems: 4, maxLength: 40, columns: STAT_ROW_COLUMNS },
    ],
    defaults: { headline: '2026 IN CIJFERS', stats: ['24 | GIGS', '12 | PLAATSEN', '100+ | UUR MUZIEK'] },
  },
  'year-tour': {
    key: 'year-tour',
    label: 'Jaar Tour',
    description: 'Al je gigs van het jaar als tourposter, regel voor regel in beeld getikt. Maximaal zestien.',
    category: 'Jaaroverzicht',
    defaultDurationSeconds: 6,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade',
    defaultExit: 'fade',
    defaultBackdrop: 0.55,
    fields: [
      text('headline', 'Kop', 24),
      { key: 'gigs', label: 'Gigs', kind: 'list', maxItems: 16, maxLength: 90, columns: TOUR_ROW_COLUMNS },
      text('closing', 'Slotregel', 40),
    ],
    defaults: {
      headline: 'TOUR 2026',
      gigs: [
        '17 JAN | Club Nova | Amsterdam',
        '14 FEB | Café Central | Utrecht',
        '27 APR | Koningsdag | Groningen',
        '30 MEI | Strandfeest | Zandvoort',
        '11 JUL | Zomerfestival | Zwolle',
        '19 SEP | Bruiloft | Leeuwarden',
        '31 OKT | Halloween Night | Arnhem',
        '26 DEC | Kerstborrel | Sneek',
      ],
      closing: 'BEDANKT VOOR HET FEESTEN',
    },
  },
  'year-reel': {
    key: 'year-reel',
    label: 'Jaar Zwiep',
    description: 'Al je gigs van het jaar zwiepen één voor één van boven naar beneden door het beeld, eerst rustig en dan steeds sneller. Maximaal zestien.',
    category: 'Jaaroverzicht',
    defaultDurationSeconds: 6,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade',
    defaultExit: 'fade',
    defaultBackdrop: 0.55,
    fields: [
      text('headline', 'Kop', 24),
      { key: 'gigs', label: 'Gigs', kind: 'list', maxItems: 16, maxLength: 90, columns: TOUR_ROW_COLUMNS },
      text('closing', 'Slotregel', 40),
    ],
    defaults: {
      headline: 'TOUR 2026',
      gigs: [
        '17 JAN | Club Nova | Amsterdam',
        '14 FEB | Café Central | Utrecht',
        '27 APR | Koningsdag | Groningen',
        '30 MEI | Strandfeest | Zandvoort',
        '11 JUL | Zomerfestival | Zwolle',
        '19 SEP | Bruiloft | Leeuwarden',
        '31 OKT | Halloween Night | Arnhem',
        '26 DEC | Kerstborrel | Sneek',
      ],
      closing: 'BEDANKT VOOR HET FEESTEN',
    },
  },
  'year-moment': {
    key: 'year-moment',
    label: 'Jaar Moment',
    description: 'De maand in de ring van het logo onderin beeld, met de gig ernaast. Zet er één op elke clip van je jaaroverzicht.',
    category: 'Jaaroverzicht',
    defaultDurationSeconds: 3,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'whip',
    defaultExit: 'whip',
    defaultBackdrop: 0,
    fields: [
      text('month', 'Maand', 5, 'DEC'),
      text('year', 'Jaar', 4, '2026'),
      text('title', 'Gig', 24),
      text('place', 'Plaats', 40),
    ],
    defaults: { month: 'JUL', year: '2026', title: 'ZOMERFESTIVAL', place: 'ZWOLLE' },
  },
  'year-change': {
    key: 'year-change',
    label: 'Jaarwisseling',
    description: 'Afsluiter: het oude jaar rolt met een flits door naar het nieuwe, met je boodschap eronder.',
    category: 'Jaaroverzicht',
    defaultDurationSeconds: 5,
    defaultAccent: 'ultraviolet',
    defaultEntrance: 'fade',
    defaultExit: 'fade',
    defaultBackdrop: 0.5,
    fields: [
      text('before', 'Regel oude jaar', 30),
      text('fromYear', 'Oude jaar', 4, '2026'),
      text('after', 'Regel nieuwe jaar', 30),
      text('toYear', 'Nieuwe jaar', 4, '2027'),
      text('cta', 'CTA', 40),
      icon('ctaIcon', 'Icoon CTA'),
    ],
    defaults: { before: 'BEDANKT VOOR', fromYear: '2026', after: 'OP NAAR', toYear: '2027', cta: 'BOEK JE FEEST', ctaIcon: 'arrow-right' },
  },
}

/** The templates offered for new graphics. */
export const OFFERED_TEMPLATES = Object.values(MOTION_TEMPLATES).filter(template => !template.replacedBy)

/** Whether a field applies to the choices made in the other fields. */
export function fieldApplies(templateKey: MotionTemplateKey, props: TemplateProps, field: TemplateField) {
  return !field.showWhen || field.showWhen.values.includes(selectProp(templateKey, props, field.showWhen.key))
}

export function motionTemplate(key: string): MotionTemplateDefinition | null {
  return (MOTION_TEMPLATES as Record<string, MotionTemplateDefinition>)[key] || null
}

export function textProp(props: TemplateProps, key: string) {
  const value = props[key]
  return typeof value === 'string' ? value : ''
}

/**
 * The icon a template draws for `key`, or null when the user hid it. Projects
 * saved before the icon became editable fall back to the template default.
 */
export function iconProp(templateKey: MotionTemplateKey, props: TemplateProps, key: string): LucideIconName | null {
  const value = props[key] ?? MOTION_TEMPLATES[templateKey]?.defaults[key]
  return isLucideIcon(value) ? value : null
}

/**
 * The chosen option of a `select` field. An item saved before the field existed
 * keeps the look it had (`unset`); anything unknown falls back to the template default.
 */
export function selectProp(templateKey: MotionTemplateKey, props: TemplateProps, key: string) {
  const template = MOTION_TEMPLATES[templateKey]
  const field = template.fields.find(entry => entry.key === key)
  const options = field?.options ?? {}
  if (props[key] === undefined && field?.unset !== undefined) return field.unset
  const value = textProp(props, key)
  return Object.hasOwn(options, value) ? value : textProp(template.defaults, key)
}

export function listProp(props: TemplateProps, key: string) {
  const value = props[key]
  return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
}

/**
 * Splits a structured list row into its columns for editing. Only the single
 * space either side of each separator is removed, so a value keeps the spaces
 * someone is still typing.
 */
export function splitListRow(row: string, columns: TemplateColumn[]) {
  const parts = row.split('|').map(part => part.replace(/^ /, '').replace(/ $/, ''))
  return Object.fromEntries(columns.map(column => [column.key, parts[column.slot] ?? ''])) as Record<string, string>
}

/** Joins edited columns back into a row; empty trailing columns are dropped. */
export function joinListRow(values: Record<string, string>, columns: TemplateColumn[]) {
  const parts: string[] = []
  for (const column of columns) parts[column.slot] = (values[column.key] || '').replaceAll('|', '/')
  const filled = Array.from(parts, part => part ?? '')
  while (filled.length && !filled[filled.length - 1]!.trim()) filled.pop()
  return filled.join(' | ')
}

/** Splits an Upcoming Gigs row in the "date | title | place | day | time" notation. */
export function parseGigRow(row: string) {
  const values = splitListRow(row, GIG_ROW_COLUMNS)
  const [date, title, place, day, time] = ['date', 'title', 'place', 'day', 'time'].map(key => values[key]!.trim()) as [string, string, string, string, string]
  return { date, title, place, day, time }
}

/** Splits a Jaar Tour row in the "date | gig | place" notation. */
export function parseTourRow(row: string) {
  const values = splitListRow(row, TOUR_ROW_COLUMNS)
  return { date: values.date!.trim(), title: values.title!.trim(), place: values.place!.trim() }
}

/** Splits a Jaar in Cijfers row in the "value | label" notation. */
export function parseStatRow(row: string) {
  const values = splitListRow(row, STAT_ROW_COLUMNS)
  return { value: values.value!.trim(), label: values.label!.trim() }
}

/**
 * A stat part-way through counting up: the first whole number in it runs from
 * zero, everything around it ("100+", "€ 50") stays. Dutch thousands ("1.250")
 * keep their dots. A value without a number is shown as it is.
 */
export function countUp(value: string, progress: number) {
  const match = /\d{1,3}(?:\.\d{3})+|\d+/.exec(value)
  if (!match || progress >= 1) return value
  const counted = String(Math.floor(Number(match[0].replaceAll('.', '')) * Math.max(0, progress)))
  const shown = match[0].includes('.') ? counted.replace(/\B(?=(\d{3})+$)/g, '.') : counted
  return value.slice(0, match.index) + shown + value.slice(match.index + match[0].length)
}

/** "ZAT 26 APR" → its parts, for the date in the ring; null when it holds no day number. */
export function splitDate(date: string) {
  const match = /^(.*?)\s*\b(\d{1,2})\b[\s.\-/]*(\S.*)$/.exec(date.trim())
  return match ? { weekday: match[1]!.trim(), day: match[2]!, month: match[3]!.trim() } : null
}

/** "Title (Extended Mix)" → the title and what is between the brackets, so the title can be big. */
export function splitTrack(track: string) {
  const match = /^(.+?)\s*[([]([^)\]]+)[)\]]\s*$/.exec(track.trim())
  return match ? { title: match[1]!, version: match[2]!.trim() } : { title: track.trim(), version: '' }
}

/** Cuts a quote into parts, marking the words to highlight (comma-separated, ignoring case). */
export function highlightParts(quote: string, highlight: string) {
  const phrases = highlight.split(',').map(phrase => phrase.trim()).filter(Boolean)
  if (!phrases.length) return [{ text: quote, marked: false }]
  const pattern = phrases.sort((a, b) => b.length - a.length).map(phrase => phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return quote.split(new RegExp(`(${pattern})`, 'giu')).map((part, index) => ({ text: part, marked: index % 2 === 1 })).filter(part => part.text)
}

/** Seconds a viewer needs for a quote: the build-up plus an easy reading pace. */
export function readingSeconds(quote: string) {
  const words = quote.split(/\s+/).filter(Boolean).length
  return Math.min(14, Math.max(4, Math.round((1.8 + words * 0.36) * 2) / 2))
}

/** Shortens a review to what fits the quote field, preferably after a whole sentence. */
export function clipQuote(comment: string, max = 220) {
  const quote = comment.replace(/\s+/g, ' ').trim()
  if (quote.length <= max) return quote
  const sentence = /^.*[.!?](?=\s)/.exec(quote.slice(0, max + 1))?.[0]
  if (sentence && sentence.length > max / 3) return sentence
  return `${quote.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}
