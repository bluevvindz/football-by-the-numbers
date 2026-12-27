import { LOGOS, NAV, SHARE, SITE, niceDate } from './site.js';
import { esc } from './charts.js';

const CSS = `
/* VOICE: a game-day broadcast that checked the numbers. Loud headlines, honest fine print.
   IDEA: the stadium at night: the field is the chart, the scoreboard is the result.
   COLOUR: night black-green, turf greens, chalk white, scoreboard amber. Orange = lucky / more than expected,
   blue = unlucky / less (colour-blind safe pair). Your team's colours take over the accent once you pick one.
   TYPE: Big Shoulders Display for headlines and numbers, Inter for reading. */
:root{color-scheme:dark;--bg:#0a110d;--card:#111b15;--panel:#111b15;--panel2:#16241b;--line:#2b4232;--faint:#1b2b20;--ink:#eef3ee;--dim:#9fb3a4;--chalk:#f4f7f1;
  --amber:#ffc83d;--luck:#ff7a1a;--unl:#4aa8ff;--pos:var(--luck);--neg:var(--unl);--turf1:#1d5a32;--turf2:#1a5230;--accent:var(--amber);--t1:#1d5a32;--t2:#ffc83d;--era0:#101b14}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:70px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif;overflow-x:clip}
h1,h2,h3,.num,.big{font-family:"Big Shoulders Display",Impact,sans-serif;letter-spacing:.01em}
h1{font-size:clamp(40px,6vw,72px);line-height:.95;margin:0 0 12px;font-weight:900;text-wrap:balance}
h2{font-size:clamp(30px,3.8vw,46px);line-height:1;margin:48px 0 10px;font-weight:900;text-wrap:balance}
h3{font-size:22px;margin:22px 0 6px;font-weight:800}
p{margin:0 0 12px;max-width:68ch}
a{color:inherit;text-decoration-color:var(--accent);text-underline-offset:3px}
.dim{color:var(--dim)}.sm{font-size:13.5px}
.wrap{max-width:1240px;margin:0 auto;padding:0 max(4vw,16px)}
header.top{position:sticky;top:0;z-index:30;background:rgba(10,17,13,.93);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;gap:16px;min-height:58px}
.brand{flex:none;font:900 26px "Big Shoulders Display",Impact,sans-serif;text-decoration:none;white-space:nowrap}.brand b{color:var(--accent)}
nav.links{display:flex;gap:2px;margin-left:auto;overflow-x:auto;scrollbar-width:none}
nav.links a{flex:none;text-decoration:none;color:var(--dim);font-weight:600;font-size:14px;padding:8px 10px;border-radius:8px;white-space:nowrap}
nav.links a:hover,nav.links a:focus-visible{color:var(--ink);background:var(--panel2)}
nav.links a[aria-current=page]{color:var(--ink);box-shadow:inset 0 -3px 0 var(--accent);border-radius:0}
.fav{flex:none}.fav select{min-height:40px;font-size:14px;max-width:190px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media(max-width:1500px){header.top .wrap{flex-wrap:wrap;gap:6px 12px;padding-top:6px}nav.links{margin-left:0;width:100%;order:3}.fav{margin-left:auto}}
.teamband{display:none;align-items:center;gap:14px;padding:12px max(4vw,16px);background:linear-gradient(90deg,var(--t1),color-mix(in srgb,var(--t1) 55%,#000));border-bottom:4px solid var(--t2)}
.teamband.on{display:flex}.teamband b{font:900 30px "Big Shoulders Display";color:#fff}.teamband span{color:rgba(255,255,255,.88);font-size:14px}.teamband .badge{width:54px;height:54px;font-size:18px}
.teamband a{color:#fff;font-weight:600;font-size:14px;margin-left:auto}
.badge{position:relative;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;width:40px;height:40px;background:var(--b1);color:#fff;border:3px solid var(--b2);font:900 14px "Big Shoulders Display";flex:none;letter-spacing:.03em;overflow:hidden;vertical-align:middle}
.badge.logo{background:#f4f7f1;border-color:var(--b1)}.badge.logo span{display:none}.badge img{width:80%;height:80%;object-fit:contain}
main{padding:28px 0 60px}
.bleed{margin:0 calc(50% - 50vw);padding:clamp(24px,3.5vw,48px) 0}
main>.wrap>.bleed:first-child{margin-top:-28px}
.wpbtn{background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:13px}
.bleed>.wrap>h2:first-of-type,.bleed>.wrap>h1:first-of-type{margin-top:0}
.lede{font-size:clamp(18px,2vw,21px);color:var(--ink);max-width:62ch}
.kicker,.kick{color:var(--accent);font-weight:700;font-size:14px;margin-bottom:6px;letter-spacing:.02em}
.card{background:linear-gradient(160deg,#1b2d21,#0f1913);border:1px solid #2e4a37;border-radius:16px;padding:16px 18px;margin:16px 0;box-shadow:0 14px 34px rgba(0,0,0,.35)}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
.stat{font-family:"Big Shoulders Display",Impact;font-weight:900;font-size:clamp(44px,6vw,72px);line-height:1}
.stat.pos{color:var(--pos)}.stat.neg{color:var(--neg)}
.how{font-size:14px;color:var(--dim);border-left:3px solid var(--line);padding:2px 0 2px 12px;margin:8px 0 14px;max-width:70ch}
.verdict{font-size:clamp(19px,2.2vw,24px);font-weight:700;line-height:1.3;max-width:56ch;margin:6px 0 14px}
.pill{display:inline-block;font-size:12px;padding:2px 9px;border-radius:999px;background:var(--faint);color:var(--dim);font-weight:600}
.pill.pos{background:color-mix(in srgb,var(--pos) 25%,transparent);color:var(--ink)}.pill.neg{background:color-mix(in srgb,var(--neg) 25%,transparent);color:var(--ink)}
.chartwrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
/* SVG charts scale to the screen; on a phone their text is drawn larger so it stays readable */
/* HTML bar charts */
.hb{margin:10px 0 4px;font-size:13.5px}
.hbr{display:grid;grid-template-columns:minmax(110px,34%) minmax(0,1fr);gap:4px 12px;align-items:center;min-height:26px}
.hbl{text-align:right;line-height:1.25}.hbl a{text-decoration:none}.hbl a:hover{text-decoration:underline}
.hbt{position:relative;height:18px;margin-right:4.2em}.hb.div .hbt{margin-right:7.5em}
.hbt i{position:absolute;top:0;bottom:0;border-radius:3px;background:var(--neg)}.hbt i.pos{background:var(--pos)}.hbt i.mute{background:#3d5946}
.hbt em{position:absolute;top:50%;transform:translateY(-50%);font-style:normal;white-space:nowrap;font-variant-numeric:tabular-nums}.hbt em small{color:var(--dim);font-size:12px}
.hbt.zero::before{content:"";position:absolute;left:var(--z);top:-4px;bottom:-4px;width:1px;background:var(--dim)}
.hbr.hov:hover .hbt i{opacity:.8}
.hbx .hbt{height:16px;border-top:1px solid var(--line);margin-top:4px}.hbx b,.hbh b{position:absolute;font-weight:400;color:var(--dim);font-size:12px;white-space:nowrap}.hbx b{transform:translateX(-50%);top:2px}
.hbh .hbt{height:20px}.hbh b{top:0;font-weight:600;font-size:12.5px}.hbh b.pos{color:var(--pos);padding-left:6px}.hbh b.neg{color:var(--neg);padding-right:6px}
.hbcap{color:var(--dim);font-size:12.5px;margin:4px 4.2em 0 calc(min(34%,9999px) + 12px);text-align:center;max-width:none}
.hbr.me .hbl{font-weight:800;color:var(--accent)}.hbr.me .hbt i{outline:2px solid var(--accent);outline-offset:1px}
tr.me td{background:color-mix(in srgb,var(--accent) 14%,transparent)}
@media(max-width:640px){.hbcap{margin:4px 0 0}.hbr{grid-template-columns:minmax(0,1fr);gap:2px}.hbl{text-align:left;font-size:13px}.hbr{margin-bottom:6px}.hbx .hbl,.hbh .hbl{display:none}}
nav.links{mask-image:linear-gradient(90deg,#000 calc(100% - 36px),transparent);-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 36px),transparent);padding-right:28px}
.teamfilter{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:8px 0 4px}
svg.chart{width:100%;height:auto;display:block;font:12px Inter,system-ui,sans-serif;overflow:visible}
svg.chart .grid{stroke:var(--faint)}svg.chart .axis{stroke:var(--dim);stroke-width:1}
svg.chart .ref{stroke:var(--dim);stroke-dasharray:4 4}
svg.chart .tick{fill:var(--dim)}svg.chart .axlab{fill:var(--dim);font-size:12.5px}
svg.chart .rowlab{fill:var(--ink);font-size:13px}svg.chart .val{fill:var(--ink);font-size:12.5px;font-variant-numeric:tabular-nums}
svg.chart .dimt{fill:var(--dim)}svg.chart .lab{font-size:12.5px;font-weight:600}svg.chart .lab.pos{fill:var(--pos)}svg.chart .lab.neg{fill:var(--neg)}
svg.chart rect.pos{fill:var(--pos)}svg.chart rect.neg{fill:var(--neg)}svg.chart rect.mute{fill:#3d5946}
svg.chart .era0{fill:var(--era0)}svg.chart .era1{fill:transparent}svg.chart .eralab{fill:var(--dim);font-size:11.5px;font-weight:600}
svg.chart .line{fill:none;stroke-width:2.2}svg.chart .line.a{stroke:var(--neg)}svg.chart .line.b{stroke:var(--pos)}svg.chart .line.c{stroke:var(--dim);stroke-dasharray:5 4}
svg.chart .dot.a{fill:var(--neg)}svg.chart .dot.b{fill:var(--pos)}svg.chart .dot.c{fill:var(--dim)}svg.chart .dot{stroke:var(--bg);stroke-width:1.5}
svg.chart .endlab{font-size:12.5px;font-weight:600}svg.chart .endlab.a{fill:var(--neg)}svg.chart .endlab.b{fill:var(--pos)}svg.chart .endlab.c{fill:var(--dim)}
svg.chart .pt{fill:var(--neg);stroke:var(--bg);stroke-width:2}svg.chart .pt.b{fill:var(--pos)}svg.chart .ptlab{fill:var(--ink);font-size:12px}
svg.chart .hov{cursor:default}svg.chart g.hov:hover rect,svg.chart circle.hov:hover{opacity:.8}
#tip{position:fixed;z-index:50;pointer-events:none;background:var(--chalk);color:#0a110d;font-size:13px;line-height:1.4;padding:7px 10px;border-radius:8px;max-width:300px;display:none}
details.viewdata{margin:6px 0 18px;font-size:14px}details.viewdata summary{cursor:pointer;color:var(--dim)}
.tablewrap,.scroll{overflow-x:auto;margin:8px 0}
table{border-collapse:collapse;font-size:14px;width:100%;font-variant-numeric:tabular-nums}
th{text-align:left;font-weight:600;color:var(--dim);font-size:12.5px;border-bottom:1px solid var(--line);padding:6px 10px 6px 0;white-space:nowrap}
td{border-bottom:1px solid var(--faint);padding:7px 10px 7px 0;vertical-align:top}td.n{text-align:right;white-space:nowrap}
table.sortable th{cursor:pointer}
.src{font-size:12.5px;color:var(--dim);margin:4px 0 0}
select,button,input{font:inherit;color:inherit}
select{min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);font:600 16px Inter,sans-serif;padding:0 10px}
.btn{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);font:600 15px Inter,sans-serif;cursor:pointer}
.btn.go{background:var(--accent);color:#120d00;border-color:var(--accent)}
.btn:disabled{cursor:default}
.btn:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible,button:focus-visible{outline:3px solid var(--amber);outline-offset:2px}
.picker,.ctrl{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:14px 0 4px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.seg button{min-height:44px;padding:0 16px;background:var(--panel2);border:0;cursor:pointer;color:var(--dim);font-weight:600}
.seg button[aria-pressed=true]{background:var(--chalk);color:#0a110d}
.games{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin:12px 0}
.game{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 14px;font-size:14px}
.game .row{display:flex;justify-content:space-between;gap:8px}
.game .bar{display:flex;height:6px;border-radius:3px;overflow:hidden;margin:8px 0 4px}
.teamgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;font-size:14px}
.teamgrid a{display:flex;align-items:center;gap:10px;padding:8px 10px;background:var(--panel);border:1px solid var(--line);border-radius:10px;text-decoration:none;font-weight:600}
.teamgrid a:hover{border-color:var(--accent)}
.teamhead{display:flex;align-items:center;gap:16px;margin:0 0 8px}.teamhead .badge{width:72px;height:72px;font-size:22px;border-width:4px}.teamhead h1{margin:0}
footer{border-top:1px solid var(--line);padding:24px 0 40px;font-size:13px;color:var(--dim)}
footer p{max-width:none}
.strips{gap:20px 40px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}.ranks small{color:var(--dim)}.strips h3{margin-bottom:4px}
.strip{border-bottom:1px solid var(--faint)}.strip summary{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) 3.6em 3.4em;gap:10px;align-items:center;min-height:44px;cursor:pointer;list-style:none;font-size:14px;line-height:1.25}
.strip summary::-webkit-details-marker{display:none}.strip summary:hover .sl,.strip[open] .sl{color:var(--accent)}
.st{position:relative;height:22px;margin:0 6px}.st::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px solid var(--line)}
.st i{position:absolute;top:6px;bottom:6px;width:2px;margin-left:-1px;background:var(--dim);opacity:.55}.st b{position:absolute;top:0;bottom:0;width:8px;margin-left:-4px;border-radius:3px;background:var(--accent);box-shadow:0 0 0 2px var(--bg)}
.sv{text-align:right;font-variant-numeric:tabular-nums}.srk{text-align:right;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:13px}
.sd{padding:0 0 14px;font-size:13.5px}.sd p{margin:0 0 8px;color:var(--dim)}.sd ol{list-style:none;margin:0;padding:0;columns:3 130px;column-gap:18px}.sd li{display:flex;gap:6px;break-inside:avoid;padding:1px 0}.sd li span{color:var(--dim);min-width:1.6em;text-align:right}.sd li em{margin-left:auto;font-style:normal;font-variant-numeric:tabular-nums}.sd li.me{font-weight:800;color:var(--accent)}
.ranks ul{list-style:none;margin:0;padding:0}.ranks li{display:flex;gap:12px;align-items:baseline;padding:3px 0}.ranks li b{font-family:"Big Shoulders Display",Impact;font-weight:900;font-size:30px;line-height:1;min-width:1.9em}.ranks h3{margin-top:0}
.toc{display:flex;flex-wrap:wrap;gap:8px 16px;margin:14px 0 0}.toc a{font-size:14px}
.wpbox{min-height:180px}
/* the luck field */
.hero{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:22px;align-items:start;margin-top:18px}
@media(max-width:900px){.hero{grid-template-columns:minmax(0,1fr)}}
.field{position:relative;border-radius:14px;overflow:hidden;background:repeating-linear-gradient(90deg,var(--turf1) 0 5%,var(--turf2) 5% 10%);box-shadow:inset 0 0 0 3px rgba(244,247,241,.85),0 20px 50px rgba(0,0,0,.45);aspect-ratio:2.05/1;min-height:300px}
.ez{position:absolute;top:0;bottom:0;width:8.333%;display:flex;align-items:center;justify-content:center}
.ez span{writing-mode:vertical-rl;transform:rotate(180deg);font:900 clamp(18px,2.6vw,34px) "Big Shoulders Display";letter-spacing:.12em;color:rgba(255,255,255,.92)}
.ez.l{left:0;background:color-mix(in srgb,var(--unl) 70%,#0b2a18)}.ez.r{right:0;background:color-mix(in srgb,var(--luck) 72%,#2a160b)}.ez.r span{transform:none}
.yl{position:absolute;top:0;bottom:0;width:2px;background:rgba(244,247,241,.55)}
.ynum{position:absolute;bottom:22px;transform:translateX(-50%);font:800 clamp(12px,1.6vw,20px) "Big Shoulders Display";color:rgba(244,247,241,.8)}
.ynum.t{top:22px;bottom:auto;transform:translateX(-50%) rotate(180deg)}
.chip{position:absolute;transform:translate(-50%,-50%);font:800 clamp(10px,1.15vw,13px) Inter;padding:3px 6px;border-radius:6px;background:var(--chalk);color:#0a110d;border:0;cursor:pointer;transition:left .45s ease,top .45s ease,box-shadow .2s;box-shadow:0 2px 6px rgba(0,0,0,.4);min-width:38px;min-height:22px;display:inline-flex;align-items:center;gap:3px}
.chip img{width:16px;height:16px;object-fit:contain}
.chip.lk{background:#ffe2cc}.chip.ul{background:#d6ebff}
.chip:hover,.chip:focus-visible,.chip.on{box-shadow:0 0 0 3px var(--amber),0 2px 8px rgba(0,0,0,.5);z-index:5;outline:none}
.chip.fav{box-shadow:0 0 0 3px var(--accent),0 0 18px var(--accent);z-index:4}
.q{position:absolute;font:900 clamp(16px,2.6vw,34px)/.95 "Big Shoulders Display";color:rgba(255,255,255,.14);pointer-events:none;letter-spacing:.04em}
.q.tl{left:11%;top:9%}.q.tr{right:11%;top:9%;text-align:right}.q.bl{left:11%;bottom:9%}.q.br{right:11%;bottom:9%;text-align:right}
.side{position:absolute;left:50%;transform:translateX(-50%);font:700 11.5px Inter;color:rgba(255,255,255,.85);background:rgba(0,0,0,.35);padding:1px 8px;border-radius:999px;white-space:nowrap;pointer-events:none}.side.t{top:4px}.side.b{bottom:4px}
.mid{position:absolute;left:8.333%;right:8.333%;top:50%;border-top:2px dashed rgba(244,247,241,.35);pointer-events:none}
input[type=range]{flex:1;min-width:180px;accent-color:var(--accent);height:44px}
.vlist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:10px}@media(max-width:700px){.vlist{grid-template-columns:minmax(0,1fr)}}
.vlist h3{font-size:22px;margin-top:0}.lnk{background:none;border:0;color:var(--ink);font:700 14px Inter;text-decoration:underline;text-decoration-color:var(--accent);text-underline-offset:3px;cursor:pointer;padding:6px 0;min-height:32px}
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:28px}@media(max-width:820px){.tiles{grid-template-columns:minmax(0,1fr)}}
.tile{display:flex;flex-direction:column;gap:6px;text-decoration:none;padding:20px;border-radius:16px;background:linear-gradient(160deg,#1b2d21,#0f1913);border:1px solid #2e4a37;min-height:150px;transition:transform .15s,border-color .15s}
.tile:hover,.tile:focus-visible{transform:translateY(-3px);border-color:var(--accent);outline:none}.tile b{font:900 30px/1 "Big Shoulders Display"}.tile span:last-child{color:var(--dim);font-size:14.5px}
@media(prefers-reduced-motion:reduce){.chip,.tile{transition:none}}
/* team card */
.chead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.ovr{font:900 64px/0.85 "Big Shoulders Display";color:var(--accent)}.ovr small{display:block;font:600 11px Inter;color:var(--dim);text-align:right;margin-top:4px}
.tname{font:900 30px/1 "Big Shoulders Display"}.rec{color:var(--dim);font-size:14px;margin-top:4px}
.attrs{display:grid;gap:7px;margin:14px 0 10px}
.attr{display:grid;grid-template-columns:118px 34px minmax(0,1fr);gap:8px;align-items:center;font-size:13.5px}
.attr .v{font:800 18px "Big Shoulders Display";text-align:right}
.bar{height:8px;border-radius:4px;background:#22382a;overflow:hidden}.bar i{display:block;height:100%;background:var(--chalk);border-radius:4px}
.tags{display:flex;flex-wrap:wrap;gap:6px}.tag{font-size:12.5px;font-weight:600;padding:3px 9px;border-radius:999px;background:#22382a}
.tag.drillable{border:1px solid transparent;color:var(--ink);font:600 12.5px Inter,sans-serif;cursor:pointer;min-height:32px}.tag.drillable:hover,.tag.drillable[aria-expanded=true]{border-color:var(--accent)}.tag.drillable[aria-expanded=true] span{display:inline-block;transform:rotate(90deg)}
.drill{margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(5,8,6,.6);font-size:14px}.drill p{margin:0 0 8px}.drill table{font-size:13.5px}.drill b.w{color:var(--luck)}.drill b.l{color:var(--unl)}
.tag.lk{background:color-mix(in srgb,var(--luck) 30%,transparent)}.tag.ul{background:color-mix(in srgb,var(--unl) 30%,transparent)}
/* scoreboard + matchup */
.board{background:#050806;border:3px solid #2b2b2b;border-radius:14px;padding:14px 18px;box-shadow:inset 0 0 30px rgba(255,200,61,.06)}
.digits{white-space:nowrap;font:900 clamp(30px,3.5vw,54px)/1 "Big Shoulders Display";color:var(--amber);text-shadow:0 0 18px rgba(255,200,61,.35);font-variant-numeric:tabular-nums}
.vs{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr) minmax(0,1fr);gap:16px;align-items:start}
@media(max-width:820px){.vs{grid-template-columns:minmax(0,1fr)}.vsmid{order:-1}}
.vs .card{margin:0}.vsmid{text-align:center}
.hist{display:flex;align-items:flex-end;gap:2px;height:110px;margin-top:10px}
.hist i{flex:1;border-radius:2px 2px 0 0;min-height:1px}
.cmp{display:grid;gap:6px;margin-top:12px;background:rgba(5,8,6,.72);border-radius:14px;padding:10px 14px 14px}
.cmprow{display:grid;grid-template-columns:minmax(0,1fr) 170px minmax(0,1fr);gap:8px;align-items:center;font-size:13.5px}
.cmprow .lb{text-align:center;color:var(--dim)}.cmprow .a{display:flex;justify-content:flex-end;align-items:center}.cmprow .bar{flex:1}
.cmprow .a .bar i{margin-left:auto}
#matchup{transition:background .4s}
/* coach */
.coach{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:22px}
@media(max-width:900px){.coach{grid-template-columns:minmax(0,1fr)}}
.coach .card{margin:0}
.ball{position:absolute;top:50%;width:26px;height:16px;border-radius:50%;background:#8a4b22;transform:translate(-50%,-50%);box-shadow:0 0 0 2px #f4f7f1 inset}
.los{position:absolute;top:0;bottom:0;width:3px;background:#4aa8ff}.fdm{position:absolute;top:0;bottom:0;width:3px;background:var(--amber)}
.choices{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.choices .btn{flex:1;min-width:120px;font-size:16px}
.out{display:grid;gap:8px}
.orow{display:grid;grid-template-columns:110px minmax(0,1fr) 92px;gap:10px;align-items:center;font-size:14px}
.obar{height:20px;position:relative;background:#1d2e23;border-radius:4px}.obar i{position:absolute;top:0;bottom:0;border-radius:4px}
.obar .zero{position:absolute;left:50%;top:-3px;bottom:-3px;width:2px;background:var(--dim)}
.sb{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:10px;align-items:center;background:#050806;border:2px solid #2b2b2b;border-radius:12px;padding:10px 12px}
.sbt{display:flex;align-items:center;gap:10px}.sbt.r{justify-content:flex-end;text-align:right}.sbt b{display:block;font:800 20px/1 "Big Shoulders Display"}.sbt small{display:block;color:var(--dim);font-size:12.5px}
.sc{font:900 46px/1 "Big Shoulders Display";color:var(--amber);font-variant-numeric:tabular-nums;margin:0 4px}
.sbm{text-align:center}.sbm b{display:block;font:900 18px "Big Shoulders Display";color:var(--amber)}.sbm span{display:block;font:900 30px/1 "Big Shoulders Display";color:var(--amber)}.sbm small{color:var(--dim);font-size:12px}
.tos{display:inline-flex;gap:3px;margin-top:3px}.tos i{width:14px;height:4px;border-radius:2px;background:#333}.tos i.on{background:var(--amber)}
.dd{margin:10px 0 4px;font-size:15.5px}.dd b{color:var(--amber)}
.mini2{position:relative;height:120px;border-radius:10px;background:repeating-linear-gradient(90deg,var(--turf1) 0 4.1665%,var(--turf2) 4.1665% 8.333%);box-shadow:inset 0 0 0 3px rgba(244,247,241,.85);overflow:hidden;margin:10px 0}
.ez2{position:absolute;top:0;bottom:0;width:8.333%;opacity:.9}.fl{position:absolute;top:0;bottom:0;width:1px;background:rgba(244,247,241,.45)}.fn{position:absolute;bottom:4px;transform:translateX(-50%);font:800 13px "Big Shoulders Display";color:rgba(244,247,241,.8)}
.mini2 .los,.mini2 .fdm{transform:translateX(-1px)}.drv{position:absolute;top:46%;height:8%;background:rgba(255,200,61,.35);border-radius:3px}
.dir{position:absolute;top:6px;left:50%;transform:translateX(-50%);font:700 11.5px Inter;background:rgba(0,0,0,.4);padding:1px 8px;border-radius:999px}
.facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 16px;margin:8px 0 4px}.facts div{border-top:1px solid var(--line);padding-top:6px}.facts span{display:block;color:var(--dim);font-size:12.5px}.facts b{font-size:14.5px}
@media(max-width:520px){.facts{grid-template-columns:minmax(0,1fr)}.sc{font-size:34px}.sbt .badge{display:none}}
/* playoff race */
.race{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}
@media(max-width:900px){.race{grid-template-columns:minmax(0,1fr)}}
.wk{margin-bottom:14px}.wk h3{font-size:18px;margin:0 0 6px;color:var(--dim)}
.pick{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:6px;align-items:center;margin:4px 0}
.pick button{min-height:40px;border-radius:8px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);font:600 14px Inter;cursor:pointer;padding:0 8px}
.pick button[aria-pressed=true]{background:var(--accent);color:#120d00;border-color:var(--accent)}
.pick .p{font-size:12px;color:var(--dim);text-align:center;min-width:64px}
.pb{display:inline-block;height:8px;border-radius:4px;background:var(--accent);vertical-align:middle;margin-right:6px}
.loading{color:var(--dim);padding:20px 0}
@media(max-width:640px){.field{aspect-ratio:1.15;min-height:0}.chip{min-width:32px;padding:2px 4px}.chip img{display:none}}
/* phone overrides last, so they win */
@media(max-width:640px){svg.chart .tick,svg.chart .eralab,svg.chart .val{font-size:19px}svg.chart .axlab,svg.chart .rowlab,svg.chart .endlab,svg.chart .ptlab,svg.chart .lab{font-size:21px}svg.chart .dot{r:5px}}
@media(max-width:640px){table{font-size:12.5px}th{white-space:normal;font-size:11.5px;vertical-align:bottom}th,td{padding:6px 7px 6px 0}}
`;

// Team colours for the favourite-team theme, applied before first paint so pages don't flash.
const themeScript = colors => `<script>(function(){var C=${JSON.stringify(colors)};try{var f=localStorage.getItem('log-fav'),t=C[f];if(!t)return;
function L(h){var n=parseInt(h.slice(1),16),c=[n>>16,n>>8&255,n&255].map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
var a=[t[1],t[0],'#ffc83d'].filter(function(c){return L(c)>.18})[0]||'#ffc83d',r=document.documentElement.style;r.setProperty('--accent',a);r.setProperty('--t1',t[0]);r.setProperty('--t2',t[1]);}catch(e){}})();</script>`;

export function page({ path, title, description, body, d, gd, og, bleed }) {
  const nav = NAV.map(([href, label]) => `<a href="${href}"${href === path || (href !== '/' && path.startsWith(href)) ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
  const full = path === '/' ? `${SITE.name}: ${SITE.tagline}` : `${title} | ${SITE.name}`;
  const colors = Object.fromEntries((gd ? gd.teams : []).filter(t => t.c1 && t.c2).map(t => [t.team, [t.c1, t.c2]]));
  const favOpts = [...d.teams.list].sort((a, b) => a.name.localeCompare(b.name)).map(t => `<option value="${t.team}">${esc(t.name)}</option>`).join('');
  const brand = esc(SITE.name).replace(/ or /i, m => ` <b>${m.trim()}</b> `);
  const main = body.replace(/<svg class="chart"[\s\S]*?<\/svg>/g, m => `<div class="chartwrap">${m}</div>`);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#0a110d">
<link rel="canonical" href="${SITE.url}${path}"><meta property="og:title" content="${esc(og || full)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website"><meta property="og:url" content="${SITE.url}${path}"><meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:image" content="${SITE.url}${SHARE.path}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(SHARE.alt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${SITE.url}${SHARE.path}"><meta name="twitter:image:alt" content="${esc(SHARE.alt)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@600;800;900&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style>${themeScript(colors)}</head><body data-logos="${LOGOS ? 1 : 0}">
<header class="top"><div class="wrap"><a class="brand" href="/">${brand}</a><label class="fav"><span class="sr">Your team</span><select id="fav" aria-label="Your team"><option value="">Pick your team</option>${favOpts}</select></label><nav class="links" aria-label="Sections">${nav}</nav></div></header>
<div class="teamband" id="teamband" aria-live="polite"></div>
<main><div class="wrap">${main}</div></main>
<footer><div class="wrap">
<p>Updated ${esc(niceDate(d.meta.built_at.slice(0, 10)))}, with ${d.meta.season} season games through ${esc(niceDate(d.meta.last_game_date))}. This site updates itself once a day.</p>
<p>${esc(d.meta.attribution)} Team ratings (75 = league average) are calculated by us; they are not from any video game.${LOGOS ? ' Team logos load from ESPN and belong to their teams.' : ''}</p>
<p>A <a href="${SITE.brandUrl}">${esc(SITE.brand)}</a> project. <a href="/about/">How it works</a> · <a href="${SITE.repo}">Code and data</a> · Spot something off? Email <a href="mailto:${SITE.contact}">${SITE.contact}</a>.</p>
</div></footer><div id="tip" role="tooltip"></div><script src="/client.js" defer></script><script src="/gameday.js" defer></script>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "07c10346a9344b39a2fbe1265a9425e2"}'></script>
</body></html>`;
}
