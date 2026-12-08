import { CATEGORY_BY_KEY, type SportKey } from './categories';
import { getEventsBundle, type EventItem } from './events';

export interface TeamDef {
  slug: string;
  name: string;
  league: 'NBA' | 'NFL' | 'MLB' | 'Soccer' | 'WWE';
  sport: SportKey;
  city: string;
  match: RegExp;
  intro: string;
  howToMeet: string;
}

export interface TeamProfile extends TeamDef {
  events: EventItem[];
  categorySlug: string;
  categoryLabel: string;
}

export const TEAM_DEFS: TeamDef[] = [
  // ── NBA (Top GSC Growth Vertical) ──────────────────────────────────────────
  {
    slug: 'los-angeles-lakers',
    name: 'Los Angeles Lakers',
    league: 'NBA',
    sport: 'basketball',
    city: 'Los Angeles, CA',
    match: /\b(lakers|lebron james|magic johnson|shaquille o'?neal|michael cooper|dwight howard|austin reaves|luka doncic|kareem abdul-jabbar|james worthy|byron scott|derek fisher|robert horry)\b/i,
    intro: 'Track upcoming Los Angeles Lakers player meet & greets, NBA legend autograph signings, photo ops, and NBA Experiences VIP packages.',
    howToMeet: 'Lakers legends and current stars appear at major US collector expos (Chicago Sports Spectacular, Fanatics Fest, NSCC), Southern California hobby shops, and official NBA Experiences VIP weekends.',
  },
  {
    slug: 'chicago-bulls',
    name: 'Chicago Bulls',
    league: 'NBA',
    sport: 'basketball',
    city: 'Chicago, IL',
    match: /\b(chicago bulls|bulls|dennis rodman|scottie pippen|toni kukoc|horace grant|randy brown|matas buzelis|will perdue|bj armstrong|bill wennington|stacey king|derrick rose|joakim noah|artis gilmore)\b/i,
    intro: 'Find verified Chicago Bulls player meet & greets, dynasty legend autograph signings, and Chicago Sports Spectacular appearances.',
    howToMeet: 'Chicago Bulls legends and active roster players regularly appear at Chicago Sports Spectacular in Rosemont, local Chicagoland memorabilia stores, and official NBA fan events.',
  },
  {
    slug: 'boston-celtics',
    name: 'Boston Celtics',
    league: 'NBA',
    sport: 'basketball',
    city: 'Boston, MA',
    match: /\b(celtics|jayson tatum|larry bird|paul pierce|kevin garnett|kevin mchale|robert parish|cedric maxwell|dee brown|ray allen|jaylen brown|derrick white|bob cousy)\b/i,
    intro: 'Browse upcoming Boston Celtics player autograph signings, Hall of Famer meet & greets, and New England sports card show appearances.',
    howToMeet: 'Boston Celtics players and Hall of Famers appear at Boston-area memorabilia shows, CardVault stores, Fanatics Fest, and NBA Experiences events.',
  },
  {
    slug: 'new-york-knicks',
    name: 'New York Knicks',
    league: 'NBA',
    sport: 'basketball',
    city: 'New York, NY',
    match: /\b(knicks|patrick ewing|walt frazier|john starks|jalen brunson|karl-anthony towns|carmelo anthony|allan houston|bernard king|earl monroe|charles oakley|larry johnson)\b/i,
    intro: 'Discover confirmed New York Knicks player meet & greets, Madison Square Garden legend signings, and NYC pop-up appearances.',
    howToMeet: 'Knicks legends and active players host signings at Fanatics Fest NYC, flagship Manhattan sneaker & memorabilia stores, and East Coast collector expos.',
  },
  {
    slug: 'golden-state-warriors',
    name: 'Golden State Warriors',
    league: 'NBA',
    sport: 'basketball',
    city: 'San Francisco, CA',
    match: /\b(warriors|stephen curry|steph curry|klay thompson|draymond green|rick barry|chris mullin|mitch richmond|tim hardaway|andre iguodala|baron davis)\b/i,
    intro: 'Track Golden State Warriors player meet & greets, Curry Brand appearances, Bay Area signings, and NBA legend events.',
    howToMeet: 'Warriors stars and legends appear at Bay Area retail activations, official NBA All-Star & VIP Experiences, and major national autograph shows.',
  },
  {
    slug: 'miami-heat',
    name: 'Miami Heat',
    league: 'NBA',
    sport: 'basketball',
    city: 'Miami, FL',
    match: /\b(miami heat|dwyane wade|alonzo mouring|alonzo mourning|udonis haslem|tim hardaway|chris bosh|jimmy butler|bam adebayo|tyler herro|glen rice|shane battier)\b/i,
    intro: 'Find Miami Heat player meet & greets, championship legend signings, and South Florida sports memorabilia appearances.',
    howToMeet: 'Miami Heat players and alumni sign through South Florida promoters like Palm Beach Autographs, local hobby shops, and national collector expos.',
  },
  {
    slug: 'san-antonio-spurs',
    name: 'San Antonio Spurs',
    league: 'NBA',
    sport: 'basketball',
    city: 'San Antonio, TX',
    match: /\b(spurs|victor wembanyama|tim duncan|david robinson|tony parker|manu ginobili|george gervin|sean elliott|avery johnson)\b/i,
    intro: 'Track San Antonio Spurs meet & greets, Victor Wembanyama & dynasty legend signing alerts, and Texas collector shows.',
    howToMeet: 'Spurs legends and current stars appear at Texas card shows, Fiterman Sports signings, NBA Global Games Paris/Mexico City, and NBA Experiences VIP events.',
  },
  {
    slug: 'dallas-mavericks',
    name: 'Dallas Mavericks',
    league: 'NBA',
    sport: 'basketball',
    city: 'Dallas, TX',
    match: /\b(mavericks|dirk nowitzki|luka doncic|kyrie irving|jason kidd|michael finley|rolando blackman|mark aguirre|jason terry)\b/i,
    intro: 'Browse Dallas Mavericks player autograph signings, Dirk Nowitzki & Mavs alumni appearances, and Dallas-Fort Worth fan events.',
    howToMeet: 'Mavericks alumni and active players appear at Dallas Card Show, Texas memorabilia stores, and official NBA fan fests.',
  },
  {
    slug: 'philadelphia-76ers',
    name: 'Philadelphia 76ers',
    league: 'NBA',
    sport: 'basketball',
    city: 'Philadelphia, PA',
    match: /\b(76ers|sixers|allen iverson|julius erving|charles barkley|joel embiid|tyrese maxey|moses malone|maurice cheeks|andrew toney)\b/i,
    intro: 'Find Philadelphia 76ers player meet & greets, Allen Iverson & Dr. J autograph signings, and Pennsylvania sports expos.',
    howToMeet: '76ers legends appear regularly at The Philly Show, East Coast collector expos, and regional Pennsylvania autograph shops.',
  },
  {
    slug: 'milwaukee-bucks',
    name: 'Milwaukee Bucks',
    league: 'NBA',
    sport: 'basketball',
    city: 'Milwaukee, WI',
    match: /\b(milwaukee bucks|giannis antetokounmpo|damian lillard|khris middleton|oscar robertson|sidney moncrief|marques johnson|bobby portis)\b/i,
    intro: 'Track Milwaukee Bucks player meet & greets, Midwest autograph signings, and Wisconsin/Chicago collector show appearances.',
    howToMeet: 'Bucks players and alumni regularly sign at Midwest expos including Chicago Sports Spectacular and Wisconsin hobby shops.',
  },

  // ── NFL ────────────────────────────────────────────────────────────────────
  {
    slug: 'chicago-bears',
    name: 'Chicago Bears',
    league: 'NFL',
    sport: 'football',
    city: 'Chicago, IL',
    match: /\b(chicago bears|bears|brian urlacher|devin hester|dan hampton|richard dent|jim mcmahon|jim covert|mike singletary|steve fuller|mike brown|luther burden|montez sweat|caleb williams|walter payton)\b/i,
    intro: 'Find verified Chicago Bears player meet & greets, 1985 Bears legend signings, and Chicago Sports Spectacular appearances.',
    howToMeet: 'Chicago Bears players and Hall of Famers headline Chicago Sports Spectacular every year alongside regular Chicagoland hobby shop signings.',
  },
  {
    slug: 'dallas-cowboys',
    name: 'Dallas Cowboys',
    league: 'NFL',
    sport: 'football',
    city: 'Dallas, TX',
    match: /\b(cowboys|emmitt smith|troy aikman|michael irvin|roger staubach|deion sanders|micah parsons|ceedee lamb|dak prescott|drew pearson|randy white|tony dorsett|charles haley)\b/i,
    intro: 'Track Dallas Cowboys Hall of Famer autograph signings, active player meet & greets, and Texas memorabilia expos.',
    howToMeet: 'Cowboys legends appear frequently at Dallas-area card shows, Fiterman Sports signings, and major national collector conventions.',
  },
  {
    slug: 'new-england-patriots',
    name: 'New England Patriots',
    league: 'NFL',
    sport: 'football',
    city: 'Boston, MA',
    match: /\b(patriots|tom brady|rob gronkowski|julian edelman|ty law|adam vinatieri|randy moss|teddy bruschi|ted bruschi|vince wilfork|andre tippett|drake maye)\b/i,
    intro: 'Browse New England Patriots player autograph signings, Super Bowl champion meet & greets, and Massachusetts card show guests.',
    howToMeet: 'Patriots legends sign regularly at New England sports shows, CardVault by Tom Brady retail locations, and Crave The Auto promoters.',
  },
  {
    slug: 'green-bay-packers',
    name: 'Green Bay Packers',
    league: 'NFL',
    sport: 'football',
    city: 'Green Bay, WI',
    match: /\b(packers|brett favre|aaron rodgers|jordan love|antonio freeman|donald driver|leroy butler|jerry kramer|charles woodson|jordy nelson|clay matthews|ahman green)\b/i,
    intro: 'Find Green Bay Packers player meet & greets, Lambeau legend autograph signings, and Midwest collector show appearances.',
    howToMeet: 'Packers legends appear frequently at Wisconsin memorabilia stores, Chicago Sports Spectacular, and Fan HQ signings.',
  },
  {
    slug: 'pittsburgh-steelers',
    name: 'Pittsburgh Steelers',
    league: 'NFL',
    sport: 'football',
    city: 'Pittsburgh, PA',
    match: /\b(steelers|terry bradshaw|troy polamalu|jerome bettis|joe greene|hines ward|ben roethlisberger|troy fautanu|jack ham|mel blount|franco harris|rod woodson|tj watt)\b/i,
    intro: 'Discover Pittsburgh Steelers player autograph signings, Super Bowl legend appearances, and Pennsylvania public meet & greets.',
    howToMeet: 'Steelers stars and alumni sign through Western Pennsylvania promoters, Total Sports Enterprises, and major East Coast shows.',
  },
  {
    slug: 'buffalo-bills',
    name: 'Buffalo Bills',
    league: 'NFL',
    sport: 'football',
    city: 'Buffalo, NY',
    match: /\b(buffalo bills|jim kelly|thurman thomas|bruce smith|andre reed|josh allen|steve tasker|darryl talley)\b/i,
    intro: 'Track Buffalo Bills player autograph signings, Hall of Famer meet & greets, and Western New York public signing events.',
    howToMeet: 'Buffalo Bills legends and active players regularly host in-person signings through TSE Buffalo and Northeast sports memorabilia shows.',
  },

  // ── MLB ────────────────────────────────────────────────────────────────────
  {
    slug: 'new-york-yankees',
    name: 'New York Yankees',
    league: 'MLB',
    sport: 'baseball',
    city: 'New York, NY',
    match: /\b(yankees|mariano rivera|derek jeter|aaron judge|tino martinez|darryl strawberry|dwight gooden|wade boggs|andy pettitte|jorge posada|bernie williams|paul o'?neill|reggie jackson|don mattingly)\b/i,
    intro: 'Find New York Yankees player meet & greets, World Series legend autograph signings, and Tri-State memorabilia shows.',
    howToMeet: 'Yankees legends appear at Grand Slam Collectibles, Fanatics Fest NYC, and East Coast baseball card expos.',
  },
  {
    slug: 'chicago-cubs',
    name: 'Chicago Cubs',
    league: 'MLB',
    sport: 'baseball',
    city: 'Chicago, IL',
    match: /\b(chicago cubs|cubs|sammy sosa|andre dawson|ryne sandberg|fergie jenkins|shawon dunston|billy williams|kerry wood|anthony rizzo|kris bryant|lee smith)\b/i,
    intro: 'Browse Chicago Cubs player autograph signings, Wrigley legend meet & greets, and Chicago Sports Spectacular guests.',
    howToMeet: 'Cubs legends headline Chicago Sports Spectacular in Rosemont and local Chicagoland hobby shop signings year-round.',
  },
  {
    slug: 'los-angeles-dodgers',
    name: 'Los Angeles Dodgers',
    league: 'MLB',
    sport: 'baseball',
    city: 'Los Angeles, CA',
    match: /\b(dodgers|shohei ohtani|mookie betts|freddie freeman|steve garvey|tyler glasnow|tim leary|fernando valenzuela|orel hershiser|sandy koufax|clayton kershaw|kirk gibson)\b/i,
    intro: 'Track Los Angeles Dodgers player autograph signings, Shohei Ohtani & Dodger legend appearances, and California fan events.',
    howToMeet: 'Dodgers players and alumni appear at Southern California card shows, Dodgers FanFest, and Fanatics authenticated signings.',
  },

  // ── SOCCER (UK & EUROPE) ───────────────────────────────────────────────────
  {
    slug: 'liverpool-fc',
    name: 'Liverpool FC',
    league: 'Soccer',
    sport: 'soccer',
    city: 'Liverpool, UK',
    match: /\b(liverpool|steven gerrard|robbie fowler|jamie carragher|ian rush|kenny dalglish|john barnes|bruce grobbelaar|rickie lambert|alan kennedy|phil thompson|jan molby|sami hyypia|michael owen)\b/i,
    intro: 'Discover confirmed Liverpool FC legends evenings, Anfield icon meet & greets, VIP dinners, and photo op tours across the UK & Ireland.',
    howToMeet: 'Liverpool FC legends tour regularly through Superstar Speakers, A1 Sporting Speakers, and UK theater evenings with VIP meet & greet photo packages.',
  },
  {
    slug: 'manchester-united',
    name: 'Manchester United',
    league: 'Soccer',
    sport: 'soccer',
    city: 'Manchester, UK',
    match: /\b(manchester united|man utd|eric cantona|ryan giggs|bryan robson|dwight yorke|andy cole|yorke & cole|peter schmeichel|roy keane|gary neville|paul scholes|wayne rooney|rio ferdinand|teddy sheringham|denis irwin|lee sharpe|norman whiteside)\b/i,
    intro: 'Find verified Manchester United legends dinners, An Evening With VIP meet & greets, and live Q&A events across the UK & Ireland.',
    howToMeet: 'Manchester United icons appear nationwide through Superstar Speakers, Waterfront Hall Belfast, and official UK sporting dinners.',
  },
  {
    slug: 'arsenal-fc',
    name: 'Arsenal FC',
    league: 'Soccer',
    sport: 'soccer',
    city: 'London, UK',
    match: /\b(arsenal|tony adams|liam brady|alan smith|paul merson|ray parlour|ian wright|thierry henry|patrick vieira|dennis bergkamp|david seaman|martin keown|lee dixon|robert pires|sol campbell)\b/i,
    intro: 'Browse Arsenal FC legends evenings, Invincibles & Highbury icon meet & greets, and London VIP Q&A events.',
    howToMeet: 'Arsenal legends regularly host live sporting evenings in London and across the UK via Superstar Speakers, Eventbrite, and theater tours.',
  },
  {
    slug: 'celtic-fc',
    name: 'Celtic FC',
    league: 'Soccer',
    sport: 'soccer',
    city: 'Glasgow, UK',
    match: /\b(celtic|henrik larsson|john hartson|chris sutton|stiliyan petrov|neil lennon|martin o'?neill|frank mcavennie|charlie nicholas|packie bonner)\b/i,
    intro: 'Track Celtic FC legends evenings, An Exclusive Evening With Henrik Larsson & Lisbon/Parkhead icons across Scotland, Ireland & the UK.',
    howToMeet: 'Celtic legends appear at major theaters including Waterfront Hall Belfast, Glasgow venues, and Superstar Speakers tours.',
  },
  {
    slug: 'rangers-fc',
    name: 'Rangers FC',
    league: 'Soccer',
    sport: 'soccer',
    city: 'Glasgow, UK',
    match: /\b(rangers fc|glasgow rangers|rangers legends|ally mccoist|paul gascoigne|gazza|graeme souness|barry ferguson|brian laudrup|mark hateley|richard gough|terry butcher)\b/i,
    intro: 'Find Rangers FC legends meet & greets, Gazza & Ibrox icon live evenings, and VIP photo op tours across the UK.',
    howToMeet: 'Rangers legends regularly appear at UK & Northern Ireland sporting dinners through Superstar Speakers and A1 Sporting Speakers.',
  },
  {
    slug: 'real-madrid',
    name: 'Real Madrid',
    league: 'Soccer',
    sport: 'soccer',
    city: 'Madrid, Spain',
    match: /\b(real madrid|dani carvajal|cristiano ronaldo|roberto carlos|iker casillas|raul gonzalez|luis figo|zinedine zidane|jude bellingham|vinicius|mbappe|luka modric)\b/i,
    intro: 'Track Real Madrid player meet & greets, club store signing announcements in Spain, and global legends charity appearances.',
    howToMeet: 'Real Madrid stars appear at official club/sponsor pop-ups in Madrid, European legends matches, and international brand activations.',
  },
  {
    slug: 'fc-barcelona',
    name: 'FC Barcelona',
    league: 'Soccer',
    sport: 'soccer',
    city: 'Barcelona, Spain',
    match: /\b(barcelona|fc barcelona|lionel messi|ronaldinho|andres iniesta|xavi|carles puyol|rivaldo|lamine yamal|pedri|robert lewandowski)\b/i,
    intro: 'Track FC Barcelona player & legends meet & greets, Barça Legends tour events, and official signing announcements worldwide.',
    howToMeet: 'FC Barcelona icons appear at Barça Legends charity matches, European fan villages, and flagship sponsor pop-ups.',
  },

  // ── WWE ────────────────────────────────────────────────────────────────────
  {
    slug: 'wwe-superstars',
    name: 'WWE Superstars',
    league: 'WWE',
    sport: 'wrestling',
    city: 'USA & UK',
    match: /\b(wwe|wrestlemania|raw|smackdown|nxt|alexa bliss|blake monroe|cody rhodes|roman reigns|rhea ripley|cm punk|john cena|becky lynch|bianca belair|seth rollins|liv morgan|jey uso|undertaker|sting|sheamus|tiffany stratton|trick williams|jerry lawler|ted dibiase|bill goldberg|torrie wilson|tito santana|kane|jeff hardy|matt hardy|kurt angle|bret hart|mick foley|ric flair)\b/i,
    intro: 'Browse all verified WWE Superstar meet & greets, WrestleMania / WWE World photo ops, For The Love of Wrestling UK guests, and autograph sessions.',
    howToMeet: 'WWE Superstars host timed photo ops and autograph sessions through Epic/Leap Photo Ops, Fanatics Fest, For The Love of Wrestling (Manchester), and US collector shows.',
  },
];

let cachedTeams: TeamProfile[] | null = null;

export function getTeamProfiles(): TeamProfile[] {
  if (cachedTeams) return cachedTeams;
  const bundle = getEventsBundle();
  cachedTeams = TEAM_DEFS.map((t) => {
    const cat = CATEGORY_BY_KEY[t.sport];
    const events = bundle.events.filter((ev) => {
      if (t.sport === 'basketball' && ev.sport !== 'basketball' && !t.match.test(ev.player)) return false;
      const hay = `${ev.player} ${ev.title} ${ev.notes || ''}`;
      return t.match.test(hay);
    });
    return {
      ...t,
      events,
      categorySlug: cat.slug,
      categoryLabel: cat.label,
    };
  }).sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name));
  return cachedTeams;
}
