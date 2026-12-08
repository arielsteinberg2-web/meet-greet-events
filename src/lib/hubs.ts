import { getEventsBundle, type EventItem } from './events';

export interface HubDef {
  slug: string;
  title: string;
  headline: string;
  seoDescription: string;
  badge: string;
  intro: string;
  filter: (ev: EventItem) => boolean;
  faqQ: string;
  faqA: string;
}

export interface HubProfile extends HubDef {
  events: EventItem[];
}

export const HUB_DEFS: HubDef[] = [
  {
    slug: 'nba-meet-and-greets-usa',
    title: 'NBA Meet & Greets USA — Player Signings & VIP Experiences',
    headline: 'NBA Meet & Greets Across the United States',
    seoDescription: 'Browse verified upcoming NBA player meet & greets, autograph signings, Chicago Sports Spectacular basketball guests, and NBA Experiences VIP packages in the US.',
    badge: 'USA · NBA & WNBA',
    intro: 'Every confirmed US NBA and WNBA player meet & greet, public autograph signing, card show guest, and official NBA Experiences VIP package — updated twice daily.',
    filter: (ev) => ev.sport === 'basketball' && (ev.country === 'USA' || /NBA/i.test(ev.title)),
    faqQ: 'Where can I meet NBA players in the United States?',
    faqA: 'Major US NBA player signings happen at Chicago Sports Spectacular (Rosemont, IL), Fanatics Fest (NYC), NSCC, official NBA Experiences weekends (All-Star Phoenix, NBA Cup Las Vegas, NBA Draft Brooklyn), and regional hobby shops.',
  },
  {
    slug: 'chicago-sports-autograph-signings',
    title: 'Chicago Sports Autograph Signings & Meet & Greets',
    headline: 'Chicago & Rosemont Sports Autograph Signings',
    seoDescription: 'Find upcoming Chicago Bulls, Bears, Cubs, White Sox, Blackhawks, WWE & celebrity autograph signings in Chicago and Rosemont, IL.',
    badge: 'CHICAGO, IL',
    intro: 'Verified upcoming athlete meet & greets and autograph signings across Chicago and Rosemont, Illinois — including Chicago Sports Spectacular’s 100+ guest lineup.',
    filter: (ev) => /\b(chicago|rosemont|illinois|,\s*il\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'When is the biggest sports autograph show in Chicago?',
    faqA: 'Chicago Sports Spectacular at the Donald E. Stephens Convention Center in Rosemont hosts over 100 NBA, NFL, MLB, NHL, WWE, and Hollywood guests every March and November.',
  },
  {
    slug: 'new-york-meet-and-greets',
    title: 'New York & Brooklyn Meet & Greets & Autograph Signings',
    headline: 'New York City & Brooklyn Meet & Greet Events',
    seoDescription: 'Discover upcoming NYC & Brooklyn celebrity, NBA, NFL, MLB, WWE & author meet & greets, Fanatics Fest appearances, and store signings.',
    badge: 'NEW YORK, NY',
    intro: 'Track confirmed public autograph signings, hobby shop meet & greets (Dennis Rodman, NBA Draft Brooklyn), Fanatics Fest NYC, and live author conversations across New York.',
    filter: (ev) => /\b(new york|brooklyn|manhattan|queens|long island|buffalo|,\s*ny\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'Where do celebrity and athlete signings happen in New York?',
    faqA: 'Public signings in New York take place at Javits Center (Fanatics Fest, NYCC), Barclays Center (NBA Draft), Brooklyn & Long Island hobby shops, Grand Slam Collectibles, and Manhattan bookstores.',
  },
  {
    slug: 'orlando-wwe-meet-and-greets',
    title: 'Orlando WWE, Wrestling & Celebrity Meet & Greets',
    headline: 'Orlando WWE & Celebrity Photo Ops & Signings',
    seoDescription: 'Find verified upcoming WWE Superstar meet & greets, photo ops, autograph signings, and fan conventions in Orlando, Florida.',
    badge: 'ORLANDO, FL',
    intro: 'Verified upcoming WWE Superstar photo ops, wrestling conventions, and celebrity meet & greets happening in Orlando, Florida with direct Epic/Leap ticket links.',
    filter: (ev) => /\borlando\b/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'How do Orlando WWE meet & greet tickets work?',
    faqA: 'WWE Superstar appearances in Orlando (including ESPN Wide World of Sports & MegaCon) sell advance timed photo op and autograph tickets through official partners like Epic/Leap Photo Ops.',
  },
  {
    slug: 'florida-autograph-signings',
    title: 'Florida Sports & Celebrity Autograph Signings (Miami, Orlando, Tampa)',
    headline: 'Florida Autograph Signings & Meet & Greets',
    seoDescription: 'Browse upcoming NBA, NFL, MLB, WWE & celebrity meet & greets across Miami, Orlando, Tampa, and Palm Beach, Florida.',
    badge: 'FLORIDA, USA',
    intro: 'Every verified public autograph signing and convention appearance across Miami, Orlando, Tampa, Palm Beach, and South Florida.',
    filter: (ev) => /\b(miami|orlando|tampa|palm beach|fort lauderdale|naples|jacksonville|,\s*fl\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'Which promoters host public signings in Florida?',
    faqA: 'Palm Beach Autographs, Epic/Leap Photo Ops (Orlando/Miami conventions), and Crave The Auto regional shops host regular NFL, NBA, MLB, and WWE appearances throughout Florida.',
  },
  {
    slug: 'texas-sports-autograph-signings',
    title: 'Texas Sports Autograph Signings (Houston, Dallas & Austin)',
    headline: 'Texas Sports & Celebrity Autograph Signings',
    seoDescription: 'Find verified upcoming NBA, NFL, MLB & celebrity autograph signings in Houston, Dallas, Fort Worth, and Austin, Texas.',
    badge: 'TEXAS, USA',
    intro: 'Track confirmed Texas athlete autograph signings and convention appearances across Houston, Dallas-Fort Worth, San Antonio, and Austin.',
    filter: (ev) => /\b(houston|dallas|austin|san antonio|fort worth|north richland hills|,\s*tx\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'Where can I meet athletes in Houston and Dallas?',
    faqA: 'Major Texas signings happen through Powers Sports Memorabilia, Fiterman Sports, Dallas Card Show, FAN EXPO Dallas, and regional hobby shops across Houston and DFW.',
  },
  {
    slug: 'las-vegas-nba-and-celebrity-events',
    title: 'Las Vegas NBA, Sports & Celebrity Meet & Greets',
    headline: 'Las Vegas Meet & Greets & NBA Experiences',
    seoDescription: 'Discover upcoming NBA Cup, NBA Summer League VIP meet & greets, boxing/UFC signings, and celebrity appearances in Las Vegas, NV.',
    badge: 'LAS VEGAS, NV',
    intro: 'Verified Las Vegas NBA Experiences VIP packages (NBA Cup & Summer League), wrestling/boxing meet & greets, and convention photo ops.',
    filter: (ev) => /\b(las vegas|henderson|,\s*nv\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'When are the best NBA meet & greets in Las Vegas?',
    faqA: 'NBA Cup (December) and NBA Summer League (July) in Las Vegas offer the biggest concentration of NBA Legends and active player appearances via NBA Experiences and fan zones.',
  },
  {
    slug: 'phoenix-nba-all-star-meet-and-greets',
    title: 'Phoenix NBA All-Star Meet & Greets & Sports Signings',
    headline: 'Phoenix & Arizona NBA Meet & Greets',
    seoDescription: 'Track upcoming NBA All-Star 2027 Phoenix meet & greets, NBA Legends parties, and Arizona sports autograph signings.',
    badge: 'PHOENIX, AZ',
    intro: 'Official NBA All-Star 2027 Phoenix VIP packages, NBA Legends events, and Arizona public autograph signings.',
    filter: (ev) => /\b(phoenix|scottsdale|tempe|mesa|glendale|,\s*az\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'How can fans meet NBA players during NBA All-Star Weekend in Phoenix?',
    faqA: 'Fans can attend official NBA Experiences VIP hospitality packages, NBA Crossover public fan sessions, and verified NBA Legends events around downtown Phoenix.',
  },
  {
    slug: 'london-soccer-and-comic-con',
    title: 'London Soccer Legends, Comic-Con & Celebrity Meet & Greets',
    headline: 'London Meet & Greets, Comic-Con & Legends Evenings',
    seoDescription: 'Browse verified London Film & Comic Con guests, Premier League legends dinners, and celebrity live talks in London, UK.',
    badge: 'LONDON, UK',
    intro: 'Verified upcoming London Film & Comic Con celebrity guests, Arsenal/Chelsea/England football legends evenings, and Fane UK / SeeTickets live talks across London.',
    filter: (ev) => /\blondon\b/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'What are the biggest celebrity and sports meet & greet events in London?',
    faqA: 'London Film & Comic Con at Olympia London, MCM Comic Con, Superstar Speakers football dinners, and Fane UK theater evenings host hundreds of verified guests every year.',
  },
  {
    slug: 'manchester-soccer-and-wrestling',
    title: 'Manchester Soccer Legends, WWE & Comic-Con Meet & Greets',
    headline: 'Manchester Meet & Greets, Legends & Wrestling',
    seoDescription: 'Find upcoming Manchester United legends evenings, For The Love of Wrestling WWE guests, and Comic-Con appearances in Manchester, UK.',
    badge: 'MANCHESTER, UK',
    intro: 'Every confirmed Manchester United legends evening, For The Love of Wrestling UK convention guest, NBA Manchester Game VIP package, and theater Q&A in Manchester.',
    filter: (ev) => /\bmanchester\b/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'Where do WWE and soccer legends hold meet & greets in Manchester?',
    faqA: 'For The Love of Wrestling (Monopoly Events) brings 30+ WWE legends to Manchester, alongside Superstar Speakers football dinners and official NBA Manchester Game hospitality.',
  },
  {
    slug: 'belfast-legends-evenings',
    title: 'Belfast Sports Legends & Celebrity Evenings (Waterfront & Ulster Hall)',
    headline: 'Belfast Sports Legends & Live Q&A Evenings',
    seoDescription: 'Track upcoming Waterfront Hall and Ulster Hall Belfast legends evenings including Henrik Larsson, Celtic/Man Utd/Liverpool icons, and boxing legends.',
    badge: 'BELFAST, UK',
    intro: 'Verified upcoming Waterfront Hall and Ulster Hall Belfast sports evenings, football legends Q&As with VIP photo ops, and live conversations.',
    filter: (ev) => /\bbelfast\b/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'Do Waterfront Hall and Ulster Hall Belfast evenings include meet & greets?',
    faqA: 'Yes — most football and boxing evenings at Waterfront Hall and Ulster Hall offer VIP ticket tiers with pre-show meet & greets and professional photo ops.',
  },
  {
    slug: 'los-angeles-meet-and-greets',
    title: 'Los Angeles NBA, MLB & Celebrity Meet & Greets',
    headline: 'Los Angeles & SoCal Meet & Greet Events',
    seoDescription: 'Track upcoming Los Angeles Lakers, Dodgers, WWE & Hollywood celebrity meet & greets and autograph signings across Los Angeles and Southern California.',
    badge: 'LOS ANGELES, CA',
    intro: 'Confirmed athlete signings, Lakers & Dodgers alumni appearances, and celebrity pop-ups across Los Angeles and Southern California.',
    filter: (ev) => /\b(los angeles|anaheim|pasadena|burbank|santa monica|long beach|san diego|,\s*ca\b)/i.test(`${ev.city} ${ev.venue}`),
    faqQ: 'How can I find upcoming Los Angeles celebrity and NBA signings?',
    faqA: 'Subscribe to free Los Angeles alerts on meetandgreet.events or follow @meetgreetfinder on X for instant notifications on SoCal hobby shop signings, Comic-Cons, and Lakers/Dodgers fan fests.',
  },
];

let cachedHubs: HubProfile[] | null = null;

export function getHubProfiles(): HubProfile[] {
  if (cachedHubs) return cachedHubs;
  const bundle = getEventsBundle();
  cachedHubs = HUB_DEFS.map((h) => ({
    ...h,
    events: bundle.events.filter(h.filter),
  }));
  return cachedHubs;
}
