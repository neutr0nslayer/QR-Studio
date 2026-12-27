import type { SocialProfileConfig } from '../types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url: string): string {
  const trimmed = url.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return '#';
}

export function buildStandaloneProfileHtml(profile: SocialProfileConfig): string {
  const { theme } = profile;
  const fontCss =
    theme.fontFamily === 'serif'
      ? 'Georgia, Cambria, "Times New Roman", serif'
      : theme.fontFamily === 'mono'
        ? 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
        : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const btnRadius =
    theme.buttonShape === 'pill' ? '9999px' : theme.buttonShape === 'sharp' ? '4px' : '14px';

  const enabledLinks = profile.links.filter((l) => l.enabled && l.url.trim());

  const linksHtml = enabledLinks
    .map(
      (link) => `
      <a class="link-btn" href="${safeHref(link.url)}" target="_blank" rel="noopener noreferrer">
        <span>${escapeHtml(link.title || link.platform)}</span>
        <span aria-hidden="true">↗</span>
      </a>`
    )
    .join('\n');

  const contactBits = [
    profile.email
      ? `<a href="${safeHref(`mailto:${profile.email}`)}">${escapeHtml(profile.email)}</a>`
      : '',
    profile.phone
      ? `<a href="${safeHref(`tel:${profile.phone}`)}">${escapeHtml(profile.phone)}</a>`
      : '',
    profile.website
      ? `<a href="${safeHref(profile.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(profile.website)}</a>`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const bgImageCss = theme.backgroundImage
    ? `background-image: linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.55)), url('${escapeHtml(theme.backgroundImage)}'); background-size: cover; background-position: center;`
    : '';

  const cardCss =
    theme.layout === 'card'
      ? 'background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(14px); border: 1px solid rgba(255,255,255,0.14); border-radius: 24px; padding: 36px 28px; box-shadow: 0 24px 60px rgba(0,0,0,0.35);'
      : 'padding: 24px 16px;';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(profile.name || 'Social Profile')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      background-color: ${escapeHtml(theme.backgroundColor)};
      ${bgImageCss}
      color: ${escapeHtml(theme.textColor)};
      font-family: ${fontCss};
    }
    .container {
      width: 100%;
      max-width: 440px;
      text-align: center;
      ${cardCss}
    }
    .avatar {
      width: 96px;
      height: 96px;
      border-radius: 9999px;
      object-fit: cover;
      border: 3px solid rgba(255,255,255,0.25);
      margin-bottom: 16px;
    }
    h1 { font-size: 1.5rem; font-weight: 700; margin-bottom: 8px; }
    .bio { font-size: 0.95rem; opacity: 0.85; line-height: 1.5; margin-bottom: 20px; }
    .contact { font-size: 0.8rem; opacity: 0.78; margin-bottom: 22px; }
    .contact a { color: inherit; text-decoration: underline; }
    .links { display: flex; flex-direction: column; gap: 12px; }
    .link-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 20px;
      background-color: ${escapeHtml(theme.buttonColor)};
      color: ${escapeHtml(theme.buttonTextColor)};
      border-radius: ${btnRadius};
      text-decoration: none;
      font-weight: 600;
      font-size: 0.95rem;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .link-btn:hover { transform: translateY(-2px); opacity: 0.94; }
    footer { margin-top: 28px; font-size: 0.72rem; opacity: 0.55; }
  </style>
</head>
<body>
  <main class="container">
    ${profile.avatarDataUrl ? `<img class="avatar" src="${escapeHtml(profile.avatarDataUrl)}" alt="${escapeHtml(profile.name)}" />` : ''}
    <h1>${escapeHtml(profile.name || 'My Profile')}</h1>
    ${profile.bio ? `<p class="bio">${escapeHtml(profile.bio)}</p>` : ''}
    ${contactBits ? `<p class="contact">${contactBits}</p>` : ''}
    <div class="links">${linksHtml}</div>
    <footer>Exported with QR Studio — Privacy-First & Self-Hosted</footer>
  </main>
</body>
</html>`;
}
