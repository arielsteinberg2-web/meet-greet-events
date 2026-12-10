// Central Affiliate & Monetization Partner Registry
// Automatically synced with the same Cloudflare Pages env vars used in src/lib/events.ts:
//   PUBLIC_IMPACT_TM_BASE, PUBLIC_IMPACT_FANATICS_BASE, PUBLIC_EBAY_CAMPID,
//   PUBLIC_AMAZON_TAG, PUBLIC_IMPACT_STUBHUB_BASE, PUBLIC_IMPACT_VIVID_BASE
// As soon as any partner env var is set in Cloudflare Pages, every CTA & partner card
// across the entire blog automatically upgrades to tracked affiliate links with rel="noopener sponsored".

export type PartnerKey =
  | 'ticketmaster'
  | 'vipnation'
  | 'fanatics'
  | 'amazon'
  | 'ebay'
  | 'stubhub'
  | 'vividseats'
  | 'eventbrite';

export interface AffiliatePartner {
  key: PartnerKey;
  name: string;
  tagline: string;
  defaultUrl: string;
  ctaLabel: string;
  accent: string;
  warningNote?: string;
}

export const AFFILIATE_PARTNERS: Record<PartnerKey, AffiliatePartner> = {
  ticketmaster: {
    key: 'ticketmaster',
    name: 'Ticketmaster Official VIP',
    tagline: 'Primary-market concert & sports VIP Meet & Greet packages',
    defaultUrl: 'https://www.ticketmaster.com/discover/vip',
    ctaLabel: 'Check Ticketmaster VIP →',
    accent: '#026cdf',
  },
  vipnation: {
    key: 'vipnation',
    name: 'Live Nation / VIP Nation',
    tagline: 'Artist-run tour Meet & Greets, soundchecks & photo ops',
    defaultUrl: 'https://www.vipnation.com/tours',
    ctaLabel: 'Browse VIP Nation Tours →',
    accent: '#e91e8c',
  },
  fanatics: {
    key: 'fanatics',
    name: 'Fanatics Official Gear',
    tagline: 'Licensed stitched jerseys, helmets & collectibles to get signed',
    defaultUrl: 'https://www.fanatics.com/jerseys/d-19660167+z-9012798-3580964446',
    ctaLabel: 'Shop Official Jerseys →',
    accent: '#00e5cc',
  },
  amazon: {
    key: 'amazon',
    name: 'Amazon Signing Supplies',
    tagline: 'DecoColor oil paint pens, Bic Cristal, Staedtler & 8×10 top-loaders',
    defaultUrl: 'https://www.amazon.com/s?k=decocolor+silver+paint+pen+autograph+top+loader',
    ctaLabel: 'Shop Signing Pens & Sleeves →',
    accent: '#ff9900',
  },
  ebay: {
    key: 'ebay',
    name: 'eBay Memorabilia & Cards',
    tagline: 'Compare JSA/Beckett authenticated prices & raw items before signing',
    defaultUrl: 'https://www.ebay.com/b/Sports-Mem-Cards-Fan-Shop/64482/bn_1857919',
    ctaLabel: 'Check eBay Market Comps →',
    accent: '#e53238',
  },
  stubhub: {
    key: 'stubhub',
    name: 'StubHub',
    tagline: 'Secondary-market show seats (note: resale rarely transfers VIP M&G)',
    defaultUrl: 'https://www.stubhub.com/concert-tickets/grouping/1',
    ctaLabel: 'Check Resale Seats →',
    accent: '#6c3ce9',
    warningNote: 'Standard show seats only — VIP M&G perks usually require original-buyer ID.',
  },
  vividseats: {
    key: 'vividseats',
    name: 'Vivid Seats',
    tagline: 'Concert & sports seating with Buyer Guarantee',
    defaultUrl: 'https://www.vividseats.com/concerts',
    ctaLabel: 'Search Concert Seats →',
    accent: '#29b6f6',
    warningNote: 'Buy concert seats here if pairing with a separate primary VIP upgrade.',
  },
  eventbrite: {
    key: 'eventbrite',
    name: 'Eventbrite Signings',
    tagline: 'Local book tours, legends dinners & regional fan events',
    defaultUrl: 'https://www.eventbrite.com/d/online/autograph-signing/',
    ctaLabel: 'Explore Eventbrite Events →',
    accent: '#ff6d00',
  },
};

export function buildPartnerLink(
  key: PartnerKey,
  targetUrl?: string,
  campaign = 'blog'
): {
  href: string;
  rel: string;
  isAffiliate: boolean;
  partner: AffiliatePartner;
} {
  const partner = AFFILIATE_PARTNERS[key];
  const raw = targetUrl || partner.defaultUrl;

  try {
    const u = new URL(raw);
    if (!u.searchParams.has('utm_source')) {
      u.searchParams.set('utm_source', 'meetandgreet.events');
      u.searchParams.set('utm_medium', 'referral');
      u.searchParams.set('utm_campaign', campaign);
    }
    const tagged = u.toString();

    const tmBase = import.meta.env.PUBLIC_IMPACT_TM_BASE || '';
    const fanBase = import.meta.env.PUBLIC_IMPACT_FANATICS_BASE || '';
    const shBase = import.meta.env.PUBLIC_IMPACT_STUBHUB_BASE || '';
    const vsBase = import.meta.env.PUBLIC_IMPACT_VIVID_BASE || '';
    const ebCamp = import.meta.env.PUBLIC_EBAY_CAMPID || '';
    const amzTag = import.meta.env.PUBLIC_AMAZON_TAG || '';

    if ((key === 'ticketmaster' || key === 'vipnation') && tmBase) {
      return { href: `${tmBase}${encodeURIComponent(tagged)}`, rel: 'noopener sponsored', isAffiliate: true, partner };
    }
    if (key === 'fanatics' && fanBase) {
      return { href: `${fanBase}${encodeURIComponent(tagged)}`, rel: 'noopener sponsored', isAffiliate: true, partner };
    }
    if (key === 'stubhub' && shBase) {
      return { href: `${shBase}${encodeURIComponent(tagged)}`, rel: 'noopener sponsored', isAffiliate: true, partner };
    }
    if (key === 'vividseats' && vsBase) {
      return { href: `${vsBase}${encodeURIComponent(tagged)}`, rel: 'noopener sponsored', isAffiliate: true, partner };
    }
    if (key === 'ebay' && ebCamp) {
      u.searchParams.set('mkcid', '1');
      u.searchParams.set('mkrid', '711-53200-19255-0');
      u.searchParams.set('campid', ebCamp);
      return { href: u.toString(), rel: 'noopener sponsored', isAffiliate: true, partner };
    }
    if (key === 'amazon' && amzTag) {
      u.searchParams.set('tag', amzTag);
      return { href: u.toString(), rel: 'noopener sponsored', isAffiliate: true, partner };
    }

    return { href: tagged, rel: 'noopener', isAffiliate: false, partner };
  } catch {
    return { href: raw, rel: 'noopener', isAffiliate: false, partner };
  }
}
