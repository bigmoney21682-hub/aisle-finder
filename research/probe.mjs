import { chromium } from 'playwright';

const url = 'https://www.homedepot.com/p/305582876';
const mode = process.argv[2] || 'headless';

const browser = await chromium.launch(
  mode === 'chrome'
    ? { channel: 'chrome', headless: false }
    : { headless: true }
);
const page = await browser.newPage();
try {
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  console.log('status:', resp && resp.status());
  const title = await page.title();
  console.log('title:', title);
  const body = (await page.textContent('body')) || '';
  console.log('len:', body.length);
  console.log('denied:', /Access Denied|permission to access/i.test(body));
  const m = body.match(/Aisle\s*[A-Z0-9]+|Bay\s*[A-Z0-9]+/gi);
  console.log('aisle-ish text:', m ? m.slice(0, 6) : 'none');
} catch (e) {
  console.log('ERROR:', e.message.split('\n')[0]);
}
await browser.close();
