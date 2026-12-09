/* Donn core: data store, mock auth, pricing and shared helpers.
   DEMO ONLY: everything lives in the browser's localStorage. Real roles and
   permissions must be enforced by a server before this goes live. */
window.D = (function () {
  "use strict";

  // ---------- constants ----------
  const CATEGORIES = [
    { key: "fashion", label: "Fashion", match: ["Clothes, Shoes, Handbags & Accessories", "Jewellery & Watches", "Luxury Goods", "Activewear"] },
    { key: "food", label: "Food & coffee", match: ["Restaurants, Food & Grocery", "Coffee, Tea & Beverages"] },
    { key: "beauty", label: "Beauty", match: ["Beauty & Cosmetics"] },
    { key: "shopping", label: "Shopping", match: ["Shopping & Retail"] },
    { key: "travel", label: "Travel", match: ["Travel, Tourism & Aviation"] },
    { key: "tech", label: "Tech & cars", match: ["Electronics & Computers", "Cars & Motorbikes", "Camera & Photography", "Gaming"] },
    { key: "family", label: "Family & kids", match: ["Toys, Children & Baby", "Friends, Family & Relationships", "Pets"] },
    { key: "health", label: "Health & fitness", match: ["Healthy Lifestyle", "Fitness & Yoga", "Sports", "Healthcare & Medicine"] },
    { key: "ent", label: "Entertainment", match: ["Television & Film", "Music", "Art & Design"] },
    { key: "home", label: "Home", match: ["Home Decor, Furniture & Garden"] },
  ];
  const TIERS = [
    { key: "nano", label: "Nano", hint: "Under 10K", min: 0, max: 10e3 },
    { key: "micro", label: "Micro", hint: "10K to 50K", min: 10e3, max: 50e3 },
    { key: "mid", label: "Mid-tier", hint: "50K to 250K", min: 50e3, max: 250e3 },
    { key: "macro", label: "Macro", hint: "250K to 1M", min: 250e3, max: 1e6 },
    { key: "mega", label: "Mega", hint: "Over 1M", min: 1e6, max: Infinity },
  ];
  // Request lifecycle. "open" statuses still need action from the firm.
  const STATUSES = [
    { key: "new", label: "New", tone: "new", open: true },
    { key: "review", label: "In review", tone: "review", open: true },
    { key: "quoted", label: "Quoted", tone: "quoted", open: true },
    { key: "confirmed", label: "Confirmed", tone: "good" },
    { key: "completed", label: "Completed", tone: "done" },
    { key: "declined", label: "Declined", tone: "bad" },
    { key: "cancelled", label: "Cancelled", tone: "muted" },
  ];
  const DEFAULT_SETTINGS = { currency: "SAR", perK: 13, storyFactor: 0.55, reelFactor: 1.4, minRate: 300, maxRate: 35000, responseDays: 2, vatRate: 15 };
  const VERSION = 5;
  const K = { v: "donn.v", creators: "donn.creators", users: "donn.users", requests: "donn.requests", settings: "donn.settings", session: "donn.session", shortlist: "donn.shortlist", filters: "donn.filters" };

  // ---------- storage with in-memory fallback ----------
  const mem = {};
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem(k); return v != null ? JSON.parse(v) : (k in mem ? mem[k] : d); }
      catch (e) { return k in mem ? mem[k] : d; }
    },
    set(k, v) {
      mem[k] = v;
      try { localStorage.setItem(k, JSON.stringify(v)); return true; }
      catch (e) { return false; }
    },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const uid = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function compact(n) {
    if (n == null || n === "") return "–";
    n = Number(n);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "K";
    return String(Math.round(n));
  }
  function pct(x, d = 1) { if (x == null) return "–"; const v = x * 100; return v.toFixed(v > 0 && v < 1 && d < 2 ? 2 : d) + "%"; }
  function plural(n, word, many) { return n + " " + (n === 1 ? word : many || word + "s"); }
  function money(n) { return (n == null || n === "" ? "–" : Math.round(Number(n)).toLocaleString("en-US") + " " + settings().currency); }
  function fmtDate(iso, withTime) {
    if (!iso) return "–";
    const d = new Date(iso);
    return withTime ? d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function timeAgo(iso) {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return plural(Math.floor(s / 60), "minute") + " ago";
    if (s < 86400) return plural(Math.floor(s / 3600), "hour") + " ago";
    if (s < 86400 * 30) return plural(Math.floor(s / 86400), "day") + " ago";
    return fmtDate(iso);
  }
  function catLabel(k) { return (CATEGORIES.find((c) => c.key === k) || {}).label || k; }
  function statusOf(k) { return STATUSES.find((s) => s.key === k) || STATUSES[0]; }
  function statusPill(k) { const s = statusOf(k); return `<span class="status s-${s.tone}">${esc(s.label)}</span>`; }

  const TICK = '<svg class="tick" viewBox="0 0 24 24" aria-label="Verified"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" fill="currentColor" stroke="none"/><path d="m8.5 12 2.4 2.4 4.6-4.8" stroke="#fff" stroke-width="2"/></svg>';
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';

  function initial(p) { return esc(((p && p.username) || "?")[0].toUpperCase()); }
  function avatarHTML(p, cls = "avatar") {
    if (!p) return `<div class="${cls}"><div class="fallback">?</div></div>`;
    if (!p.avatar) return `<div class="${cls}"><div class="fallback">${initial(p)}</div></div>`;
    return `<div class="${cls}"><img src="${esc(p.avatar)}" alt="" loading="lazy" data-initial="${initial(p)}"></div>`;
  }
  // Broken image → initial.
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName === "IMG" && img.dataset.initial) {
      const d = document.createElement("div");
      d.className = "fallback";
      d.textContent = img.dataset.initial;
      img.replaceWith(d);
    }
  }, true);

  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), 1800);
  }

  // Promise-based confirm using <dialog>.
  function confirmDialog({ title, text, ok = "Confirm", danger = false }) {
    const dlg = $("#confirmDialog");
    $("#confirmTitle").textContent = title;
    $("#confirmText").textContent = text || "";
    const okBtn = $("#confirmOk");
    okBtn.textContent = ok;
    okBtn.classList.toggle("danger", danger);
    return new Promise((resolve) => {
      const done = () => { dlg.removeEventListener("close", done); resolve(dlg.returnValue === "ok"); };
      dlg.returnValue = "";
      dlg.addEventListener("close", done);
      dlg.showModal();
    });
  }

  function openModal(html, onMount) {
    const dlg = $("#modal");
    $("#modalBody").innerHTML = html;
    dlg.showModal();
    if (onMount) onMount(dlg);
    return dlg;
  }
  function closeModal() { const d = $("#modal"); if (d.open) d.close(); }

  function download(name, text, mime = "text/plain") {
    const blob = new Blob([text], { type: mime + ";charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function toCSV(rows) {
    const q = (v) => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return "﻿" + rows.map((r) => r.map(q).join(",")).join("\n");
  }
  // Shrink an uploaded image to a square-ish JPEG data URL so it fits in storage.
  function resizeImage(file, size = 320) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = reject;
      fr.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const s = Math.min(img.width, img.height);
          const c = document.createElement("canvas");
          c.width = c.height = size;
          c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
          resolve(c.toDataURL("image/jpeg", 0.85));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  // ---------- settings & pricing ----------
  let _settings = null;
  function settings() { return _settings || (_settings = Object.assign({}, DEFAULT_SETTINGS, store.get(K.settings, {}))); }
  function saveSettings(s) { _settings = Object.assign({}, DEFAULT_SETTINGS, s); store.set(K.settings, _settings); invalidate(); }
  // SAR prices: nearest 10 below 1,000, nearest 50 above.
  function roundMoney(n) { const step = n < 1000 ? 10 : 50; return Math.max(step, Math.round(n / step) * step); }
  function vatOf(n) { return Math.round(Number(n || 0) * (settings().vatRate || 0) / 100); }
  function autoRates(p, s = settings()) {
    const er = p.er || 0;
    const q = er >= 0.03 ? 1.2 : er >= 0.01 ? 1 : 0.85;
    const post = Math.min(s.maxRate, Math.max(s.minRate, ((p.followers || 0) / 1000) * s.perK * q));
    return { post: roundMoney(post), story: roundMoney(post * s.storyFactor), reel: roundMoney(post * s.reelFactor) };
  }
  function ratesFor(p) {
    const a = autoRates(p), o = p.rateOverride || {};
    return { story: o.story || a.story, post: o.post || a.post, reel: o.reel || a.reel, custom: !!(o.story || o.post || o.reel), auto: a };
  }

  // ---------- creators ----------
  let _creators = null, _enriched = null, _byUser = null;
  function rawCreators() { return _creators || (_creators = store.get(K.creators, null) || seedCreators()); }
  function enrich(p) {
    const cats = p.catsOverride && p.catsOverride.length ? p.catsOverride : CATEGORIES.filter((c) => (p.interests || []).some((i) => c.match.includes(i))).map((c) => c.key);
    const h = p.history || [];
    const growth = h.length > 1 && h[0].f ? (h[h.length - 1].f - h[0].f) / h[0].f : null;
    // Estimated followers in Saudi Arabia, the main measure for this market.
    const saReach = p.saShare ? Math.round((p.followers || 0) * p.saShare) : 0;
    return Object.assign({}, p, { cats, growth, saReach, rates: ratesFor(p) });
  }
  function invalidate() { _enriched = null; _byUser = null; }
  function creators(opts = {}) {
    if (!_enriched) {
      _enriched = rawCreators().map(enrich);
      _byUser = new Map(_enriched.map((p) => [p.username, p]));
    }
    return opts.all ? _enriched : _enriched.filter((p) => !p.hidden);
  }
  function creator(u) { creators(); return _byUser.get(u) || null; }
  function saveCreators(list) {
    _creators = list;
    invalidate();
    if (!store.set(K.creators, list)) toast("Browser storage is full. Changes will last until you reload.");
  }
  function upsertCreator(rec, originalUsername) {
    const list = rawCreators().slice();
    const i = list.findIndex((p) => p.username === (originalUsername || rec.username));
    if (i >= 0) list[i] = Object.assign({}, list[i], rec);
    else list.unshift(Object.assign({ id: Date.now(), interests: [], history: [], reach: {}, audience: {}, lists: ["Added by Donn"], platform: "instagram" }, rec));
    saveCreators(list);
    // Keep shortlist keys in sync if a handle was renamed.
    if (originalUsername && originalUsername !== rec.username) {
      const sl = shortlist();
      if (sl[originalUsername]) { sl[rec.username] = sl[originalUsername]; delete sl[originalUsername]; saveShortlist(sl); }
    }
  }
  function deleteCreator(u) {
    saveCreators(rawCreators().filter((p) => p.username !== u));
    const sl = shortlist();
    if (sl[u]) { delete sl[u]; saveShortlist(sl); }
  }
  function seedCreators() {
    return (window.INFLUENCERS || []).map((p) => Object.assign({}, p, { hidden: false, featured: false }));
  }

  // ---------- users & session ----------
  function users() { return store.get(K.users, []); }
  function saveUsers(list) { store.set(K.users, list); }
  function user(id) { return users().find((u) => u.id === id) || null; }
  function currentUser() {
    const id = store.get(K.session, null);
    const u = id && user(id);
    if (!u || u.status !== "active") return null;
    return u;
  }
  function isAdmin() { const u = currentUser(); return !!u && u.role === "admin"; }
  function login(email, password) {
    const u = users().find((x) => x.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!u || u.password !== password) return { ok: false, error: "That email and password don't match an account." };
    if (u.status !== "active") return { ok: false, error: "This account is suspended. Contact Donn to reactivate it." };
    store.set(K.session, u.id);
    updateUser(u.id, { lastLogin: new Date().toISOString() });
    return { ok: true, user: u };
  }
  function logout() { store.del(K.session); }
  function signup(data) {
    const email = data.email.trim().toLowerCase();
    if (users().some((u) => u.email.toLowerCase() === email)) return { ok: false, error: "An account with this email already exists. Sign in instead." };
    const u = { id: uid("u_"), role: "business", status: "active", created: new Date().toISOString(), name: data.name.trim(), business: data.business.trim(), email, phone: data.phone.trim(), password: data.password };
    saveUsers([...users(), u]);
    store.set(K.session, u.id);
    return { ok: true, user: u };
  }
  function updateUser(id, patch) { saveUsers(users().map((u) => (u.id === id ? Object.assign({}, u, patch) : u))); }
  function addUser(data) {
    const email = data.email.trim().toLowerCase();
    if (users().some((u) => u.email.toLowerCase() === email)) return { ok: false, error: "Another account already uses this email." };
    const u = Object.assign({ id: uid("u_"), status: "active", created: new Date().toISOString() }, data, { email });
    saveUsers([...users(), u]);
    return { ok: true, user: u };
  }
  function deleteUser(id) { saveUsers(users().filter((u) => u.id !== id)); }

  // ---------- requests ----------
  function requests() { return store.get(K.requests, []); }
  function saveRequests(list) { store.set(K.requests, list); }
  function request(ref) { return requests().find((r) => r.ref === ref) || null; }
  function addRequest(r) { saveRequests([r, ...requests()]); }
  function updateRequest(ref, patch, event) {
    saveRequests(requests().map((r) => {
      if (r.ref !== ref) return r;
      const n = Object.assign({}, r, patch);
      if (event) n.history = [...(r.history || []), Object.assign({ at: new Date().toISOString() }, event)];
      return n;
    }));
  }
  function deleteRequest(ref) { saveRequests(requests().filter((r) => r.ref !== ref)); }
  function newRef() { return "DN-" + Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).slice(2, 4).toUpperCase(); }

  // ---------- shortlist ----------
  function shortlist() {
    const sl = store.get(K.shortlist, {});
    for (const u of Object.keys(sl)) if (!creator(u) || creator(u).hidden) delete sl[u];
    return sl;
  }
  function saveShortlist(sl) { store.set(K.shortlist, sl); }
  function lineCost(p, d) { return d.stories * p.rates.story + d.posts * p.rates.post + d.reels * p.rates.reel; }

  // ---------- seed demo data ----------
  function seedUsers() {
    const t = (days) => new Date(Date.now() - days * 864e5).toISOString();
    return [
      { id: "u_admin", role: "admin", status: "active", name: "Donn Admin", business: "Donn", email: "admin@donn.demo", phone: "+966 11 200 0000", password: "admin123", created: t(120) },
      { id: "u_sara", role: "business", status: "active", name: "Sara Al-Otaibi", business: "Bean Theory Café", email: "sara@beantheory.demo", phone: "+966 55 512 3456", password: "demo123", created: t(40) },
      { id: "u_fahad", role: "business", status: "active", name: "Fahad Al-Harbi", business: "Oud & Amber Perfumes", email: "fahad@oudamber.demo", phone: "+966 50 643 2109", password: "demo123", created: t(25) },
      { id: "u_maryam", role: "business", status: "active", name: "Maryam Al-Zahrani", business: "Lulu Kids Store", email: "maryam@lulukids.demo", phone: "+966 54 977 8812", password: "demo123", created: t(12) },
      { id: "u_test", role: "business", status: "suspended", name: "Spam Test", business: "Quick Cash Deals", email: "deals@spam.demo", phone: "+966 50 000 0000", password: "demo123", created: t(5) },
    ];
  }
  function seedRequests() {
    invalidate();
    const t = (days, h = 0) => new Date(Date.now() - days * 864e5 - h * 36e5).toISOString();
    // Seeded requests use the creators with the biggest Saudi audience, so the demo reads like the Saudi market.
    // Each request picks creators in a follower range that fits its budget.
    const bySaudi = creators({ all: true }).filter((p) => (p.saShare || 0) >= 0.1).sort((a, b) => b.saShare - a.saShare);
    const used = new Set();
    const band = (min, max, n) => {
      const got = bySaudi.filter((p) => p.followers >= min && p.followers < max && !used.has(p.username)).slice(0, n);
      got.forEach((p) => used.add(p.username));
      return got;
    };
    const line = (p, s, po, r) => ({ username: p.username, stories: s, posts: po, reels: r, cost: lineCost(p, { stories: s, posts: po, reels: r }) });
    const mk = (o, people, deliv) => {
      const lines = people.map((p) => line(p, ...deliv));
      return Object.assign({ industry: "Other", budget: "", start: t(-10).slice(0, 10), messages: [], notes: "", quote: null }, o, { creators: lines, total: lines.reduce((s, l) => s + l.cost, 0) });
    };
    const [, sara, fahad, maryam] = seedUsers();
    const who = (u) => ({ userId: u.id, business: u.business, contact: u.name, phone: u.phone, email: u.email });
    return [
      mk(Object.assign(who(sara), { ref: "DN-7KQ2A", created: t(0, 3), status: "new", industry: "Restaurant or café", budget: "Under 5,000 SAR", brief: "Winter drinks menu launch across our three Riyadh branches (Olaya, Al Malqa and Hittin). Creators visit, try two drinks and tag the branch.", history: [{ at: t(0, 3), by: "client", text: "Request sent" }] }), band(20e3, 60e3, 3), [2, 0, 1]),
      mk(Object.assign(who(maryam), { ref: "DN-7JX9P", created: t(1, 5), status: "new", industry: "Retail or e-commerce", budget: "Under 5,000 SAR", brief: "Back-to-school promotion for kids' backpacks and lunch boxes at our Dammam and Al Khobar stores. Looking for mums with young children.", history: [{ at: t(1, 5), by: "client", text: "Request sent" }] }), band(5e3, 25e3, 3), [2, 0, 0]),
      mk(Object.assign(who(fahad), { ref: "DN-7HW4M", created: t(3), status: "review", industry: "Beauty and cosmetics", budget: "5,000 to 20,000 SAR", brief: "Ramadan gift-set campaign for our oud collection. Premium look, evening shoots in Jeddah preferred.", notes: "Check each creator's Mawthooq licence before quoting.", history: [{ at: t(3), by: "client", text: "Request sent" }, { at: t(2), by: "admin", text: "Status changed to In review" }] }), band(80e3, 200e3, 3), [1, 1, 1]),
      mk(Object.assign(who(sara), { ref: "DN-7FB1C", created: t(9), status: "quoted", industry: "Restaurant or café", budget: "5,000 to 20,000 SAR", brief: "Grand opening of our new branch on Tahlia Street, Jeddah. Need coverage on opening weekend (Thursday to Saturday).", messages: [{ at: t(6), by: "admin", text: "All three creators are available on opening weekend. The quote includes one reel each with a branch tag and link sticker. Prices exclude VAT." }], history: [{ at: t(9), by: "client", text: "Request sent" }, { at: t(8), by: "admin", text: "Status changed to In review" }, { at: t(6), by: "admin", text: "Quote sent" }] }), band(40e3, 120e3, 3), [2, 1, 1]),
      mk(Object.assign(who(fahad), { ref: "DN-79ZT0", created: t(21), status: "confirmed", industry: "Beauty and cosmetics", budget: "20,000 to 50,000 SAR", brief: "Founding Day limited-edition bottle (22 February). Two creators for reels with a strong Saudi following.", messages: [{ at: t(17), by: "admin", text: "Booking confirmed. Content goes live on 22 February." }], history: [{ at: t(21), by: "client", text: "Request sent" }, { at: t(19), by: "admin", text: "Quote sent" }, { at: t(17), by: "admin", text: "Status changed to Confirmed" }] }), band(250e3, 3e6, 2), [1, 0, 1]),
      mk(Object.assign(who(maryam), { ref: "DN-73LQ8", created: t(34), status: "completed", industry: "Retail or e-commerce", budget: "Under 5,000 SAR", brief: "Saudi National Day toy sale stories (23 September).", history: [{ at: t(34), by: "client", text: "Request sent" }, { at: t(31), by: "admin", text: "Status changed to Confirmed" }, { at: t(24), by: "admin", text: "Status changed to Completed" }] }), band(30e3, 90e3, 2), [3, 0, 0]),
      mk(Object.assign(who(sara), { ref: "DN-6ZD2K", created: t(45), status: "declined", industry: "Restaurant or café", budget: "Under 5,000 SAR", brief: "Free coffee in exchange for posts.", messages: [{ at: t(44), by: "admin", text: "These creators don't accept product-only collaborations. Try a budget from 1,500 SAR and we'll suggest micro creators." }], history: [{ at: t(45), by: "client", text: "Request sent" }, { at: t(44), by: "admin", text: "Status changed to Declined" }] }), band(10e3, 40e3, 1), [1, 0, 0]),
    ].map((r) => {
      // Seeded quotes follow the indicative total so the numbers stay believable.
      if (["quoted", "confirmed", "completed"].includes(r.status)) {
        r.quote = roundMoney(r.total * (r.status === "quoted" ? 1.1 : 0.95));
        const label = r.quote.toLocaleString("en-US") + " SAR";
        r.history = r.history.map((h) => (h.text === "Quote sent" ? Object.assign({}, h, { text: "Quote sent: " + label }) : h));
      }
      return r;
    });
  }
  function seed(force) {
    if (!force && store.get(K.v, 0) === VERSION && store.get(K.creators, null)) return;
    _creators = null; _settings = null; invalidate();
    store.set(K.settings, DEFAULT_SETTINGS);
    saveCreators(seedCreators());
    store.set(K.users, seedUsers());
    store.set(K.requests, seedRequests());
    store.set(K.shortlist, {});
    store.del(K.session);
    store.del(K.filters);
    store.set(K.v, VERSION);
  }
  seed(false);

  return {
    CATEGORIES, TIERS, STATUSES, DEFAULT_SETTINGS, K, store,
    $, $$, uid, esc, compact, pct, plural, money, fmtDate, timeAgo, catLabel, statusOf, statusPill, TICK, STAR, avatarHTML, initial,
    toast, confirmDialog, openModal, closeModal, download, toCSV, resizeImage,
    settings, saveSettings, autoRates, roundMoney, vatOf,
    creators, creator, rawCreators, upsertCreator, deleteCreator, saveCreators,
    users, user, currentUser, isAdmin, login, logout, signup, updateUser, addUser, deleteUser,
    requests, request, addRequest, updateRequest, deleteRequest, newRef,
    shortlist, saveShortlist, lineCost,
    reset: () => seed(true),
  };
})();
