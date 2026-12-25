// Regenerate the static social card with Playwright when branding changes.
// Only bundled artwork is rendered. This is not part of a production build.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const image = async name => 'data:image/svg+xml;base64,'+(await readFile('public/'+name+'.svg')).toString('base64');
const browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM});
try {
  const page = await browser.newPage({viewport:{width:1200,height:630}});
  await page.route('**/*', route=>route.abort());
  await page.setContent(`<!doctype html><style>
    body {margin:0;padding:78px 86px;background:linear-gradient(120deg,#f4fcf7,#d4f1e4);color:#132c28;font:700 52px Arial,sans-serif;letter-spacing:-3px}
    header {display:flex;align-items:center;gap:16px}
    h1 {font-size:104px;letter-spacing:-6px;line-height:1.02;margin:68px 0 34px}
    span {color:#076047}
    p {font:400 32px Arial,sans-serif;letter-spacing:-1px}
    aside {position:absolute;bottom:0;right:0;z-index:-1;width:795px;height:300px;mask-image:linear-gradient(to right,transparent,black 37%);background:url("${await image('flight')}") no-repeat right bottom/auto 100%}
  </style><aside></aside><header><img width="76" src="${await image('favicon')}">AspirantsForYou</header>
  <h1>Your Career.<br><span>Zero Cost.</span></h1>
  <p>Find jobs. Prepare applications. Track progress.</p>`);
  await page.screenshot({path:'public/aspirantsforyou-share.png'});
} finally { await browser.close(); }
