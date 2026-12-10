import type { SportKey } from './categories';

export interface SourceEntry {
  name: string;
  url: string;
  region: string;
  description: string;
  categories: SportKey[];
}

export const ORGANIZER_SOURCES: SourceEntry[] = [
  {
    name: 'Crave The Auto',
    url: 'https://www.cravetheauto.com/autograph-appearances/',
    region: 'USA',
    description: 'Daily-updated US aggregator of public NBA, NFL, MLB, NHL and soccer player autograph appearances.',
    categories: ['basketball', 'football', 'baseball', 'soccer', 'other'],
  },
  {
    name: 'Fiterman Sports',
    url: 'https://fitermansports.com/all-events/',
    region: 'USA',
    description: '200+ public autograph signings per year with NFL, NBA, MLB & WWE Hall of Famers in Texas and nationwide.',
    categories: ['football', 'basketball', 'baseball', 'wrestling'],
  },
  {
    name: 'Epic / Leap Event Technology',
    url: 'https://store.epic.leapevent.tech/',
    region: 'North America & UK',
    description: 'Official photo op and autograph ticket store for FAN EXPO, WWE fan events, Comic-Con and major conventions.',
    categories: ['celeb', 'wrestling', 'other'],
  },
  {
    name: 'Fanatics Events / Fanatics Fest',
    url: 'https://www.fanaticsfest.com/',
    region: 'USA',
    description: 'Flagship multi-sport fan festival featuring active NBA, NFL, MLB, soccer and WWE superstars for autographs and photo ops.',
    categories: ['basketball', 'football', 'baseball', 'soccer', 'wrestling'],
  },
  {
    name: 'Superstar Speakers',
    url: 'https://www.superstarspeakers.co.uk/tickets',
    region: 'United Kingdom',
    description: 'Premier UK football legends dinners featuring Manchester United, Liverpool, and England icons with photos & autographs.',
    categories: ['soccer'],
  },
  {
    name: 'Legends 7 Sporting Dinners',
    url: 'https://www.tickettailor.com/all-events/legends72',
    region: 'United Kingdom',
    description: 'Bespoke UK football legends evenings with VIP meet & greet, Q&A and signed memorabilia.',
    categories: ['soccer'],
  },
  {
    name: 'SigningsHotline',
    url: 'https://www.signingshotline.com/',
    region: 'USA & Canada',
    description: 'Comprehensive calendar of in-person athlete autograph appearances across North America.',
    categories: ['football', 'basketball', 'baseball', 'other'],
  },
  {
    name: 'TRISTAR Productions & NSCC',
    url: 'https://www.nsccshow.com/',
    region: 'USA',
    description: 'The National Sports Collectors Convention — 100+ Hall of Fame athletes signing across five days each summer.',
    categories: ['baseball', 'football', 'basketball', 'other'],
  },
  {
    name: 'FAN EXPO HQ',
    url: 'https://fanexpohq.com/home/events/',
    region: 'USA & Canada',
    description: 'Major pop-culture conventions across New Orleans, Portland, Denver, Philadelphia, Chicago, Toronto & Vancouver.',
    categories: ['celeb'],
  },
  {
    name: 'MCM Comic Con London',
    url: 'https://www.mcmcomiccon.com/london/en-us.html',
    region: 'United Kingdom',
    description: 'The UK’s largest pop culture convention at ExCeL London with film, TV and voice-acting celebrity guests.',
    categories: ['celeb'],
  },
  {
    name: 'Supanova Comic Con & Gaming',
    url: 'https://www.supanova.com.au/',
    region: 'Australia',
    description: 'Australia’s premier celebrity convention tour across Sydney, Melbourne, Brisbane, Gold Coast, Perth and Adelaide.',
    categories: ['celeb'],
  },
  {
    name: 'Operazione Nostalgia',
    url: 'https://www.operazionenostalgia.com/',
    region: 'Italy',
    description: 'Italian football legends matches and fan villages featuring Serie A icons for post-match autographs and photos.',
    categories: ['soccer'],
  },
  {
    name: 'Big Horn Autographs',
    url: 'https://www.bighornautographs.com/',
    region: 'USA (Colorado)',
    description: 'Public NBA, NFL, NHL and MLB athlete signings across Colorado and the Mountain West.',
    categories: ['basketball', 'football', 'baseball'],
  },
  {
    name: 'Palm Beach Autographs',
    url: 'https://www.palmbeachautographs.com/collections/signings',
    region: 'USA (Florida)',
    description: 'Florida-based sports memorabilia organizer hosting 100+ public athlete signings annually.',
    categories: ['football', 'basketball', 'baseball', 'soccer'],
  },
  {
    name: 'TSE Buffalo',
    url: 'https://tsebuffalo.com/collections/upcoming-buffalo-signings',
    region: 'USA (New York)',
    description: 'Official public signing tickets for Buffalo Bills, Sabres, and regional sports legends.',
    categories: ['football', 'other'],
  },
  {
    name: 'Barnes & Noble Author Events',
    url: 'https://www.barnesandnoble.com/b/bn-events/_/N-8q8',
    region: 'USA',
    description: 'In-store book signings and live talks with bestselling authors, athletes, musicians and public figures.',
    categories: ['book', 'celeb'],
  },
  {
    name: '92NY Live Conversations',
    url: 'https://www.92ny.org/',
    region: 'USA (New York)',
    description: 'Flagship NYC live talks and book conversations featuring world-famous athletes, actors and authors.',
    categories: ['book', 'celeb'],
  },
  {
    name: 'Waterstones Events',
    url: 'https://www.waterstones.com/events',
    region: 'United Kingdom',
    description: 'UK bookstore author signings and football/sports memoir Q&A tours across Britain.',
    categories: ['book', 'soccer'],
  },
  {
    name: 'Ticketmaster VIP & Meet & Greets',
    url: 'https://www.ticketmaster.com/',
    region: 'Global',
    description: 'Official VIP upgrade and meet & greet add-on packages for major arena tours and sports events.',
    categories: ['celeb', 'wrestling', 'other'],
  },
  {
    name: 'Legado del Deporte',
    url: 'https://legadodeldeporte.com/pages/firmas',
    region: 'Mexico & Latin America',
    description: 'Official sports memorabilia & autograph organizer hosting exclusive in-person firmas de autógrafos and meet & greets with global football legends.',
    categories: ['soccer', 'basketball', 'football'],
  },
  {
    name: 'Live Nation / VIP Nation',
    url: 'https://www.vipnation.com/',
    region: 'Global',
    description: 'Official Live Nation VIP Meet & Greet and individual photo op packages for major global arena tours and music superstars.',
    categories: ['celeb'],
  },
  {
    name: 'Please & Thank You (Please.co)',
    url: 'https://please.co/',
    region: 'USA & Global',
    description: 'Official VIP Meet & Greet upgrade partner for major touring rock, pop, country artists and WWE fan experiences.',
    categories: ['celeb', 'wrestling'],
  },
  {
    name: 'Front Row Promotions UK',
    url: 'https://frontrowpromotions.co.uk/events/',
    region: 'United Kingdom',
    description: 'UK sporting evenings featuring Liverpool, Manchester United, Tottenham, West Ham & England football legends with VIP photo ops.',
    categories: ['soccer', 'wrestling'],
  },
  {
    name: 'Eventbrite Meet & Greets',
    url: 'https://www.eventbrite.com/d/worldwide/meet-and-greet-sports/',
    region: 'Global',
    description: 'Local card shop signings, bookstore talks, watch parties and community athlete appearances worldwide.',
    categories: ['other', 'book', 'football', 'basketball', 'soccer'],
  },
];
