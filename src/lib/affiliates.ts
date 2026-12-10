// Central Affiliate & Monetization Partner Registry
// Once Impact.com / CJ / Partnerize approves a partner, paste the tracking prefix below
// (e.g. 'https://ticketmaster.evyy.net/c/XXXXXXX/264167/4272?u=') and every CTA across
// the entire blog and site automatically upgrades to tracked affiliate links!

export type PartnerKey =
  | 'ticketmaster'
  | 'vipnation'
  | 'fanatics'
  | 'stubhub'
  | 'vividseats'
  | 'eventbrite';

export interface AffiliatePartner {
  key: PartnerKey;
  name: string;
  tagline: string;
  defaultUrl: string;
  /** Set to your Impact/CJ deep-link prefix when approved (URL-encodes target). Empty = direct link. */
  trackingPrefix: string;
  ctaLabel: string;
  accent: string;
}

export const AFFILIATE_PARTNERS: Record<PartnerKey, AffiliatePartner> = {
  ticketmaster: {
    key: 'ticketmaster',
    name: 'Ticketmaster Official VIP',
    tagline: 'Verified concert & sports VIP Meet & Greet upgrades',
    defaultUrl: 'https://www.ticketmaster.com/discover/vip',
    trackingPrefix: '',
    ctaLabel: 'Check Official Ticketmaster VIP →',
    accent: '#026cdf',
  },
  vipnation: {
    key: 'vipnation',
    name: 'Live Nation / VIP Nation',
    tagline: 'Official artist-run tour Meet & Greet & soundcheck packages',
    defaultUrl: 'https://www.vipnation.com/',
    trackingPrefix: '',
    ctaLabel: 'Browse VIP Nation Packages →',
    accent: '#e91e8c',
  },
  fanatics: {
    key: 'fanatics',
    name: 'Fanatics Authentic & Events',
    tagline: 'Official jerseys, helmets & certified collectibles to get signed',
    defaultUrl: 'https://www.fanatics.com/',
    trackingPrefix: '',
    ctaLabel: 'Shop Official Jerseys & Gear →',
    accent: '#00e5cc',
  },
  stubhub: {
    key: 'stubhub',
    name: 'StubHub',
    tagline: 'Secondary-market tickets for sold-out shows & conventions',
    defaultUrl: 'https://www.stubhub.com/',
    trackingPrefix: '',
    ctaLabel: 'Check Resale Availability →',
    accent: '#3f1d7a',
  },
  vividseats: {
    key: 'vividseats',
    name: 'Vivid Seats',
    tagline: 'Concert & sports tickets with Buyer Guarantee',
    defaultUrl: 'https://www.vividseats.com/',
    trackingPrefix: '',
    ctaLabel: 'Search Vivid Seats →',
    accent: '#29b6f6',
  },
  eventbrite: {
    key: 'eventbrite',
    name: 'Eventbrite',
    tagline: 'Local book signings, legends dinners & fan events',
    defaultUrl: 'https://www.eventbrite.com/',
    trackingPrefix: '',
    ctaLabel: 'Explore Eventbrite Signings →',
    accent: '#ff6d00',
  },
};

export function buildPartnerLink(key: PartnerKey, targetUrl?: string): {
  href: string;
  rel: string;
  isAffiliate: boolean;
  partner: AffiliatePartner;
} {
  const partner = AFFILIATE_PARTNERS[key];
  const raw = targetUrl || partner.defaultUrl;
  const isAffiliate = Boolean(partner.trackingPrefix);
  const href = isAffiliate
    ? `${partner.trackingPrefix}${encodeURIComponent(raw)}`
    : raw;
  return {
    href,
    rel: isAffiliate ? 'noopener sponsored' : 'noopener',
    isAffiliate,
    partner,
  };
}
