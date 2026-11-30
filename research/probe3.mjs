import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const ctx = await browser.newContext();
const page = await ctx.newPage();

console.log('pass 1...');
await page.goto('https://www.homedepot.com/p/305582876', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(6000);
console.log('  len:', ((await page.textContent('body'))||'').length);

for (let i = 2; i <= 4; i++) {
  console.log('pass ' + i + ' (reload)...');
  await page.reload({ waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(7000);
  const body = (await page.textContent('body')) || '';
  console.log('  len:', body.length, '| title:', (await page.title()).slice(0, 60));
  if (body.length > 3000) {
    const m = body.match(/(Aisle|Bay)\s*[A-Z0-9]{1,6}/gi);
    console.log('  AISLE MATCHES:', m ? [...new Set(m)].slice(0,8) : 'none');
    console.log('  snippet:', body.slice(0, 300).replace(/\s+/g,' '));
    break;
  }
}
await browser.close();
