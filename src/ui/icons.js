// Crisp bespoke dark-fantasy SVG emblem library (zero raw OS emojis in game UI).

const ICONS = Object.freeze({
  sword: `<path d="M19 3l2 2-9.5 9.5 2 2-1.4 1.4-2.6-2.6-3.5 3.5-1.5-1.5 3.5-3.5-2.6-2.6L6.4 9.8l2 2L18 2.2 19 3z" fill="currentColor"/>`,
  skull: `<path d="M12 2a7 7 0 0 0-7 7c0 2.4 1.2 4.5 3 5.7V18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-3.3c1.8-1.2 3-3.3 3-5.7a7 7 0 0 0-7-7zm-2.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM10 15h4v2h-4v-2z" fill="currentColor"/>`,
  shop: `<path d="M4 7l1.5-4h13L20 7v2a2 2 0 0 1-1.5 1.9V19a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-8.1A2 2 0 0 1 4 9V7zm4 6v5h8v-5H8z" fill="currentColor"/>`,
  forge: `<path d="M12 2c2.5 3.2 5 5.4 5 9a5 5 0 1 1-10 0c0-2.1 1-4 2.3-5.6.3 1.5 1.2 2.4 2.2 2.6-.7-1.9-.3-4 .5-6zm0 11.5a2 2 0 0 0-2 2 2 2 0 0 0 4 0 2 2 0 0 0-2-2z" fill="currentColor"/>`,
  event: `<path d="M12 2a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm.2 14.5a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zm1.5-5.3c-.7.5-.9.9-.9 1.8h-2c0-1.5.5-2.4 1.6-3.1.8-.5 1.2-.9 1.2-1.6a1.6 1.6 0 0 0-3.2 0H8.4a3.6 3.6 0 1 1 7.2 0c0 1.4-.7 2.2-1.9 2.9z" fill="currentColor"/>`,
  boss: `<path d="M3 18h18v2H3v-2zm1-2L2 7l5.5 4L12 4l4.5 7L22 7l-2 9H4z" fill="currentColor"/>`,
  heart: `<path d="M12 20.5s-7.5-4.7-9.2-9.2C1.7 8.4 3.5 5 7 5c2 0 3.6 1 5 2.7C13.4 6 15 5 17 5c3.5 0 5.3 3.4 4.2 6.3-1.7 4.5-9.2 9.2-9.2 9.2z" fill="currentColor"/>`,
  gold: `<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.22"/><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 7v10M9.5 9.8C9.5 8.6 10.6 8 12 8s2.5.6 2.5 1.7c0 2.1-5 1.4-5 3.6 0 1.1 1.1 1.7 2.5 1.7s2.5-.6 2.5-1.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  energy: `<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="currentColor"/>`,
  shield: `<path d="M12 2l8 3v6c0 5.3-3.4 9.5-8 11-4.6-1.5-8-5.7-8-11V5l8-3z" fill="currentColor"/>`,
  burn: `<path d="M12.5 2C15 5.2 18 7.6 18 12a6 6 0 1 1-12 0c0-2.6 1.3-5 3-6.8.1 1.8 1.2 2.9 2.3 3.2-.6-2.1-.1-4.4 1.2-6.4z" fill="currentColor"/>`,
  strength: `<path d="M15 4l5 5-2 2-1.5-1.5-6 6 1.5 1.5-2 2-3-3-3 3-1.5-1.5 3-3-3-3 2-2 1.5 1.5 6-6L13 6l2-2z" fill="currentColor"/>`,
  thorns: `<path d="M12 2l2.5 6.5L21 9l-5 4 1.5 7L12 16.5 6.5 20 8 13 3 9l6.5-.5L12 2z" fill="currentColor"/>`,
  vuln: `<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2"/>`,
  weak: `<path d="M12 3L4 19h16L12 3zm-1 6h2v5h-2V9zm0 7h2v2h-2v-2z" fill="currentColor"/>`,
  echo: `<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z" fill="currentColor"/>`,
  overclock: `<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 6v6l4 2.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
  deck: `<rect x="6" y="4" width="12" height="16" rx="2" fill="currentColor"/><path d="M4 7v11a2 2 0 0 0 2 2h9" stroke="currentColor" stroke-width="2" fill="none"/>`,
  soundOn: `<path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" fill="currentColor"/>`,
  soundOff: `<path d="M4 9v6h4l5 4V5L8 9H4zm11.5 1.5L17 9l2 2 2-2 1.5 1.5L20.5 12l2 2L21 15.5l-2-2-2 2L15.5 14l2-2-2-1.5z" fill="currentColor"/>`,
  relic: `<path d="M12 2l6 5-2 9-4 5-4-5-2-9 6-5z" fill="currentColor"/>`,
  play: `<path d="M7 5v14l11-7-11-7z" fill="currentColor"/>`,
  pause: `<path d="M6 5h4v14H6V5zm8 0h4v14h-4V5z" fill="currentColor"/>`,
});

export function iconSvg(name, size = 16, cls = '') {
  const path = ICONS[name] || ICONS.echo;
  return `<svg class="svg-icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
}
