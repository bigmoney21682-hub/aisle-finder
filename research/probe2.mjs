import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const ctx = await browser.newContext();
const page = await ctx.newPage();

await page.goto('https://www.homedepot.com/p/305582876', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(9000);

const body = (await page.textContent('body')) || '';
console.log('len:', body.length);
console.log('title:', await page.title());
console.log('--- aisle/bay matches ---');
const m = body.match(/(Aisle|Bay)\s*[A-Z0-9]{1,6}/gi);
console.log(m ? [...new Set(m)].slice(0, 10) : 'none');
console.log('--- store hints ---');
const s = body.match(/(store|Store)[^.]{0,60}/g);
console.log(s ? s.slice(0, 5) : 'none');
console.log('--- first 400 chars ---');
console.log(body.slice(0, 400).replace(/\s+/g, ' '));
await browser.close();
