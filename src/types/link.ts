export type LinkStatus = 'active' | 'paused';

export type LinkType = 'standard' | 'whatsapp';

export type DeviceCategory = 'Desktop' | 'Mobile' | 'Tablet';

export interface TrackedLink {
  id: string;
  shortCode: string;
  originalUrl: string;
  title: string;
  linkType: LinkType;
  whatsappPhone: string;
  whatsappMessage: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  expiresAtMs: number;
  pinCode: string;
  pinHash: string;
  customDomain: string;
  aliases: string[];
  status: LinkStatus;
  clicks: number;
  ownerId: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  lastClickedAt: Date | null;
}

export interface PublicRedirect {
  shortCode: string;
  targetLinkId: string;
  originalUrl: string;
  title: string;
  expiresAtMs: number;
  pinHash: string;
  customDomain: string;
  status: LinkStatus;
  ownerId: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ClickEventRecord {
  id: string;
  linkId: string;
  ownerId: string;
  device: DeviceCategory;
  browser: string;
  referrer: string;
  city: string;
  country: string;
  timezone: string;
  clickedAt: Date | null;
}

export interface CreateLinkInput {
  shortCode: string;
  originalUrl: string;
  title: string;
  linkType: LinkType;
  whatsappPhone: string;
  whatsappMessage: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  expiresAtMs: number;
  pinCode: string;
  customDomain: string;
  aliases: string[];
}

export interface UpdateLinkInput {
  originalUrl: string;
  title: string;
  linkType: LinkType;
  whatsappPhone: string;
  whatsappMessage: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  expiresAtMs: number;
  pinCode: string;
  customDomain: string;
  aliases: string[];
  status: LinkStatus;
}

// Synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_CONSTRAINTS = {
  SHORT_CODE_MIN: 2,
  SHORT_CODE_MAX: 64,
  SHORT_CODE_REGEX: /^[a-zA-Z0-9_-]+$/,
  URL_MIN: 8,
  URL_MAX: 2048,
  URL_REGEX: /^https?:\/\/.+/,
  TITLE_MIN: 1,
  TITLE_MAX: 120,
  UTM_MAX: 64,
  WHATSAPP_PHONE_MAX: 24,
  WHATSAPP_MSG_MAX: 500,
  PIN_REGEX: /^[0-9]{4}$/,
  CUSTOM_DOMAIN_MAX: 120,
  CUSTOM_DOMAIN_REGEX: /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  MAX_ALIASES: 5,
  BROWSER_MAX: 48,
  REFERRER_MAX: 256,
  GEO_MAX: 64,
} as const;

export function normalizeShortCode(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, BLUEPRINT_CONSTRAINTS.SHORT_CODE_MAX);
}

export function normalizeCustomDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase()
    .slice(0, BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_MAX);
}

export function parseAliasesInput(raw: string, primarySlug?: string): string[] {
  const parts = raw
    .split(/[\s,]+/)
    .map((p) => normalizeShortCode(p))
    .filter((p) => p.length >= BLUEPRINT_CONSTRAINTS.SHORT_CODE_MIN);

  const unique: string[] = [];
  for (const part of parts) {
    if (primarySlug && part === primarySlug) continue;
    if (!unique.includes(part)) {
      unique.push(part);
    }
    if (unique.length >= BLUEPRINT_CONSTRAINTS.MAX_ALIASES) break;
  }
  return unique;
}

export function sanitizeWhatsappPhone(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, BLUEPRINT_CONSTRAINTS.WHATSAPP_PHONE_MAX);
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const digits = sanitizeWhatsappPhone(phone);
  if (!digits) return '';
  const trimmedMsg = message.trim().slice(0, BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX);
  if (!trimmedMsg) {
    return `https://wa.me/${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(trimmedMsg)}`.slice(
    0,
    BLUEPRINT_CONSTRAINTS.URL_MAX
  );
}

export async function hashLinkPin(targetLinkId: string, pinCode: string): Promise<string> {
  const trimmed = pinCode.trim();
  if (!trimmed) return '';
  const payload = new TextEncoder().encode(`${targetLinkId}:${trimmed}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatShortUrl(shortCode: string, customDomain?: string): string {
  const domain = normalizeCustomDomain(customDomain ?? '');
  if (domain && BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_REGEX.test(domain)) {
    return `https://${domain}/r/${shortCode}`;
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/r/${shortCode}`;
}

export function generateRandomSlug(length = 6): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  for (let i = 0; i < length; i++) {
    result += alphabet[values[i] % alphabet.length];
  }
  return result;
}

export function buildDestinationUrlWithUtm(
  baseUrl: string,
  utmSource: string,
  utmMedium: string,
  utmCampaign: string
): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (utmSource.trim()) parsed.searchParams.set('utm_source', utmSource.trim());
    if (utmMedium.trim()) parsed.searchParams.set('utm_medium', utmMedium.trim());
    if (utmCampaign.trim()) parsed.searchParams.set('utm_campaign', utmCampaign.trim());
    return parsed.toString().slice(0, BLUEPRINT_CONSTRAINTS.URL_MAX);
  } catch {
    return trimmed.slice(0, BLUEPRINT_CONSTRAINTS.URL_MAX);
  }
}

export function validateCreateLinkInput(input: CreateLinkInput): string | null {
  const slug = input.shortCode.trim();
  const title = input.title.trim();

  if (input.linkType === 'whatsapp') {
    const digits = sanitizeWhatsappPhone(input.whatsappPhone);
    if (digits.length < 7 || digits.length > 15) {
      return 'Enter a valid WhatsApp phone number including country code (7–15 digits).';
    }
    if (input.whatsappMessage.trim().length > BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX) {
      return `WhatsApp message must be at most ${BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX} characters.`;
    }
  } else {
    const url = input.originalUrl.trim();
    if (
      url.length < BLUEPRINT_CONSTRAINTS.URL_MIN ||
      url.length > BLUEPRINT_CONSTRAINTS.URL_MAX ||
      !BLUEPRINT_CONSTRAINTS.URL_REGEX.test(url)
    ) {
      return 'Enter a valid destination URL starting with http:// or https://.';
    }
    try {
      new URL(url);
    } catch {
      return 'Enter a valid destination URL.';
    }
  }

  if (
    slug.length < BLUEPRINT_CONSTRAINTS.SHORT_CODE_MIN ||
    slug.length > BLUEPRINT_CONSTRAINTS.SHORT_CODE_MAX ||
    !BLUEPRINT_CONSTRAINTS.SHORT_CODE_REGEX.test(slug)
  ) {
    return 'Short code must be 2–64 characters using only letters, numbers, hyphens, or underscores.';
  }

  if (title.length > BLUEPRINT_CONSTRAINTS.TITLE_MAX) {
    return `Title must be at most ${BLUEPRINT_CONSTRAINTS.TITLE_MAX} characters.`;
  }

  if (
    input.utmSource.trim().length > BLUEPRINT_CONSTRAINTS.UTM_MAX ||
    input.utmMedium.trim().length > BLUEPRINT_CONSTRAINTS.UTM_MAX ||
    input.utmCampaign.trim().length > BLUEPRINT_CONSTRAINTS.UTM_MAX
  ) {
    return `UTM parameters must be at most ${BLUEPRINT_CONSTRAINTS.UTM_MAX} characters each.`;
  }

  if (input.pinCode.trim() && !BLUEPRINT_CONSTRAINTS.PIN_REGEX.test(input.pinCode.trim())) {
    return 'PIN protection must be an exact 4-digit numeric code.';
  }

  const domain = normalizeCustomDomain(input.customDomain);
  if (domain && !BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_REGEX.test(domain)) {
    return 'Enter a valid custom domain hostname (e.g., go.yourbrand.com).';
  }

  if (input.aliases.length > BLUEPRINT_CONSTRAINTS.MAX_ALIASES) {
    return `You can configure at most ${BLUEPRINT_CONSTRAINTS.MAX_ALIASES} custom aliases per link.`;
  }

  for (const alias of input.aliases) {
    if (
      alias.length < BLUEPRINT_CONSTRAINTS.SHORT_CODE_MIN ||
      alias.length > BLUEPRINT_CONSTRAINTS.SHORT_CODE_MAX ||
      !BLUEPRINT_CONSTRAINTS.SHORT_CODE_REGEX.test(alias)
    ) {
      return `Alias "${alias}" must be 2–64 alphanumeric/hyphen/underscore characters.`;
    }
  }

  return null;
}

export function inferDefaultTitleFromUrl(url: string, linkType?: LinkType, phone?: string): string {
  if (linkType === 'whatsapp' && phone) {
    return `WhatsApp +${sanitizeWhatsappPhone(phone)}`.slice(0, BLUEPRINT_CONSTRAINTS.TITLE_MAX);
  }
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    const path = parsed.pathname === '/' ? '' : parsed.pathname.slice(0, 32);
    return `${host}${path}`.slice(0, BLUEPRINT_CONSTRAINTS.TITLE_MAX) || 'Tracked Link';
  } catch {
    return 'Tracked Link';
  }
}

const TIMEZONE_GEO_MAP: Record<string, { city: string; country: string }> = {
  'Asia/Kolkata': { city: 'Mumbai / Delhi', country: 'India' },
  'Asia/Calcutta': { city: 'Kolkata', country: 'India' },
  'Asia/Dubai': { city: 'Dubai', country: 'United Arab Emirates' },
  'Asia/Singapore': { city: 'Singapore', country: 'Singapore' },
  'Asia/Tokyo': { city: 'Tokyo', country: 'Japan' },
  'Asia/Seoul': { city: 'Seoul', country: 'South Korea' },
  'Asia/Shanghai': { city: 'Shanghai', country: 'China' },
  'Asia/Hong_Kong': { city: 'Hong Kong', country: 'Hong Kong' },
  'Asia/Bangkok': { city: 'Bangkok', country: 'Thailand' },
  'Asia/Jakarta': { city: 'Jakarta', country: 'Indonesia' },
  'Asia/Karachi': { city: 'Karachi', country: 'Pakistan' },
  'Asia/Dhaka': { city: 'Dhaka', country: 'Bangladesh' },
  'Asia/Riyadh': { city: 'Riyadh', country: 'Saudi Arabia' },
  'Europe/London': { city: 'London', country: 'United Kingdom' },
  'Europe/Paris': { city: 'Paris', country: 'France' },
  'Europe/Berlin': { city: 'Berlin', country: 'Germany' },
  'Europe/Amsterdam': { city: 'Amsterdam', country: 'Netherlands' },
  'Europe/Madrid': { city: 'Madrid', country: 'Spain' },
  'Europe/Rome': { city: 'Rome', country: 'Italy' },
  'Europe/Zurich': { city: 'Zurich', country: 'Switzerland' },
  'Europe/Stockholm': { city: 'Stockholm', country: 'Sweden' },
  'Europe/Dublin': { city: 'Dublin', country: 'Ireland' },
  'Europe/Warsaw': { city: 'Warsaw', country: 'Poland' },
  'Europe/Istanbul': { city: 'Istanbul', country: 'Turkey' },
  'America/New_York': { city: 'New York', country: 'United States' },
  'America/Chicago': { city: 'Chicago', country: 'United States' },
  'America/Denver': { city: 'Denver', country: 'United States' },
  'America/Los_Angeles': { city: 'Los Angeles', country: 'United States' },
  'America/Phoenix': { city: 'Phoenix', country: 'United States' },
  'America/Toronto': { city: 'Toronto', country: 'Canada' },
  'America/Vancouver': { city: 'Vancouver', country: 'Canada' },
  'America/Mexico_City': { city: 'Mexico City', country: 'Mexico' },
  'America/Sao_Paulo': { city: 'Sao Paulo', country: 'Brazil' },
  'America/Argentina/Buenos_Aires': { city: 'Buenos Aires', country: 'Argentina' },
  'Australia/Sydney': { city: 'Sydney', country: 'Australia' },
  'Australia/Melbourne': { city: 'Melbourne', country: 'Australia' },
  'Pacific/Auckland': { city: 'Auckland', country: 'New Zealand' },
  'Africa/Johannesburg': { city: 'Johannesburg', country: 'South Africa' },
  'Africa/Cairo': { city: 'Cairo', country: 'Egypt' },
  'Africa/Lagos': { city: 'Lagos', country: 'Nigeria' },
  'Africa/Nairobi': { city: 'Nairobi', country: 'Kenya' },
};

export function detectGeoFromEnvironment(): {
  city: string;
  country: string;
  timezone: string;
} {
  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timezone = 'UTC';
  }

  const mapped = TIMEZONE_GEO_MAP[timezone];
  if (mapped) {
    return {
      city: mapped.city.slice(0, BLUEPRINT_CONSTRAINTS.GEO_MAX),
      country: mapped.country.slice(0, BLUEPRINT_CONSTRAINTS.GEO_MAX),
      timezone: timezone.slice(0, BLUEPRINT_CONSTRAINTS.GEO_MAX),
    };
  }

  let city = 'Unknown City';
  if (timezone.includes('/')) {
    const rawCity = timezone.split('/').pop() ?? '';
    const cleaned = rawCity.replace(/_/g, ' ').trim();
    if (cleaned) city = cleaned;
  }

  let country = 'Unknown Region';
  try {
    const lang = typeof navigator !== 'undefined' ? navigator.language : '';
    const regionPart = lang.includes('-') ? lang.split('-').pop()?.toUpperCase() : '';
    if (regionPart && typeof Intl.DisplayNames !== 'undefined') {
      const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
      country = displayNames.of(regionPart) || regionPart;
    } else if (timezone.includes('/')) {
      country = timezone.split('/')[0].replace(/_/g, ' ');
    }
  } catch {
    country = 'Unknown Region';
  }

  return {
    city: city.slice(0, BLUEPRINT_CONSTRAINTS.GEO_MAX),
    country: country.slice(0, BLUEPRINT_CONSTRAINTS.GEO_MAX),
    timezone: timezone.slice(0, BLUEPRINT_CONSTRAINTS.GEO_MAX),
  };
}

export function detectClientTelemetry(): {
  device: DeviceCategory;
  browser: string;
  referrer: string;
  city: string;
  country: string;
  timezone: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let device: DeviceCategory = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) {
    device = 'Tablet';
  } else if (/Mobi|Android|iPhone|iPod/i.test(ua)) {
    device = 'Mobile';
  }

  let browser = 'Other';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let referrer = 'Direct';
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      const refUrl = new URL(document.referrer);
      referrer = refUrl.hostname || 'Direct';
    } catch {
      referrer = 'Direct';
    }
  }

  const geo = detectGeoFromEnvironment();

  return {
    device,
    browser: browser.slice(0, BLUEPRINT_CONSTRAINTS.BROWSER_MAX),
    referrer: referrer.slice(0, BLUEPRINT_CONSTRAINTS.REFERRER_MAX),
    city: geo.city,
    country: geo.country,
    timezone: geo.timezone,
  };
}
