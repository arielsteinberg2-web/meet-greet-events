export type SportKey =
  | 'soccer'
  | 'basketball'
  | 'baseball'
  | 'football'
  | 'hockey'
  | 'wrestling'
  | 'celeb'
  | 'book'
  | 'cardshows'
  | 'other';

export interface CategoryMeta {
  key: SportKey;
  slug: string;
  label: string;
  shortLabel: string;
  headline: string;
  seoTitle: string;
  seoDescription: string;
  intro: string;
  color: string;
  badgeBg: string;
  schemaType: 'SportsEvent' | 'Event';
  faqs: { q: string; a: string }[];
}

export const CATEGORIES: CategoryMeta[] = [
  {
    key: 'soccer',
    slug: 'soccer',
    label: 'Soccer',
    shortLabel: 'Soccer',
    headline: 'Soccer & Football Meet & Greet Events',
    seoTitle: 'Soccer & Football Player Meet & Greet Events',
    seoDescription:
      'Find upcoming soccer and football legend meet & greet events, autograph signings, fan fests and sporting dinners worldwide.',
    intro:
      'Discover confirmed soccer player appearances, legends charity matches, VIP hospitality dinners in the UK & Europe, MLS fan days, and in-store autograph signings.',
    color: '#29b6f6',
    badgeBg: 'rgba(41, 182, 246, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'How can I meet soccer legends in person?',
        a: 'Soccer legends appear regularly at UK sporting dinners (Superstar Speakers, Legends 7), Italian & European fan festivals (Operazione Nostalgia, CardFest), club flagship store events, and US touring fan fests.',
      },
      {
        q: 'How much do soccer meet & greet tickets cost?',
        a: 'In-store player signings are often free or included with a jersey purchase, while UK legends dinners with professional photos and autographs typically range from £95 to £499.',
      },
    ],
  },
  {
    key: 'basketball',
    slug: 'basketball',
    label: 'Basketball',
    shortLabel: 'Basketball',
    headline: 'NBA Meet & Greets & Basketball Player Signings',
    seoTitle: 'NBA Meet & Greets — Meet NBA Players & Autograph Signings',
    seoDescription:
      'Find upcoming NBA meet and greets, NBA player autograph signings, WNBA appearances, NBA Experiences VIP packages, and basketball fan fests across the US.',
    intro:
      'Track verified NBA meet and greets, public NBA player autograph signings, WNBA appearances, official NBA Experiences VIP packages, Chicago Sports Spectacular, Fanatics Fest, and sneaker-store pop-ups.',
    color: '#ff6d00',
    badgeBg: 'rgba(255, 109, 0, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'How can I meet NBA players in person?',
        a: 'Fans can meet NBA players through official NBA Experiences VIP packages (All-Star Weekend, NBA Cup, Draft, Global Games), major US collector expos (Chicago Sports Spectacular, Fanatics Fest, NSCC), regional sports memorabilia shops, and sneaker-store pop-ups.',
      },
      {
        q: 'Where do NBA players host public autograph signings?',
        a: 'Public NBA player autograph signings happen regularly through Chicago Sports Spectacular, Fiterman Sports, Crave The Auto, TSE Buffalo, Fanatics Fest, and local hobby shops across the US.',
      },
      {
        q: 'How much is an NBA player meet and greet or autograph ticket?',
        a: 'NBA autograph tickets generally range from $40–$120 for active players and rising stars to $150–$400+ for Hall of Famers and All-Stars, with photo ops and inscriptions available as add-ons.',
      },
    ],
  },
  {
    key: 'baseball',
    slug: 'baseball',
    label: 'Baseball',
    shortLabel: 'Baseball',
    headline: 'MLB & Baseball Autograph Signings',
    seoTitle: 'MLB & Baseball Player Meet & Greet Events & Autograph Signings',
    seoDescription:
      'Find upcoming MLB legend autograph signings, baseball card shows, Hall of Fame appearances, and in-person fan meet & greets.',
    intro:
      'Every upcoming MLB player appearance, Hall of Fame weekend signing, regional card shop event, and memorabilia show with verified ticket links.',
    color: '#ef5350',
    badgeBg: 'rgba(239, 83, 80, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'When are the biggest baseball autograph events each year?',
        a: 'Spring Training (February–March), Baseball Hall of Fame Induction Weekend in Cooperstown (July), and the National Sports Collectors Convention (summer) offer the largest concentration of MLB signers.',
      },
    ],
  },
  {
    key: 'football',
    slug: 'football',
    label: 'Football',
    shortLabel: 'NFL / Football',
    headline: 'NFL & American Football Autograph Signings',
    seoTitle: 'NFL & Football Player Autograph Signings & Meet & Greets',
    seoDescription:
      'Upcoming NFL Hall of Famer and active football player public autograph signings, card shows, and fan meet & greet events.',
    intro:
      'Find public NFL player appearances, Super Bowl champion signings, card shop meet & greets, and multi-sport collector expos across the United States.',
    color: '#8bc34a',
    badgeBg: 'rgba(139, 195, 74, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'Can I bring my own jersey or helmet to an NFL autograph signing?',
        a: 'Yes — most public NFL signings allow you to bring personal items (flats, mini helmets, full-size helmets, jerseys), though pricing tiers usually vary by item size and inscriptions.',
      },
    ],
  },
  {
    key: 'hockey',
    slug: 'hockey',
    label: 'Hockey',
    shortLabel: 'NHL / Hockey',
    headline: 'NHL & Hockey Autograph Signings & Meet & Greets',
    seoTitle: 'NHL & Hockey Player Autograph Signings & Meet & Greet Events',
    seoDescription:
      'Find upcoming NHL Hall of Famer and active hockey player public autograph signings, card shop appearances, and fan meet & greets.',
    intro:
      'Discover confirmed NHL player public autograph signings, Stanley Cup champion appearances, and hockey collector meet & greet events across North America.',
    color: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'Where do NHL players hold public autograph signings?',
        a: 'Public NHL signings regularly take place through sports memorabilia shops like Fan HQ, Palm Beach Autographs, Crave The Auto promoters, and major regional hockey card shows.',
      },
    ],
  },
  {
    key: 'wrestling',
    slug: 'wrestling',
    label: 'Wrestling & Boxing',
    shortLabel: 'Wrestling',
    headline: 'WWE, Wrestling, Boxing & UFC Meet & Greet Events',
    seoTitle: 'WWE, Wrestling, Boxing & UFC Meet & Greet Events, Photo Ops & Signings',
    seoDescription:
      'Find upcoming WWE Superstar, pro wrestling, boxing and UFC/MMA meet & greets, photo ops, autograph sessions, and fan conventions.',
    intro:
      'Verified WWE, AEW, boxing legends (Mike Tyson, Floyd Mayweather, Joe Calzaghe, Nigel Benn), UFC/MMA fighter signings, and convention photo ops.',
    color: '#ba68c8',
    badgeBg: 'rgba(186, 104, 200, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'How do WWE, boxing and combat sports convention photo ops work?',
        a: 'Major wrestling and boxing signings through Leap/Epic Photo Ops, Fanatics, Crave The Auto, and Superstar Speakers sell advance timed tickets for professional photo ops and table autographs. Purchasing in advance is strongly recommended for headliners.',
      },
    ],
  },
  {
    key: 'celeb',
    slug: 'celebrity',
    label: 'Celebrity',
    shortLabel: 'Celebrity',
    headline: 'Celebrity Meet & Greets & Comic-Con Signings',
    seoTitle: 'Celebrity Meet & Greet Events, Comic-Con Autographs & Photo Ops',
    seoDescription:
      'Discover upcoming celebrity meet & greets, Fan Expo & Comic-Con guest signings, film & TV cast reunions, and photo ops worldwide.',
    intro:
      'Film, TV, anime, and pop-culture celebrity appearances at FAN EXPO, Comic-Con, GalaxyCon, MCM London, Supanova, and standalone signing tours with direct official ticket links.',
    color: '#ec407a',
    badgeBg: 'rgba(236, 64, 122, 0.14)',
    schemaType: 'Event',
    faqs: [
      {
        q: 'Do I need a convention admission badge in addition to an autograph or photo op ticket?',
        a: 'Yes. At conventions like FAN EXPO, Comic-Con, and GalaxyCon, celebrity autograph and photo op tickets are sold separately and require a valid day or weekend admission pass for the same day.',
      },
    ],
  },
  {
    key: 'book',
    slug: 'talks',
    label: 'Talks & Books',
    shortLabel: 'Talks & Books',
    headline: 'Book Signings, Author Talks & Live Conversations',
    seoTitle: 'Celebrity & Athlete Book Signings, Author Talks & Live Q&As',
    seoDescription:
      'Find upcoming book signings, live author conversations, sports memoirs, and cultural talks with VIP meet & greet access.',
    intro:
      'In-person book signings, live conversations at bookstores and cultural halls (92NY, Barnes & Noble, Waterstones, Half Price Books), and sports autobiography tours.',
    color: '#ffb300',
    badgeBg: 'rgba(255, 179, 0, 0.14)',
    schemaType: 'Event',
    faqs: [
      {
        q: 'Is a book purchase required for a book signing meet & greet?',
        a: 'Most bookstore signings include a copy of the featured book with your event ticket or require proof of purchase from the hosting bookstore to enter the signing line.',
      },
    ],
  },
  {
    key: 'cardshows',
    slug: 'card-shows',
    label: 'Card Shows',
    shortLabel: 'Card Shows',
    headline: 'Sports Card Shows & Memorabilia Expos',
    seoTitle: 'Upcoming Sports Card Shows & Autograph Expos Near You',
    seoDescription:
      'Browse hundreds of upcoming sports card shows, memorabilia expos, and collector conventions across all 50 US states and the UK.',
    intro:
      'Every upcoming regional and national sports card show, trading card expo, and memorabilia convention where collectors buy, trade, grade, and meet special athlete guests.',
    color: '#10b981',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'Do sports card shows include athlete autograph signings?',
        a: 'Major shows (like Front Row Card Show, The Philly Show, Dallas Card Show, and NSCC) frequently host paid and free athlete autograph guests, while smaller regional shows focus on dealers and trading tables — always check the official event listing for guest announcements.',
      },
    ],
  },
  {
    key: 'other',
    slug: 'other-sports',
    label: 'Other Sports',
    shortLabel: 'Other Sports',
    headline: 'Rugby, Tennis, Motorsports & Multi-Sport Meet & Greets',
    seoTitle: 'Sports Meet & Greet Events — Rugby, Tennis, Motorsports & More',
    seoDescription:
      'Explore rugby legends evenings, tennis fan weeks, NASCAR & Formula 1 driver appearances, and specialty athlete meet & greets.',
    intro:
      'Rugby legends dinners, tennis tournament autograph booths, NASCAR & Formula 1 driver fan zones, and specialty athlete appearances.',
    color: '#00e5ff',
    badgeBg: 'rgba(0, 229, 255, 0.14)',
    schemaType: 'SportsEvent',
    faqs: [
      {
        q: 'Which sports events offer free athlete autographs?',
        a: 'Many tennis tournament fan weeks (such as US Open Fan Week), F1 & NASCAR fan zones, and select retail store activations offer free public autograph access.',
      },
    ],
  },
];

export const CATEGORY_BY_KEY: Record<SportKey, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c])
) as Record<SportKey, CategoryMeta>;

export const CATEGORY_BY_SLUG: Record<string, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.slug, c])
);

export function normalizeSport(raw?: string): SportKey {
  const s = (raw || 'other').toLowerCase().trim();
  if (s === 'politics') return 'celeb';
  if (s === 'talk') return 'book';
  if (s in CATEGORY_BY_KEY) return s as SportKey;
  return 'other';
}
