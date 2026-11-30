/*
 * Aisle Collector — Home Depot
 *
 * Runs in YOUR browser, on homedepot.com, in YOUR session, at your initiative.
 * It reads the aisle/bay that Home Depot already renders on pages you are
 * entitled to view, then hands you JSON to paste into the Aisle app.
 *
 * It does NOT: spoof a browser, rotate proxies, defeat bot detection, or touch
 * any private API. If Home Depot won't show you the aisle, this won't either.
 *
 * How it works: same-origin iframes. Aisle/bay is rendered client-side by a
 * React component, so there is no shortcut — each product must actually render.
 * Budget ~5-8s per item and let it run.
 *
 * Usage: open https://www.homedepot.com, make sure the store picker (top left)
 * shows the store you want, then paste this file into DevTools console.
 */
(function () {
  "use strict";

  if (!/(^|\.)homedepot\.com$/.test(location.hostname)) {
    alert("Open this on homedepot.com first — it needs your logged-in store session.");
    return;
  }
  if (document.getElementById("aisle-collector")) {
    document.getElementById("aisle-collector").remove();
  }

  var AISLE_SEL = '[data-fusion-component="@thd-olt-component-react/aisle-bay"]';
  var DELAY_MS = 2500;   // pace between items — be a good guest, don't lower this
  var TIMEOUT_MS = 25000;
  var stop = false;

  /* ---------- extraction ---------- */

  // "Lake Worth Store 2 in stock Aisle 06, Bay 006"
  function parseAisle(raw) {
    var a = raw.match(/Aisle\s*([A-Z0-9]+)/i);
    var b = raw.match(/Bay\s*([A-Z0-9]+)/i);
    if (!a) return null;
    return { aisle: a[1].replace(/^0+(?=\d)/, ""), bay: b ? b[1] : "" };
  }

  function grabProduct(id) {
    return new Promise(function (resolve) {
      var f = document.createElement("iframe");
      f.style.cssText = "position:fixed;left:-9999px;top:0;width:1200px;height:900px;border:0;";
      f.src = "https://www.homedepot.com/p/" + id;

      var done = false;
      function finish(v) {
        if (done) return;
        done = true;
        clearInterval(iv);
        clearTimeout(to);
        f.remove();
        resolve(v);
      }

      var iv = setInterval(function () {
        try {
          var d = f.contentDocument;
          if (!d) return;
          var el = d.querySelector(AISLE_SEL);
          var txt = el && el.innerText.trim();
          if (!txt) return;
          var parsed = parseAisle(txt);
          if (!parsed) return;
          parsed.id = id;
          parsed.name = (d.title || "").split(" - The Home Depot")[0].trim();
          parsed.raw = txt.replace(/\s+/g, " ");
          finish(parsed);
        } catch (e) { /* cross-origin interstitial; keep waiting */ }
      }, 800);

      var to = setTimeout(function () {
        finish({ id: id, name: null, aisle: null, note: "not stocked at this store, or page never rendered" });
      }, TIMEOUT_MS);

      document.body.appendChild(f);
    });
  }

  /* Resolve a search phrase to a product id via Home Depot's own search. */
  function findId(term) {
    var url = "https://www.homedepot.com/s/" + encodeURIComponent(term);
    return fetch(url, { credentials: "include" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (html) {
        var m = html.match(/\/p\/[A-Za-z0-9\-%]*\/(\d{9})/);
        return m ? m[1] : null;
      })
      .catch(function () { return null; });
  }

  function parseInput(line) {
    var m = line.match(/\/p\/(?:[A-Za-z0-9\-%]*\/)?(\d{9})/) || line.match(/^\s*(\d{9})\s*$/);
    return m ? { id: m[1], term: null } : { id: null, term: line.trim() };
  }

  function storeName() {
    var el = document.querySelector('[data-testid="header-store-name"], .MyStore__store-name');
    return (el && el.innerText.trim()) || "";
  }

  /* ---------- UI ---------- */

  var box = document.createElement("div");
  box.id = "aisle-collector";
  box.style.cssText = [
    "position:fixed", "right:18px", "bottom:18px", "z-index:2147483647",
    "width:340px", "background:#fff", "color:#14181f",
    "font:14px/1.45 system-ui,-apple-system,sans-serif",
    "border:1px solid #d3d8df", "border-radius:12px", "padding:14px",
    "box-shadow:0 12px 40px -12px rgba(0,0,0,.35)"
  ].join(";");

  box.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px">' +
      '<strong style="font-size:14px">Aisle Collector</strong>' +
      '<button id="ac-x" style="border:0;background:none;font-size:18px;cursor:pointer;color:#5c6673;line-height:1">&times;</button>' +
    '</div>' +
    '<div id="ac-store" style="font:11px ui-monospace,monospace;color:#5c6673;margin-bottom:10px"></div>' +
    '<textarea id="ac-in" rows="6" placeholder="One per line:&#10;wire nuts&#10;1/2 emt conduit&#10;https://homedepot.com/p/.../205893388" ' +
      'style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #d3d8df;border-radius:8px;font:13px system-ui;resize:vertical"></textarea>' +
    '<div style="display:flex;gap:8px;margin-top:9px">' +
      '<button id="ac-go" style="flex:1;padding:9px;border:0;border-radius:8px;background:#1d3fbf;color:#fff;font-weight:600;cursor:pointer">Collect</button>' +
      '<button id="ac-stop" style="padding:9px 12px;border:1px solid #d3d8df;border-radius:8px;background:#fff;cursor:pointer">Stop</button>' +
    '</div>' +
    '<div id="ac-log" style="margin-top:10px;max-height:190px;overflow:auto;font:11px ui-monospace,monospace;color:#5c6673"></div>' +
    '<button id="ac-copy" hidden style="width:100%;margin-top:9px;padding:9px;border:1px solid #1d3fbf;border-radius:8px;background:#e3e8fb;color:#1d3fbf;font-weight:600;cursor:pointer">Copy JSON for the app</button>';

  document.body.appendChild(box);

  var $ = function (id) { return document.getElementById(id); };
  var log = $("ac-log");
  var results = [];

  $("ac-store").textContent = storeName() ? "Store: " + storeName() : "Store: (set it in the header first)";
  $("ac-x").onclick = function () { stop = true; box.remove(); };
  $("ac-stop").onclick = function () { stop = true; say("Stopping after this item…"); };

  function say(msg, color) {
    var d = document.createElement("div");
    d.textContent = msg;
    if (color) d.style.color = color;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }

  $("ac-go").onclick = async function () {
    var lines = $("ac-in").value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) return;

    stop = false;
    results = [];
    log.innerHTML = "";
    $("ac-copy").hidden = true;
    $("ac-go").disabled = true;
    say(lines.length + " item(s), ~" + Math.ceil(lines.length * 7 / 60) + " min. Leave this tab open.");

    for (var i = 0; i < lines.length; i++) {
      if (stop) { say("Stopped."); break; }
      var line = lines[i];
      var parsed = parseInput(line);
      var id = parsed.id;

      say("[" + (i + 1) + "/" + lines.length + "] " + line);

      if (!id) {
        id = await findId(parsed.term);
        if (!id) { say("   no product found", "#a8630b"); continue; }
      }

      var r = await grabProduct(id);
      if (r.aisle) {
        results.push({ name: parsed.term || r.name, aisle: r.aisle, bay: r.bay });
        say("   aisle " + r.aisle + (r.bay ? ", bay " + r.bay : ""), "#1b6b48");
      } else {
        say("   " + r.note, "#a8630b");
      }

      await new Promise(function (res) { setTimeout(res, DELAY_MS); });
    }

    $("ac-go").disabled = false;
    if (results.length) {
      say("Done — " + results.length + " mapped.");
      $("ac-copy").hidden = false;
    } else {
      say("Nothing mapped.");
    }
  };

  $("ac-copy").onclick = function () {
    var payload = JSON.stringify({ store: storeName(), chain: "homedepot", items: results }, null, 2);
    navigator.clipboard.writeText(payload).then(function () {
      $("ac-copy").textContent = "Copied — paste into the app";
      setTimeout(function () { $("ac-copy").textContent = "Copy JSON for the app"; }, 2500);
    });
  };

  say("Ready. Confirm the store in the header, then add items.");
})();
