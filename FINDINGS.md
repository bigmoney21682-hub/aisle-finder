# Home Depot aisle data — investigation log

Date: 2026-07-21. Probe scripts in `research/`.

## Goal

Automatically populate per-store aisle/bay data instead of typing it by hand.

## What Home Depot actually publishes

Product pages render a component with per-store stock and location:

```
Lake Worth Store   2 in stock   Aisle 06, Bay 006
```

DOM hook:

```
[data-fusion-component="@thd-olt-component-react/aisle-bay"]
```

It's rendered **client-side** after the product loads — it is not in the initial
HTML, and it is not in `__APOLLO_STATE__`. Raw HTML contains only the empty slot
div and an `aisle-bay-exclusion-list` feature flag. So any approach that fetches
HTML without executing the page's JS gets nothing, regardless of auth.

The component is empty for online-only items. That's a true negative and worth
preserving — reporting "not stocked here" beats guessing an aisle.

## Access attempts

### 1. curl, browser user-agent → 403

```
server: AkamaiGHost
<TITLE>Access Denied</TITLE>
```

Note `/p/` is **not** disallowed in `robots.txt`. The block is Akamai Bot
Manager fingerprinting the client, not a crawl policy.

### 2. Playwright headless Chromium → 403

Same edge block. Headless shell is fingerprinted.

### 3. Playwright driving real Chrome (`channel: 'chrome'`, headed) → challenge loop

HTTP 200, but the body is a ~950-char interstitial:

```
Oops!! Something went wrong. Please refresh page
document.cookie='_bman_adv=...'
['bm_s','bm_so','bm_ss','bm_sv','bm_sz','_abck','bm_mi'].forEach(...)
```

That's the Akamai BM sensor handshake. Reloading three times — doing exactly
what the page instructs — never cleared it. The sensor won't validate a
CDP-automated browser.

**This is the stopping point.** Clearing it requires hiding `navigator.webdriver`,
patching CDP artifacts, spoofing the TLS/JA3 fingerprint, and likely residential
proxies. That is building evasion of a security control, and it was declined.
Secondary reason: it breaks constantly and fails *silently*, which for aisle data
you trust while standing in a store is worse than no automation.

### 4. GraphQL gateway → answers, rejects

```
POST https://apionline.homedepot.com/federation-gateway/graphql
→ 206  {"data":{"Generic Errors API":null},"error":[{"message":"Generic Errors  API errors"}]}
```

Reachable without the Akamai block, but rejects queries without their internal
auth headers. Reverse-engineering that auth is a bigger boundary than reading a
public page, so it wasn't pursued.

### 5. The user's own browser → works

Via the Chrome extension, in the user's real session:

- Product pages render fully, already localized to their store (Lake Worth, 33461)
- `fetch()` from the page context carries session cookies — category page returned
  200 and 1.2 MB of HTML
- The aisle-bay component populates and is readable

**Same-origin iframes work for batch**, which is the unlock. A script on
homedepot.com can iframe `/p/<id>`, wait for the component to populate, and read
it. Verified 3 sequential items, 2 stocked and correctly extracted, 1 correctly
reported as unavailable.

This is what `collector/collector.js` does.

## Conclusion

The only viable path is a script the user runs in their own browser, in their own
session, on their own initiative. That's not a workaround — it's the honest
version of what was asked for, and it's the only one that won't rot.

Cost: ~7s per item, sequential. Fine for the few dozen items anyone actually
buys repeatedly; not a route to bulk-mapping a store's whole catalog.

## If it breaks

`AISLE_SEL` in `collector/collector.js` is the single point of failure. If Home
Depot renames the component, find the new attribute in DevTools and update that
one constant.
