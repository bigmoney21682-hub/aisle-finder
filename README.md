# Aisle Finder

Tells you what aisle a product is in, per store, and sorts your shopping list in
walking order so you cross the store once instead of four times.

Built for Publix and Home Depot, but the app itself is chain-agnostic.

**Live:** https://bigmoney21682-hub.github.io/aisle-finder/

```
index.html              redirects the site root to app/
app/index.html          the whole app — one file, no build step to run it
collector/collector.js  Home Depot aisle collector (runs in your browser)
data/                   Florida store directory + the script that inlines it
research/               probe scripts from the scraper investigation
FINDINGS.md             what worked, what didn't, and why
```

## The app

Open the [live site](https://bigmoney21682-hub.github.io/aisle-finder/), or
open `app/index.html` straight from disk. No install, no account. Everything
lives in `localStorage`.

1. **Stores** — "Add a store", pick Publix or Home Depot, **type a ZIP**, and get
   the 5 closest. Tap one and it's added with its real coordinates. Aisle numbers
   are per-store, so each keeps its own map.
2. **I'm here** — for manually-added stores, tap once while standing in one to
   pin its coordinates. Stores added from the picker already know where they are.
3. **Find** — type an item, get the aisle on a big overhead-sign-style plate.
   Unknown item? Set the aisle once; it's remembered forever.
   With the search box empty, every mapped item is listed in aisle order —
   tap one to put it on your list (tap again to take it off).
4. **List** — items sort by aisle, unmapped ones pooled at the bottom so you can
   fill them in as you spot them.

Data is per-browser and does not sync. Use **Export** after a big mapping
session — that file is your only backup.

## The store directory

The nearest-store picker runs off a **Florida** dataset baked into the app —
880 Publix, 164 Home Depot, and 1,470 ZIP centroids, about 126 KB inlined. It's bundled rather than
fetched because a picker that needs signal is useless inside a Home Depot — the
app makes no network requests at all once loaded.

```
data/publix-fl.json     raw dump, Publix public location API
data/homedepot-fl.json  raw dump, Home Depot store directory + ZIP centroids
data/fl-zips.json       1,470 Florida ZIP centroids, for ZIP search
data/build.mjs          merges all three, rewrites the STORE_DB block in app/index.html
```

### Why ZIP search and not just geolocation

On the live site "use my location" works normally — it's a top-level HTTPS
page, so the browser just asks for permission. ZIP entry stays the primary path
anyway: GPS is slow and unreliable inside a big steel building, it fails outright
if you've denied the permission, and typing five digits beats a permission prompt
when you're already moving. Geolocation is also blocked when the app is embedded
in a frame that withholds it, so the ZIP path keeps it working there too.

The last ZIP you used is remembered and prefilled, and "Sort by distance" on the
Stores tab falls back to it when geolocation is unavailable.

```bash
node data/build.mjs     # after changing either raw dump
```

Regenerating the **raw dumps** needs a browser — see [data/README.md](data/README.md).
The Home Depot directory has no coordinates, so its stores are placed at their
ZIP centroid: accurate to a mile or two, which is plenty for ranking five stores.
Publix coordinates are exact.

Outside Florida the picker finds nothing and says so; the manual "enter it
manually" path still works everywhere.

## The Home Depot collector

Home Depot publishes real per-store aisle *and bay* on product pages. The
collector reads it and hands you JSON the app imports.

```
1. Open https://www.homedepot.com and set your store in the header.
2. Open DevTools console (Cmd+Option+J).
3. Paste the contents of collector/collector.js.
4. Type item names or paste product URLs, one per line. Hit Collect.
5. Copy JSON → in the app, Stores → "Import from Home Depot" → paste.
```

Verified working against store 6362 (Lake Worth, FL):

```
205893388  Orion Premium Flare Emergency Kit    Aisle 06, Bay 006
303911219  Orion 15-Minute Emergency Flares     Aisle 06, Bay 006
325457681  (not stocked at this store)          correctly reported, not guessed
```

**It runs in your browser, in your session, at your initiative.** It does not
spoof a browser, rotate proxies, defeat bot detection, or call any private API.
If Home Depot won't show you the aisle, this won't either.

Budget **~7 seconds per item** and let it run. That's not a tunable — the aisle
is rendered client-side by a React component, so each product genuinely has to
load. The default 2.5s pacing between items is deliberate; don't lower it.

### Why it's a console script and not a scraper

Short version: Home Depot is behind Akamai Bot Manager, and every automated path
that doesn't involve a real human browser gets a 403. Full detail in
[FINDINGS.md](FINDINGS.md). The summary:

| Approach | Result |
|---|---|
| `curl` with browser UA | 403 AkamaiGHost |
| Playwright headless Chromium | 403 |
| Playwright real Chrome, automation-driven | Bot-challenge loop, never clears |
| Their GraphQL gateway | Answers, rejects unauthenticated queries |
| **Your own browser, your own session** | **Works** |

Getting past the middle rows requires stealth patching, TLS fingerprint
spoofing, and residential proxies — i.e. purpose-built evasion of a security
control. That was a deliberate no. It's also brittle enough that it would break
often and silently poison your aisle data when it did, which for a tool you rely
on standing in a store is worse than not having it.

## Deploying

GitHub Pages serves `main` from the repo root. Commit and `git push`; the site
rebuilds in about a minute. Run `node data/build.mjs` first if you changed the
store data.

## Publix

No equivalent. Publix exposes aisle numbers in their own app but not on the web,
and there's no public surface to read. Publix stays manual — which is fine,
because the manual path is a one-time cost per item and you buy the same 50
things repeatedly.

## Known limits

- **localStorage only.** Clearing site data wipes everything. No sync between
  phone and laptop. Export regularly. Data is also tied to the address you open
  it from — moving to a new URL means Export there, Import here.
- **Aisle order ≠ walking order.** The list sorts by aisle number, which assumes
  you walk 1→20. Real stores have a perimeter and Home Depot's numbering isn't a
  straight line.
- **The collector will break.** It depends on a `data-fusion-component`
  attribute in Home Depot's markup. When it stops finding aisles, that selector
  is the first thing to check — it's in one place, `AISLE_SEL`.

## Next

- Per-store custom aisle ordering, so the list matches how you actually walk it
- Shared store maps — if you map a store, a coworker shouldn't have to
- A real backend, if this graduates from "useful" to "relied on"
