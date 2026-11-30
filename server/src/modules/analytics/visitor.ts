/** Turns a raw visit (user agent, referrer, ?s= tag) into the fields stored per event. */

const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|slack|embedly|curl|wget|python-requests|headless/i;

const REFERRER_SOURCES: [RegExp, string][] = [
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'LinkedIn'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'X / Twitter'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(t\.me|telegram\.org)$/, 'Telegram'],
  [/(^|\.)(slack\.com|slack-redir\.net)$/, 'Slack'],
  [/(^|\.)(discord\.com|discordapp\.com)$/, 'Discord'],
  [/(^|\.)reddit\.com$/, 'Reddit'],
  [/(^|\.)github\.com$/, 'GitHub'],
  [/^(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com)$/, 'Email'],
  [/(^|\.)google\.[a-z.]+$/, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
];

const SOURCE_TAGS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  wa: 'WhatsApp',
  linkedin: 'LinkedIn',
  li: 'LinkedIn',
  twitter: 'X / Twitter',
  x: 'X / Twitter',
  facebook: 'Facebook',
  fb: 'Facebook',
  instagram: 'Instagram',
  ig: 'Instagram',
  telegram: 'Telegram',
  slack: 'Slack',
  discord: 'Discord',
  email: 'Email',
  mail: 'Email',
  resume: 'Resume',
  qr: 'QR code',
};

export function isBot(userAgent: string): boolean {
  return BOT_PATTERN.test(userAgent);
}

export function referrerHost(referrer: string): string | null {
  if (!referrer) {
    return null;
  }

  try {
    return new URL(referrer).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

/** A `?s=` tag wins over the referrer. No tag and no referrer means a direct visit. */
export function visitSource(tag: string, host: string | null): string {
  const cleanTag = tag.trim().toLowerCase();

  if (cleanTag) {
    return SOURCE_TAGS[cleanTag] ?? cleanTag.slice(0, 32);
  }

  if (!host) {
    return 'Direct';
  }

  return REFERRER_SOURCES.find(([pattern]) => pattern.test(host))?.[1] ?? host;
}

export function parseUserAgent(ua: string): { device: string; browser: string; os: string } {
  return { device: deviceOf(ua), browser: browserOf(ua), os: osOf(ua) };
}

function deviceOf(ua: string): string {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return 'Tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

// Order matters: Edge and Opera also say Chrome, and Chrome also says Safari.
function browserOf(ua: string): string {
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Firefox\/|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome\/|CriOS/.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Other';
}

function osOf(ua: string): string {
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/.test(ua)) return 'macOS';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}
