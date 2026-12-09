/* Donn admin area: dashboard, requests, creators, users, settings.
   DEMO ONLY: the role check happens in the browser. A real deployment must enforce it on the server. */
window.DAdmin = (function () {
  "use strict";
  const { $, $$, esc, compact, pct, plural, money, catLabel, TICK, avatarHTML, toast } = D;
  const main = () => $("#adminMain");
  const ui = { reqStatus: "", reqQ: "", crQ: "", crFilter: "all", crShown: 50, crSel: new Set(), usQ: "", usFilter: "all" };

  function setNav(key) {
    $$("[data-admin-nav]").forEach((a) => { if (a.dataset.adminNav === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const n = D.requests().filter((r) => r.status === "new").length;
    $("#adminNewCount").hidden = !n;
    $("#adminNewCount").textContent = n;
  }

  function render(parts) {
    const [section, arg] = parts;
    window.scrollTo(0, 0);
    if (!section || section === "dashboard") { setNav("dashboard"); dashboard(); }
    else if (section === "requests") { setNav("requests"); arg ? requestDetail(arg) : requestList(); }
    else if (section === "creators") { setNav("creators"); arg ? creatorForm(arg === "new" ? null : arg) : creatorList(); }
    else if (section === "users") { setNav("users"); userList(); }
    else if (section === "settings") { setNav("settings"); settingsPage(); }
    else location.hash = "#/admin";
  }
  const rerender = () => render(location.hash.replace(/^#\/?admin\/?/, "").split("/").filter(Boolean).map(decodeURIComponent));

  const head = (title, lede, actions = "") => `<div class="a-head"><div><h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ""}</div>${actions ? `<div class="a-actions">${actions}</div>` : ""}</div>`;
  const reqValue = (r) => r.quote || r.total;

  // ===================== DASHBOARD =====================
  function dashboard() {
    const reqs = D.requests();
    const all = D.creators({ all: true });
    const users = D.users();
    const me = D.currentUser();
    const open = reqs.filter((r) => D.statusOf(r.status).open);
    const fresh = reqs.filter((r) => r.status === "new");
    const won = reqs.filter((r) => r.status === "confirmed" || r.status === "completed");
    const pipeline = open.reduce((s, r) => s + reqValue(r), 0);
    const revenue = won.reduce((s, r) => s + reqValue(r), 0);
    const hidden = all.filter((p) => p.hidden).length;
    const biz = users.filter((u) => u.role === "business");

    const counts = D.STATUSES.map((s) => ({ s, n: reqs.filter((r) => r.status === s.key).length }));
    const maxN = Math.max(1, ...counts.map((c) => c.n));

    const demand = {};
    reqs.forEach((r) => r.creators.forEach((c) => { demand[c.username] = (demand[c.username] || 0) + 1; }));
    const top = Object.entries(demand).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([u, n]) => ({ p: D.creator(u), u, n }));

    const activity = reqs.flatMap((r) => (r.history || []).map((h) => ({ ...h, r }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7);

    main().innerHTML = `
      ${head("Dashboard", `Signed in as ${esc(me.name)}. Here's where things stand.`)}
      <div class="kpis">
        <a class="kpi" href="#/admin/requests" data-status-link="open"><span>Open requests</span><b>${open.length}</b><small>${fresh.length ? plural(fresh.length, "new request") + " to review" : "Nothing new to review"}</small></a>
        <div class="kpi"><span>Open pipeline value</span><b>${money(pipeline)}</b><small>Quotes, or indicative totals before quoting</small></div>
        <div class="kpi"><span>Confirmed bookings</span><b>${money(revenue)}</b><small>${plural(won.length, "campaign")} confirmed or completed</small></div>
        <a class="kpi" href="#/admin/creators"><span>Listed creators</span><b>${all.length - hidden}</b><small>${all.filter((p) => !p.hidden && (p.saShare || 0) >= 0.2).length} with 20%+ Saudi followers, ${all.filter((p) => p.mawthooq && p.mawthooq.number).length} with Mawthooq on file</small></a>
        <a class="kpi" href="#/admin/users"><span>Business accounts</span><b>${biz.filter((u) => u.status === "active").length}</b><small>${biz.filter((u) => u.status !== "active").length} suspended</small></a>
      </div>

      <div class="a-grid">
        <section class="panel">
          <h2>Requests by status</h2>
          <div class="hbars" role="list">
            ${counts.map(({ s, n }) => `<a class="hbar" role="listitem" href="#/admin/requests" data-status-link="${s.key}" title="${esc(s.label)}: ${plural(n, "request")}">
              <span class="hbar-label">${esc(s.label)}</span>
              <span class="hbar-track"><span class="hbar-fill" style="width:${n ? Math.max(2, (n / maxN) * 100) : 0}%"></span></span>
              <span class="hbar-v">${n}</span></a>`).join("")}
          </div>
        </section>

        <section class="panel">
          <h2>Needs a reply</h2>
          ${fresh.length ? `<ul class="plain-list">${fresh.slice().sort((a, b) => a.created.localeCompare(b.created)).map((r) => `
            <li><a href="#/admin/requests/${encodeURIComponent(r.ref)}"><b>${esc(r.business)}</b><span>${plural(r.creators.length, "creator")}, ${money(r.total)}</span></a><small>${D.timeAgo(r.created)}</small></li>`).join("")}</ul>`
          : `<p class="muted">All new requests have been picked up.</p>`}
        </section>

        <section class="panel">
          <h2>Most requested creators</h2>
          ${top.length ? `<ul class="plain-list">${top.map((t) => `<li><a href="#/admin/creators/${encodeURIComponent(t.u)}" class="who">${avatarHTML(t.p)}<span><b>@${esc(t.u)}</b><span>${t.p ? compact(t.p.followers) + " followers" : "Removed"}</span></span></a><small>${plural(t.n, "request")}</small></li>`).join("")}</ul>` : `<p class="muted">No requests yet.</p>`}
        </section>

        <section class="panel">
          <h2>Recent activity</h2>
          <ol class="timeline">${activity.map((a) => `<li><span>${D.timeAgo(a.at)}</span><a href="#/admin/requests/${encodeURIComponent(a.r.ref)}">${esc(a.r.business)}</a>: ${esc(a.text)}</li>`).join("")}</ol>
        </section>
      </div>`;
  }

  // ===================== REQUESTS =====================
  function filteredRequests() {
    const q = ui.reqQ.toLowerCase();
    return D.requests().filter((r) => {
      if (ui.reqStatus === "open" && !D.statusOf(r.status).open) return false;
      if (ui.reqStatus && ui.reqStatus !== "open" && r.status !== ui.reqStatus) return false;
      if (q && !(r.ref + " " + r.business + " " + r.contact + " " + r.email).toLowerCase().includes(q)) return false;
      return true;
    });
  }
  function requestList() {
    const reqs = D.requests();
    const tabs = [{ key: "", label: "All", n: reqs.length }, { key: "open", label: "Open", n: reqs.filter((r) => D.statusOf(r.status).open).length }, ...D.STATUSES.map((s) => ({ key: s.key, label: s.label, n: reqs.filter((r) => r.status === s.key).length }))];
    main().innerHTML = `
      ${head("Requests", "Campaign requests from businesses. Open one to update its status, send a quote or message the client.", `<button class="btn ghost" type="button" id="exportReqs">Export CSV</button>`)}
      <div class="a-toolbar">
        <div class="tabs" role="tablist">${tabs.map((t) => `<button type="button" role="tab" data-req-tab="${t.key}" aria-selected="${ui.reqStatus === t.key}">${t.label} <small>${t.n}</small></button>`).join("")}</div>
        <input type="search" class="a-search" id="reqSearch" placeholder="Search business, contact or reference" value="${esc(ui.reqQ)}">
      </div>
      <div id="reqTable"></div>`;
    drawRequestTable();
    $("#reqSearch").addEventListener("input", (e) => { ui.reqQ = e.target.value.trim(); drawRequestTable(); });
    $("#exportReqs").addEventListener("click", () => {
      const rows = [["Reference", "Received", "Status", "Business", "Contact", "Phone", "Email", "Industry", "Budget", "Start date", "Creators", "Indicative total", "Quote", "Brief"]];
      filteredRequests().forEach((r) => rows.push([r.ref, r.created, D.statusOf(r.status).label, r.business, r.contact, r.phone, r.email, r.industry, r.budget, r.start, r.creators.map((c) => "@" + c.username).join(" "), r.total, r.quote || "", r.brief]));
      D.download(`donn-requests-${new Date().toISOString().slice(0, 10)}.csv`, D.toCSV(rows), "text/csv");
      toast("Requests exported");
    });
  }
  function drawRequestTable() {
    const list = filteredRequests();
    $$("[data-req-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.reqTab === ui.reqStatus)));
    $("#reqTable").innerHTML = list.length ? `<div class="table-wrap"><table class="a-table">
      <thead><tr><th>Reference</th><th>Business</th><th>Creators</th><th class="num">Value</th><th>Status</th><th>Received</th></tr></thead>
      <tbody>${list.map((r) => `<tr class="row" data-href="#/admin/requests/${encodeURIComponent(r.ref)}">
        <td><a href="#/admin/requests/${encodeURIComponent(r.ref)}" class="mono-ref">${esc(r.ref)}</a></td>
        <td><b>${esc(r.business)}</b><div class="sub">${esc(r.contact)}</div></td>
        <td><div class="stack">${r.creators.slice(0, 4).map((c) => avatarHTML(D.creator(c.username) || { username: c.username })).join("")}</div><div class="sub">${plural(r.creators.length, "creator")}</div></td>
        <td class="num">${money(reqValue(r))}<div class="sub">${r.quote ? "Quoted" : "Indicative"}</div></td>
        <td>${D.statusPill(r.status)}</td>
        <td>${D.timeAgo(r.created)}</td>
      </tr>`).join("")}</tbody></table></div>`
      : `<div class="sl-empty"><p>No requests match. Try another status or clear the search.</p></div>`;
  }

  function requestDetail(ref) {
    const r = D.request(ref);
    if (!r) { main().innerHTML = `${head("Request not found", "It may have been deleted.")}<a class="btn" href="#/admin/requests">Back to requests</a>`; return; }
    const client = r.userId && D.user(r.userId);
    const wa = String(r.phone || "").replace(/[^\d]/g, "");
    main().innerHTML = `
      <a href="#/admin/requests" class="back">All requests</a>
      ${head(`${esc(r.business)}`, `${esc(r.ref)}, received ${D.fmtDate(r.created, true)} ${D.statusPill(r.status)}`)}
      <div class="detail-grid">
        <div>
          <section class="panel">
            <h2>Client</h2>
            <dl class="dl-grid">
              <div><dt>Contact</dt><dd>${esc(r.contact)}</dd></div>
              <div><dt>Phone</dt><dd><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>${wa ? ` <a class="small-link" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</dd></div>
              <div><dt>Email</dt><dd><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></dd></div>
              <div><dt>Industry</dt><dd>${esc(r.industry)}</dd></div>
              <div><dt>Budget</dt><dd>${esc(r.budget || "–")}</dd></div>
              <div><dt>Start date</dt><dd>${esc(r.start || "–")}</dd></div>
              <div><dt>Account</dt><dd>${client ? `${esc(client.name)}${client.status !== "active" ? " (suspended)" : ""}` : "Guest"}</dd></div>
            </dl>
            <h3 class="h-small">Brief</h3>
            <p class="brief">${esc(r.brief)}</p>
          </section>

          <section class="panel">
            <h2>Creators and deliverables</h2>
            <div class="table-wrap"><table class="a-table">
              <thead><tr><th>Creator</th><th class="num">Stories</th><th class="num">Posts</th><th class="num">Reels</th><th class="num">Indicative</th></tr></thead>
              <tbody>${r.creators.map((c) => { const p = D.creator(c.username); return `<tr>
                <td><a class="who" href="#/admin/creators/${encodeURIComponent(c.username)}">${avatarHTML(p || { username: c.username })}<span><b>@${esc(c.username)}</b><span class="sub">${p ? compact(p.followers) + " followers, " + (p.saShare == null ? "–" : Math.round(p.saShare * 100) + "%") + " in Saudi" + (p.hidden ? ", hidden" : "") + (p.mawthooq && p.mawthooq.number ? ", Mawthooq on file" : ", no Mawthooq on file") : "No longer listed"}</span></span></a></td>
                <td class="num">${c.stories}</td><td class="num">${c.posts}</td><td class="num">${c.reels}</td><td class="num">${money(c.cost)}</td></tr>`; }).join("")}
              </tbody>
              <tfoot><tr><td colspan="4">Indicative total, excl. VAT</td><td class="num"><b>${money(r.total)}</b></td></tr>${r.quote ? `<tr><td colspan="4">Quote, excl. VAT (incl. VAT: ${money(r.quote + D.vatOf(r.quote))})</td><td class="num"><b>${money(r.quote)}</b></td></tr>` : ""}</tfoot>
            </table></div>
          </section>

          <section class="panel">
            <h2>Messages to client</h2>
            ${(r.messages || []).length ? `<ul class="msgs">${r.messages.map((m) => `<li><small>${D.fmtDate(m.at, true)}</small><p>${esc(m.text)}</p></li>`).join("")}</ul>` : `<p class="muted">No messages sent yet. The client sees messages on their My requests page.</p>`}
            <form id="msgForm" class="form plain">
              <label>New message<textarea name="text" rows="3" required placeholder="e.g. Two of the three creators are available on your dates."></textarea></label>
              <button class="btn" type="submit">Send message</button>
            </form>
          </section>
        </div>

        <aside class="side">
          <section class="panel">
            <h2>Status</h2>
            <form id="statusForm" class="form plain">
              <label>Move to<select name="status">${D.STATUSES.map((s) => `<option value="${s.key}" ${s.key === r.status ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></label>
              <button class="btn" type="submit">Update status</button>
            </form>
          </section>
          <section class="panel">
            <h2>Quote</h2>
            <form id="quoteForm" class="form plain">
              <label>Amount (${esc(D.settings().currency)}, excl. VAT)<input name="quote" type="number" min="0" step="5" required value="${r.quote || ""}" placeholder="${Math.round(r.total)}"></label>
              <label>Note to client<textarea name="note" rows="2" placeholder="Optional. What's included, timing, conditions."></textarea></label>
              <button class="btn primary" type="submit">${r.quote ? "Update quote" : "Send quote"}</button>
              <p class="hint">${D.settings().vatRate}% VAT is added on the client's side. Sending a quote moves the request to Quoted. The client can accept or decline it.</p>
            </form>
          </section>
          <section class="panel">
            <h2>Internal notes</h2>
            <form id="notesForm" class="form plain">
              <label class="sr" for="notesText">Internal notes</label>
              <textarea id="notesText" name="notes" rows="4" placeholder="Only admins see this.">${esc(r.notes || "")}</textarea>
              <button class="btn ghost" type="submit">Save notes</button>
            </form>
          </section>
          <section class="panel">
            <h2>History</h2>
            <ol class="timeline">${(r.history || []).slice().reverse().map((h) => `<li><span>${D.fmtDate(h.at, true)}</span>${esc(h.text)}</li>`).join("")}</ol>
          </section>
          <button class="btn danger-ghost wide" type="button" id="deleteReq">Delete request</button>
        </aside>
      </div>`;

    $("#statusForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const s = e.target.elements.status.value;
      if (s === r.status) { toast("That's already the status"); return; }
      D.updateRequest(ref, { status: s }, { by: "admin", text: `Status changed to ${D.statusOf(s).label}` });
      toast(`Status changed to ${D.statusOf(s).label}`); rerender();
    });
    $("#quoteForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target, amount = Number(f.elements.quote.value);
      if (!amount || amount <= 0) { f.elements.quote.classList.add("invalid"); f.elements.quote.focus(); return; }
      const note = f.elements.note.value.trim();
      const patch = { quote: amount, status: "quoted" };
      if (note) patch.messages = [...(r.messages || []), { at: new Date().toISOString(), by: "admin", text: note }];
      D.updateRequest(ref, patch, { by: "admin", text: `Quote sent: ${money(amount)}` });
      toast("Quote sent"); rerender();
    });
    $("#msgForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const text = e.target.elements.text.value.trim();
      if (!text) { e.target.elements.text.classList.add("invalid"); return; }
      D.updateRequest(ref, { messages: [...(r.messages || []), { at: new Date().toISOString(), by: "admin", text }] }, { by: "admin", text: "Message sent to client" });
      toast("Message sent"); rerender();
    });
    $("#notesForm").addEventListener("submit", (e) => {
      e.preventDefault();
      D.updateRequest(ref, { notes: e.target.elements.notes.value });
      toast("Notes saved");
    });
    $("#deleteReq").addEventListener("click", async () => {
      if (await D.confirmDialog({ title: `Delete request ${r.ref}?`, text: "This removes it for the client too. It can't be undone.", ok: "Delete request", danger: true })) {
        D.deleteRequest(ref); toast("Request deleted"); location.hash = "#/admin/requests";
      }
    });
  }

  // ===================== CREATORS =====================
  function filteredCreators() {
    const q = ui.crQ.toLowerCase();
    return D.creators({ all: true }).filter((p) => {
      if (ui.crFilter === "listed" && p.hidden) return false;
      if (ui.crFilter === "hidden" && !p.hidden) return false;
      if (ui.crFilter === "featured" && !p.featured) return false;
      if (ui.crFilter === "custom" && !p.rates.custom) return false;
      if (ui.crFilter === "nolicence" && (p.hidden || (p.mawthooq && p.mawthooq.number))) return false;
      if (q && !(p.username + " " + p.name + " " + (p.country || "")).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => b.saReach - a.saReach || b.followers - a.followers);
  }
  function creatorList() {
    const all = D.creators({ all: true });
    const tabs = [["all", "All", all.length], ["listed", "Listed", all.filter((p) => !p.hidden).length], ["hidden", "Hidden", all.filter((p) => p.hidden).length], ["featured", "Featured", all.filter((p) => p.featured).length], ["custom", "Custom rates", all.filter((p) => p.rates.custom).length], ["nolicence", "Listed, no Mawthooq on file", all.filter((p) => !p.hidden && !(p.mawthooq && p.mawthooq.number)).length]];
    main().innerHTML = `
      ${head("Creators", "Add, edit and hide creators. Hidden creators don't appear in the public catalogue.", `<button class="btn ghost" type="button" id="exportCr">Export CSV</button><a class="btn primary" href="#/admin/creators/new">Add creator</a>`)}
      <div class="a-toolbar">
        <div class="tabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" role="tab" data-cr-tab="${k}" aria-selected="${ui.crFilter === k}">${l} <small>${n}</small></button>`).join("")}</div>
        <input type="search" class="a-search" id="crSearch" placeholder="Search handle, name or country" value="${esc(ui.crQ)}">
      </div>
      <div class="bulkbar" id="bulkbar" hidden>
        <span id="bulkCount"></span>
        <button class="btn ghost" type="button" data-bulk="show">Show in catalogue</button>
        <button class="btn ghost" type="button" data-bulk="hide">Hide</button>
        <button class="btn ghost" type="button" data-bulk="feature">Feature</button>
        <button class="btn ghost" type="button" data-bulk="unfeature">Unfeature</button>
        <button class="btn danger-ghost" type="button" data-bulk="delete">Delete</button>
        <button class="link-btn" type="button" data-bulk="clear">Clear selection</button>
      </div>
      <div id="crTable"></div>`;
    drawCreatorTable();
    $("#crSearch").addEventListener("input", (e) => { ui.crQ = e.target.value.trim(); ui.crShown = 50; drawCreatorTable(); });
    $("#exportCr").addEventListener("click", () => {
      const rows = [["Handle", "Name", "Followers", "Followers in Saudi Arabia (%)", "Mawthooq licence", "Engagement rate", "Avg reel views", "Country", "Categories", "Story rate", "Post rate", "Reel rate", "Custom rates", "Listed", "Featured", "Verified"]];
      filteredCreators().forEach((p) => rows.push([p.username, p.name, p.followers, p.saShare == null ? "" : Math.round(p.saShare * 100), (p.mawthooq && p.mawthooq.number) || "", p.er, p.avgReels, p.country, p.cats.map(catLabel).join("; "), p.rates.story, p.rates.post, p.rates.reel, p.rates.custom ? "yes" : "no", p.hidden ? "no" : "yes", p.featured ? "yes" : "no", p.verified ? "yes" : "no"]));
      D.download(`donn-creators-${new Date().toISOString().slice(0, 10)}.csv`, D.toCSV(rows), "text/csv");
      toast("Creators exported");
    });
  }
  function drawCreatorTable() {
    const list = filteredCreators();
    const shown = list.slice(0, ui.crShown);
    $$("[data-cr-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.crTab === ui.crFilter)));
    const allOn = shown.length && shown.every((p) => ui.crSel.has(p.username));
    $("#crTable").innerHTML = list.length ? `<div class="table-wrap"><table class="a-table">
      <thead><tr><th class="cb"><input type="checkbox" id="selAll" aria-label="Select all shown" ${allOn ? "checked" : ""}></th><th>Creator</th><th class="num">Followers</th><th class="num">In Saudi</th><th class="num">Engagement</th><th class="num">Post rate</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead>
      <tbody>${shown.map((p) => `<tr class="${p.hidden ? "is-hidden" : ""}">
        <td class="cb"><input type="checkbox" data-sel="${esc(p.username)}" aria-label="Select @${esc(p.username)}" ${ui.crSel.has(p.username) ? "checked" : ""}></td>
        <td><a class="who" href="#/admin/creators/${encodeURIComponent(p.username)}">${avatarHTML(p)}<span><b>@${esc(p.username)}</b> ${p.verified ? TICK : ""}<span class="sub" dir="auto">${esc(p.name)}</span></span></a></td>
        <td class="num">${compact(p.followers)}</td>
        <td class="num">${p.saShare == null ? "–" : Math.round(p.saShare * 100) + "%"}</td>
        <td class="num">${pct(p.er)}</td>
        <td class="num">${money(p.rates.post)}${p.rates.custom ? `<div class="sub">Custom</div>` : ""}</td>
        <td><span class="status ${p.hidden ? "s-muted" : "s-good"}">${p.hidden ? "Hidden" : "Listed"}</span>${p.featured ? ` <span class="status s-quoted">Featured</span>` : ""}${p.mawthooq && p.mawthooq.number ? ` <span class="status s-review">Mawthooq</span>` : ""}</td>
        <td class="actions">
          <a class="small-btn" href="#/admin/creators/${encodeURIComponent(p.username)}">Edit</a>
          <button class="small-btn" type="button" data-toggle-hidden="${esc(p.username)}">${p.hidden ? "Show" : "Hide"}</button>
          <a class="small-btn" href="#/creator/${encodeURIComponent(p.username)}">Preview</a>
        </td>
      </tr>`).join("")}</tbody></table></div>
      ${list.length > ui.crShown ? `<div class="more-row"><button class="btn ghost" type="button" id="crMore">Show more (${list.length - ui.crShown} left)</button></div>` : ""}`
      : `<div class="sl-empty"><p>No creators match. Clear the search or pick another tab.</p></div>`;
    updateBulk();
    const more = $("#crMore");
    if (more) more.addEventListener("click", () => { ui.crShown += 50; drawCreatorTable(); });
    const selAll = $("#selAll");
    if (selAll) selAll.addEventListener("change", (e) => { shown.forEach((p) => (e.target.checked ? ui.crSel.add(p.username) : ui.crSel.delete(p.username))); drawCreatorTable(); });
  }
  function updateBulk() {
    const n = ui.crSel.size;
    const bar = $("#bulkbar");
    if (!bar) return;
    bar.hidden = !n;
    $("#bulkCount").textContent = plural(n, "creator") + " selected";
  }
  function patchCreators(usernames, patch) {
    const set = new Set(usernames);
    D.saveCreators(D.rawCreators().map((p) => (set.has(p.username) ? Object.assign({}, p, patch) : p)));
  }

  const CAT_KEYS = D.CATEGORIES.map((c) => c.key);
  function creatorForm(username) {
    const p = username ? D.creator(username) : null;
    if (username && !p) { main().innerHTML = `${head("Creator not found", "It may have been deleted.")}<a class="btn" href="#/admin/creators">Back to creators</a>`; return; }
    const v = p || { username: "", name: "", followers: "", er: null, avgReels: "", avgLikes: "", avgComments: "", country: "Saudi Arabia", city: "", saShare: null, mawthooq: {}, gender: "", language: "Arabic", bio: "", verified: false, featured: false, hidden: false, cats: [], rateOverride: {}, adminNotes: "", avatar: "" };
    const ro = v.rateOverride || {};
    let avatar = v.avatar || "";
    let cats = new Set(v.cats || []);
    const autoPreview = () => {
      const f = $("#crForm");
      const followers = Number(f.elements.followers.value) || 0, er = (Number(f.elements.er.value) || 0) / 100;
      return D.autoRates({ followers, er });
    };
    main().innerHTML = `
      <a href="#/admin/creators" class="back">All creators</a>
      ${head(p ? `Edit @${esc(p.username)}` : "Add creator", p ? ((p.lists || []).includes("Added by Donn") ? "Added by hand." : `Imported from the ${esc((p.lists || []).join(" and "))} ${(p.lists || []).length > 1 ? "lists" : "list"}.`) : "Add a creator by hand. You can update their stats any time.", p ? `<a class="btn ghost" href="#/creator/${encodeURIComponent(p.username)}">Preview profile</a>` : "")}
      <form id="crForm" class="cr-form" novalidate>
        <div class="detail-grid">
          <div>
            <section class="panel">
              <h2>Profile</h2>
              <div class="photo-row">
                <div id="photoPreview">${avatarHTML({ username: v.username || "?", avatar }, "avatar xl")}</div>
                <div class="photo-controls">
                  <label class="btn ghost file-btn">Upload photo<input type="file" accept="image/*" id="photoFile" class="sr"></label>
                  <button class="link-btn" type="button" id="photoRemove" ${avatar ? "" : "hidden"}>Remove photo</button>
                  <small class="hint">Square images work best. They're resized to 320px.</small>
                </div>
              </div>
              <div class="form plain">
                <div class="form-row two">
                  <label>Instagram handle<input name="username" required pattern="[A-Za-z0-9._]+" value="${esc(v.username)}" placeholder="e.g. lifewithmeemz"><small class="hint">Letters, numbers, dots and underscores</small></label>
                  <label>Display name<input name="name" value="${esc(v.name)}" dir="auto"></label>
                </div>
                <div class="form-row three">
                  <label>Country<input name="country" value="${esc(v.country || "")}"></label>
                  <label>City<input name="city" value="${esc(v.city || "")}"></label>
                  <label>Creator gender<select name="gender"><option value="">Not set</option><option value="female" ${v.gender === "female" ? "selected" : ""}>Female</option><option value="male" ${v.gender === "male" ? "selected" : ""}>Male</option></select></label>
                </div>
                <label>Bio<textarea name="bio" rows="3" dir="auto">${esc(v.bio || "")}</textarea></label>
                <fieldset class="plain-fs"><legend>Categories</legend>
                  <div class="chips" id="catPick">${D.CATEGORIES.map((c) => `<button type="button" class="chip" data-pick="${c.key}" aria-pressed="${cats.has(c.key)}">${c.label}</button>`).join("")}</div>
                </fieldset>
              </div>
            </section>

            <section class="panel">
              <h2>Stats</h2>
              <div class="form plain">
                <div class="form-row three">
                  <label>Followers<input name="followers" type="number" min="0" required value="${v.followers ?? ""}"></label>
                  <label>Engagement rate (%)<input name="er" type="number" min="0" max="100" step="0.01" value="${v.er != null ? +(v.er * 100).toFixed(2) : ""}"></label>
                  <label>Avg reel views<input name="avgReels" type="number" min="0" value="${v.avgReels ?? ""}"></label>
                </div>
                <div class="form-row three">
                  <label>Followers in Saudi Arabia (%)<input name="saShare" type="number" min="0" max="100" step="0.1" value="${v.saShare != null ? +(v.saShare * 100).toFixed(1) : ""}"><small class="hint">From the audience report</small></label>
                </div>
                <div class="form-row three">
                  <label>Avg likes<input name="avgLikes" type="number" min="0" value="${v.avgLikes ?? ""}"></label>
                  <label>Avg comments<input name="avgComments" type="number" min="0" value="${v.avgComments ?? ""}"></label>
                  <label>Language<input name="language" value="${esc(v.language || "")}"></label>
                </div>
              </div>
            </section>

            <section class="panel">
              <h2>Rates</h2>
              <p class="muted">Leave a field blank to use the pricing formula from Settings. The formula suggests: <b id="autoRates"></b>.</p>
              <div class="form plain"><div class="form-row three">
                <label>Story (${esc(D.settings().currency)})<input name="rStory" type="number" min="0" step="5" value="${ro.story || ""}"></label>
                <label>Post (${esc(D.settings().currency)})<input name="rPost" type="number" min="0" step="5" value="${ro.post || ""}"></label>
                <label>Reel (${esc(D.settings().currency)})<input name="rReel" type="number" min="0" step="5" value="${ro.reel || ""}"></label>
              </div></div>
            </section>
          </div>

          <aside class="side">
            <section class="panel">
              <h2>Visibility</h2>
              <label class="check-row"><input type="checkbox" name="hidden" ${v.hidden ? "" : "checked"} data-invert> Show in public catalogue</label>
              <label class="check-row"><input type="checkbox" name="featured" ${v.featured ? "checked" : ""}> Featured (shown first and in the hero)</label>
              <label class="check-row"><input type="checkbox" name="verified" ${v.verified ? "checked" : ""}> Verified account</label>
            </section>
            <section class="panel">
              <h2>Mawthooq licence</h2>
              <div class="form plain">
                <label>Licence number<input name="mawNumber" value="${esc((v.mawthooq || {}).number || "")}" placeholder="Leave blank if not on file"></label>
                <label>Valid until<input name="mawExpiry" type="date" value="${esc((v.mawthooq || {}).expiry || "")}"></label>
              </div>
              <p class="hint">Saudi Arabia requires a Mawthooq licence from the General Authority for Media Regulation for paid influencer ads. Record it once you've checked it.</p>
            </section>
            <section class="panel">
              <h2>Internal notes</h2>
              <textarea name="adminNotes" rows="5" class="full" placeholder="Manager contact, exclusivity, past campaigns. Only admins see this.">${esc(v.adminNotes || "")}</textarea>
            </section>
            <p class="form-error" id="crError" role="alert" hidden></p>
            <button class="btn primary wide" type="submit">${p ? "Save changes" : "Add creator"}</button>
            ${p ? `<button class="btn danger-ghost wide" type="button" id="crDelete">Delete creator</button>` : ""}
          </aside>
        </div>
      </form>`;

    const f = $("#crForm");
    const showAuto = () => { const a = autoPreview(); $("#autoRates").textContent = `story ${money(a.story)}, post ${money(a.post)}, reel ${money(a.reel)}`; };
    showAuto();
    f.elements.followers.addEventListener("input", showAuto);
    f.elements.er.addEventListener("input", showAuto);
    $("#catPick").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pick]"); if (!b) return;
      const k = b.dataset.pick;
      cats.has(k) ? cats.delete(k) : cats.add(k);
      b.setAttribute("aria-pressed", String(cats.has(k)));
    });
    const drawPhoto = () => { $("#photoPreview").innerHTML = avatarHTML({ username: f.elements.username.value || "?", avatar }, "avatar xl"); $("#photoRemove").hidden = !avatar; };
    $("#photoFile").addEventListener("change", async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { avatar = await D.resizeImage(file, 320); drawPhoto(); toast("Photo ready. Save to keep it."); }
      catch (err) { toast("That file couldn't be read as an image"); }
    });
    $("#photoRemove").addEventListener("click", () => { avatar = ""; drawPhoto(); });

    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const err = $("#crError");
      const el = f.elements;
      const handle = el.username.value.trim().replace(/^@/, "");
      const problems = [];
      el.username.classList.remove("invalid"); el.followers.classList.remove("invalid");
      if (!/^[A-Za-z0-9._]+$/.test(handle)) { problems.push("a valid Instagram handle"); el.username.classList.add("invalid"); }
      else if (handle !== (p && p.username) && D.creator(handle)) { err.textContent = `@${handle} is already in the roster.`; err.hidden = false; el.username.classList.add("invalid"); el.username.focus(); return; }
      if (el.followers.value === "" || Number(el.followers.value) < 0) { problems.push("a follower count"); el.followers.classList.add("invalid"); }
      if (problems.length) { err.textContent = `Add ${problems.join(" and ")} to save this creator.`; err.hidden = false; return; }
      err.hidden = true;
      const num = (x) => (x.value === "" ? null : Number(x.value));
      // Only store categories as an override when they differ from the auto-detected ones.
      const autoCats = p ? D.CATEGORIES.filter((c) => (p.interests || []).some((i) => c.match.includes(i))).map((c) => c.key) : [];
      const picked = CAT_KEYS.filter((k) => cats.has(k));
      const catsOverride = picked.join() === autoCats.join() ? null : picked;
      const rec = {
        username: handle, name: el.name.value.trim(), url: "https://www.instagram.com/" + handle,
        followers: Number(el.followers.value), er: el.er.value === "" ? null : Number(el.er.value) / 100,
        avgReels: num(el.avgReels), avgLikes: num(el.avgLikes), avgComments: num(el.avgComments),
        country: el.country.value.trim() || null, city: el.city.value.trim() || null, gender: el.gender.value || null, language: el.language.value.trim() || null,
        bio: el.bio.value.trim(), catsOverride,
        rateOverride: { story: num(el.rStory), post: num(el.rPost), reel: num(el.rReel) },
        hidden: !el.hidden.checked, featured: el.featured.checked, verified: el.verified.checked,
        adminNotes: el.adminNotes.value, avatar: avatar || null,
        saShare: el.saShare.value === "" ? (p ? p.saShare : null) : Math.min(100, Number(el.saShare.value)) / 100,
        mawthooq: { number: el.mawNumber.value.trim(), expiry: el.mawExpiry.value || "" },
      };
      D.upsertCreator(rec, p && p.username);
      toast(p ? "Creator saved" : "Creator added");
      location.hash = "#/admin/creators/" + encodeURIComponent(handle);
      if (p && handle === p.username) rerender();
    });
    const del = $("#crDelete");
    if (del) del.addEventListener("click", async () => {
      if (await D.confirmDialog({ title: `Delete @${p.username}?`, text: "They'll be removed from the catalogue and from shortlists. Past requests keep their name. To take them off the site temporarily, hide them instead.", ok: "Delete creator", danger: true })) {
        D.deleteCreator(p.username); toast("Creator deleted"); location.hash = "#/admin/creators";
      }
    });
  }

  // ===================== USERS =====================
  function userList() {
    const all = D.users();
    const tabs = [["all", "All", all.length], ["business", "Businesses", all.filter((u) => u.role === "business").length], ["admin", "Admins", all.filter((u) => u.role === "admin").length], ["suspended", "Suspended", all.filter((u) => u.status !== "active").length]];
    main().innerHTML = `
      ${head("Users", "Business accounts and admins. Suspended accounts can't sign in.", `<button class="btn primary" type="button" id="addUser">Add user</button>`)}
      <div class="a-toolbar">
        <div class="tabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" role="tab" data-us-tab="${k}" aria-selected="${ui.usFilter === k}">${l} <small>${n}</small></button>`).join("")}</div>
        <input type="search" class="a-search" id="usSearch" placeholder="Search name, business or email" value="${esc(ui.usQ)}">
      </div>
      <div id="usTable"></div>`;
    drawUserTable();
    $("#usSearch").addEventListener("input", (e) => { ui.usQ = e.target.value.trim(); drawUserTable(); });
    $("#addUser").addEventListener("click", () => userModal(null));
  }
  function drawUserTable() {
    const me = D.currentUser();
    const q = ui.usQ.toLowerCase();
    const reqs = D.requests();
    const list = D.users().filter((u) => {
      if (ui.usFilter === "business" && u.role !== "business") return false;
      if (ui.usFilter === "admin" && u.role !== "admin") return false;
      if (ui.usFilter === "suspended" && u.status === "active") return false;
      if (q && !(u.name + " " + u.business + " " + u.email).toLowerCase().includes(q)) return false;
      return true;
    });
    $$("[data-us-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.usTab === ui.usFilter)));
    $("#usTable").innerHTML = list.length ? `<div class="table-wrap"><table class="a-table">
      <thead><tr><th>Name</th><th>Business</th><th>Role</th><th>Status</th><th class="num">Requests</th><th>Joined</th><th>Last sign-in</th><th><span class="sr">Actions</span></th></tr></thead>
      <tbody>${list.map((u) => `<tr class="${u.status !== "active" ? "is-hidden" : ""}">
        <td><b>${esc(u.name)}</b>${u.id === me.id ? ` <span class="sub inline">(you)</span>` : ""}<div class="sub">${esc(u.email)}</div></td>
        <td>${esc(u.business || "–")}<div class="sub">${esc(u.phone || "")}</div></td>
        <td><span class="status ${u.role === "admin" ? "s-review" : "s-muted"}">${u.role === "admin" ? "Admin" : "Business"}</span></td>
        <td><span class="status ${u.status === "active" ? "s-good" : "s-bad"}">${u.status === "active" ? "Active" : "Suspended"}</span></td>
        <td class="num">${reqs.filter((r) => r.userId === u.id).length}</td>
        <td>${D.fmtDate(u.created)}</td>
        <td>${u.lastLogin ? D.timeAgo(u.lastLogin) : "Never"}</td>
        <td class="actions">
          <button class="small-btn" type="button" data-edit-user="${esc(u.id)}">Edit</button>
          ${u.id !== me.id ? `<button class="small-btn" type="button" data-suspend="${esc(u.id)}">${u.status === "active" ? "Suspend" : "Reactivate"}</button>` : ""}
        </td>
      </tr>`).join("")}</tbody></table></div>`
      : `<div class="sl-empty"><p>No users match. Clear the search or pick another tab.</p></div>`;
  }

  function userModal(id) {
    const u = id ? D.user(id) : null;
    const me = D.currentUser();
    const self = u && u.id === me.id;
    D.openModal(`
      <form class="form plain" id="userForm" novalidate>
        <h2>${u ? "Edit user" : "Add user"}</h2>
        <div class="form-row two">
          <label>Name<input name="name" required value="${esc(u ? u.name : "")}"></label>
          <label>Business<input name="business" value="${esc(u ? u.business : "")}"></label>
        </div>
        <div class="form-row two">
          <label>Email<input name="email" type="email" required value="${esc(u ? u.email : "")}"></label>
          <label>Phone<input name="phone" value="${esc(u ? u.phone : "")}"></label>
        </div>
        <div class="form-row two">
          <label>Role<select name="role" ${self ? "disabled" : ""}><option value="business" ${u && u.role === "business" ? "selected" : ""}>Business</option><option value="admin" ${u && u.role === "admin" ? "selected" : ""}>Admin</option></select>${self ? `<small class="hint">You can't change your own role.</small>` : ""}</label>
          <label>Status<select name="status" ${self ? "disabled" : ""}><option value="active" ${!u || u.status === "active" ? "selected" : ""}>Active</option><option value="suspended" ${u && u.status !== "active" ? "selected" : ""}>Suspended</option></select></label>
        </div>
        <label>${u ? "New password" : "Password"}<input name="password" type="password" ${u ? "" : "required"} minlength="6" placeholder="${u ? "Leave blank to keep the current one" : "At least 6 characters"}"></label>
        <p class="form-error" hidden></p>
        <div class="dialog-actions">
          ${u && !self ? `<button class="btn danger-ghost" type="button" id="delUser">Delete user</button>` : ""}
          <span class="spacer"></span>
          <button class="btn ghost" type="button" data-close-modal>Cancel</button>
          <button class="btn primary" type="submit">${u ? "Save user" : "Add user"}</button>
        </div>
      </form>`, (dlg) => {
      const f = $("#userForm", dlg), err = $(".form-error", f);
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const el = f.elements;
        const bad = [el.name, el.email].filter((x) => !x.value.trim() || (x.type === "email" && !/^\S+@\S+\.\S+$/.test(x.value)));
        if (!u && el.password.value.length < 6) bad.push(el.password);
        if (u && el.password.value && el.password.value.length < 6) bad.push(el.password);
        $$(".invalid", f).forEach((x) => x.classList.remove("invalid"));
        if (bad.length) { bad.forEach((x) => x.classList.add("invalid")); err.textContent = "Fix the highlighted fields. Passwords need at least 6 characters."; err.hidden = false; return; }
        const data = { name: el.name.value.trim(), business: el.business.value.trim(), email: el.email.value.trim().toLowerCase(), phone: el.phone.value.trim() };
        if (!self) { data.role = el.role.value; data.status = el.status.value; }
        if (el.password.value) data.password = el.password.value;
        const clash = D.users().find((x) => x.email.toLowerCase() === data.email && (!u || x.id !== u.id));
        if (clash) { el.email.classList.add("invalid"); err.textContent = "Another account already uses this email."; err.hidden = false; return; }
        if (u && u.role === "admin" && data.role === "business" && D.users().filter((x) => x.role === "admin" && x.status === "active").length <= 1) { err.textContent = "Keep at least one active admin."; err.hidden = false; return; }
        if (u) D.updateUser(u.id, data); else D.addUser(data);
        D.closeModal();
        toast(u ? "User saved" : "User added");
        userList();
      });
      const del = $("#delUser", dlg);
      if (del) del.addEventListener("click", async () => {
        D.closeModal();
        const n = D.requests().filter((r) => r.userId === u.id).length;
        if (await D.confirmDialog({ title: `Delete ${u.name}?`, text: n ? `Their ${plural(n, "request")} stay in the system. They won't be able to sign in again.` : "They won't be able to sign in again.", ok: "Delete user", danger: true })) {
          D.deleteUser(u.id); toast("User deleted"); userList();
        }
      });
    });
  }

  // ===================== SETTINGS =====================
  function settingsPage() {
    const s = D.settings();
    main().innerHTML = `
      ${head("Settings", "Pricing formula and demo data.")}
      <div class="detail-grid">
        <section class="panel">
          <h2>Pricing formula</h2>
          <p class="muted">Indicative post rate = followers ÷ 1,000 × base rate, adjusted for engagement (×1.2 above 3%, ×0.85 below 1%), then kept between the minimum and maximum. Stories and reels are a multiple of the post rate. Prices are rounded to the nearest 10 SAR (50 above 1,000) and exclude VAT. Creators with custom rates ignore this.</p>
          <form id="setForm" class="form plain" novalidate>
            <div class="form-row three">
              <label>Currency<input name="currency" required maxlength="4" value="${esc(s.currency)}"></label>
              <label>Base rate per 1,000 followers<input name="perK" type="number" step="0.05" min="0" required value="${s.perK}"></label>
              <label>Reply time (working days)<input name="responseDays" type="number" min="1" max="14" required value="${s.responseDays}"></label>
            </div>
            <div class="form-row three">
              <label>VAT rate (%)<input name="vatRate" type="number" min="0" max="100" step="0.5" required value="${s.vatRate}"></label>
            </div>
            <div class="form-row two">
              <label>Story price (× post)<input name="storyFactor" type="number" step="0.05" min="0" required value="${s.storyFactor}"></label>
              <label>Reel price (× post)<input name="reelFactor" type="number" step="0.05" min="0" required value="${s.reelFactor}"></label>
            </div>
            <div class="form-row two">
              <label>Minimum post rate<input name="minRate" type="number" min="0" step="5" required value="${s.minRate}"></label>
              <label>Maximum post rate<input name="maxRate" type="number" min="0" step="5" required value="${s.maxRate}"></label>
            </div>
            <div class="preview" id="ratePreview"></div>
            <p class="form-error" hidden></p>
            <div class="row-actions"><button class="btn primary" type="submit">Save settings</button><button class="btn ghost" type="button" id="setDefaults">Restore defaults</button></div>
          </form>
        </section>
        <aside class="side">
          <section class="panel">
            <h2>Data</h2>
            <p class="muted">Download everything this demo has stored, or put it back to the starting sample.</p>
            <div class="stack-btns">
              <button class="btn ghost" type="button" id="exportAll">Download backup (JSON)</button>
              <button class="btn danger-ghost" type="button" id="resetDemo">Reset demo data</button>
            </div>
          </section>
          <section class="panel">
            <h2>Demo sign-ins</h2>
            <dl class="dl-grid one">
              <div><dt>Admin</dt><dd>admin@donn.demo / admin123</dd></div>
              <div><dt>Business</dt><dd>sara@beantheory.demo / demo123</dd></div>
            </dl>
          </section>
        </aside>
      </div>`;
    const f = $("#setForm");
    const read = () => { const el = f.elements; return { currency: el.currency.value.trim().toUpperCase() || "SAR", perK: +el.perK.value, storyFactor: +el.storyFactor.value, reelFactor: +el.reelFactor.value, minRate: +el.minRate.value, maxRate: +el.maxRate.value, responseDays: +el.responseDays.value, vatRate: +el.vatRate.value }; };
    const preview = () => {
      const t = read();
      const ex = [[10e3, 0.02], [50e3, 0.02], [250e3, 0.02], [1e6, 0.005]];
      $("#ratePreview").innerHTML = `<table class="a-table"><thead><tr><th>Example creator</th><th class="num">Story</th><th class="num">Post</th><th class="num">Reel</th></tr></thead><tbody>${ex.map(([fo, er]) => { const r = D.autoRates({ followers: fo, er }, t); return `<tr><td>${compact(fo)} followers, ${pct(er)} engagement</td><td class="num">${r.story} ${esc(t.currency)}</td><td class="num">${r.post} ${esc(t.currency)}</td><td class="num">${r.reel} ${esc(t.currency)}</td></tr>`; }).join("")}</tbody></table>`;
    };
    preview();
    f.addEventListener("input", preview);
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const t = read(), err = $(".form-error", f);
      if ([t.perK, t.storyFactor, t.reelFactor, t.minRate, t.maxRate, t.responseDays, t.vatRate].some((x) => !isFinite(x) || x < 0)) { err.textContent = "Use positive numbers in every field."; err.hidden = false; return; }
      if (t.minRate > t.maxRate) { err.textContent = "The minimum post rate can't be higher than the maximum."; err.hidden = false; return; }
      err.hidden = true;
      D.saveSettings(t); toast("Settings saved");
    });
    $("#setDefaults").addEventListener("click", () => { D.saveSettings(D.DEFAULT_SETTINGS); toast("Defaults restored"); settingsPage(); });
    $("#exportAll").addEventListener("click", () => {
      const data = { exported: new Date().toISOString(), settings: D.settings(), users: D.users().map(({ password, ...u }) => u), requests: D.requests(), creators: D.rawCreators() };
      D.download(`donn-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
      toast("Backup downloaded");
    });
    $("#resetDemo").addEventListener("click", async () => {
      if (await D.confirmDialog({ title: "Reset all demo data?", text: "Creators, users, requests and settings go back to the starting sample. You'll be signed out.", ok: "Reset demo data", danger: true })) {
        D.reset(); location.hash = "#/login"; location.reload();
      }
    });
  }

  // ===================== delegated events =====================
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#view-admin") && !e.target.closest("#modal")) return;
    const t = e.target;
    const statusLink = t.closest("[data-status-link]");
    if (statusLink) { ui.reqStatus = statusLink.dataset.statusLink; ui.reqQ = ""; return; }
    const reqTab = t.closest("[data-req-tab]");
    if (reqTab) { ui.reqStatus = reqTab.dataset.reqTab; drawRequestTable(); return; }
    const row = t.closest("tr[data-href]");
    if (row && !t.closest("a")) { location.hash = row.dataset.href; return; }
    const crTab = t.closest("[data-cr-tab]");
    if (crTab) { ui.crFilter = crTab.dataset.crTab; ui.crShown = 50; drawCreatorTable(); return; }
    const usTab = t.closest("[data-us-tab]");
    if (usTab) { ui.usFilter = usTab.dataset.usTab; drawUserTable(); return; }
    const th = t.closest("[data-toggle-hidden]");
    if (th) {
      const u = th.dataset.toggleHidden, p = D.creator(u);
      patchCreators([u], { hidden: !p.hidden });
      toast(p.hidden ? `@${u} is back in the catalogue` : `@${u} is hidden`);
      creatorList(); return;
    }
    const bulk = t.closest("[data-bulk]");
    if (bulk) {
      const names = [...ui.crSel], act = bulk.dataset.bulk;
      if (act === "clear") { ui.crSel.clear(); drawCreatorTable(); return; }
      if (act === "delete") {
        if (!(await D.confirmDialog({ title: `Delete ${plural(names.length, "creator")}?`, text: "They'll be removed from the catalogue and from shortlists. This can't be undone.", ok: "Delete", danger: true }))) return;
        names.forEach((u) => D.deleteCreator(u));
        toast(`${plural(names.length, "creator")} deleted`);
      } else {
        const patch = { show: { hidden: false }, hide: { hidden: true }, feature: { featured: true }, unfeature: { featured: false } }[act];
        patchCreators(names, patch);
        toast(`${plural(names.length, "creator")} updated`);
      }
      ui.crSel.clear(); creatorList(); return;
    }
    const eu = t.closest("[data-edit-user]");
    if (eu) { userModal(eu.dataset.editUser); return; }
    const su = t.closest("[data-suspend]");
    if (su) {
      const u = D.user(su.dataset.suspend);
      const suspending = u.status === "active";
      if (suspending && u.role === "admin" && D.users().filter((x) => x.role === "admin" && x.status === "active").length <= 1) { toast("Keep at least one active admin"); return; }
      if (!suspending || await D.confirmDialog({ title: `Suspend ${u.name}?`, text: "They'll be signed out and can't sign in until you reactivate them. Their requests stay.", ok: "Suspend", danger: true })) {
        D.updateUser(u.id, { status: suspending ? "suspended" : "active" });
        toast(suspending ? `${u.name} suspended` : `${u.name} reactivated`);
        drawUserTable();
      }
    }
  });
  document.addEventListener("change", (e) => {
    const sel = e.target.closest("[data-sel]");
    if (!sel) return;
    sel.checked ? ui.crSel.add(sel.dataset.sel) : ui.crSel.delete(sel.dataset.sel);
    updateBulk();
    const all = $("#selAll");
    if (all) { const boxes = $$("[data-sel]"); all.checked = boxes.length && boxes.every((b) => b.checked); }
  });

  return { render };
})();
