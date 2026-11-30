# Regenerating the store directory

`build.mjs` turns the two raw dumps in this folder into the `STORE_DB` block
inlined in `app/index.html`. The dumps themselves have to be produced from a
browser — Home Depot's directory needs a real session, and both fetches are
cross-origin.

Only worth redoing when stores open or close, so: rarely.

## Publix — `publix-fl.json`

Publix has a public location API. It takes a lat/lon and returns every store
within roughly ten miles, so full coverage needs a sweep.

Open <https://www.publix.com/locations>, then in the console:

```js
window.__pub = { stores: {}, done: 0, total: 0, running: true };
(async () => {
  const z = await fetch('https://raw.githubusercontent.com/millbj92/US-Zip-Codes-JSON/master/USCities.json');
  const fl = (await z.json()).filter(r => r.state === 'FL');
  const mi = (a, b) => {
    const R = 3958.8, tr = Math.PI / 180;
    const dLat = (b.latitude - a.latitude) * tr, dLon = (b.longitude - a.longitude) * tr;
    const h = Math.sin(dLat/2)**2 + Math.cos(a.latitude*tr)*Math.cos(b.latitude*tr)*Math.sin(dLon/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1-h));
  };
  // thin ZIP centroids to points >= 8mi apart so the ~10mi API radius still overlaps
  const pts = [];
  for (const p of fl) if (!pts.some(q => mi(p, q) < 8)) pts.push(p);
  window.__pub.total = pts.length;
  for (const p of pts) {
    try {
      const r = await fetch(`https://services.publix.com/api/v1/storelocation?latitude=${p.latitude}&longitude=${p.longitude}&isWebsite=true&count=50`, { credentials: 'omit' });
      for (const s of ((await r.json()).Stores || [])) {
        if (s.STATE !== 'FL' || s.STATUS === 'Closed') continue;
        window.__pub.stores[s.KEY] = {
          k: s.KEY, n: s.NAME, c: s.CITY, z: s.ZIP,
          lat: +(+s.CLAT).toFixed(4), lon: +(+s.CLON).toFixed(4)
        };
      }
    } catch (e) {}
    window.__pub.done++;
    await new Promise(r => setTimeout(r, 220));
  }
  window.__pub.running = false;
})();
```

Roughly 294 requests at 220 ms — about three minutes. Watch `window.__pub.done`.
Then save:

```js
const rows = Object.values(window.__pub.stores);
const a = document.createElement('a');
a.href = URL.createObjectURL(new Blob([JSON.stringify(rows)], { type: 'application/json' }));
a.download = 'publix-fl.json';
a.click();
```

## Home Depot — `homedepot-fl.json`

The state directory lists every store, but coordinates are rendered client-side
and aren't in the HTML, so stores are placed at their ZIP centroid instead.

Open <https://www.homedepot.com> (any page — it needs the session), then:

```js
const html = await (await fetch('https://www.homedepot.com/l/FL', { credentials: 'include' })).text();
const re = /\/l\/([A-Za-z0-9\-%'.]+)\/FL\/([A-Za-z0-9\-%'.]+)\/(\d{5})\/(\d{3,4})/g;
const seen = {}; let m;
while ((m = re.exec(html))) seen[m[4]] = {
  id: m[4], n: decodeURIComponent(m[1]).replace(/-/g,' '),
  c: decodeURIComponent(m[2]).replace(/-/g,' '), z: m[3]
};

const zips = (await (await fetch('https://raw.githubusercontent.com/millbj92/US-Zip-Codes-JSON/master/USCities.json')).json())
  .filter(r => r.state === 'FL');
const idx = {};
for (const r of zips) idx[String(r.zip_code).padStart(5,'0')] = r;

// a couple of FL ZIPs are too new for the centroid table — average the 4-digit prefix
function centroid(zip) {
  if (idx[zip]) return { lat: idx[zip].latitude, lon: idx[zip].longitude };
  const near = zips.filter(r => String(r.zip_code).padStart(5,'0').slice(0,4) === zip.slice(0,4));
  if (!near.length) return null;
  return {
    lat: near.reduce((a,b) => a + b.latitude, 0) / near.length,
    lon: near.reduce((a,b) => a + b.longitude, 0) / near.length
  };
}

const rows = [];
for (const s of Object.values(seen)) {
  const c = centroid(s.z);
  if (c) rows.push({ k: s.id, n: s.n, c: s.c, z: s.z, lat: +c.lat.toFixed(4), lon: +c.lon.toFixed(4) });
}
const a = document.createElement('a');
a.href = URL.createObjectURL(new Blob([JSON.stringify(rows)], { type: 'application/json' }));
a.download = 'homedepot-fl.json';
a.click();
```

Move both files here, then:

```bash
node data/build.mjs
```

## ZIP centroids — `fl-zips.json`

Backs the ZIP search box. Unlike the other two this one builds from Node:

```bash
curl -sS -o /tmp/uszips.json \
  https://raw.githubusercontent.com/millbj92/US-Zip-Codes-JSON/master/USCities.json
node -e "
const fs=require('fs');
const all=JSON.parse(fs.readFileSync('/tmp/uszips.json','utf8'));
const fl=all.filter(r=>r.state==='FL' && Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)))
  .map(r=>[String(r.zip_code).padStart(5,'0'), String(r.city||'').trim(),
           +Number(r.latitude).toFixed(3), +Number(r.longitude).toFixed(3)])
  .sort((a,b)=>a[0]<b[0]?-1:1);
fs.writeFileSync('data/fl-zips.json', JSON.stringify(fl));
console.log('rows:', fl.length);
"
```

Three decimal places is about 110 m — far finer than ZIP centroids are
meaningful anyway, and it keeps the payload down.

## Other states

Swap the `'FL'` filters and the `/l/FL` path. Publix only operates in AL, FL,
GA, KY, NC, SC, TN and VA; Home Depot is nationwide. Nationwide Home Depot is
about 2,300 stores — roughly 170 KB inlined, which is why this build is Florida
only.
