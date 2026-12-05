/**
 * ReGen Store API
 * Godot Asset Library-compatible read API for ReGen-curated packages.
 * Runtime: Cloudflare Workers + D1 + R2.
 */
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": status >= 400 ? "no-store" : "public, max-age=60",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "x-frame-options": "DENY"
  },
});
const cors = (response) => {
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-allow-methods", "GET, HEAD, OPTIONS");
  headers.set("access-control-allow-headers", "content-type");
  return new Response(response.body, { status: response.status, headers });
};
const safeHttpsUrl = (value) => { try { const url = new URL(String(value || "")); return url.protocol === "https:" && !url.username && !url.password ? url.toString() : ""; } catch { return ""; } };
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => {
  if (char === "&") return "&amp;";
  if (char === "<") return "&lt;";
  if (char === ">") return "&gt;";
  return "&quot;";
});
const faviconSvg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1536 1536\"><rect width=\"1536\" height=\"1536\" fill=\"#1B2524\"/><path d=\"M425,238 L424,277 L433,339 L443,375 L465,426 L482,455 L515,496 L555,530 L589,550 L581,551 L546,545 L473,523 L422,500 L372,468 L378,487 L394,521 L417,558 L447,591 L480,616 L503,628 L529,638 L584,649 L657,651 L577,664 L513,665 L498,663 L498,665 L516,681 L543,700 L563,710 L593,720 L613,723 L651,724 L687,721 L719,715 L719,717 L687,730 L644,742 L655,748 L692,758 L724,761 L759,760 L803,753 L831,745 L877,740 L878,742 L856,753 L835,769 L814,790 L765,854 L735,880 L705,899 L663,917 L635,926 L527,949 L463,968 L416,990 L382,1014 L364,1033 L391,1011 L399,1008 L399,1006 L431,990 L462,979 L511,968 L612,957 L650,950 L656,951 L608,981 L504,1027 L444,1060 L416,1080 L395,1098 L363,1133 L344,1162 L324,1207 L328,1205 L335,1191 L352,1170 L370,1153 L393,1137 L440,1115 L505,1097 L537,1085 L565,1070 L599,1042 L600,1044 L588,1067 L562,1107 L543,1128 L512,1151 L551,1136 L597,1111 L642,1079 L670,1052 L687,1031 L722,975 L739,954 L751,942 L755,941 L760,934 L762,935 L760,934 L765,929 L766,931 L770,931 L770,925 L778,919 L784,920 L781,918 L806,901 L814,912 L794,925 L791,924 L791,927 L784,929 L831,928 L869,923 L900,916 L933,905 L974,884 L1000,865 L1026,839 L1027,842 L981,936 L964,963 L999,942 L998,941 L1025,916 L1026,919 L998,960 L971,991 L940,1019 L901,1044 L921,1042 L968,1030 L997,1019 L1027,1003 L1059,979 L1077,960 L1090,941 L1102,917 L1104,931 L1103,951 L1096,979 L1099,978 L1119,952 L1134,917 L1137,899 L1136,862 L1129,835 L1120,814 L1107,792 L1082,760 L1075,755 L1076,762 L1072,763 L1070,760 L1087,710 L1105,673 L1120,653 L1147,630 L1171,618 L1152,619 L1124,625 L1099,619 L1068,619 L1050,623 L1023,634 L978,660 L946,671 L966,675 L996,674 L996,676 L968,687 L952,690 L935,690 L913,651 L891,621 L866,595 L840,574 L781,538 L710,502 L687,488 L680,486 L634,459 L584,426 L528,381 L489,342 L461,307 L440,273 Z\" fill=\"#F7F6F0\"/></svg>";
const STORE_DESIGN_OVERRIDES = "\n:root{color-scheme:light;--bg:#eeece5;--panel:#faf9f4;--panel2:#e6e3da;--line:#d1d0c7;--text:#1b2524;--muted:#64706e;--soft:#3e4a48;--accent:#c65338;--accent-ink:#fff;--max:1200px;--display:\"Barlow Condensed\",sans-serif;--body:\"Source Sans 3\",sans-serif}\nbody{background:var(--bg);color:var(--text);font:16px/1.58 var(--body);-webkit-font-smoothing:antialiased}\n.shell{max-width:1260px;padding:0 36px}\n.nav{height:82px;border-color:var(--line)}\n.brand{font:700 21px/1 var(--display);letter-spacing:.01em;gap:12px}\n.brand-mark{width:37px;height:37px;color:var(--accent);background:var(--ink);padding:7px}\n.brand-mark svg{width:100%;height:100%}\n.nav-right{gap:27px;color:var(--muted);font-size:13px}\n.nav-right a:hover{color:var(--accent)}\n.nav-pill{border:0;border-bottom:1px solid var(--ink);border-radius:0;padding:7px 0;color:var(--ink)}\n.hero{padding:92px 0 74px;max-width:900px;position:relative}\n.eyebrow{font:500 11px var(--mono);letter-spacing:.04em;text-transform:none;color:var(--accent)}\n.eyebrow:before{height:2px;background:var(--accent)}\n.hero h1{font:600 clamp(58px,8vw,96px)/.9 var(--display);letter-spacing:-.025em;max-width:820px;margin:23px 0 21px}\n.hero h1 span{color:var(--accent)}\n.lead{font:17px/1.7 var(--body);max-width:610px;color:var(--muted)}\n.search{max-width:680px;background:var(--white);border:1px solid var(--line);border-radius:0;box-shadow:none;padding:5px;gap:0}\n.search input{padding:13px 16px;color:var(--ink);font:14px var(--body)}\n.search input::placeholder{color:#88908c}\n.search button{border-radius:0;background:var(--accent);color:white;padding:0 23px;min-height:45px}\n.search button:hover{filter:brightness(.93);transform:none}\n.hero-foot{gap:24px;color:var(--muted);font:10px var(--mono)}\n.dot{width:6px;height:6px;background:var(--accent)}\n.section-head{border-color:var(--line);padding:28px 0 18px}\n.section-head h2{font:600 32px var(--display);letter-spacing:0}\n.section-head p{color:var(--muted);font-size:13px}\n.catalog{grid-template-columns:190px minmax(0,1fr);gap:44px;padding-bottom:90px}\n.filter-label{font:500 10px var(--mono);letter-spacing:.04em;text-transform:none;color:var(--accent)}\n.filter-list{gap:0;border-top:1px solid var(--line)}\n.filter-link{padding:12px 2px;border-bottom:1px solid var(--line);border-radius:0;color:var(--muted);font-size:13px}\n.filter-link:hover,.filter-link.active{background:transparent;color:var(--ink)}\n.filter-link.active:before{display:none}\n.filter-link.active{font-weight:700}\n.filter-note{border:0;border-left:2px solid var(--accent);border-radius:0;background:#e5e2d9;padding:14px;color:var(--muted)}\n.filter-note strong{color:var(--ink)}\n.asset-grid{display:grid;grid-template-columns:1fr;gap:0}\n.asset-card{display:grid;grid-template-columns:110px minmax(0,1fr);grid-template-rows:auto auto auto;align-items:start;gap:7px 24px;min-height:0;padding:22px 0;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;transition:background .16s}\n.asset-card:hover{border-color:var(--line);background:#e8e5dc;transform:none}\n.card-top{grid-column:1;grid-row:1/4;display:flex;align-items:flex-start;margin:2px 0 0}\n.asset-kind{font:500 10px var(--mono);letter-spacing:0;color:var(--accent);text-transform:none}\n.asset-glyph{display:none}\n.asset-card h3{grid-column:2;font:600 26px/1.05 var(--display);letter-spacing:0;margin:0;color:var(--ink)}\n.asset-card p{grid-column:2;color:var(--muted);font-size:13px;line-height:1.6;margin:0;max-width:650px}\n.card-bottom{grid-column:2;border:0;padding:5px 0 0;margin-top:2px;color:var(--muted);font:10px var(--mono)}\n.card-arrow{color:var(--accent)}\n.empty{grid-column:1/-1;border:0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);border-radius:0;padding:42px 25px;text-align:left;background:var(--panel);display:flex;flex-direction:column;align-items:flex-start}\n.empty-mark{width:34px;height:34px;color:var(--accent);margin:0 0 20px}\n.empty h3{font:600 29px var(--display);margin:0 0 7px}\n.empty p{max-width:450px;margin:0;color:var(--muted);font-size:13px}\n.footer{border-color:var(--line);padding:24px 0 34px;color:var(--muted);font:10px var(--mono)}\n.footer-brand{color:var(--ink);font:600 18px var(--display)}\n.footer-mark{color:var(--accent)}\n.detail{padding:64px 0 90px}\n.crumb{color:var(--muted);font:11px var(--mono)}\n.crumb a,.detail-panel a{color:var(--accent)}\n.detail h1{font:600 clamp(44px,7vw,68px)/.92 var(--display);letter-spacing:-.02em}\n.detail .description{color:var(--muted);font-size:16px}\n.detail-meta{color:var(--muted)}\n.meta-chip{border:1px solid var(--line);border-radius:0}\n.detail-panel{background:var(--white);border:1px solid var(--line);border-radius:0}\n@media(max-width:760px){.shell{padding:0 22px}.nav{height:70px}.nav-right{gap:15px}.catalog{grid-template-columns:1fr;gap:16px}.filters{display:none}.hero{padding:64px 0 50px}.asset-card{grid-template-columns:1fr;gap:7px}.card-top,.asset-card h3,.asset-card p,.card-bottom{grid-column:1;grid-row:auto}.card-top{margin-bottom:2px}.asset-card h3{font-size:25px}.section-head h2{font-size:27px}}\n@media(max-width:480px){.shell{padding:0 16px}.nav-right>a:not(.nav-pill){display:none}.hero h1{font-size:55px}.lead{font-size:15px}.search button{padding:0 15px}.footer{flex-direction:column;gap:11px}}\n@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important;animation:none!important}}\n";
const REGEN_MARK = '<svg viewBox="0 0 1536 1536" aria-hidden="true" focusable="false"><path d="M425,238 L424,277 L433,339 L443,375 L465,426 L482,455 L515,496 L555,530 L589,550 L581,551 L546,545 L473,523 L422,500 L372,468 L378,487 L394,521 L417,558 L447,591 L480,616 L503,628 L529,638 L584,649 L657,651 L577,664 L513,665 L498,663 L498,665 L516,681 L543,700 L563,710 L593,720 L613,723 L651,724 L687,721 L719,715 L719,717 L687,730 L644,742 L655,748 L692,758 L724,761 L759,760 L803,753 L831,745 L877,740 L878,742 L856,753 L835,769 L814,790 L765,854 L735,880 L705,899 L663,917 L635,926 L527,949 L463,968 L416,990 L382,1014 L364,1033 L391,1011 L399,1008 L399,1006 L431,990 L462,979 L511,968 L612,957 L650,950 L656,951 L608,981 L504,1027 L444,1060 L416,1080 L395,1098 L363,1133 L344,1162 L324,1207 L328,1205 L335,1191 L352,1170 L370,1153 L393,1137 L440,1115 L505,1097 L537,1085 L565,1070 L599,1042 L600,1044 L588,1067 L562,1107 L543,1128 L512,1151 L551,1136 L597,1111 L642,1079 L670,1052 L687,1031 L722,975 L739,954 L751,942 L755,941 L760,934 L762,935 L760,934 L765,929 L766,931 L770,931 L770,925 L778,919 L784,920 L781,918 L806,901 L814,912 L794,925 L791,924 L791,927 L784,929 L831,928 L869,923 L900,916 L933,905 L974,884 L1000,865 L1026,839 L1027,842 L981,936 L964,963 L999,942 L998,941 L1025,916 L1026,919 L998,960 L971,991 L940,1019 L901,1044 L921,1042 L968,1030 L997,1019 L1027,1003 L1059,979 L1077,960 L1090,941 L1102,917 L1104,931 L1103,951 L1096,979 L1099,978 L1119,952 L1134,917 L1137,899 L1136,862 L1129,835 L1120,814 L1107,792 L1082,760 L1075,755 L1076,762 L1072,763 L1070,760 L1087,710 L1105,673 L1120,653 L1147,630 L1171,618 L1152,619 L1124,625 L1099,619 L1068,619 L1050,623 L1023,634 L978,660 L946,671 L966,675 L996,674 L996,676 L968,687 L952,690 L935,690 L913,651 L891,621 L866,595 L840,574 L781,538 L710,502 L687,488 L680,486 L634,459 L584,426 L528,381 L489,342 L461,307 L440,273 Z" fill="currentColor"/></svg>';
const page = (title, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#eeece5"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><meta name="description" content="Discover curated tools, plugins, templates and assets for ReGen Engine."><title>${escapeHtml(title)} · ReGen Store</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;500;600;700&family=Source+Sans+3:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet"><style>
:root{color-scheme:dark;--bg:#10120f;--panel:#171a16;--panel2:#1d211b;--line:#2b3028;--text:#f1f2eb;--muted:#969d8f;--soft:#c5cbbd;--accent:#c7f36b;--accent-ink:#171d0c;--max:1180px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 "DM Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}a{color:inherit;text-decoration:none}button,input{font:inherit}button,a,input{outline-offset:3px}a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--accent)}.shell{max-width:var(--max);margin:auto;padding:0 32px}.nav{height:78px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)}.brand{display:inline-flex;align-items:center;gap:11px;font:800 19px/1 Manrope,sans-serif;letter-spacing:-.06em}.brand-mark{width:31px;height:31px;color:var(--accent);display:block}.nav-right{display:flex;align-items:center;gap:27px;color:var(--muted);font-size:13px}.nav-right a:hover{color:var(--text)}.nav-pill{border:1px solid #41483a;border-radius:999px;padding:8px 13px;color:var(--soft)}.hero{padding:82px 0 58px;max-width:850px}.eyebrow{display:flex;align-items:center;gap:9px;color:var(--accent);font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}.eyebrow:before{content:"";width:22px;height:1px;background:var(--accent)}h1,h2,h3,p{margin-top:0}.hero h1{font:700 clamp(42px,7vw,76px)/1.04 Manrope,sans-serif;letter-spacing:-.075em;margin:20px 0 18px;max-width:790px}.hero h1 span{color:var(--accent)}.lead{font-size:17px;color:var(--muted);max-width:590px;line-height:1.7;margin-bottom:28px}.search{display:flex;gap:9px;max-width:650px;padding:6px;border:1px solid #3a4034;background:#171a16;border-radius:12px;box-shadow:0 14px 40px #0003}.search input{flex:1;min-width:0;background:transparent;border:0;color:var(--text);padding:12px 13px;font-size:14px}.search input::placeholder{color:#777f71}.search button{border:0;border-radius:8px;background:var(--accent);color:var(--accent-ink);font-weight:700;padding:0 21px;cursor:pointer;transition:transform .18s,filter .18s}.search button:hover{filter:brightness(1.06);transform:translateY(-1px)}.hero-foot{display:flex;gap:20px;flex-wrap:wrap;margin-top:18px;color:#798174;font-size:12px}.hero-foot span{display:inline-flex;align-items:center;gap:7px}.dot{width:5px;height:5px;border-radius:50%;background:var(--accent)}.section-head{display:flex;align-items:end;justify-content:space-between;gap:18px;padding:26px 0 17px;border-top:1px solid var(--line)}.section-head h2{font:700 22px Manrope,sans-serif;letter-spacing:-.045em;margin:0}.section-head p{margin:4px 0 0;color:var(--muted);font-size:13px}.catalog{display:grid;grid-template-columns:205px minmax(0,1fr);gap:28px;padding-bottom:90px}.filters{padding-top:8px}.filter-label{font-size:10px;color:#778071;font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin:0 0 12px}.filter-list{display:grid;gap:4px;margin-bottom:27px}.filter-link{padding:9px 11px;border-radius:7px;color:var(--muted);font-size:13px;display:flex;justify-content:space-between;align-items:center}.filter-link:hover,.filter-link.active{background:#20251c;color:var(--text)}.filter-link.active:before{content:"";width:5px;height:5px;background:var(--accent);border-radius:50%;margin-right:8px}.filter-link.active{justify-content:flex-start}.filter-link.active span{margin-left:auto}.filter-note{padding:14px;border:1px solid var(--line);border-radius:9px;color:var(--muted);font-size:12px;line-height:1.6}.filter-note strong{display:block;color:var(--soft);font-size:12px;margin-bottom:4px}.asset-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.asset-card{min-width:0;border:1px solid var(--line);background:linear-gradient(145deg,#191d17,#151813);border-radius:11px;padding:17px;transition:border-color .18s,transform .18s,background .18s;display:flex;flex-direction:column;min-height:184px}.asset-card:hover{border-color:#596448;transform:translateY(-2px);background:#1b2018}.card-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:17px}.asset-kind{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#a5ad98}.asset-glyph{width:32px;height:32px;border:1px solid #343b2d;border-radius:8px;display:grid;place-items:center;color:var(--accent);font-size:14px}.asset-card h3{font:700 17px Manrope,sans-serif;letter-spacing:-.035em;margin:0 0 6px}.asset-card p{font-size:12px;line-height:1.6;color:var(--muted);margin:0 0 18px}.card-bottom{margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:12px;color:#858e7d;font-size:11px}.card-arrow{color:var(--accent);font-size:16px}.empty{grid-column:1/-1;border:1px dashed #3a4232;border-radius:12px;padding:38px 26px;text-align:center;background:radial-gradient(ellipse at 50% 0%,#29301f66,transparent 65%),#151813}.empty-mark{width:42px;height:42px;color:var(--accent);margin:0 auto 12px}.empty h3{font:700 18px Manrope,sans-serif;margin:0 0 7px}.empty p{max-width:390px;margin:0 auto;color:var(--muted);font-size:13px}.footer{border-top:1px solid var(--line);padding:25px 0 34px;display:flex;justify-content:space-between;gap:20px;color:#747d6f;font-size:11px}.footer-brand{display:flex;align-items:center;gap:8px;color:#b8c0ad;font-weight:700}.footer-mark{width:17px;height:17px;color:var(--accent)}.detail{max-width:760px;padding:62px 0 90px}.crumb{font-size:12px;color:var(--muted);margin-bottom:24px}.crumb a{color:var(--accent)}.detail h1{font:700 clamp(34px,6vw,54px)/1.08 Manrope,sans-serif;letter-spacing:-.065em;margin:0 0 12px}.detail .description{color:#c0c7b8;font-size:16px;line-height:1.8;margin:28px 0}.detail-meta{display:flex;flex-wrap:wrap;gap:10px;color:var(--muted);font-size:12px}.meta-chip{padding:6px 10px;border:1px solid var(--line);border-radius:6px}.detail-panel{border:1px solid var(--line);border-radius:10px;padding:18px;margin-top:26px;background:var(--panel)}.detail-panel p{font-size:13px;color:var(--muted);margin:8px 0}.detail-panel a{color:var(--accent)}@media(max-width:760px){.shell{padding:0 20px}.nav{height:68px}.nav-right{gap:14px}.nav-right>a:not(.nav-pill){display:none}.hero{padding:60px 0 42px}.catalog{grid-template-columns:1fr;gap:16px}.filters{display:block;min-width:0;overflow:hidden}.filters .filter-list{display:flex;gap:6px;overflow-x:auto;white-space:nowrap;padding:0 0 7px;scrollbar-width:thin}.filters .filter-link{flex:0 0 auto;border:1px solid var(--line);border-radius:999px;padding:7px 11px}.filters .filter-link.active:before{display:none}.filters .filter-note{display:none}.asset-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.shell{padding:0 16px}.hero{padding-top:48px}.hero h1{font-size:43px}.lead{font-size:15px}.search button{padding:0 15px}.asset-grid{grid-template-columns:1fr}.asset-card{min-height:160px}.section-head h2{font-size:20px}.footer{flex-direction:column;gap:9px}}
${STORE_DESIGN_OVERRIDES}</style></head><body><div class="shell"><header class="nav"><a class="brand" href="/" aria-label="ReGen Store home"><span class="brand-mark">${REGEN_MARK}</span><span>ReGen<span style="color:var(--accent)">.</span>Store</span></a><nav class="nav-right" aria-label="Main navigation"><a href="https://engine.regen-engine.workers.dev">Engine</a><a href="https://unity.regen-engine.workers.dev">Community</a><a href="https://api.regen-engine.workers.dev/">API</a><a href="https://github.com/cezii-pixel/ReGen-Godot-" target="_blank" rel="noreferrer">Source</a><a class="nav-pill" href="/explore">Explore assets ↗</a></nav></header>${body}<footer class="footer"><span class="footer-brand"><span class="footer-mark">${REGEN_MARK}</span> ReGen Store</span><span>Independent assets. Clear licenses. Built for creators.</span><span>© ReGen Engine</span><span><a href="https://status.regen-engine.workers.dev">System status ↗</a></span></footer></div></body></html>`, { headers: {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=60",
  "content-security-policy": "default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; upgrade-insecure-requests",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
} });
const slug = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
const parseTags = (value) => {
  try { return JSON.parse(value || "[]"); } catch { return []; }
};
const publicAsset = (row, origin) => ({
  name: row.name,
  kind: row.asset_type === "template" ? "template" : row.item_kind || "asset",
  category: row.category || "General",
  slug: row.slug,
  description: row.description || "",
  thumbnail: row.thumbnail || "",
  store_url: origin + "/asset/" + encodeURIComponent(row.publisher_slug) + "/" + encodeURIComponent(row.slug),
  license_type: row.license_type,
  license_url: row.license_url,
  reviews_score: Number(row.reviews_score || 0),
  publisher: { name: row.publisher_name, slug: row.publisher_slug, verified: Boolean(row.publisher_verified) },
});

const storeEncoder = new TextEncoder();
const storeSha256 = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), x => x.toString(16).padStart(2,"0")).join("");
const storeCrc32 = (bytes) => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};
const concatStoreBytes = (parts) => {
  const total = parts.reduce((n, part) => n + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
};
const zipStoreFiles = (files) => {
  if (!Array.isArray(files) || !files.length || files.length > 32) throw new Error("Package file count is invalid.");
  const localParts = [], centralParts = [];
  let offset = 0, total = 0;
  for (const item of files) {
    const path = String(item.file_path || item.path || "");
    if (!/^[A-Za-z0-9._/-]{1,180}$/.test(path) || path.startsWith("/") || path.split("/").some(part => !part || part === "." || part === ".." || part.startsWith("."))) throw new Error("Unsafe package path.");
    const name = storeEncoder.encode(path);
    const data = storeEncoder.encode(String(item.content || ""));
    total += data.length;
    if (total > 160000 || name.length > 180) throw new Error("Package exceeds the 160 KiB limit.");
    const crc = storeCrc32(data);
    const local = new Uint8Array(30 + name.length);
    const ld = new DataView(local.buffer);
    ld.setUint32(0,0x04034b50,true);
    ld.setUint16(4,20,true); ld.setUint16(6,0x0800,true); ld.setUint16(8,0,true);
    ld.setUint16(10,0,true); ld.setUint16(12,33,true);
    ld.setUint32(14,crc,true); ld.setUint32(18,data.length,true); ld.setUint32(22,data.length,true);
    ld.setUint16(26,name.length,true); ld.setUint16(28,0,true); local.set(name,30);
    localParts.push(local,data);
    const central = new Uint8Array(46 + name.length);
    const cd = new DataView(central.buffer);
    cd.setUint32(0,0x02014b50,true); cd.setUint16(4,20,true); cd.setUint16(6,20,true);
    cd.setUint16(8,0x0800,true); cd.setUint16(10,0,true); cd.setUint16(12,0,true); cd.setUint16(14,33,true);
    cd.setUint32(16,crc,true); cd.setUint32(20,data.length,true); cd.setUint32(24,data.length,true);
    cd.setUint16(28,name.length,true); cd.setUint16(30,0,true); cd.setUint16(32,0,true);
    cd.setUint16(34,0,true); cd.setUint16(36,0,true); cd.setUint32(38,0,true); cd.setUint32(42,offset,true);
    central.set(name,46); centralParts.push(central);
    offset += local.length + data.length;
  }
  const centralBytes = concatStoreBytes(centralParts);
  const end = new Uint8Array(22), ed = new DataView(end.buffer);
  ed.setUint32(0,0x06054b50,true); ed.setUint16(4,0,true); ed.setUint16(6,0,true);
  ed.setUint16(8,files.length,true); ed.setUint16(10,files.length,true);
  ed.setUint32(12,centralBytes.length,true); ed.setUint32(16,offset,true); ed.setUint16(20,0,true);
  return concatStoreBytes([...localParts,centralBytes,end]);
};
async function loadD1Package(env,release) {
  const rows = await env.DB.prepare("SELECT file_path,content FROM store_package_files WHERE release_id=? ORDER BY file_path").bind(release.id).all();
  const files = rows.results || [];
  if (!files.length) return null;
  const bytes = zipStoreFiles(files);
  const digest = await storeSha256(bytes);
  if (release.sha256 && release.sha256 !== digest) throw new Error("Published package checksum mismatch.");
  return { bytes, digest };
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed" }, 405);
  if (path === "/favicon.svg") return new Response(faviconSvg, { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" } });

  if (path === "/" || path === "/explore") {
    const isExplore = path === "/explore";
    const term = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const selectedKind = ["asset", "plugin", "template"].includes(slug(url.searchParams.get("kind"))) ? slug(url.searchParams.get("kind")) : "";
    const categoryFilter = (url.searchParams.get("category") || "").trim().slice(0, 48);
    const conditions = ["a.status = 'published'"];
    const params = [];
    if (selectedKind === "plugin") conditions.push("a.item_kind = 'plugin'");
    if (selectedKind === "asset") conditions.push("a.item_kind = 'asset' AND a.asset_type != 'template'");
    if (selectedKind === "template") conditions.push("a.asset_type = 'template'");
    if (categoryFilter) {
      conditions.push("lower(a.category) = lower(?)");
      params.push(categoryFilter);
    }
    if (term) {
      conditions.push("(a.name LIKE ? OR a.description LIKE ?)");
      params.push("%" + term + "%", "%" + term + "%");
    }
    const rows = await env.DB.prepare(
      "SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE " + conditions.join(" AND ") + " ORDER BY a.updated_at DESC LIMIT 30"
    ).bind(...params).all();
    const cards = rows.results.map((row) => `<a class="asset-card" href="/asset/${encodeURIComponent(row.publisher_slug)}/${encodeURIComponent(row.slug)}"><div class="card-top"><span class="asset-kind">${escapeHtml(row.item_kind === "plugin" ? "Plugin" : row.asset_type === "template" ? "Template" : row.category || "Asset")}</span><span class="asset-glyph" aria-hidden="true">✳</span></div><h3>${escapeHtml(row.name)}</h3><p>${escapeHtml(row.description).slice(0, 150)}</p><div class="card-bottom"><span>${escapeHtml(row.publisher_name)} · ${escapeHtml(row.license_type)}</span><span class="card-arrow" aria-hidden="true">↗</span></div></a>`).join("");
    const categoryFilters = ["3D", "2D", "Animation", "Audio", "Characters", "Environments", "Materials", "Shaders", "VFX", "UI", "AI", "Agent Skills", "Editor Plugins", "Tools", "Gameplay", "Physics", "Networking", "Terrain", "Vegetation", "Fonts", "Editor Tools", "Importers", "Navigation", "Multiplayer", "Procedural Generation", "Particles", "Lighting", "World Building", "More"];
    const categoryQuery = categoryFilter ? "&category=" + encodeURIComponent(categoryFilter) : "";
    const allListingsHref = categoryFilter ? "/explore?category=" + encodeURIComponent(categoryFilter) : (isExplore ? "/explore" : "/");
    const kindLinks = [
      ["All listings", allListingsHref, !selectedKind],
      ["Plugins", "/explore?kind=plugin" + categoryQuery, selectedKind === "plugin"],
      ["Assets", "/explore?kind=asset" + categoryQuery, selectedKind === "asset"],
      ["Project templates", "/explore?kind=template" + categoryQuery, selectedKind === "template"],
    ];
    const categoryLinks = categoryFilters.map((category) => [category, "/?category=" + encodeURIComponent(category) + (selectedKind ? "&kind=" + encodeURIComponent(selectedKind) : ""), categoryFilter.toLowerCase() === category.toLowerCase()]);
    const renderLinks = (links) => links.map(([label, href, active]) => '<a class="filter-link' + (active ? ' active' : '') + '" href="' + escapeHtml(href) + '">' + escapeHtml(label) + '</a>').join("");
    return page("Discover", `<section class="hero"><div class="eyebrow">${isExplore ? "The ReGen creator library" : "The ReGen creator store"}</div><h1>${isExplore ? "Explore the<br><span>library.</span>" : "Tools for the<br><span>next build.</span>"}</h1><p class="lead">${isExplore ? "Browse the full library by category, from editor plugins and agent skills to tools, templates and game-ready assets." : "Discover editor plugins, production tools, templates and game-ready assets for ReGen Engine."}</p><form class="search" role="search" action="/explore"><input name="q" value="${escapeHtml(term)}" placeholder="Search by name, type, or keyword" aria-label="Search Store"><button type="submit">Search Store</button></form><div class="hero-foot"><span><i class="dot"></i> ReGen creator store</span><span>Clear licensing</span><span>Publisher listings</span></div></section><div class="section-head"><div><h2>${isExplore ? "Explore assets" : "Explore the catalog"}</h2><p>${isExplore ? "Choose a category to refine the library." : "Plugins, tools and assets for your next project."}</p></div><span class="muted" style="font-size:12px">${isExplore ? "Library" : "Latest releases"}</span></div><section class="catalog"><aside class="filters"><p class="filter-label">Package type</p><div class="filter-list">${renderLinks(kindLinks)}</div><p class="filter-label">Category</p><div class="filter-list">${renderLinks(categoryLinks)}</div><div class="filter-note"><strong>Made for creators</strong>Every listing should include clear source and license information. Review both before adding an asset to a project.</div></aside><div class="asset-grid">${cards || '<div class="empty"><div class="empty-mark">' + REGEN_MARK + '</div><h3>No listings published yet.</h3><p>The catalog is ready, but no assets or plugins have passed review yet. Listings will appear here when they are published.</p></div>'}</div></section>`);
  }
  if (path.startsWith("/asset/")) {
    const parts = path.split("/").filter(Boolean);
    const publisherSlug = slug(parts[1] || "");
    const assetSlug = slug(parts[2] || "");
    if (parts.length !== 3 || !publisherSlug || !assetSlug) return page("Store listing not found", '<section class="detail"><h1>Asset not found</h1><p class="muted">This package link is invalid.</p><a href="/explore">Back to Store</a></section>');
    const row = await env.DB.prepare("SELECT a.*, p.name AS publisher_name FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE a.slug = ? AND p.slug = ? AND a.status = 'published' LIMIT 1").bind(assetSlug, publisherSlug).first();
    if (!row) return page("Store listing not found", '<section class="detail"><h1>Asset not found</h1><p class="muted">This package may be unpublished or its link is outdated.</p><a href="/explore">Back to Store</a></section>');
    const sourceHref = safeHttpsUrl(row.source_url);
    const licenseHref = safeHttpsUrl(row.license_url);
    const sourceLink = sourceHref ? '<p>Original project: <a href="' + escapeHtml(sourceHref) + '" rel="noopener noreferrer">Open source ↗</a></p>' : "";
    const releases = await env.DB.prepare("SELECT version,compat_min,compat_max,download_key,sha256 FROM releases WHERE asset_id=? ORDER BY created_at DESC").bind(row.id).all();
    const releasesHtml = (releases.results || []).map(release => '<p>Version ' + escapeHtml(release.version) + ' · Godot ' + escapeHtml(release.compat_min) + '–' + escapeHtml(release.compat_max) + ' · <a href="/api/v1/downloads/' + encodeURIComponent(release.download_key) + '">Download ZIP ↗</a> · SHA-256 <code>' + escapeHtml(release.sha256) + '</code></p>').join("");
    return page(row.name, `<article class="detail"><div class="crumb"><a href="/explore">ReGen Store</a> / ${escapeHtml(row.publisher_name)}</div><div class="eyebrow">${escapeHtml(row.asset_type === "template" ? "Template details" : row.item_kind === "plugin" ? "Plugin details" : "Asset details")}</div><h1>${escapeHtml(row.name)}</h1><div class="detail-meta"><span class="meta-chip">By ${escapeHtml(row.publisher_name)}</span><span class="meta-chip">${escapeHtml(row.item_kind === "plugin" ? "Plugin" : row.asset_type === "template" ? "Template" : "Asset")}</span><span class="meta-chip">${escapeHtml(row.category || "General")}</span><span class="meta-chip">${escapeHtml(row.license_type)}</span></div><p class="description">${escapeHtml(row.description)}</p><section class="detail-panel"><strong>Source & licensing</strong><p>License: ${licenseHref ? '<a href="'+escapeHtml(licenseHref)+'" rel="noopener noreferrer">View '+escapeHtml(row.license_type)+' terms ↗</a>' : escapeHtml(row.license_type)}</p>${sourceLink}${releasesHtml || "<p>Package release is not available yet.</p>"}<p>Install this package from the ReGen Editor Store. Check engine compatibility and license terms before use.</p></section></article>`);
  }
  if (path === "/api/v1" || path === "/api/v1/") {
    return json({ name: "ReGen Store", service: "ReGen Store Catalog API", api_version: "1", status: "online", catalog: "ReGen Curated" });
  }
  if (!path.startsWith("/api/v1/")) return json({ error: "Not found" }, 404);
  const apiPath = path.slice("/api/v1".length);

  if (apiPath === "/tags" || apiPath === "/tags/") {
    const { results } = await env.DB.prepare("SELECT slug, display_name FROM tags ORDER BY display_name").all();
    return json(results.map((tag) => ({ ...tag, featured: true })));
  }
  if (apiPath === "/categories" || apiPath === "/categories/") {
    const selectedKind = slug(url.searchParams.get("kind"));
    const conditions = ["status = 'published'", "category != ''"];
    if (selectedKind === "plugin") conditions.push("item_kind = 'plugin'");
    if (selectedKind === "asset") conditions.push("item_kind = 'asset' AND asset_type != 'template'");
    if (selectedKind === "template") conditions.push("asset_type = 'template'");
    const { results } = await env.DB.prepare("SELECT category AS slug, category AS display_name, COUNT(*) AS count FROM assets WHERE " + conditions.join(" AND ") + " GROUP BY category ORDER BY category").all();
    return json(results);
  }
  if (apiPath === "/licenses" || apiPath === "/licenses/") {
    const { results } = await env.DB.prepare("SELECT DISTINCT license_type AS type FROM assets WHERE status = 'published' ORDER BY type").all();
    return json(results);
  }
  if (apiPath.startsWith("/search/query")) {
    const query = (url.searchParams.get("query") || "").trim().slice(0, 120);
    const requestedPage = Number.parseInt(url.searchParams.get("page") || "1", 10);
    const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(1000, requestedPage)) : 1;
    const limit = 24;
    const offset = (page - 1) * limit;
    const type = url.searchParams.get("type");
    const kind = slug(url.searchParams.get("kind"));
    const category = (url.searchParams.get("category") || "").trim().slice(0, 48);
    const tag = query.match(/#([a-z0-9_-]+)/i)?.[1] || "";
    const textQuery = query.replace(/#[a-z0-9_-]+/ig, "").trim();
    const terms = "%" + textQuery.replace(/[\\%_]/g, "\\$&") + "%";
    const conditions = ["a.status = 'published'"];
    const params = [];
    if (textQuery) {
      conditions.push("(a.name LIKE ? ESCAPE '\\' OR a.description LIKE ? ESCAPE '\\')");
      params.push(terms, terms);
    }
    if (tag) {
      conditions.push("EXISTS (SELECT 1 FROM asset_tags at JOIN tags t ON t.id = at.tag_id WHERE at.asset_id = a.id AND t.slug = ?)");
      params.push(slug(tag));
    }
    if (type === "1" || kind === "template") conditions.push("a.asset_type = 'template'");
    if (type === "0") conditions.push("a.asset_type != 'template'");
    if (type === "plugin") conditions.push("a.item_kind = 'plugin'");
    if (type === "asset") conditions.push("a.item_kind = 'asset' AND a.asset_type != 'template'");
    if (kind === "plugin") conditions.push("a.item_kind = 'plugin'");
    if (kind === "asset") conditions.push("a.item_kind = 'asset' AND a.asset_type != 'template'");
    if (kind === "template") conditions.push("a.asset_type = 'template'");
    if (category) {
      conditions.push("lower(a.category) = lower(?)");
      params.push(category);
    }
    const licenses = url.searchParams.getAll("licenses").slice(0, 12);
    if (licenses.length) {
      conditions.push("a.license_type IN (" + licenses.map(() => "?").join(",") + ")");
      params.push(...licenses);
    }
    const where = conditions.join(" AND ");
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS count FROM assets a WHERE " + where).bind(...params).first();
    const rows = await env.DB.prepare(
      "SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE " + where + " ORDER BY a.updated_at DESC LIMIT ? OFFSET ?"
    ).bind(...params, limit, offset).all();
    return json({ count: Number(countRow?.count || 0), package_delivery_enabled: true, hits: rows.results.map((row) => ({ asset: publicAsset(row, url.origin) })) });
  }
  if (apiPath.startsWith("/releases/")) {
    const parts = apiPath.split("/").filter(Boolean);
    const assetSlug = slug(parts[parts.length - 1]);
    const rows = await env.DB.prepare(
      "SELECT r.version, r.changes AS changes_bbcode, r.compat_min AS min_godot_version, r.compat_max AS max_godot_version, r.download_key, r.sha256, r.stable FROM releases r JOIN assets a ON a.id = r.asset_id WHERE a.slug = ? AND a.status = 'published' ORDER BY r.created_at DESC"
    ).bind(assetSlug).all();
    return json(rows.results.map((release) => ({
      version: release.version,
      changes_bbcode: release.changes_bbcode || "",
      min_godot_version: release.min_godot_version || null,
      max_godot_version: release.max_godot_version || null,
      stable: Boolean(release.stable),
      download_url: url.origin + "/api/v1/downloads/" + encodeURIComponent(release.download_key),
      sha256: release.sha256 || "",
    })));
  }
  if (apiPath.startsWith("/assets/")) {
    const parts = apiPath.split("/").filter(Boolean);
    const assetSlug = slug(parts[parts.length - 1]);
    if (!assetSlug) return json({ error: "Asset not found" }, 404);
    const row = await env.DB.prepare(
      "SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE a.slug = ? AND a.status = 'published' LIMIT 1"
    ).bind(assetSlug).first();
    if (!row) return json({ error: "Asset not found" }, 404);
    const releases = await env.DB.prepare(
      "SELECT version, changes, compat_min, compat_max, download_key, sha256, stable FROM releases WHERE asset_id = ? ORDER BY created_at DESC"
    ).bind(row.id).all();
    const tags = await env.DB.prepare(
      "SELECT t.slug, t.display_name FROM tags t JOIN asset_tags at ON at.tag_id = t.id WHERE at.asset_id = ? ORDER BY t.display_name"
    ).bind(row.id).all();
    const asset = publicAsset(row, url.origin);
    return json({
      ...asset,
      body_bbcode: row.description || "",
      source: row.source_url || "",
      tags: tags.results,
      media: [],
      releases: releases.results.map((release) => ({
        version: release.version,
        changes_bbcode: release.changes || "",
        min_godot_version: release.compat_min || "4.3",
        max_godot_version: release.compat_max || "5.0",
        stable: Boolean(release.stable),
        download_url: url.origin + "/api/v1/downloads/" + encodeURIComponent(release.download_key),
        sha256: release.sha256 || "",
      })),
    });
  }
  if (apiPath.startsWith("/downloads/")) {
    let key = "";
    try { key = decodeURIComponent(apiPath.slice("/downloads/".length)); } catch { return json({ error: "Invalid package key" },400); }
    if (!/^[A-Za-z0-9_-]{12,128}$/.test(key)) return json({ error: "Invalid package key" },400);
    if (env.PACKAGES) {
      const object = await env.PACKAGES.get(key);
      if (object) {
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("etag",object.httpEtag);
        headers.set("content-type","application/zip");
        headers.set("content-disposition",'attachment; filename="' + key.replace(/[^A-Za-z0-9._-]/g,"_") + '.zip"');
        headers.set("cache-control","public, max-age=300");
        headers.set("x-content-type-options","nosniff");
        return new Response(object.body,{headers});
      }
    }
    const release = await env.DB.prepare(
      "SELECT r.id,r.version,r.sha256,a.slug FROM releases r JOIN assets a ON a.id=r.asset_id WHERE r.download_key=? AND a.status='published' LIMIT 1"
    ).bind(key).first();
    if (!release) return json({ error: "Package not found" },404);
    let packaged;
    try { packaged = await loadD1Package(env,release); }
    catch (error) {
      console.error("Store package integrity error",String(error && error.message || error));
      return json({ error: "Package failed integrity validation" },500);
    }
    if (!packaged) return json({ error: "Package files are not available" },404);
    const headers = new Headers({
      "content-type":"application/zip",
      "content-disposition":'attachment; filename="' + release.slug + "-" + String(release.version).replace(/[^A-Za-z0-9._-]/g,"_") + '.zip"',
      "content-length":String(packaged.bytes.length),
      "cache-control":"public, max-age=300",
      "x-content-type-options":"nosniff",
      "x-content-sha256":packaged.digest
    });
    return new Response(packaged.bytes,{headers});
  }
  return json({ error: "Not found" }, 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let visitorScheme = "";
    try { visitorScheme = String(JSON.parse(request.headers.get("cf-visitor") || "{}").scheme || "").toLowerCase(); } catch {}
    if (url.protocol === "http:" || visitorScheme === "http") {
      url.protocol = "https:";
      return Response.redirect(url.toString(),301);
    }
    try {
      const response = cors(await route(request, env));
      if (request.method === "HEAD") return new Response(null,{status:response.status,headers:response.headers});
      return response;
    } catch (error) {
      console.error("ReGen Store API failure", error && error.message ? error.message : error);
      const response = cors(json({ error: "Internal Store error" }, 500));
      return request.method === "HEAD" ? new Response(null,{status:response.status,headers:response.headers}) : response;
    }
  },
};