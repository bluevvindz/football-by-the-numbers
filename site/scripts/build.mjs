// Build the static site into dist/ from the pipeline's site.json. Fails if a claim guard fails.
import { copyFileSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadSite, pub } from './data.mjs';
import { allPages } from '../src/lib/pages.js';
import { page } from '../src/lib/layout.js';
import { SITE } from '../src/lib/site.js';
import { runClaims } from '../src/lib/claims.js';
import { lintCopy } from '../src/lib/lint.js';

const d = loadSite();
const gd = existsSync(pub('gameday.json')) ? JSON.parse(readFileSync(pub('gameday.json'), 'utf8')) : null;
const pages = allPages(d, gd);
const failed = runClaims(d, pages).filter(c => !c.ok);
if (failed.length) {
  for (const c of failed) console.error(`CLAIM FAILED [${c.id}] ${c.quote}\n   ${c.why}`);
  process.exit(1);
}
const lint = lintCopy(pages);
if (lint.length) { for (const l of lint) console.error(`COPY ${l}`); process.exit(1); }

const out = 'dist';
rmSync(out, { recursive: true, force: true });
const write = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s); };
for (const p of pages) write(join(out, p.path, 'index.html'), page({ ...p, d, gd }));
copyFileSync('src/client.js', join(out, 'client.js'));
copyFileSync('src/gameday.js', join(out, 'gameday.js'));
copyFileSync('src/og.png', join(out, 'og.png'));
mkdirSync(join(out, 'data'), { recursive: true });
for (const f of ['wp.json', 'predictions.json', 'site.json', 'gameday.json']) if (existsSync(pub(f))) copyFileSync(pub(f), join(out, 'data', f));
write(join(out, '404.html'), page({ path: '/404/', title: 'Not found', description: 'Page not found', d, gd, body: '<h1>Nothing here</h1><p><a href="/">Back to this season →</a></p>' }));
write(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE.url}/sitemap.xml\n`);
write(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map(p => `<url><loc>${SITE.url}${p.path}</loc><lastmod>${d.meta.built_at.slice(0, 10)}</lastmod></url>`).join('')}</urlset>\n`);
write(join(out, 'hub.json'), JSON.stringify({ name: SITE.name, tagline: SITE.tagline, url: SITE.url, updated: d.meta.built_at, expect_every_hours: 24, headline: pages[0].description }, null, 1));
write(join(out, 'CNAME'), SITE.url.replace('https://', '') + '\n');
console.log(`built ${pages.length} pages; ${runClaims(d, pages).length} claims checked`);
