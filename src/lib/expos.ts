import { getEventsBundle, type EventItem } from './events';

export interface ExpoDef {
  slug: string;
  name: string;
  location: string;
  country: string;
  typicalDates: string;
  officialUrl: string;
  match: RegExp;
  intro: string;
  tips: string;
}

export interface ExpoProfile extends ExpoDef {
  events: EventItem[];
}

export const EXPO_DEFS: ExpoDef[] = [
  {
    slug: 'chicago-sports-spectacular',
    name: 'Chicago Sports Spectacular',
    location: 'Rosemont (Chicago), IL',
    country: 'USA',
    typicalDates: 'March & November annually',
    officialUrl: 'https://chicagosportsspectacular.com/',
    match: /chicago\s+sports\s+spectacular|chicagosportsspectacular/i,
    intro: 'One of the largest sports autograph and memorabilia shows in the United States, hosted at the Donald E. Stephens Convention Center in Rosemont, Illinois with 100+ NBA, NFL, MLB, NHL, WWE, and Hollywood guests.',
    tips: 'General admission is sold separately from individual autograph and photo op tickets. Popular NBA and Chicago Bulls/Bears headliners often sell out of VIP and inscription slots before show weekend.',
  },
  {
    slug: 'fanatics-fest',
    name: 'Fanatics Fest NYC',
    location: 'Javits Center, New York, NY',
    country: 'USA',
    typicalDates: 'Summer annually',
    officialUrl: 'https://www.fanaticsfest.com/',
    match: /fanatics\s+fest/i,
    intro: 'The premier multi-sport fan festival in New York City featuring active NBA, NFL, MLB, NHL, and WWE superstars, live podcasts, trading card pavilions, and official photo ops & autograph sessions.',
    tips: 'Book photo ops and autograph tickets immediately when waves drop via Leap/Epic Photo Ops — A-list athletes like LeBron James, Tom Brady, and Cody Rhodes sell out within minutes.',
  },
  {
    slug: 'nscc',
    name: 'National Sports Collectors Convention (NSCC)',
    location: 'Rotating US Cities (Chicago / Cleveland / Atlantic City)',
    country: 'USA',
    typicalDates: 'Late July – Early August annually',
    officialUrl: 'https://www.nsccshow.com/',
    match: /\b(nscc|national\s+sports\s+collectors\s+convention)\b/i,
    intro: 'The biggest annual sports memorabilia and autograph convention in North America, hosting 100+ Hall of Famers across NBA, NFL, MLB, NHL, and boxing at the Tristar Autograph Pavilion.',
    tips: 'VIP admission packages include free select autograph tickets and early floor access. Always purchase Tristar autograph & inscription tickets online in advance to lock in early line numbers.',
  },
  {
    slug: 'nba-all-star-weekend',
    name: 'NBA All-Star Weekend & NBA Experiences',
    location: 'Phoenix, AZ & Global NBA Cities',
    country: 'USA & Global',
    typicalDates: 'February (All-Star) + Year-Round NBA Experiences',
    officialUrl: 'https://nbaexperiences.com/',
    match: /nba\s+(?:all-?star|experiences|cup|draft|summer\s+league|paris|manchester|mexico|legends)/i,
    intro: 'Official NBA Experiences VIP packages, NBA All-Star Crossover fan appearances, NBA Cup Las Vegas, NBA Draft Brooklyn, and NBA Global Games featuring NBA Legends and active player meet & greets.',
    tips: 'Official NBA Experiences packages include guaranteed NBA Legend meet & greets and pre-game hospitality, while NBA Crossover hosts public appearances throughout All-Star Weekend.',
  },
  {
    slug: 'wwe-world',
    name: 'WWE World & WrestleMania Meet & Greets',
    location: 'WrestleMania Host City, USA',
    country: 'USA',
    typicalDates: 'April (WrestleMania Week)',
    officialUrl: 'https://www.fanatics.com/wwe-world',
    match: /wwe\s+world|wrestlemania|for\s+the\s+love\s+of\s+wrestling/i,
    intro: 'The official WWE fan experience during WrestleMania Week plus major wrestling conventions featuring timed WWE Superstar photo ops, table autographs, and live panels.',
    tips: 'WWE World photo ops and autographs are sold in timed waves through Epic/Leap Photo Ops. Create your account ahead of time and have your admission pass ready.',
  },
  {
    slug: 'fan-expo',
    name: 'FAN EXPO (New Orleans, Portland, Denver, Chicago, Toronto & More)',
    location: 'Major North American Cities',
    country: 'USA & Canada',
    typicalDates: 'Year-Round Tour',
    officialUrl: 'https://fanexpohq.com/',
    match: /fan\s*expo|fanexpohq/i,
    intro: 'North America’s largest pop-culture convention tour featuring Hollywood headliners, WWE Superstars, Star Wars, Marvel, anime voice actors, and cast reunion photo ops.',
    tips: 'Every FAN EXPO city runs dedicated photo op and autograph schedules via Epic Photo Ops. Pre-booking online guarantees your time slot and avoids sellouts.',
  },
  {
    slug: 'london-film-and-comic-con',
    name: 'London Film & Comic Con (LFCC)',
    location: 'Olympia London, UK',
    country: 'UK',
    typicalDates: 'July annually',
    officialUrl: 'https://londonfilmandcomiccon.com/',
    match: /london\s+film\s*(?:&|and)\s*comic\s*con|londonfilmandcomiccon/i,
    intro: 'The UK’s flagship Showmasters convention at Olympia London featuring film & TV stars, sports legends, comic creators, professional photo ops, and in-person autograph tables.',
    tips: 'Book Entry + Photo Op tickets early; virtual queue tickets for major autograph guests are handed out free on the floor when doors open.',
  },
  {
    slug: 'comic-con-liverpool',
    name: 'Comic Con Liverpool & Monopoly Events UK',
    location: 'Liverpool, Manchester, Scotland, Wales & Midlands, UK',
    country: 'UK',
    typicalDates: 'Spring & Autumn annually',
    officialUrl: 'https://www.comicconventionliverpool.co.uk/',
    match: /comic\s*con(?:vention)?\s+(?:liverpool|manchester|scotland|wales|midlands)|monopoly\s+events/i,
    intro: 'One of Europe’s biggest celebrity convention circuits (Comic Con Liverpool, Manchester, Scotland, Wales & Midlands), hosting A-list film/TV actors and WWE legends.',
    tips: 'Monopoly Events sells individual autograph and photo op tickets directly on each regional show site — headliners regularly sell out weeks ahead.',
  },
  {
    slug: 'for-the-love-of-wrestling',
    name: 'For The Love of Wrestling UK',
    location: 'BEC Arena / Bowlers Exhibition Centre, Manchester, UK',
    country: 'UK',
    typicalDates: 'Annual UK Wrestling Convention',
    officialUrl: 'https://www.fortheloveofwrestling.co.uk/',
    match: /for\s+the\s+love\s+of\s+wrestling|fortheloveofwrestling/i,
    intro: 'Europe’s largest pro wrestling convention in Manchester featuring 30+ WWE Hall of Famers, AEW stars, and wrestling legends for autographs, professional photo ops, and Q&A panels.',
    tips: 'VIP weekend passes include priority queues for autographs and photo ops; individual superstar photo ops are sold in advance online.',
  },
  {
    slug: 'operazione-nostalgia',
    name: 'Operazione Nostalgia & European Legends Festivals',
    location: 'Italy & Europe',
    country: 'Italy & Europe',
    typicalDates: 'Summer annually',
    officialUrl: 'https://www.operazionenostalgia.com/',
    match: /operazione\s+nostalgia|legends?\s+(?:match|festival|evening)/i,
    intro: 'Europe’s iconic football legends fan village and charity match series bringing Serie A and World Cup icons (Totti, Del Piero, Maldini, Baggio, Zanetti & more) face-to-face with fans.',
    tips: 'Fan Village passes give access to sponsor booths and player meet & greet zones prior to the stadium legends match.',
  },
];

let cachedExpos: ExpoProfile[] | null = null;

export function getExpoProfiles(): ExpoProfile[] {
  if (cachedExpos) return cachedExpos;
  const bundle = getEventsBundle();
  cachedExpos = EXPO_DEFS.map((x) => {
    const events = bundle.events.filter((ev) => {
      const hay = `${ev.title} ${ev.venue} ${ev.source || ''} ${ev.notes || ''}`;
      return x.match.test(hay);
    });
    return { ...x, events };
  }).sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name));
  return cachedExpos;
}
