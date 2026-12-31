// Regenerate the static social card with Playwright when branding changes.
// Only bundled artwork is rendered. This is not part of a production build.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const data = async (path,type) => 'data:'+type+';base64,'+(await readFile(path)).toString('base64');
const font = await data('web/assets/anek-latin.woff2','font/woff2');
const logo = await data('public/favicon.svg','image/svg+xml');
const browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM});
try {
  const page = await browser.newPage({viewport:{width:1200,height:630}});
  await page.route('**/*', route=>route.abort());
  await page.setContent(`<!doctype html><style>
    @font-face {font-family:Anek;src:url("${font}");font-weight:400 800;font-stretch:100% 125%}
    body {margin:0;padding:58px 72px;height:514px;background:#ffb61c;color:#07292d;font:500 31px/1.35 Anek,sans-serif;overflow:hidden;position:relative}
    header {display:flex;align-items:center;gap:16px;font-weight:780;font-stretch:118%;font-size:40px}
    h1 {font-size:86px;font-weight:800;font-stretch:125%;line-height:.96;margin:44px 0 40px;white-space:nowrap}
    p {margin:0;width:500px}
    aside {position:absolute;right:58px;bottom:62px;display:flex;rotate:-5deg}
    aside div {background:#fff;border-radius:28px 14px 14px 28px;padding:26px 30px;width:250px}
    aside b {display:block;font-size:35px;font-weight:760;font-stretch:112%;line-height:1.05}
    aside small {display:block;font-size:23px;color:#48646a;margin:6px 0 16px}
    aside span {display:block;font-size:24px;font-weight:620;line-height:1.65}
    aside i {display:grid;place-content:center;width:142px;margin-left:8px;rotate:4deg;border-left:4px dashed #ffb61c;border-radius:14px 28px 28px 14px;background:#07393f;color:#fff;font:760 32px Anek;font-stretch:118%}
    footer {position:absolute;inset:auto 0 0;height:22px;background:radial-gradient(circle at 50% 100%,#ebf1f0 14px,transparent 15px) repeat-x 0 0/44px 22px}
  </style><header><img width="66" src="${logo}">AspirantsForYou</header>
  <h1>Find a job worth<br>applying for</h1>
  <p>Fit your resume to each role and track every reply. Free, with no account.</p>
  <aside><div><b>QA Engineer</b><small>Example job in Toronto</small><span>Resume fitted</span><span>Letter drafted</span></div><i>Apply</i></aside><footer></footer>`);
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'public/aspirantsforyou-share.png'});
} finally { await browser.close(); }
