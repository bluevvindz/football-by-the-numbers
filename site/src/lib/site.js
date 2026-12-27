// Site-wide constants and formatting. The name lives here only, so it can change in one place.
export const SITE = {
  name: 'Lucky or Good',
  tagline: 'Football records, stress-tested',
  url: 'https://football.secondorderdata.com',
  brand: 'Second Order Data',
  brandUrl: 'https://secondorderdata.com',
  contact: 'contact@secondorderdata.com',
  repo: 'https://github.com/bluevvindz/football-by-the-numbers',
};

// The picture shown when any page is shared (src/og.png, drawn from src/og.html). Without it, LinkedIn and
// others pick a random image off the page, such as a team logo.
export const SHARE = { path: '/og.png', alt: 'Lucky or Good: which football records hold up, and which ones got the bounces?' };

// Team logos: ONE switch. On = logos load at runtime from ESPN's image server (never stored in this repo).
// Off = team-colour badges everywhere. Flip to false if anyone asks us to take them down.
export const LOGOS = true;

export const NAV = [
  ['/', 'Home'],
  ['/odds/', 'Matchup'],
  ['/coach/', "You're the coach"],
  ['/race/', 'Playoff race'],
  ['/lucky/', 'Lucky or good?'],
  ['/scorecard/', 'Our record'],
  ['/players/', 'Players'],
  ['/tendencies/', 'Tendencies'],
  ['/myths/', 'Myths'],
  ['/refs/', 'Referees'],
];

export const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
export const signed = (v, d = 1) => { const r = Math.abs(v).toFixed(d), z = +r === 0; return `${z ? '' : v > 0 ? '+' : '−'}${r}`; };
export const rec = t => `${t.w}-${t.l}${t.t ? `-${t.t}` : ''}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const niceDate = iso => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
export const shortDate = iso => `${MONTHS[+iso.slice(5, 7) - 1].slice(0, 3)} ${+iso.slice(8, 10)}`;

export function teamIndex(d) {
  const T = {};
  for (const t of d.teams.list) T[t.team] = t;
  return T;
}

// "2.3 wins" / "1 win"
export const wins = v => `${fmt(Math.abs(v), 1)} win${Math.abs(v) === 1 ? '' : 's'}`;

// A plain phrase for a correlation used as "how much it carries over".
export function repeatWord(r) {
  if (r >= 0.5) return 'carries over strongly';
  if (r >= 0.35) return 'carries over';
  if (r >= 0.2) return 'carries over a little';
  if (r >= 0.1) return 'barely carries over';
  return 'does not carry over';
}

// "games through Dec 10": a week can be half played, so say the date of the last game.
export const asOf = m => `games through ${MONTHS[+m.last_game_date.slice(5, 7) - 1].slice(0, 3)} ${+m.last_game_date.slice(8, 10)}`;
