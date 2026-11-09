// Layout check: finds text that pushes the UI out, and short words/amounts that break
// mid-word. Run in the browser on the LOCAL app after loading scripts/long-text-data.sql,
// signed in as an admin, at ~1280 px wide and again at 375 px (phone). Paste into the
// console (or an agent's page-JS tool); it visits every page and prints what it finds.
// An empty result means clean. Add new pages to PAGES as they're built.
(async () => {
  const PAGES = ["/dashboard", "/diary", "/diary?view=week", "/jobs", "/jobs?tab=quotes", "/jobs?tab=bookings",
    "/jobs?tab=invoices", "/jobs/f1000000-0000-4000-8000-000000000005", "/jobs/f1000000-0000-4000-8000-000000000006",
    "/customers", "/customers?q=northern", "/customers/f1000000-0000-4000-8000-000000000001", "/customers/new",
    "/vehicles", "/vehicles?due=1", "/vehicles/f1000000-0000-4000-8000-000000000002",
    "/vehicles/new?customer=f1000000-0000-4000-8000-000000000001", "/products", "/search?q=northern",
    "/search?q=LONGREG001", "/bookings/new?vehicle=f1000000-0000-4000-8000-000000000002",
    "/bookings/f1000000-0000-4000-8000-000000000004", "/staff", "/account", "/jobs/d0000000-0000-4000-8000-000000000005", "/jobs/new", "/reports/sales", "/products/new", "/diary?view=month", "/jobs?tab=all", "/jobs?tab=credits", "/reports"];
  const desktop = innerWidth >= 1024;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const vis = (e) => e.checkVisibility();
  const BOXES = ["MAIN", "SECTION", "FORM", "ASIDE", "HEADER", "LI", "TD", "TH", "DD", "LABEL"];

  function scan() {
    const out = [], seen = new Set(), de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 1) out.push(`page scrolls sideways +${de.scrollWidth - de.clientWidth}px`);
    for (const el of document.querySelectorAll("header *, aside *, main *")) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (!el.children.length) { // short word or amount wrapping onto 2+ lines
        const t = (el.innerText || "").trim();
        if (t && !/\s/.test(t) && t.length <= 16) {
          const rg = document.createRange(); rg.selectNodeContents(el);
          if (new Set([...rg.getClientRects()].map((x) => Math.round(x.top))).size > 1 && !seen.has("b" + t)) {
            seen.add("b" + t); out.push(`"${t}" breaks mid-word`);
          }
        }
      }
      if (cs.textOverflow === "ellipsis") continue; // truncation is deliberate
      if (desktop && (cs.overflowX === "auto" || cs.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 2 && !seen.has("s" + el.className)) {
        seen.add("s" + el.className); out.push(`scrolls sideways at desktop +${el.scrollWidth - el.clientWidth}px`);
      }
      let p = el.parentElement, scroller = false;
      while (p && p !== document.body) {
        const ps = getComputedStyle(p);
        if (ps.overflowX === "auto" || ps.overflowX === "scroll") { scroller = true; break; }
        if (ps.overflowX === "hidden" || ps.overflowX === "clip" || BOXES.includes(p.tagName)) break;
        p = p.parentElement;
      }
      if (scroller || !p || p === document.body) continue;
      const pr = p.getBoundingClientRect();
      if (r.right > pr.right + 2 || r.left < pr.left - 2) {
        const txt = (el.innerText || el.value || "").replace(/\s+/g, " ").slice(0, 40);
        if (!seen.has(el.tagName + txt)) { seen.add(el.tagName + txt); out.push(`<${el.tagName.toLowerCase()}> sticks out of <${p.tagName.toLowerCase()}>: "${txt}"`); }
      }
    }
    return out.slice(0, 8);
  }

  // Optional: window.LAYOUT_CHECK_SLICE = [0, 12] to check part of the list (slow browsers).
  const results = {};
  for (const url of window.LAYOUT_CHECK_SLICE ? PAGES.slice(...window.LAYOUT_CHECK_SLICE) : PAGES) {
    window.next.router.push(url);
    for (let i = 0; i < 300; i++) {
      await wait(25);
      const m = [...document.querySelectorAll("main")].filter(vis)[0];
      if (location.pathname + location.search === url && m && !m.querySelector(".animate-pulse") && m.innerText.length > 30) break;
    }
    await wait(500);
    const found = scan();
    if (found.length) results[url] = found;
  }
  console.log(`layout check at ${innerWidth}px:`, Object.keys(results).length ? results : "clean");
  return results;
})();
