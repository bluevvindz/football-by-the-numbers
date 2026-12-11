import { NAV, SITE, niceDate } from './site.js';
import { esc } from './charts.js';

const CSS = `
/* VOICE: a sharp friend who checked the numbers. Plain, confident, a little playful.
   LOOK: a modern almanac. Paper and ink, one orange and one blue (colour-blind safe), big numbers.
   Orange = more than expected, blue = less. No team colours, no logos. */
:root{color-scheme:light;--bg:#fbfaf7;--card:#fff;--ink:#16181d;--dim:#5d6470;--faint:#e7e4dd;--line:#d9d5cc;--pos:#f47230;--neg:#257de0;--era0:#f3f0ea;--era1:#ffffff00;--acc:#16181d}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#121418;--card:#1a1d23;--ink:#eceef2;--dim:#9aa1ad;--faint:#2a2e36;--line:#343944;--pos:#e76624;--neg:#338ced;--era0:#1d2027;--acc:#eceef2}}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:70px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif}
h1,h2,h3,.num,.brand{font-family:Archivo,Inter,system-ui,sans-serif;font-stretch:112%;letter-spacing:-.01em}
h1{font-size:clamp(30px,4.6vw,56px);line-height:1.02;margin:0 0 14px;font-weight:850;text-wrap:balance}
h2{font-size:clamp(22px,2.8vw,32px);line-height:1.1;margin:48px 0 10px;font-weight:800;text-wrap:balance}
h3{font-size:19px;margin:24px 0 6px;font-weight:750}
p{margin:0 0 12px;max-width:68ch}
a{color:inherit;text-decoration-color:var(--pos);text-underline-offset:3px}
.dim{color:var(--dim)}.sm{font-size:13px}
.wrap{max-width:1120px;margin:0 auto;padding:0 max(4vw,16px)}
header.top{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--faint)}
header.top .wrap{display:flex;align-items:center;gap:18px;min-height:56px;flex-wrap:wrap}
.brand{font-weight:900;font-size:19px;text-decoration:none;white-space:nowrap}
.brand small{font-family:Inter;font-weight:500;font-size:12px;color:var(--dim);margin-left:8px;letter-spacing:0}
nav.links{display:flex;gap:4px 14px;flex-wrap:wrap;font-size:14px;margin-left:auto}
nav.links a{text-decoration:none;color:var(--dim);padding:6px 0}
nav.links a[aria-current=page]{color:var(--ink);font-weight:600;box-shadow:inset 0 -2px 0 var(--pos)}
@media(max-width:860px){nav.links{margin-left:0;overflow-x:auto;flex-wrap:nowrap;width:100%;padding-bottom:6px}nav.links a{white-space:nowrap;flex:none}}
.chartwrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
@media(max-width:640px){.chartwrap svg.chart{width:620px;max-width:none}.chartwrap.small svg.chart{width:520px}}
main{padding:28px 0 60px}
.lede{font-size:clamp(18px,2vw,21px);color:var(--ink);max-width:62ch}
.kicker{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim);font-weight:600;margin-bottom:8px}
.card{background:var(--card);border:1px solid var(--faint);border-radius:14px;padding:18px 20px;margin:16px 0}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
.stat{font-family:Archivo,Inter;font-stretch:112%;font-weight:900;font-size:clamp(38px,5vw,60px);line-height:1}
.stat.pos{color:var(--pos)}.stat.neg{color:var(--neg)}
.how{font-size:14px;color:var(--dim);border-left:3px solid var(--line);padding:2px 0 2px 12px;margin:8px 0 14px;max-width:70ch}
.verdict{font-size:clamp(19px,2.2vw,24px);font-weight:650;line-height:1.3;max-width:56ch;margin:6px 0 14px}
.pill{display:inline-block;font-size:12px;padding:2px 9px;border-radius:999px;background:var(--faint);color:var(--dim);font-weight:600}
.pill.pos{background:color-mix(in srgb,var(--pos) 18%,transparent);color:var(--ink)}.pill.neg{background:color-mix(in srgb,var(--neg) 18%,transparent);color:var(--ink)}
svg.chart{width:100%;height:auto;display:block;font:12px Inter,system-ui,sans-serif;overflow:visible}
svg.chart .grid{stroke:var(--faint)}svg.chart .axis{stroke:var(--ink);stroke-width:1}
svg.chart .ref{stroke:var(--dim);stroke-dasharray:4 4}
svg.chart .tick{fill:var(--dim)}svg.chart .axlab{fill:var(--dim);font-size:12.5px}
svg.chart .rowlab{fill:var(--ink);font-size:13px}svg.chart .val{fill:var(--ink);font-size:12.5px;font-variant-numeric:tabular-nums}
svg.chart .dimt{fill:var(--dim)}svg.chart .lab{font-size:12.5px;font-weight:600}svg.chart .lab.pos{fill:var(--pos)}svg.chart .lab.neg{fill:var(--neg)}
svg.chart rect.pos{fill:var(--pos)}svg.chart rect.neg{fill:var(--neg)}svg.chart rect.mute{fill:var(--line)}
svg.chart .era0{fill:var(--era0)}svg.chart .era1{fill:transparent}svg.chart .eralab{fill:var(--dim);font-size:11.5px;font-weight:600}
svg.chart .line{fill:none;stroke-width:2.2}svg.chart .line.a{stroke:var(--neg)}svg.chart .line.b{stroke:var(--pos)}svg.chart .line.c{stroke:var(--dim);stroke-dasharray:5 4}
svg.chart .dot.a{fill:var(--neg)}svg.chart .dot.b{fill:var(--pos)}svg.chart .dot.c{fill:var(--dim)}svg.chart .dot{stroke:var(--bg);stroke-width:1.5}
svg.chart .endlab{font-size:12.5px;font-weight:600}svg.chart .endlab.a{fill:var(--neg)}svg.chart .endlab.b{fill:var(--pos)}svg.chart .endlab.c{fill:var(--dim)}
svg.chart .pt{fill:var(--neg);stroke:var(--bg);stroke-width:2}svg.chart .pt.b{fill:var(--pos)}svg.chart .ptlab{fill:var(--ink);font-size:12px}
svg.chart .hov{cursor:default}svg.chart g.hov:hover rect,svg.chart circle.hov:hover{opacity:.8}
#tip{position:fixed;z-index:50;pointer-events:none;background:var(--ink);color:var(--bg);font-size:13px;line-height:1.4;padding:7px 10px;border-radius:8px;max-width:300px;display:none}
details.viewdata{margin:6px 0 18px;font-size:14px}details.viewdata summary{cursor:pointer;color:var(--dim)}
.tablewrap{overflow-x:auto;margin:8px 0}
table{border-collapse:collapse;font-size:14px;width:100%;font-variant-numeric:tabular-nums}
th{text-align:left;font-weight:600;color:var(--dim);font-size:12.5px;border-bottom:1px solid var(--line);padding:6px 10px 6px 0;white-space:nowrap}
td{border-bottom:1px solid var(--faint);padding:7px 10px 7px 0;vertical-align:top}
table.sortable th{cursor:pointer}
.src{font-size:12.5px;color:var(--dim);margin:4px 0 0}
select,button,input{font:inherit;color:inherit}
select{min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--card);padding:0 12px;font-size:16px}
.picker{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:10px 0}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.seg button{min-height:44px;padding:0 14px;background:var(--card);border:0;cursor:pointer;color:var(--dim)}
.seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.probbar{display:flex;height:22px;border-radius:6px;overflow:hidden;margin:12px 0 6px}
.probbar span{display:block;height:100%}
.matchnum{display:flex;justify-content:space-between;font-family:Archivo,Inter;font-weight:850;font-size:clamp(24px,3.4vw,38px)}
.games{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin:12px 0}
.game{background:var(--card);border:1px solid var(--faint);border-radius:12px;padding:10px 14px;font-size:14px}
.game .row{display:flex;justify-content:space-between;gap:8px}
.game .bar{display:flex;height:6px;border-radius:3px;overflow:hidden;margin:8px 0 4px}
.teamgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;font-size:14px}
.teamgrid a{display:block;padding:8px 10px;background:var(--card);border:1px solid var(--faint);border-radius:8px;text-decoration:none}
footer{border-top:1px solid var(--faint);padding:24px 0 40px;font-size:13px;color:var(--dim)}
footer p{max-width:none}
.toc{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}.toc a{font-size:14px}
.wpbox{min-height:180px}
`;

export function page({ path, title, description, body, d, og }) {
  const nav = NAV.map(([href, label]) => `<a href="${href}"${href === path || (href !== '/' && path.startsWith(href)) ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
  const full = path === '/' ? `${SITE.name}: ${SITE.tagline}` : `${title} | ${SITE.name}`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE.url}${path}"><meta property="og:title" content="${esc(og || full)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website"><meta property="og:url" content="${SITE.url}${path}"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body>
<header class="top"><div class="wrap"><a class="brand" href="/">${esc(SITE.name)}<small>${esc(SITE.tagline)}</small></a><nav class="links" aria-label="Sections">${nav}</nav></div></header>
<main><div class="wrap">${body.replace(/<svg class="chart"[\s\S]*?<\/svg>/g, m => `<div class="chartwrap">${m}</div>`)}</div></main>
<footer><div class="wrap">
<p>Updated ${esc(niceDate(d.meta.built_at.slice(0, 10)))}, with ${d.meta.season} season games through ${esc(niceDate(d.meta.last_game_date))}. This site updates itself every few hours in season.</p>
<p>${esc(d.meta.attribution)}</p>
<p>A <a href="${SITE.brandUrl}">${esc(SITE.brand)}</a> project. <a href="/about/">How it works</a> · <a href="${SITE.repo}">Code and data</a> · Spot something off? Email <a href="mailto:${SITE.contact}">${SITE.contact}</a>.</p>
</div></footer><div id="tip" role="tooltip"></div><script src="/client.js" defer></script>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "CF_BEACON_TOKEN"}'></script>
</body></html>`;
}
