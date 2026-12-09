/* Donn public site: catalogue, profiles, shortlist, requests, sign in, business account. */
(function () {
  "use strict";
  const { $, $$, esc, compact, pct, plural, money, catLabel, TICK, STAR, avatarHTML, toast } = D;
  const PAGE = 36;

  // ---------- state ----------
  const DEFAULT_FILTERS = { q: "", cats: [], tier: "", gender: "", minEr: 0, saMin: 0, country: "", collection: "", verified: false, mawthooq: false, sort: "saudi", view: "grid" };
  const state = Object.assign({}, DEFAULT_FILTERS, D.store.get(D.K.filters, {}), { shown: PAGE });
  let currentView = "catalogue";
  let afterLogin = null; // hash to return to after sign in

  // ---------- filtering ----------
  function matches(p, skip) {
    if (state.q) {
      const q = state.q.toLowerCase();
      const hay = (p.username + " " + p.name + " " + (p.interests || []).join(" ") + " " + p.cats.map(catLabel).join(" ") + " " + (p.bio || "") + " " + (p.country || "")).toLowerCase();
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    if (skip !== "cats" && state.cats.length && !state.cats.some((c) => p.cats.includes(c))) return false;
    if (skip !== "tier" && state.tier) {
      const t = D.TIERS.find((x) => x.key === state.tier);
      if (!(p.followers >= t.min && p.followers < t.max)) return false;
    }
    if (state.gender && p.gender !== state.gender) return false;
    if (state.minEr && (p.er || 0) * 100 < state.minEr) return false;
    if (state.country && p.country !== state.country) return false;
    if (state.collection && !(p.lists || []).includes(state.collection)) return false;
    if (state.verified && !p.verified) return false;
    if (state.saMin && (p.saShare || 0) * 100 < state.saMin) return false;
    if (state.mawthooq && !hasLicence(p)) return false;
    return true;
  }
  const hasLicence = (p) => !!(p.mawthooq && p.mawthooq.number);
  const SORTS = {
    saudi: (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.saReach - a.saReach || b.followers - a.followers,
    followers: (a, b) => b.followers - a.followers,
    er: (a, b) => (b.er || 0) - (a.er || 0),
    reels: (a, b) => (b.avgReels || 0) - (a.avgReels || 0),
    growth: (a, b) => (b.growth ?? -9) - (a.growth ?? -9),
    price: (a, b) => a.rates.post - b.rates.post,
  };
  const activeFilterCount = () => state.cats.length + ["tier", "gender", "minEr", "saMin", "country", "collection", "verified", "mawthooq"].filter((k) => state[k]).length;

  // ---------- catalogue ----------
  function renderFilters() {
    const people = D.creators();
    const catCounts = Object.fromEntries(D.CATEGORIES.map((c) => [c.key, 0]));
    people.filter((p) => matches(p, "cats")).forEach((p) => p.cats.forEach((c) => { if (c in catCounts) catCounts[c]++; }));
    $("#catChips").innerHTML = D.CATEGORIES.map((c) => `<button type="button" class="chip" data-cat="${c.key}" aria-pressed="${state.cats.includes(c.key)}">${c.label} <small>${catCounts[c.key]}</small></button>`).join("");
    const tierPool = people.filter((p) => matches(p, "tier"));
    $("#tierList").innerHTML = D.TIERS.map((t) => {
      const n = tierPool.filter((p) => p.followers >= t.min && p.followers < t.max).length;
      return `<button type="button" class="tier" data-tier="${t.key}" aria-pressed="${state.tier === t.key}"><span>${t.label} <small>${t.hint}</small></span><small>${n}</small></button>`;
    }).join("");
    $$("#genderSeg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === state.gender)));
    $$("#saSeg button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.v) === state.saMin)));
    // Only offer the licence filter once an admin has recorded at least one licence.
    const licensed = people.filter(hasLicence).length;
    $("#mawthooqRow").hidden = !licensed && !state.mawthooq;
    $("#mawthooq").checked = state.mawthooq;
    $("#minEr").value = state.minEr;
    $("#minErOut").textContent = state.minEr ? state.minEr + "%+" : "Any";
    $("#country").value = state.country;
    $("#collection").value = state.collection;
    $("#verified").checked = state.verified;
    $("#q").value = state.q;
    $("#sort").value = state.sort;
    $$(".view-toggle button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
    const n = activeFilterCount();
    $("#activeFilterCount").hidden = !n;
    $("#activeFilterCount").textContent = n;
  }

  function renderResults() {
    const list = D.creators().filter((p) => matches(p)).sort(SORTS[state.sort] || SORTS.saudi);
    const shown = list.slice(0, state.shown);
    $("#resultCount").innerHTML = `<b>${list.length}</b> ${list.length === 1 ? "creator" : "creators"}`;
    $("#applyFilters").textContent = list.length ? `Show ${plural(list.length, "creator")}` : "No creators match";
    $("#empty").hidden = list.length > 0;
    $("#showMore").hidden = list.length <= state.shown;
    $("#showMore").textContent = `Show more creators (${list.length - state.shown} left)`;
    const grid = $("#grid"), tw = $("#tableWrap");
    if (state.view === "grid") {
      tw.hidden = true; tw.innerHTML = "";
      grid.hidden = !list.length;
      grid.innerHTML = shown.map(cardHTML).join("");
    } else {
      grid.hidden = true; grid.innerHTML = "";
      tw.hidden = !list.length;
      tw.innerHTML = tableHTML(shown);
    }
    const { shown: _s, ...persist } = state;
    D.store.set(D.K.filters, persist);
  }

  const inList = (u) => !!D.shortlist()[u];
  const saPct = (p) => (p.saShare == null ? "–" : Math.round(p.saShare * 100) + "%");
  function cardHTML(p) {
    const saved = inList(p.username);
    const canSave = !D.isAdmin();
    return `<article class="card">
      ${canSave ? `<button class="save" type="button" data-save="${esc(p.username)}" aria-pressed="${saved}" aria-label="${saved ? "Remove from" : "Add to"} shortlist: @${esc(p.username)}">${STAR}</button>` : ""}
      <button class="card-photo" type="button" data-open="${esc(p.username)}" aria-label="View profile: @${esc(p.username)}">
        ${p.avatar ? `<img src="${esc(p.avatar)}" alt="" loading="lazy" data-initial="${D.initial(p)}">` : `<div class="fallback">${D.initial(p)}</div>`}
        ${p.featured ? `<span class="featured-tag">Featured</span>` : ""}
        ${hasLicence(p) ? `<span class="licence-tag" title="Mawthooq licence on file">Mawthooq</span>` : ""}
        <span class="followers-tag">${compact(p.followers)}<small>followers</small></span>
      </button>
      <div class="card-body">
        <a class="handle" href="#/creator/${encodeURIComponent(p.username)}"><span>@${esc(p.username)}</span>${p.verified ? TICK : ""}</a>
        <div class="realname" dir="auto">${esc(p.name) || "&nbsp;"}</div>
        <div class="metrics">
          <div><b>${pct(p.er)}</b>Engagement</div>
          <div><b>${saPct(p)}</b>In Saudi</div>
          <div><b>${p.rates.post.toLocaleString("en-US")}</b>${esc(D.settings().currency)}/post</div>
        </div>
        ${p.cats.length ? `<div class="card-cats">${p.cats.slice(0, 2).map((c) => `<span class="tag">${catLabel(c)}</span>`).join("")}</div>` : ""}
      </div>
    </article>`;
  }

  function tableHTML(rows) {
    const canSave = !D.isAdmin();
    return `<table>
      <thead><tr><th>Creator</th><th>Category</th><th class="num">Followers</th><th class="num">In Saudi</th><th class="num">Engagement</th><th class="num">Reel views</th><th class="num">From / post</th>${canSave ? '<th><span class="sr">Shortlist</span></th>' : ""}</tr></thead>
      <tbody>${rows.map((p) => {
        const saved = inList(p.username);
        return `<tr class="row" data-open="${esc(p.username)}">
          <td><div class="who">${avatarHTML(p)}<div class="who-text"><a class="handle" href="#/creator/${encodeURIComponent(p.username)}"><span>@${esc(p.username)}</span>${p.verified ? TICK : ""}</a><div class="realname" dir="auto">${esc(p.name)}</div></div></div></td>
          <td>${p.cats.length ? `<span class="tag">${catLabel(p.cats[0])}</span>` : "–"}</td>
          <td class="num">${compact(p.followers)}</td>
          <td class="num">${saPct(p)}</td>
          <td class="num">${pct(p.er)}</td>
          <td class="num">${compact(p.avgReels)}</td>
          <td class="num">${money(p.rates.post)}</td>
          ${canSave ? `<td><button class="table-save" type="button" data-save="${esc(p.username)}" aria-pressed="${saved}">${saved ? "Shortlisted" : "Shortlist"}</button></td>` : ""}
        </tr>`;
      }).join("")}</tbody></table>`;
  }

  function renderHero() {
    const people = D.creators();
    $("#heroCount").textContent = people.length;
    const picks = [...people.filter((p) => p.avatar && p.featured), ...people.filter((p) => p.avatar && p.verified && !p.featured)].slice(0, 13);
    const saudiReach = people.reduce((s, p) => s + (p.saReach || 0), 0);
    const cells = picks.map((p) => `<div class="face"><img src="${esc(p.avatar)}" alt="" data-initial="${D.initial(p)}"></div>`);
    cells.splice(4, 0, `<div class="face stat"><b>${people.length}</b><span>creators</span></div>`);
    cells.splice(8, 0, '<div class="face tile"></div>');
    cells.splice(12, 0, `<div class="face stat"><b>${compact(saudiReach)}</b><span>followers in Saudi Arabia</span></div>`);
    $("#heroFaces").innerHTML = cells.slice(0, 15).join("");
  }

  function fillSelects() {
    const people = D.creators();
    const keepC = state.country, keepL = state.collection;
    const countries = [...new Set(people.map((p) => p.country).filter(Boolean))].sort();
    $("#country").innerHTML = `<option value="">All countries</option>` + countries.map((c) => `<option>${esc(c)}</option>`).join("");
    const cols = [...new Set(people.flatMap((p) => p.lists || []))];
    $("#collection").innerHTML = `<option value="">All collections</option>` + cols.map((c) => `<option>${esc(c)}</option>`).join("");
    if (!countries.includes(keepC)) state.country = "";
    if (!cols.includes(keepL)) state.collection = "";
    const cur = D.settings().currency;
    $("#budgetSelect").innerHTML = `<option value="">Choose a range</option>` + [`Under 5,000 ${cur}`, `5,000 to 20,000 ${cur}`, `20,000 to 50,000 ${cur}`, `Over 50,000 ${cur}`].map((o) => `<option>${o}</option>`).join("");
  }

  function refreshCatalogue() { fillSelects(); renderHero(); renderFilters(); renderResults(); }

  // ---------- shortlist ----------
  function toggleShortlist(u) {
    const sl = D.shortlist();
    if (sl[u]) { delete sl[u]; toast("Removed from shortlist"); }
    else { sl[u] = { stories: 1, posts: 1, reels: 0 }; toast("Added to shortlist"); }
    D.saveShortlist(sl);
    const on = !!sl[u];
    $$(`[data-save="${CSS.escape(u)}"]`).forEach((b) => {
      b.setAttribute("aria-pressed", String(on));
      if (b.classList.contains("table-save")) b.textContent = on ? "Shortlisted" : "Shortlist";
      if (b.classList.contains("save")) b.setAttribute("aria-label", `${on ? "Remove from" : "Add to"} shortlist: @${u}`);
      if (b.dataset.drawer) { b.innerHTML = STAR + (on ? " Shortlisted" : " Add to shortlist"); b.classList.toggle("primary", !on); }
    });
    renderTray();
    if (currentView === "request") renderRequest();
  }
  const cost = (u, d) => D.lineCost(D.creator(u), d);

  function renderTray() {
    const sl = D.shortlist();
    const users = Object.keys(sl);
    $("#shortlistCount").textContent = users.length;
    $("#shortlistLink").hidden = D.isAdmin();
    const show = users.length > 0 && currentView === "catalogue" && !D.isAdmin();
    $("#tray").hidden = !show;
    document.body.classList.toggle("has-tray", show);
    if (!users.length) return;
    const reach = users.reduce((s, u) => s + (D.creator(u).saReach || 0), 0);
    $("#trayFaces").innerHTML = users.slice(0, 6).map((u) => avatarHTML(D.creator(u))).join("");
    $("#trayText").innerHTML = `<b>${users.length}</b> shortlisted, about <b>${compact(reach)}</b> followers in Saudi Arabia`;
  }

  // ---------- header / auth area ----------
  function renderHeader() {
    const u = D.currentUser();
    const area = $("#authArea");
    if (!u) {
      area.innerHTML = `<a class="header-link" href="#/login">Sign in</a>`;
    } else if (u.role === "admin") {
      area.innerHTML = `<a class="header-link strong" href="#/admin">Admin</a><button class="header-link" type="button" data-logout>Sign out</button>`;
    } else {
      area.innerHTML = `<a class="header-link" href="#/account">My requests</a><button class="header-link" type="button" data-logout title="Signed in as ${esc(u.email)}">Sign out</button>`;
    }
    renderTray();
  }

  // ---------- drawer ----------
  let lastFocus = null;
  function openDrawer(u) {
    const p = D.creator(u);
    if (!p || (p.hidden && !D.isAdmin())) { closeDrawer(); toast("That creator isn't listed any more"); history.replaceState(null, "", "#/"); return; }
    lastFocus = document.activeElement;
    $("#drawerBody").innerHTML = profileHTML(p);
    $("#drawer").hidden = false;
    $("#scrim").hidden = false;
    $("#drawer").scrollTop = 0;
    document.body.style.overflow = "hidden";
    $("#drawerClose").focus();
  }
  function closeDrawer() {
    if ($("#drawer").hidden) return;
    $("#drawer").hidden = true;
    $("#scrim").hidden = true;
    document.body.style.overflow = "";
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  function closeDrawerRoute() {
    if (location.hash.startsWith("#/creator/")) history.replaceState(null, "", "#/");
    closeDrawer();
  }

  function sparkline(h) {
    if (!h || h.length < 2) return "";
    const vals = h.map((x) => x.f), min = Math.min(...vals), max = Math.max(...vals);
    const W = 300, H = 64, span = max - min || 1;
    const pts = vals.map((v, i) => [(i / (vals.length - 1)) * W, H - ((v - min) / span) * (H - 8) - 4]);
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const last = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Followers over ${h.length} months, from ${compact(vals[0])} to ${compact(vals[vals.length - 1])}">
      <path d="${d} L${W} ${H} L0 ${H}Z" fill="#f2f3f6" stroke="none"/>
      <path d="${d}" stroke="#1a1a22" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="4" fill="#a3242b" stroke="none"/></svg>`;
  }
  function countriesHTML(p) {
    const cs = ((p.audience || {}).countries || []).filter((c) => c.v >= 0.01).slice(0, 5);
    if (!cs.length) return "";
    const max = Math.max(...cs.map((c) => c.v), 0.01);
    return `<section class="p-sec">
        <h3>Where followers are</h3>
        <div class="statgrid two">
          <div class="stat"><b>${saPct(p)}</b><span>Followers in Saudi Arabia</span></div>
          <div class="stat"><b>${p.saReach ? "~" + compact(p.saReach) : "–"}</b><span>Est. Saudi followers</span></div>
        </div>
        <div class="bars countries">${cs.map((c) => `<div class="bar${c.c === "SA" ? " is-sa" : ""}" title="${esc(c.k)}: ${pct(c.v, 1)}"><span>${esc(c.k)}</span><div class="bar-track"><div class="bar-fill" style="width:${(c.v / max) * 100}%"></div></div><span class="v">${pct(c.v, 0)}</span></div>`).join("")}</div>
      </section>`;
  }
  const monthName = (m) => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo - 1, 1).toLocaleString("en-US", { month: "short", year: "numeric" }); };

  function profileHTML(p) {
    const saved = inList(p.username);
    const admin = D.isAdmin();
    const a = p.audience || {};
    const reach = p.reach || {};
    const loc = [p.city, p.country].filter(Boolean).join(", ");
    const facts = [loc, p.language, p.gender ? (p.gender === "female" ? "Female creator" : "Male creator") : null, p.ageGroup ? "Age " + p.ageGroup : null].filter(Boolean);
    const ages = (a.ages || []).filter((x) => x.v > 0.005);
    const maxAge = Math.max(...ages.map((x) => x.v), 0.01);
    const h = p.history || [];
    return `
      ${admin && p.hidden ? `<div class="admin-strip">Hidden from the public catalogue</div>` : ""}
      <div class="p-head">
        ${avatarHTML(p)}
        <div>
          <h2 id="drawerTitle">@${esc(p.username)} ${p.verified ? TICK : ""}</h2>
          <div class="realname" dir="auto">${esc(p.name)}</div>
          <div class="p-loc">${esc(facts.join(", "))}</div>
        </div>
      </div>
      <div class="p-actions">
        ${admin
          ? `<a class="btn primary" href="#/admin/creators/${encodeURIComponent(p.username)}">Edit creator</a>`
          : `<button class="btn ${saved ? "" : "primary"}" type="button" data-save="${esc(p.username)}" data-drawer="1" aria-pressed="${saved}">${STAR} ${saved ? "Shortlisted" : "Add to shortlist"}</button>`}
        <a class="btn ghost" href="${esc(p.url || "https://www.instagram.com/" + p.username)}" target="_blank" rel="noopener">View on Instagram</a>
      </div>

      <section class="p-sec">
        <h3>Performance</h3>
        <div class="statgrid">
          <div class="stat"><b>${compact(p.followers)}</b><span>Followers</span></div>
          <div class="stat"><b>${pct(p.er, 2)}</b><span>Engagement rate</span></div>
          <div class="stat"><b>${compact(p.avgReels)}</b><span>Avg reel views</span></div>
          <div class="stat"><b>${compact(p.avgLikes)}</b><span>Avg likes</span></div>
          <div class="stat"><b>${compact(p.avgComments)}</b><span>Avg comments</span></div>
          <div class="stat"><b>${compact(p.posts)}</b><span>Posts</span></div>
          ${reach.story ? `<div class="stat"><b>${compact(reach.story)}</b><span>Est. story reach</span></div>` : ""}
          ${reach.reels ? `<div class="stat"><b>${compact(reach.reels)}</b><span>Est. reel reach</span></div>` : ""}
          ${reach.post ? `<div class="stat"><b>${compact(reach.post)}</b><span>Est. post reach</span></div>` : ""}
        </div>
      </section>

      ${h.length > 1 ? `<section class="p-sec">
        <h3>Follower growth</h3>
        <div class="growth">
          ${sparkline(h)}
          <span class="delta ${p.growth >= 0 ? "up" : "down"}">${p.growth >= 0 ? "+" : ""}${pct(p.growth)}</span>
          <small>${monthName(h[0].m)} to ${monthName(h[h.length - 1].m)}</small>
        </div>
      </section>` : ""}

      ${countriesHTML(p)}

      <section class="p-sec">
        <h3>${p.rates.custom ? "Rates" : "Indicative rates"}</h3>
        <div class="rates">
          <div class="rate"><span>Story</span><b>${money(p.rates.story)}</b></div>
          <div class="rate"><span>Post</span><b>${money(p.rates.post)}</b></div>
          <div class="rate"><span>Reel</span><b>${money(p.rates.reel)}</b></div>
        </div>
        <p class="note">Prices exclude ${D.settings().vatRate}% VAT. ${hasLicence(p) ? "Mawthooq licence on file with Donn." : "Donn checks the creator's Mawthooq licence before booking."}</p>
      </section>

      ${a.female != null ? `<section class="p-sec">
        <h3>Who follows them</h3>
        <div class="split" role="img" aria-label="${pct(a.female, 0)} women, ${pct(a.male, 0)} men"><div class="f" style="width:${a.female * 100}%"></div><div class="m" style="width:${a.male * 100}%"></div></div>
        <div class="split-legend"><span><i style="background:var(--crimson)"></i>Women ${pct(a.female, 0)}</span><span><i style="background:var(--ink)"></i>Men ${pct(a.male, 0)}</span></div>
        ${ages.length ? `<div class="bars" style="margin-top:18px">${ages.map((x) => `<div class="bar" title="${x.k === "65-" ? "65+" : x.k}: ${pct(x.v, 1)}"><span>${x.k === "65-" ? "65+" : x.k}</span><div class="bar-track"><div class="bar-fill" style="width:${(x.v / maxAge) * 100}%"></div></div><span class="v">${pct(x.v, 0)}</span></div>`).join("")}</div>` : ""}
        ${(a.languages || []).length ? `<p class="note">Top audience languages: ${a.languages.slice(0, 3).map((l) => `${esc(l.k)} ${pct(l.v, 0)}`).join(", ")}</p>` : ""}
      </section>` : ""}

      ${(p.interests || []).length || p.cats.length ? `<section class="p-sec"><h3>Content topics</h3><div class="card-cats">${(p.interests && p.interests.length ? p.interests : p.cats.map(catLabel)).map((i) => `<span class="tag">${esc(i)}</span>`).join("")}</div></section>` : ""}

      ${(p.bio || p.summary) ? `<section class="p-sec">
        <h3>About</h3>
        ${p.bio ? `<p class="bio" dir="auto">${esc(p.bio)}</p>` : ""}
        ${p.summary ? `<p class="summary-text" dir="auto">${esc(p.summary)}</p>` : ""}
      </section>` : ""}
    `;
  }

  // ---------- request page ----------
  function renderRequest() {
    const sl = D.shortlist();
    const users = Object.keys(sl);
    const me = D.currentUser();
    const box = $("#shortlistItems");
    if (!users.length) {
      box.innerHTML = `<div class="sl-empty"><p>Your shortlist is empty. Add creators from the roster to build a campaign.</p><a class="btn primary" href="#/">Browse creators</a></div>`;
    } else {
      box.innerHTML = users.map((u) => {
        const p = D.creator(u), d = sl[u];
        const step = (key, label) => `<div class="stepper" role="group" aria-label="${label} for @${esc(u)}"><span>${label}</span><button type="button" data-step="${esc(u)}" data-k="${key}" data-d="-1" aria-label="Fewer ${label.toLowerCase()}">−</button><output>${d[key]}</output><button type="button" data-step="${esc(u)}" data-k="${key}" data-d="1" aria-label="More ${label.toLowerCase()}">+</button></div>`;
        return `<div class="sl-item">
          ${avatarHTML(p)}
          <div class="who-text"><a href="#/creator/${encodeURIComponent(u)}">@${esc(u)}</a><div class="meta">${compact(p.followers)} followers, ${saPct(p)} in Saudi Arabia</div></div>
          <div style="text-align:right"><b class="num-strong">${money(cost(u, d))}</b><br><button class="remove" type="button" data-remove="${esc(u)}">Remove</button></div>
          <div class="deliv">${step("stories", "Stories")}${step("posts", "Posts")}${step("reels", "Reels")}</div>
        </div>`;
      }).join("");
    }
    const saReach = users.reduce((s, u) => s + (D.creator(u).saReach || 0), 0);
    const total = users.reduce((s, u) => s + cost(u, sl[u]), 0);
    $("#requestSummary").innerHTML = `
      <div><span>Creators</span><b>${users.length}</b></div>
      <div><span>Followers in Saudi Arabia</span><b>~${compact(saReach)}</b></div>
      <div><span>Indicative total, excl. VAT</span><b>${money(total)}</b></div>
      <div><span>Including ${D.settings().vatRate}% VAT</span><b>${money(total + D.vatOf(total))}</b></div>`;

    const notice = $("#requestNotice");
    const form = $("#requestForm");
    if (!me) {
      notice.hidden = false;
      notice.innerHTML = `You need a business account to send requests. <a href="#/login" data-return="#/request">Sign in</a> or <a href="#/signup" data-return="#/request">create an account</a>. Your shortlist is kept.`;
      $("#requestSubmit").textContent = "Sign in to send request";
    } else {
      notice.hidden = true;
      $("#requestSubmit").textContent = "Send request to Donn";
      // Prefill from the account, but don't overwrite what they've typed.
      const fill = { business: me.business, contact: me.name, phone: me.phone, email: me.email };
      for (const [k, v] of Object.entries(fill)) if (!form.elements[k].value) form.elements[k].value = v || "";
    }
  }

  function submitRequest(e) {
    e.preventDefault();
    const me = D.currentUser();
    if (!me) { afterLogin = "#/request"; location.hash = "#/login"; return; }
    const form = e.target, err = $("#formError");
    const sl = D.shortlist(), users = Object.keys(sl);
    const bad = validate(form);
    if (!users.length) { err.textContent = "Add at least one creator to your shortlist before sending."; err.hidden = false; return; }
    if (bad.length) {
      err.textContent = `Fill in ${bad.length === 1 ? "the highlighted field" : "the " + bad.length + " highlighted fields"} to send your request.`;
      err.hidden = false; bad[0].focus(); return;
    }
    err.hidden = true;
    const data = Object.fromEntries(new FormData(form).entries());
    const now = new Date().toISOString();
    const lines = users.map((u) => ({ username: u, ...sl[u], cost: cost(u, sl[u]) }));
    const req = {
      ref: D.newRef(), created: now, status: "new", userId: me.id, ...data,
      creators: lines, total: lines.reduce((s, l) => s + l.cost, 0),
      quote: null, notes: "", messages: [], history: [{ at: now, by: "client", text: "Request sent" }],
    };
    D.addRequest(req);
    D.saveShortlist({});
    form.reset();
    location.hash = "#/sent/" + req.ref;
  }

  function validate(form) {
    const bad = [];
    $$("[required]", form).forEach((el) => {
      const v = el.value.trim();
      let ok = !!v;
      if (ok && el.type === "email") ok = /^\S+@\S+\.\S+$/.test(v);
      if (ok && el.minLength > 0) ok = v.length >= el.minLength;
      el.classList.toggle("invalid", !ok);
      el.setAttribute("aria-invalid", String(!ok));
      if (!ok) bad.push(el);
    });
    return bad;
  }

  function renderSent(ref) {
    const r = D.request(ref);
    $("#sentText").innerHTML = r
      ? `Thanks, ${esc(r.contact)}. Request <b>${esc(r.ref)}</b> for ${plural(r.creators.length, "creator")} is with the Donn team. We'll reply on ${esc(r.phone)} or ${esc(r.email)} within ${plural(D.settings().responseDays, "working day")}.`
      : "Your request is with the Donn team.";
  }

  // ---------- business account ----------
  function linesText(c) {
    return [c.stories ? plural(c.stories, "story", "stories") : "", c.posts ? plural(c.posts, "post") : "", c.reels ? plural(c.reels, "reel") : ""].filter(Boolean).join(", ");
  }
  function renderAccount() {
    const me = D.currentUser();
    const mine = D.requests().filter((r) => r.userId === me.id);
    const open = mine.filter((r) => D.statusOf(r.status).open).length;
    $("#accountBody").innerHTML = `
      <div class="account-head">
        <div>
          <h1>My requests</h1>
          <p class="lede">${esc(me.business)}. ${open ? `${plural(open, "request")} in progress.` : "No requests in progress."}</p>
        </div>
        <button class="btn ghost" type="button" data-edit-profile>Edit profile</button>
      </div>
      ${mine.length ? mine.map((r) => {
        const s = D.statusOf(r.status);
        const lastMsg = (r.messages || []).slice(-1)[0];
        return `<article class="req">
          <div class="req-head"><h3>${esc(r.ref)}</h3><span class="ref">Sent ${D.fmtDate(r.created)}</span>${D.statusPill(r.status)}</div>
          <div class="progress" aria-label="Progress: ${esc(s.label)}">${progressHTML(r.status)}</div>
          <dl>
            <div><dt>Creators</dt><dd>${r.creators.length}</dd></div>
            <div><dt>Indicative total</dt><dd>${money(r.total)}</dd></div>
            <div><dt>Quote from Donn</dt><dd>${r.quote ? `${money(r.quote)}<small class="dd-sub">+ ${money(D.vatOf(r.quote))} VAT</small>` : "Not yet"}</dd></div>
            <div><dt>Start date</dt><dd>${esc(r.start || "–")}</dd></div>
          </dl>
          ${lastMsg ? `<div class="msg"><b>Message from Donn, ${D.timeAgo(lastMsg.at)}</b><p>${esc(lastMsg.text)}</p></div>` : ""}
          <details>
            <summary>Details and history</summary>
            <p class="brief">${esc(r.brief)}</p>
            <div class="creators">${r.creators.map((c) => `<a class="tag" href="#/creator/${encodeURIComponent(c.username)}">@${esc(c.username)}: ${linesText(c)}</a>`).join("")}</div>
            <ol class="timeline">${(r.history || []).map((h) => `<li><span>${D.fmtDate(h.at, true)}</span>${esc(h.text)}</li>`).join("")}</ol>
          </details>
          ${r.status === "quoted" ? `<div class="req-actions"><button class="btn primary" type="button" data-accept="${esc(r.ref)}">Accept quote</button><button class="btn ghost" type="button" data-cancel="${esc(r.ref)}">Decline</button></div>` : ""}
          ${r.status === "new" ? `<div class="req-actions"><button class="btn ghost" type="button" data-cancel="${esc(r.ref)}">Cancel request</button></div>` : ""}
        </article>`;
      }).join("") : `<div class="sl-empty"><p>You haven't sent any requests yet. Shortlist creators and send a brief to get a quote.</p><a class="btn primary" href="#/">Browse creators</a></div>`}
    `;
  }
  function progressHTML(status) {
    const steps = ["new", "review", "quoted", "confirmed", "completed"];
    const idx = steps.indexOf(status);
    if (idx < 0) return `<span class="progress-off">${esc(D.statusOf(status).label)}</span>`;
    return steps.map((k, i) => `<span class="${i <= idx ? "done" : ""}">${esc(D.statusOf(k).label)}</span>`).join("");
  }
  function editProfile() {
    const me = D.currentUser();
    D.openModal(`
      <form class="form plain" id="profileForm" novalidate>
        <h2>Edit profile</h2>
        <label>Your name<input name="name" required value="${esc(me.name)}"></label>
        <label>Business name<input name="business" required value="${esc(me.business)}"></label>
        <label>WhatsApp or phone<input name="phone" required value="${esc(me.phone)}"></label>
        <label>Email<input value="${esc(me.email)}" disabled><small class="hint">Contact Donn to change your email.</small></label>
        <label>New password<input name="password" type="password" minlength="6" placeholder="Leave blank to keep the current one"></label>
        <p class="form-error" hidden></p>
        <div class="dialog-actions"><button class="btn ghost" type="button" data-close-modal>Cancel</button><button class="btn primary" type="submit">Save profile</button></div>
      </form>`, (dlg) => {
      $("#profileForm", dlg).addEventListener("submit", (e) => {
        e.preventDefault();
        const f = e.target;
        if (validate(f).length) { const er = $(".form-error", f); er.textContent = "Fill in the highlighted fields."; er.hidden = false; return; }
        const pw = f.elements.password.value;
        if (pw && pw.length < 6) { const er = $(".form-error", f); er.textContent = "Passwords need at least 6 characters."; er.hidden = false; return; }
        const patch = { name: f.elements.name.value.trim(), business: f.elements.business.value.trim(), phone: f.elements.phone.value.trim() };
        if (pw) patch.password = pw;
        D.updateUser(me.id, patch);
        D.closeModal();
        toast("Profile saved");
        renderAccount();
      });
    });
  }

  // ---------- auth ----------
  function doLogin(email, password) {
    const res = D.login(email, password);
    if (!res.ok) return res;
    renderHeader();
    const dest = afterLogin || (res.user.role === "admin" ? "#/admin" : "#/account");
    afterLogin = null;
    toast(`Signed in as ${res.user.name}`);
    location.hash = dest;
    if (location.hash === dest) route();
    return res;
  }

  // ---------- views & routing ----------
  const VIEWS = ["catalogue", "request", "sent", "login", "signup", "account", "admin"];
  function showView(v) {
    currentView = v;
    VIEWS.forEach((n) => ($("#view-" + n).hidden = n !== v));
    $$(".nav a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.nav === v));
    $$(".nav a[aria-current]").forEach((a) => a.setAttribute("aria-current", "page"));
    document.body.classList.toggle("is-admin-view", v === "admin");
    renderHeader();
  }
  function requireRole(role) {
    const me = D.currentUser();
    if (!me) { afterLogin = location.hash; location.hash = "#/login"; return false; }
    if (role === "admin" && me.role !== "admin") { toast("You need an admin account to open that page"); location.hash = "#/"; return false; }
    if (role === "business" && me.role !== "business") { location.hash = "#/admin"; return false; }
    return true;
  }

  function route() {
    const h = location.hash || "#/";
    if (h === "#how") { showView("catalogue"); closeDrawer(); return; }
    const parts = h.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    const r = parts[0], arg = parts.slice(1).join("/");
    if (D.closeModal) D.closeModal();
    if (r === "creator" && arg) {
      if (currentView !== "catalogue") { showView("catalogue"); refreshCatalogue(); }
      openDrawer(arg);
      return;
    }
    closeDrawer();
    if (r === "request") { if (D.isAdmin()) { location.hash = "#/admin"; return; } showView("request"); renderRequest(); window.scrollTo(0, 0); }
    else if (r === "sent") { showView("sent"); renderSent(arg); window.scrollTo(0, 0); }
    else if (r === "login") {
      if (D.currentUser()) { location.hash = D.isAdmin() ? "#/admin" : "#/account"; return; }
      showView("login"); $("#loginError").hidden = true;
      $("#loginLede").textContent = afterLogin === "#/request" ? "Sign in to send your campaign request. Your shortlist is saved." : afterLogin && afterLogin.startsWith("#/admin") ? "Sign in with an admin account to continue." : "Sign in to send campaign requests and track their status.";
      window.scrollTo(0, 0);
    }
    else if (r === "signup") { showView("signup"); window.scrollTo(0, 0); }
    else if (r === "account") { if (!requireRole("business")) return; showView("account"); renderAccount(); window.scrollTo(0, 0); }
    else if (r === "admin") { if (!requireRole("admin")) return; showView("admin"); window.DAdmin.render(parts.slice(1)); }
    else { showView("catalogue"); refreshCatalogue(); }
  }

  // ---------- events ----------
  function bind() {
    let qT;
    $("#q").addEventListener("input", (e) => { clearTimeout(qT); qT = setTimeout(() => { state.q = e.target.value.trim(); state.shown = PAGE; renderFilters(); renderResults(); }, 150); });
    $("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") $(".results").scrollIntoView({ behavior: "smooth" }); });
    $("#filters").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-cat]"), tier = e.target.closest("[data-tier]"), g = e.target.closest("#genderSeg button"), sa = e.target.closest("#saSeg button");
      if (chip) { const k = chip.dataset.cat; state.cats = state.cats.includes(k) ? state.cats.filter((x) => x !== k) : [...state.cats, k]; }
      else if (tier) state.tier = state.tier === tier.dataset.tier ? "" : tier.dataset.tier;
      else if (g) state.gender = g.dataset.v;
      else if (sa) state.saMin = Number(sa.dataset.v);
      else return;
      state.shown = PAGE; renderFilters(); renderResults();
    });
    const upd = (k, fn) => (e) => { state[k] = fn(e.target); state.shown = PAGE; renderFilters(); renderResults(); };
    $("#minEr").addEventListener("input", upd("minEr", (t) => Number(t.value)));
    $("#country").addEventListener("change", upd("country", (t) => t.value));
    $("#collection").addEventListener("change", upd("collection", (t) => t.value));
    $("#verified").addEventListener("change", upd("verified", (t) => t.checked));
    $("#mawthooq").addEventListener("change", upd("mawthooq", (t) => t.checked));
    $("#sort").addEventListener("change", upd("sort", (t) => t.value));
    $$(".view-toggle button").forEach((b) => b.addEventListener("click", () => { state.view = b.dataset.view; renderFilters(); renderResults(); }));
    const reset = () => { Object.assign(state, DEFAULT_FILTERS, { view: state.view, shown: PAGE }); renderFilters(); renderResults(); };
    $("#resetFilters").addEventListener("click", reset);
    $("#emptyReset").addEventListener("click", reset);
    $("#showMore").addEventListener("click", () => { state.shown += PAGE; renderResults(); });

    $("#openFilters").addEventListener("click", () => { $("#filters").classList.add("open"); $("#scrim").hidden = false; $("#closeFilters").focus(); });
    const closeFilters = () => { $("#filters").classList.remove("open"); if ($("#drawer").hidden) $("#scrim").hidden = true; };
    $("#closeFilters").addEventListener("click", closeFilters);
    $("#applyFilters").addEventListener("click", () => { closeFilters(); $(".results").scrollIntoView(); });

    document.addEventListener("click", async (e) => {
      const t = e.target;
      const save = t.closest("[data-save]");
      if (save) { e.preventDefault(); e.stopPropagation(); toggleShortlist(save.dataset.save); return; }
      const open = t.closest("[data-open]");
      if (open && !t.closest("a")) { location.hash = "#/creator/" + encodeURIComponent(open.dataset.open); return; }
      const st = t.closest("[data-step]");
      if (st) {
        const sl = D.shortlist(), d = sl[st.dataset.step];
        d[st.dataset.k] = Math.max(0, Math.min(10, d[st.dataset.k] + Number(st.dataset.d)));
        if (d.stories + d.posts + d.reels === 0) d[st.dataset.k] = 1;
        D.saveShortlist(sl); renderRequest();
        const again = $(`[data-step="${CSS.escape(st.dataset.step)}"][data-k="${st.dataset.k}"][data-d="${st.dataset.d}"]`);
        if (again) again.focus();
        return;
      }
      const rm = t.closest("[data-remove]");
      if (rm) { toggleShortlist(rm.dataset.remove); return; }
      const ret = t.closest("[data-return]");
      if (ret) { afterLogin = ret.dataset.return; return; }
      if (t.closest("[data-logout]")) {
        D.logout(); afterLogin = null; toast("Signed out");
        if (location.hash === "#/" || location.hash === "") route(); else location.hash = "#/";
        return;
      }
      if (t.closest("[data-close-modal]")) { D.closeModal(); return; }
      if (t.closest("[data-edit-profile]")) { editProfile(); return; }
      const demo = t.closest("[data-demo]");
      if (demo) { demo.dataset.demo === "admin" ? doLogin("admin@donn.demo", "admin123") : doLogin("sara@beantheory.demo", "demo123"); return; }
      const cancel = t.closest("[data-cancel]");
      if (cancel) {
        const r = D.request(cancel.dataset.cancel);
        const isQuote = r.status === "quoted";
        if (await D.confirmDialog({ title: isQuote ? "Decline this quote?" : "Cancel this request?", text: isQuote ? "Donn will close the request. You can send a new one any time." : "Donn won't work on it any further.", ok: isQuote ? "Decline quote" : "Cancel request", danger: true })) {
          D.updateRequest(r.ref, { status: isQuote ? "declined" : "cancelled" }, { by: "client", text: isQuote ? "Client declined the quote" : "Client cancelled the request" });
          toast(isQuote ? "Quote declined" : "Request cancelled"); renderAccount();
        }
        return;
      }
      const accept = t.closest("[data-accept]");
      if (accept) {
        const r = D.request(accept.dataset.accept);
        if (await D.confirmDialog({ title: `Accept the quote of ${money(r.quote)}?`, text: `That's ${money(r.quote + D.vatOf(r.quote))} including VAT. Donn will confirm the booking with each creator and send a VAT invoice.`, ok: "Accept quote" })) {
          D.updateRequest(r.ref, { status: "confirmed" }, { by: "client", text: `Client accepted the quote of ${money(r.quote)}` });
          toast("Quote accepted"); renderAccount();
        }
      }
    });

    // Close the modal by clicking the backdrop.
    $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") D.closeModal(); });

    $("#drawerClose").addEventListener("click", closeDrawerRoute);
    $("#scrim").addEventListener("click", () => { closeFilters(); if (!$("#drawer").hidden) closeDrawerRoute(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        if (!$("#drawer").hidden) closeDrawerRoute();
        else if ($("#filters").classList.contains("open")) closeFilters();
      }
      if (e.key === "Tab" && !$("#drawer").hidden) {
        const f = $$("#drawer a[href], #drawer button:not([disabled])");
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });

    // Clear invalid styling as people type, on every form.
    document.addEventListener("input", (e) => {
      if (e.target.classList && e.target.classList.contains("invalid") && e.target.value.trim()) { e.target.classList.remove("invalid"); e.target.removeAttribute("aria-invalid"); }
    });

    $("#requestForm").addEventListener("submit", submitRequest);
    $('#requestForm [name="start"]').value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

    $("#loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target, err = $("#loginError");
      if (validate(f).length) { err.textContent = "Enter your email and password."; err.hidden = false; return; }
      const res = doLogin(f.elements.email.value, f.elements.password.value);
      if (!res.ok) { err.textContent = res.error; err.hidden = false; f.elements.password.select(); }
      else f.reset();
    });
    $("#signupForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target, err = $("#signupError");
      const bad = validate(f);
      if (bad.length) { err.textContent = bad.some((b) => b.name === "password" && b.value) ? "Passwords need at least 6 characters." : "Fill in the highlighted fields to create your account."; err.hidden = false; bad[0].focus(); return; }
      const res = D.signup(Object.fromEntries(new FormData(f).entries()));
      if (!res.ok) { err.textContent = res.error; err.hidden = false; return; }
      f.reset(); err.hidden = true;
      toast("Account created");
      renderHeader();
      const dest = afterLogin || "#/account"; afterLogin = null;
      location.hash = dest;
    });

    window.addEventListener("hashchange", route);
    // Keep tabs in sync: another tab signing out or editing data.
    window.addEventListener("storage", (e) => { if (e.key && e.key.startsWith("donn.")) { location.reload(); } });
  }

  // Shared with admin.js
  window.DApp = { refreshCatalogue, renderHeader, renderTray };

  bind();
  // admin.js loads after this file, so wait for all scripts before the first route.
  document.addEventListener("DOMContentLoaded", route);
})();
