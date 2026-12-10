import { CATEGORY_BY_KEY, type SportKey } from './categories';
import { getEventsBundle, slugify, type EventItem } from './events';
import starFameData from '../../data/star-fame.json';

const FAME_SCORES: Record<string, number> = (starFameData as { scores?: Record<string, number> })?.scores || {};

export interface StarProfile {
  name: string;
  slug: string;
  sport: SportKey;
  categorySlug: string;
  categoryLabel: string;
  img?: string;
  bio: string;
  events: EventItem[];
  isEvergreenIcon: boolean;
}

// High-search-volume global icons that always deserve permanent landing pages
// even between confirmed dates (captures year-round Google searches + email alerts)
const EVERGREEN_ICONS: { name: string; sport: SportKey; bio: string; img?: string }[] = [
  {
    name: 'Lionel Messi',
    sport: 'soccer',
    bio: 'Argentine football icon, 8-time Ballon d’Or winner and 2022 FIFA World Cup champion. Track official Inter Miami fan experiences, immersive tour appearances, and VIP meet & greet announcements.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b4/Lionel-Messi-Argentina-2022-FIFA-World-Cup_%28cropped%29.jpg/330px-Lionel-Messi-Argentina-2022-FIFA-World-Cup_%28cropped%29.jpg',
  },
  {
    name: 'Cristiano Ronaldo',
    sport: 'soccer',
    bio: 'Portuguese football legend and 5-time Ballon d’Or winner. Monitor brand activations, charity appearances, and official fan meet & greet opportunities worldwide.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d7/Cristiano_Ronaldo_playing_for_Al_Nassr_FC_against_Persepolis%2C_September_2023_%28cropped%29.jpg/330px-Cristiano_Ronaldo_playing_for_Al_Nassr_FC_against_Persepolis%2C_September_2023_%28cropped%29.jpg',
  },
  {
    name: 'Ronaldinho',
    sport: 'soccer',
    bio: 'Brazilian football legend and 2005 Ballon d’Or winner. Regularly headlines global legends charity matches, VIP dinners, and fan meet & greet tours across the USA, Europe, and Latin America.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Ronaldinho_in_2019.jpg/330px-Ronaldinho_in_2019.jpg',
  },
  {
    name: 'LeBron James',
    sport: 'basketball',
    bio: '4-time NBA champion, 4-time MVP, and the NBA’s all-time leading scorer. Track official Nike activations, Fanatics Fest appearances, and VIP fan experiences.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/LeBron_James_%2851959977144%29_%28cropped2%29.jpg/330px-LeBron_James_%2851959977144%29_%28cropped2%29.jpg',
  },
  {
    name: 'Stephen Curry',
    sport: 'basketball',
    bio: '4-time NBA champion, 2-time MVP, and greatest shooter in basketball history. Track Curry Brand store appearances, NBA All-Star fan events, and private/public signing announcements.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Steph_Curry_P20230117AS-1347_%28cropped%29.jpg/330px-Steph_Curry_P20230117AS-1347_%28cropped%29.jpg',
  },
  {
    name: 'Shaquille O’Neal',
    sport: 'basketball',
    bio: '4-time NBA champion and Basketball Hall of Famer. Frequently appears at major card shows, Fanatics Fest, DJ sets, and public autograph signings across the US.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/Shaquille_O%27Neal_October_2017_%28cropped%29.jpg/330px-Shaquille_O%27Neal_October_2017_%28cropped%29.jpg',
  },
  {
    name: 'Magic Johnson',
    sport: 'basketball',
    bio: '5-time NBA champion, Los Angeles Lakers icon, and Basketball Hall of Famer. Appears at Hall of Fame weekend events, speaking engagements, and VIP fan experiences.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Magic_Johnson_2014_%28cropped%29.jpg/330px-Magic_Johnson_2014_%28cropped%29.jpg',
  },
  {
    name: 'Caitlin Clark',
    sport: 'basketball',
    bio: 'WNBA superstar and NCAA all-time leading scorer. Track official brand store activations, WNBA fan days, and autograph appearance announcements.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Caitlin_Clark_2024_%28cropped%29.jpg/330px-Caitlin_Clark_2024_%28cropped%29.jpg',
  },
  {
    name: 'Victor Wembanyama',
    sport: 'basketball',
    bio: 'San Antonio Spurs center, 2024 NBA Rookie of the Year, and generational two-way phenom. Track NBA Experiences appearances, Fanatics signings, and US/France fan events.',
  },
  {
    name: 'Luka Doncic',
    sport: 'basketball',
    bio: 'Multi-time All-NBA First Team superstar and NBA scoring champion. Track Jordan Brand appearances, NBA All-Star fan events, and public autograph signings.',
  },
  {
    name: 'Jayson Tatum',
    sport: 'basketball',
    bio: 'Boston Celtics NBA Champion and multi-time All-NBA First Team forward. Track Jordan Brand pop-ups, championship autograph signings, and VIP meet & greets.',
  },
  {
    name: 'Anthony Edwards',
    sport: 'basketball',
    bio: 'Minnesota Timberwolves All-Star guard and Olympic gold medalist. Track adidas store activations, NBA fan fests, and public autograph sessions.',
  },
  {
    name: 'Giannis Antetokounmpo',
    sport: 'basketball',
    bio: '2-time NBA MVP, NBA Champion, and Milwaukee Bucks superstar. Track Nike appearances, NBA Global Games fan zones, and verified signing events.',
  },
  {
    name: 'Kevin Durant',
    sport: 'basketball',
    bio: '2-time NBA Champion, 2-time Finals MVP, and 4-time Olympic gold medalist. Track Fanatics Fest appearances, Nike events, and public autograph signings.',
  },
  {
    name: 'Nikola Jokic',
    sport: 'basketball',
    bio: '3-time NBA MVP and NBA Champion with the Denver Nuggets. Track NBA All-Star fan events, Nuggets fan fests, and authenticated signing announcements.',
  },
  {
    name: 'Shai Gilgeous-Alexander',
    sport: 'basketball',
    bio: 'Oklahoma City Thunder All-NBA superstar and Converse signature athlete. Track NBA meet & greets, sneaker-store pop-ups, and fan events.',
  },
  {
    name: 'Allen Iverson',
    sport: 'basketball',
    bio: 'Basketball Hall of Famer, 2001 NBA MVP, and cultural icon. Frequently headlines US sports card expos, Reebok appearances, and public autograph signings.',
  },
  {
    name: 'Dennis Rodman',
    sport: 'basketball',
    bio: '5-time NBA Champion and Basketball Hall of Famer. Regularly hosts public meet & greets, hobby shop autograph signings, and VIP photo ops nationwide.',
  },
  {
    name: 'Dwyane Wade',
    sport: 'basketball',
    bio: '3-time NBA Champion, Finals MVP, and Basketball Hall of Famer. Appears at NBA Legends events, book signings, and VIP fan experiences.',
  },
  {
    name: 'Larry Bird',
    sport: 'basketball',
    bio: '3-time NBA Champion, 3-time NBA MVP, and Boston Celtics Hall of Famer. Track authenticated public signings and NBA Legends appearances.',
  },
  {
    name: 'Angel Reese',
    sport: 'basketball',
    bio: 'WNBA All-Star forward for the Chicago Sky and NCAA Champion. Track Reebok activations, WNBA fan days, and public meet & greet announcements.',
  },
  {
    name: 'Paige Bueckers',
    sport: 'basketball',
    bio: 'WNBA star guard and NCAA National Champion. Track Nike activations, WNBA fan fests, and public autograph signing announcements.',
  },
  {
    name: 'Alexa Bliss',
    sport: 'wrestling',
    bio: 'Multi-time WWE Women’s Champion and fan-favorite WWE Superstar. Track WWE World, Comic-Con photo ops, and public autograph signings.',
  },
  {
    name: 'Blake Monroe',
    sport: 'wrestling',
    bio: 'Pro wrestling star and rising fan favorite. Track upcoming wrestling convention meet & greets, VIP photo ops, and public autograph signings.',
  },
  {
    name: 'Cody Rhodes',
    sport: 'wrestling',
    bio: 'The American Nightmare and Undisputed WWE Champion. Track WWE World, Fanatics Fest, and public autograph & photo op appearances.',
  },
  {
    name: 'Roman Reigns',
    sport: 'wrestling',
    bio: 'The Tribal Chief and multi-time WWE Champion. Track WrestleMania weekend WWE World appearances, VIP photo ops, and authenticated signings.',
  },
  {
    name: 'Rhea Ripley',
    sport: 'wrestling',
    bio: 'WWE Women’s World Champion and global superstar. Track WWE World, Comic-Con appearances, and public photo op & autograph tickets.',
  },
  {
    name: 'CM Punk',
    sport: 'wrestling',
    bio: 'Multi-time WWE World Champion and Chicago wrestling icon. Track WWE World, Fanatics Fest, and convention meet & greets.',
  },
  {
    name: 'John Cena',
    sport: 'wrestling',
    bio: '16-time World Champion, WWE legend, and Hollywood actor. Track Comic-Con photo ops, Fan Expo appearances, and farewell tour fan events.',
  },
  {
    name: 'Becky Lynch',
    sport: 'wrestling',
    bio: 'Multi-time WWE Women’s Champion and bestselling author. Track book signings, WWE World appearances, and convention meet & greets.',
  },
  {
    name: 'Bianca Belair',
    sport: 'wrestling',
    bio: 'The EST of WWE and multi-time WWE Women’s Champion. Track WWE World, store signings, and convention photo ops.',
  },
  {
    name: 'Seth Rollins',
    sport: 'wrestling',
    bio: 'Multi-time WWE World Champion and WrestleMania headliner. Track WWE World, Fanatics Fest, and public autograph signings.',
  },
  {
    name: 'Liv Morgan',
    sport: 'wrestling',
    bio: 'WWE Women’s World Champion and fan-favorite Superstar. Track WWE World, Comic-Con photo ops, and public autograph appearances.',
  },
  {
    name: 'Jey Uso',
    sport: 'wrestling',
    bio: 'Main Event Jey Uso and WWE Superstar. Track WWE World, Fanatics Fest, and public meet & greet signing events.',
  },
  {
    name: 'Tom Brady',
    sport: 'football',
    bio: '7-time Super Bowl champion and NFL legend. Track CardVault by Tom Brady store events, Fanatics Fest appearances, and VIP autograph signings.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Tom_Brady_2017.JPG/330px-Tom_Brady_2017.JPG',
  },
  {
    name: 'Shohei Ohtani',
    sport: 'baseball',
    bio: 'MLB superstar and multi-time MVP. Track Fanatics Fest appearances, Dodgers fan festivals, and authenticated signing announcements.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Shohei_Ohtani_2023.jpg/330px-Shohei_Ohtani_2023.jpg',
  },
  {
    name: 'Carlos Alcaraz',
    sport: 'other',
    bio: 'Multiple Grand Slam tennis champion. Track open practice days, US Open Fan Week, Laver Cup, and ATP tournament autograph sessions.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/Carlos_Alcaraz_%2853057497296%29_%28cropped%29.jpg/330px-Carlos_Alcaraz_%2853057497296%29_%28cropped%29.jpg',
  },
  {
    name: 'Roger Federer',
    sport: 'other',
    bio: '20-time Grand Slam champion and International Tennis Hall of Famer. Track Laver Cup ambassador appearances, charity exhibitions, and fan events.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bd/Roger_Federer_2012_Indian_Wells.jpg/330px-Roger_Federer_2012_Indian_Wells.jpg',
  },
  {
    name: 'Eric Cantona',
    sport: 'soccer',
    bio: 'Manchester United icon and French football legend. Headlines regular "An Evening With The King" theater and dinner events across the UK with VIP photo ops.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Eric_Cantona_2018.jpg/330px-Eric_Cantona_2018.jpg',
  },
  {
    name: 'Paolo Maldini',
    sport: 'soccer',
    bio: 'AC Milan and Italian football legend. Appears at European legends dinners, Serie A fan festivals, and VIP hospitality events.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Paolo_Maldini_2018.jpg/330px-Paolo_Maldini_2018.jpg',
  },
  {
    name: 'Francesco Totti',
    sport: 'soccer',
    bio: 'AS Roma legend and 2006 FIFA World Cup winner. Headlines Operazione Nostalgia fan villages and European football legends matches.',
    img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Francesco_Totti_2017.jpg/330px-Francesco_Totti_2017.jpg',
  },
];

const SKIP_STAR_RE = /^(teamup|add-?on|the hobby|sports card|card show|tcc event|pinstripe|kickz|tampa|mainely|philly|tristar|boston|state fayre|film|multi-sport|active atp|nba all-star|basketball hall|nba, nfl|liverpool legends|manchester united legends|man utd legends|arsenal legends|everton legends|newcastle legends|mind versus|odin vip|celebrating meat|abbamania|the irish|peggy the dog)/i;

function extractPrimaryStarName(player: string): string | null {
  const beforeDash = player.split(/\s*[—–]\s*/)[0].trim();
  const base = beforeDash.split(/\s*(?:&|\+|,|\band\b|\bfrom\b)\s*/i)[0].trim();
  const cleaned = base
    .replace(/\s*\([^)]*\)\s*/g, '')
    .replace(/\s+(?:VIP|Meet & Greet|Upgrade|Autograph|Public Signing|Book).*$/i, '')
    .trim();

  if (!cleaned || cleaned.length < 4 || cleaned.length > 36) return null;
  if (SKIP_STAR_RE.test(cleaned)) return null;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 3) return null;
  if (!/^[A-ZÀ-ÿ]/.test(words[0])) return null;
  return cleaned;
}

let cachedStars: StarProfile[] | null = null;

export function getStarProfiles(): StarProfile[] {
  if (cachedStars) return cachedStars;

  const bundle = getEventsBundle();
  const map = new Map<string, StarProfile>();

  // 1. Seed evergreen high-search icons first
  for (const icon of EVERGREEN_ICONS) {
    const slug = slugify(icon.name);
    const cat = CATEGORY_BY_KEY[icon.sport];
    map.set(slug, {
      name: icon.name,
      slug,
      sport: icon.sport,
      categorySlug: cat.slug,
      categoryLabel: cat.label,
      img: icon.img,
      bio: icon.bio,
      events: [],
      isEvergreenIcon: true,
    });
  }

  // 2. Group all upcoming live events by primary star
  for (const ev of bundle.events) {
    if (ev.source === 'sportscollectorsdigest.com' || ev.source === 'frontrowcardshow.com' || ev.source === 'cardshopmap.com') continue;
    if (/\b(card\s*show|sportscards?|collectibles?|collect-a-con|comic\s*con|memorabilia|trading\s+card|pop-?up|expo|festival|convention|legends?\s+(?:evening|night|dinner|day))\b/i.test(ev.player)) continue;
    const name = extractPrimaryStarName(ev.player);
    if (!name) continue;
    const slug = slugify(name);
    if (!slug) continue;

    const existing = map.get(slug);
    if (existing) {
      existing.events.push(ev);
      if (ev.img && !existing.isEvergreenIcon) existing.img = ev.img;
      else if (ev.img && !existing.img) existing.img = ev.img;
    } else {
      const cat = CATEGORY_BY_KEY[ev.sport];
      map.set(slug, {
        name,
        slug,
        sport: ev.sport,
        categorySlug: cat.slug,
        categoryLabel: cat.label,
        img: ev.img,
        bio: `Track verified upcoming ${name} meet & greet events, public autograph signings, photo ops, and fan appearances (${bundle.yearLabel}).`,
        events: [ev],
        isEvergreenIcon: false,
      });
    }
  }

  // Sort by objective global fame & live Wikipedia 30-day trend (biggest superstars first!), then event count, then A-Z
  cachedStars = [...map.values()].sort((a, b) => {
    const fa = FAME_SCORES[a.slug] || (a.isEvergreenIcon ? 8000 : 0);
    const fb = FAME_SCORES[b.slug] || (b.isEvergreenIcon ? 8000 : 0);
    return (
      fb - fa ||
      b.events.length - a.events.length ||
      Number(b.isEvergreenIcon) - Number(a.isEvergreenIcon) ||
      a.name.localeCompare(b.name)
    );
  });
  return cachedStars;
}
