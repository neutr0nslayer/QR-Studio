export interface SocialPlatformMeta {
  id: string;
  name: string;
  color: string;
  baseUrl: string;
  placeholder: string;
  svg: string;
}

const makeBadgeSvg = (bg: string, label: string, path?: string): string => {
  if (path) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${bg}"/>${path}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${bg}"/><text x="32" y="40" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700">${label}</text></svg>`;
};

export const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    color: '#25D366',
    baseUrl: 'https://wa.me/',
    placeholder: '8801700000000',
    svg: makeBadgeSvg(
      '#25D366',
      'WA',
      '<path fill="#fff" d="M32 14c-9.9 0-18 8.1-18 18 0 3.2.8 6.3 2.4 9L14 50l9.3-2.4c2.6 1.4 5.6 2.2 8.7 2.2 9.9 0 18-8.1 18-18s-8.1-17.8-18-17.8zm9.6 25.1c-.4 1.1-2.3 2.1-3.2 2.2-.9.1-1.9.2-3.1-.2-.7-.2-1.7-.6-2.9-1.1-5.1-2.2-8.4-7.4-8.6-7.7-.2-.3-2-2.7-2-5.1s1.3-3.6 1.7-4.1c.4-.5 1-.6 1.3-.6h1c.3 0 .7-.1 1.1.8.4 1 1.4 3.4 1.5 3.6.1.2.2.5 0 .8-.2.3-.3.5-.5.8-.3.3-.5.6-.8.8-.2.2-.5.5-.2 1 .3.5 1.3 2.1 2.8 3.4 1.9 1.7 3.5 2.2 4 2.5.5.2.8.2 1.1-.1.3-.3 1.2-1.4 1.6-1.9.3-.5.7-.4 1.1-.2.5.2 3 1.4 3.5 1.7.5.2.9.4 1 .6.1.2.1 1.3-.3 2.4z"/>'
    ),
  },
  {
    id: 'wechat',
    name: 'WeChat',
    color: '#07C160',
    baseUrl: 'https://u.wechat.com/',
    placeholder: 'wechat-id-or-url',
    svg: makeBadgeSvg(
      '#07C160',
      'WC',
      '<ellipse cx="26" cy="28" rx="13" ry="10.5" fill="#fff"/><polygon points="18,36 16,42 23,38" fill="#fff"/><circle cx="22" cy="26.5" r="1.8" fill="#07C160"/><circle cx="30" cy="26.5" r="1.8" fill="#07C160"/><ellipse cx="39" cy="36.5" rx="10.5" ry="8.5" fill="#e6f9ef" stroke="#07C160" stroke-width="1.5"/><polygon points="45,43 47.5,47.5 41.5,44.5" fill="#e6f9ef"/><circle cx="35.8" cy="35.5" r="1.4" fill="#07C160"/><circle cx="42.2" cy="35.5" r="1.4" fill="#07C160"/>'
    ),
  },
  {
    id: 'instagram',
    name: 'Instagram',
    color: '#E1306C',
    baseUrl: 'https://instagram.com/',
    placeholder: 'username',
    svg: makeBadgeSvg(
      '#E1306C',
      'IG',
      '<rect x="17" y="17" width="30" height="30" rx="8" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="32" cy="32" r="7.5" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="41.5" cy="22.5" r="2.2" fill="#fff"/>'
    ),
  },
  {
    id: 'facebook',
    name: 'Facebook',
    color: '#1877F2',
    baseUrl: 'https://facebook.com/',
    placeholder: 'username',
    svg: makeBadgeSvg(
      '#1877F2',
      'f',
      '<path fill="#fff" d="M36 52V35h5.7l.9-6.6H36v-4.2c0-1.9.5-3.2 3.3-3.2h3.5v-5.9c-.6-.1-2.7-.3-5.1-.3-5 0-8.5 3.1-8.5 8.7v4.9h-5.7V35h5.7v17H36z"/>'
    ),
  },
  {
    id: 'youtube',
    name: 'YouTube',
    color: '#FF0000',
    baseUrl: 'https://youtube.com/@',
    placeholder: 'channelname',
    svg: makeBadgeSvg(
      '#FF0000',
      'YT',
      '<rect x="13" y="20" width="38" height="24" rx="6" fill="#fff"/><polygon points="28,26 28,38 39,32" fill="#FF0000"/>'
    ),
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#111827',
    baseUrl: 'https://tiktok.com/@',
    placeholder: 'username',
    svg: makeBadgeSvg(
      '#111827',
      'TT',
      '<path fill="#fff" d="M36 16v21.5a6.5 6.5 0 1 1-4.5-6.2v4.6a2.3 2.3 0 1 0 1.3 2.1V16h3.2c.6 4.4 3.6 7.5 8 8v3.6c-3.1-.1-5.8-1.2-8-3.1z"/>'
    ),
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    color: '#0A66C2',
    baseUrl: 'https://linkedin.com/in/',
    placeholder: 'username',
    svg: makeBadgeSvg('#0A66C2', 'in'),
  },
  {
    id: 'x',
    name: 'X',
    color: '#0F172A',
    baseUrl: 'https://x.com/',
    placeholder: 'handle',
    svg: makeBadgeSvg(
      '#0F172A',
      'X',
      '<path fill="#fff" d="M20 18h6.4l7.2 10.1L42.3 18H46L35.4 30.3 46.8 46h-6.4l-7.8-10.9L23.2 46h-3.7l11.2-13.1L20 18z"/>'
    ),
  },
  {
    id: 'telegram',
    name: 'Telegram',
    color: '#229ED9',
    baseUrl: 'https://t.me/',
    placeholder: 'username',
    svg: makeBadgeSvg(
      '#229ED9',
      'TG',
      '<path fill="#fff" d="M47 18L16 30.2c-2.1.8-2.1 2-.4 2.5l7.9 2.5 18.4-11.6c.9-.5 1.7-.2 1 .4L28 37.5l-.6 8.3c.9 0 1.3-.4 1.8-.9l4.3-4.2 8.9 6.6c1.6.9 2.8.4 3.2-1.5L50 20.6c.6-2.4-.9-3.5-3-2.6z"/>'
    ),
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    color: '#E60023',
    baseUrl: 'https://pinterest.com/',
    placeholder: 'username',
    svg: makeBadgeSvg('#E60023', 'P'),
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    color: '#EAB308',
    baseUrl: 'https://snapchat.com/add/',
    placeholder: 'username',
    svg: makeBadgeSvg('#EAB308', 'SC'),
  },
  {
    id: 'threads',
    name: 'Threads',
    color: '#18181B',
    baseUrl: 'https://threads.net/@',
    placeholder: 'username',
    svg: makeBadgeSvg('#18181B', '@'),
  },
  {
    id: 'reddit',
    name: 'Reddit',
    color: '#FF4500',
    baseUrl: 'https://reddit.com/u/',
    placeholder: 'username',
    svg: makeBadgeSvg('#FF4500', 'r/'),
  },
  {
    id: 'discord',
    name: 'Discord',
    color: '#5865F2',
    baseUrl: 'https://discord.gg/',
    placeholder: 'invite-code',
    svg: makeBadgeSvg('#5865F2', 'DC'),
  },
  {
    id: 'github',
    name: 'GitHub',
    color: '#1F2937',
    baseUrl: 'https://github.com/',
    placeholder: 'username',
    svg: makeBadgeSvg('#1F2937', 'GH'),
  },
  {
    id: 'behance',
    name: 'Behance',
    color: '#1769FF',
    baseUrl: 'https://behance.net/',
    placeholder: 'username',
    svg: makeBadgeSvg('#1769FF', 'Bē'),
  },
  {
    id: 'dribbble',
    name: 'Dribbble',
    color: '#EA4C89',
    baseUrl: 'https://dribbble.com/',
    placeholder: 'username',
    svg: makeBadgeSvg('#EA4C89', 'Dr'),
  },
  {
    id: 'spotify',
    name: 'Spotify',
    color: '#1DB954',
    baseUrl: 'https://open.spotify.com/user/',
    placeholder: 'username',
    svg: makeBadgeSvg('#1DB954', 'SP'),
  },
];

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getPlatformById(id?: string): SocialPlatformMeta | undefined {
  if (!id) return undefined;
  return SOCIAL_PLATFORMS.find((p) => p.id === id);
}

export function normalizeSocialUrl(platformId: string, rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (platformId === 'custom') return `https://${trimmed}`;
  if (platformId === 'whatsapp') {
    const digits = trimmed.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : '';
  }
  const platform = getPlatformById(platformId);
  if (!platform) return `https://${trimmed}`;
  const cleanHandle = trimmed.replace(/^@/, '');
  return `${platform.baseUrl}${cleanHandle}`;
}
