/* Suno web app: the deaf user's side of every call. */
(function () {
  const { api, withKey, esc, alertUser, fmtTime, fmtHm, fmtDate, icon } = window.MA;
  const view = document.getElementById("view");
  const state = { config: null, profile: null, callSource: null, currentCallId: null, timers: [] };
  const OVER = ["ended", "failed", "busy", "no-answer", "canceled"];
  const STATUS_TEXT = {
    created: "Starting…", dialing: "Calling…", ringing: "Ringing…", answered: "Connected",
    connected: "On call", ended: "Call ended", busy: "Line busy", "no-answer": "No answer",
    failed: "Call failed", canceled: "Cancelled",
  };

  // --- Boot & routing ---------------------------------------------------------------

  async function boot() {
    document.getElementById("mark").innerHTML = icon("wave", 18);
    document.getElementById("settings-link").innerHTML = icon("settings", 20);
    try {
      state.config = await api("/api/config");
      if (state.config.simulate) document.getElementById("sim-banner").classList.remove("hidden");
      state.profile = await api("/api/profile");
    } catch (err) {
      view.innerHTML = `<div class="error-banner">Couldn't load the app: ${esc(err.message)}. Check your connection and reload.</div>`;
      return;
    }
    connectGlobalEvents();
    window.addEventListener("hashchange", route);
    route();
  }

  function route() {
    cleanupView();
    const parts = (location.hash || "#/").replace(/^#\/?/, "").split("/");
    const page = parts[0] || "home";
    document.body.classList.toggle("on-call", page === "call");
    window.scrollTo(0, 0);
    if (page === "callback") return renderCallback();
    if (page === "book") return renderBook();
    if (page === "call" && parts[1]) return renderCall(parts[1]);
    if (page === "history") return renderHistory();
    if (page === "settings") return renderSettings();
    return renderHome();
  }

  function cleanupView() {
    closeSheet();
    if (state.callSource) state.callSource.close();
    state.callSource = null;
    state.timers.forEach((t) => clearInterval(t));
    state.timers = [];
    state.currentCallId = null;
  }

  function backLink(label = "Home") {
    return `<a class="back" href="#/">${icon("back", 18)} ${esc(label)}</a>`;
  }

  // --- Incoming calls, shown on any page ------------------------------------------

  function connectGlobalEvents() {
    const source = new EventSource(withKey("/api/events"));
    source.onmessage = (e) => {
      const ev = JSON.parse(e.data);
      if (ev.type === "call_started") showTakeover(ev);
      if (ev.type === "call_status" && !location.hash.replace(/^#\/?/, "")) loadRecent();
    };
  }

  function showTakeover(ev) {
    if (state.currentCallId === ev.call_id) return;
    alertUser("urgent");
    const box = document.getElementById("takeover");
    document.getElementById("takeover-avatar").innerHTML = icon("phone-in", 36);
    document.getElementById("takeover-title").textContent = ev.simulated ? "Incoming call (rehearsal)" : "Incoming call";
    const from = ev.from && ev.from !== "unknown" ? `${ev.from}. ` : "";
    document.getElementById("takeover-detail").textContent = `${from}Your assistant is answering in Urdu. Follow along as text.`;
    box.classList.remove("hidden");
    const open = document.getElementById("takeover-open");
    open.onclick = () => { box.classList.add("hidden"); location.hash = `#/call/${ev.call_id}`; };
    open.focus();
  }

  // --- Home -------------------------------------------------------------------------

  function renderHome() {
    const p = state.profile, c = state.config;
    const line = c.twilio_ready
      ? `<span class="dot on"></span>Your line is on: ${esc(c.phone_number)}`
      : `<span class="dot"></span>Phone line not connected yet`;
    view.innerHTML = `
      <section class="hello">
        <p class="greet">Assalam-o-alaikum</p>
        <h1>${esc(p.name)}</h1>
        <span class="line-status">${line}</span>
      </section>
      <div class="tiles">
        <a class="tile" href="#/callback">
          <span class="tile-icon jade">${icon("phone-out", 22)}</span>
          <strong>Call back</strong>
          <span class="sub">Missed a call? Your assistant calls them and tells you what they want.</span>
        </a>
        <a class="tile" href="#/book">
          <span class="tile-icon sky">${icon("calendar", 22)}</span>
          <strong>Book</strong>
          <span class="sub">Say when suits you. It calls, agrees a time and checks it.</span>
        </a>
      </div>
      <div class="section-head"><h2>Recent calls</h2><a href="#/history">See all</a></div>
      <ul class="call-list" id="recent"><li class="empty">Loading…</li></ul>
      <p class="try">No phone line yet? <button class="link-btn" id="rehearse" type="button">Rehearse a call</button>
        or open the <a href="line.html" target="_blank" rel="noopener">browser test line</a>.</p>`;
    document.getElementById("rehearse").onclick = openRehearsalSheet;
    loadRecent(5);
  }

  function localIsoDate(offsetDays) {
    const d = new Date(Date.now() + offsetDays * 864e5);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function openRehearsalSheet() {
    const scenes = [
      ["rider", "Rider at the gate", "Someone calls you. You reply by tapping."],
      ["book", "Book with a budget", "It turns down 4:30, asks for a cheaper fee and asks you to type your age."],
      ["refuse", "Someone who won't talk to an AI", "It explains once, ends politely and shows other ways to reach them."],
    ];
    const sheet = openSheet(`
      <p class="kicker">Rehearse a call</p>
      <p class="q">Pick a scene</p>
      <p class="fine lead">Scripted calls with no voice. Nothing is dialled, and each one is marked Rehearsal.</p>
      <div class="options scenes">${scenes.map(([id, title, sub]) => `<button class="btn" type="button" data-scene="${id}"><strong>${esc(title)}</strong><span>${esc(sub)}</span></button>`).join("")}</div>
      <div class="options"><button class="btn plain" type="button" id="scene-close">Cancel</button></div>`, true);
    sheet.querySelector("#scene-close").onclick = closeSheet;
    sheet.querySelectorAll("[data-scene]").forEach((btn) => {
      btn.onclick = async () => {
        sheet.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        try {
          if (btn.dataset.scene === "rider") {
            await api("/api/simulate/incoming", { method: "POST" });  // the incoming-call screen takes over
            closeSheet();
            return;
          }
          const body = btn.dataset.scene === "book"
            ? { mode: "booking", to: "0300 0000000", business_name: "City Dental Clinic", service: "Dentist", date: localIsoDate(1), earliest: "17:00", latest: null, max_price: 3000, auto_accept: true }
            : { mode: "callback", to: "0300 0000000", who: null, rehearsal: "refuse" };
          const result = await api("/api/calls", { method: "POST", body: JSON.stringify(Object.assign(body, { simulate: true, transport: "phone" })) });
          location.hash = `#/call/${result.id}`;
        } catch (err) {
          closeSheet();
          alert(err.message);
        }
      };
    });
  }

  function prettyNumber(number) {
    const m = String(number || "").match(/^\+92(\d{3})(\d{7})$/);  // +923001234567 -> +92 300 1234567
    return m ? `+92 ${m[1]} ${m[2]}` : number;
  }

  function callTitle(call) {
    const r = call.request || {};
    if (call.mode === "incoming") return r.from && r.from !== "unknown" ? prettyNumber(r.from) : "Unknown caller";
    if (call.mode === "callback") return r.who ? capital(r.who) : prettyNumber(r.to) || "Missed call";
    return r.business_name || prettyNumber(r.to) || "Booking";
  }

  function capital(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  function callMeta(call) {
    const v = call.verification || {}, o = call.outcome || {};
    const label = { incoming: "Incoming", callback: "Call back", booking: "Booking" }[call.mode] || "";
    let result = STATUS_TEXT[call.status] || call.status;
    if (call.mode === "booking" && v.verified === true) result = `Booked ${fmtDate(v.booking_date)}, ${fmtHm(v.booking_time)}`;
    else if (call.mode === "booking" && v.verified === false) result = "Not confirmed";
    else if (o.summary_en && call.status === "ended") result = o.summary_en;
    return `${label}${call.simulated ? " (rehearsal)" : ""}: ${result}`;
  }

  async function loadRecent(limit = 30) {
    const list = document.getElementById("recent");
    if (!list) return;
    try {
      const calls = (await api("/api/calls")).slice(0, limit);
      list.innerHTML = calls.length
        ? calls.map((call) => `
          <li><a href="#/call/${esc(call.id)}">
            <span class="kind ${esc(call.mode)}">${icon(call.mode === "booking" ? "calendar" : call.mode === "incoming" ? "phone-in" : "phone-out", 18)}</span>
            <span class="min-w"><span class="title">${esc(callTitle(call))}</span><span class="meta">${esc(callMeta(call))}</span></span>
            <span class="when">${esc(fmtTime(call.created_at))}</span>
          </a></li>`).join("")
        : `<li class="empty">No calls yet.</li>`;
    } catch (err) {
      list.innerHTML = `<li class="empty">Couldn't load calls: ${esc(err.message)}</li>`;
    }
  }

  // --- Shared form pieces ------------------------------------------------------------

  function lineChooser() {
    const c = state.config;
    const preferred = c.simulate ? "sim" : c.twilio_ready ? "phone" : "web";
    const options = [["phone", "Phone", !c.twilio_ready || c.simulate], ["web", "Test line", c.simulate], ["sim", "Rehearsal", false]];
    return `
      <div class="field">
        <span class="label" id="line-label">Call using</span>
        <div class="segmented" role="group" aria-labelledby="line-label" id="line-choice">
          ${options.map(([value, label, disabled]) => `<button type="button" data-line="${value}" aria-pressed="${value === preferred}" ${disabled ? "disabled" : ""}>${label}</button>`).join("")}
        </div>
        <span class="hint" id="line-hint"></span>
      </div>`;
  }

  function wireLineChooser() {
    const hints = {
      phone: "A real phone call through your Twilio number.",
      web: "Rings the browser test line (open /line.html on another phone).",
      sim: "A scripted rehearsal. Nothing is dialled.",
    };
    const group = document.getElementById("line-choice");
    const update = () => { document.getElementById("line-hint").textContent = hints[group.querySelector('[aria-pressed="true"]').dataset.line]; };
    group.querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => { group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn))); update(); };
    });
    update();
  }

  function chosenLine() {
    return document.querySelector('#line-choice [aria-pressed="true"]').dataset.line;
  }

  function chipGroup(id, values, selected) {
    return `<div class="chips" id="${id}" role="group">${values.map((v) => `<button type="button" class="chip" aria-pressed="${v === selected}">${esc(v)}</button>`).join("")}</div>`;
  }

  function wireChips(id) {
    const group = document.getElementById(id);
    group.querySelectorAll(".chip").forEach((chip) => {
      chip.onclick = () => {
        const wasOn = chip.getAttribute("aria-pressed") === "true";
        group.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
        chip.setAttribute("aria-pressed", String(!wasOn));
      };
    });
  }

  function pressedChip(id) {
    const chip = document.querySelector(`#${id} .chip[aria-pressed="true"]`);
    return chip ? chip.textContent : null;
  }

  const PRIVACY_ROWS = [
    ["name", "My name", "your name"],
    ["hearing", "That I am deaf or hard of hearing", "that you're deaf"],
    ["reason", "Why I can't make the call myself", "why you're not calling"],
    ["authorized", "That my assistant is allowed to act for me", "that it can act for you"],
    ["personal", "My personal or medical details", "your personal details"],
  ];

  function joinWords(items) {
    return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  }

  function privacySummary(privacy) {
    const shared = PRIVACY_ROWS.filter(([key]) => privacy[key]).map(([, , short]) => short);
    return shared.length ? `Shares ${joinWords(shared)}.` : "Shares nothing about you.";
  }

  function privacyCard(id, privacy, open) {
    return `
      <details class="privacy" id="${id}" ${open ? "open" : ""}>
        <summary>
          <span class="p-icon">${icon("shield", 20)}</span>
          <span class="p-text"><strong>Your information, your choice</strong><span class="p-sum"></span></span>
          <span class="chev">${icon("chevron", 18)}</span>
        </summary>
        <div class="checks" role="group" aria-label="What your assistant may say during calls">
          ${PRIVACY_ROWS.map(([key, label]) => `
            <label class="check"><input type="checkbox" data-key="${key}" ${privacy[key] ? "checked" : ""}>
              <span class="box">${icon("check", 14)}</span><span class="t">${esc(label)}</span></label>`).join("")}
          <p class="hint">Your assistant won't say anything you leave off. If they ask for it, your assistant asks you first.</p>
        </div>
      </details>`;
  }

  function wirePrivacyCard(id, onChange) {
    const card = document.getElementById(id);
    const update = () => {
      card.querySelector(".p-sum").textContent = privacySummary(readPrivacy(id));
      if (onChange) onChange(readPrivacy(id));
    };
    card.querySelectorAll("input").forEach((input) => { input.onchange = update; });
    update();
  }

  function readPrivacy(id) {
    const privacy = {};
    document.querySelectorAll(`#${id} input[data-key]`).forEach((input) => { privacy[input.dataset.key] = input.checked; });
    return privacy;
  }

  function readBudget() {
    const raw = document.getElementById("bk-budget").value.toLowerCase().replace(/rs\.?|rupees|rupay|,/g, "").trim();
    if (!raw) return { value: null };
    const m = raw.match(/^(\d+(?:\.\d+)?)\s*(k|hazar|hazaar)?$/);
    const value = m ? Math.round(parseFloat(m[1]) * (m[2] ? 1000 : 1)) : NaN;
    return value > 0 ? { value } : { error: "Write the most you'd pay as a number, like 3000." };
  }

  function formError(message) {
    document.getElementById("form-error").innerHTML = message ? `<div class="error-banner">${esc(message)}</div>` : "";
  }

  async function startCall(body, button) {
    button.disabled = true;
    formError("");
    const line = chosenLine();
    try {
      const result = await api("/api/calls", {
        method: "POST",
        body: JSON.stringify(Object.assign(body, { transport: line === "web" ? "web" : "phone", simulate: line === "sim" })),
      });
      location.hash = `#/call/${result.id}`;
    } catch (err) {
      button.disabled = false;
      formError(err.message);
    }
  }

  // --- Call back --------------------------------------------------------------------

  function renderCallback() {
    const p = state.profile;
    view.innerHTML = `
      <div class="page-head">${backLink()}
        <h1>Call back</h1>
        <p>Your assistant calls, explains it's calling for you, and shows you what they want. You reply by tapping.</p>
      </div>
      <form class="form-card" id="callback-form" novalidate>
        <div class="field"><label for="cb-number">Their number</label>
          <input id="cb-number" type="tel" inputmode="tel" autocomplete="off" placeholder="0300 1234567"></div>
        <div class="field"><span class="label">Who was it?</span>
          ${chipGroup("cb-who", ["Delivery rider", "Courier", "Clinic", "Bank", "Not sure"], null)}</div>
        <div class="field"><label for="cb-instructions">What should your assistant say?</label>
          <textarea id="cb-instructions">${esc(p.standing_instructions || "")}</textarea>
          <span class="hint">It follows this without asking. For anything else, it asks you.</span></div>
        ${lineChooser()}
        ${privacyCard("cb-privacy", p.privacy || {}, false)}
        <div id="form-error"></div>
        <button class="btn primary block" type="submit" id="cb-start">${icon("phone-out", 20)} Call them back</button>
      </form>`;
    wireChips("cb-who");
    wireLineChooser();
    wirePrivacyCard("cb-privacy");
    document.getElementById("callback-form").onsubmit = (e) => {
      e.preventDefault();
      const number = document.getElementById("cb-number").value.trim();
      if (!number) return formError("Add the number that called you.");
      const who = pressedChip("cb-who");
      startCall({
        mode: "callback",
        to: number,
        who: who && who !== "Not sure" ? who.toLowerCase() : null,
        instructions: document.getElementById("cb-instructions").value.trim() || null,
        privacy: readPrivacy("cb-privacy"),
      }, document.getElementById("cb-start"));
    };
  }

  // --- Booking ----------------------------------------------------------------------

  function renderBook() {
    const p = state.profile;
    view.innerHTML = `
      <div class="page-head">${backLink()}
        <h1>Book an appointment</h1>
        <p>Write when suits you in your own words. Your assistant turns down times that don't fit.</p>
      </div>
      <form class="form-card" id="book-form" novalidate>
        <div class="row">
          <div class="field"><label for="bk-name">Place</label><input id="bk-name" type="text" placeholder="City Clinic"></div>
          <div class="field"><label for="bk-number">Number</label><input id="bk-number" type="tel" inputmode="tel" placeholder="042 35761234"></div>
        </div>
        <div class="field"><span class="label">For</span>
          ${chipGroup("bk-service", ["Doctor", "Haircut", "Lab test", "Dentist"], null)}
          <input id="bk-service-other" type="text" placeholder="Or type something else" aria-label="Something else"></div>
        <div class="field"><label for="bk-when">When suits you?</label>
          <div class="inline"><input id="bk-when" type="text" placeholder="Kal shaam 5 ke baad"><button class="btn dark" type="button" id="bk-read">Check</button></div>
          <span class="hint">Roman Urdu, Urdu or English.</span></div>
        <div id="bk-understood"></div>
        <div class="field"><label for="bk-budget">Most you'd pay</label>
          <div class="money"><span aria-hidden="true">Rs</span><input id="bk-budget" type="text" inputmode="numeric" placeholder="No limit" autocomplete="off"></div>
          <span class="hint">Optional. If the fee is higher, your assistant asks for a cheaper option before asking you.</span></div>
        <div class="field">
          <label class="switch"><span class="text"><strong>Book automatically</strong><span class="hint">If they offer a time that fits, book it without asking me.</span></span>
            <input type="checkbox" id="bk-auto" ${p.auto_accept ? "checked" : ""}></label>
        </div>
        ${lineChooser()}
        ${privacyCard("bk-privacy", p.privacy || {}, false)}
        <div id="form-error"></div>
        <button class="btn primary block" type="submit" id="bk-start">${icon("calendar", 20)} Call and book</button>
      </form>`;
    wireChips("bk-service");
    wireLineChooser();
    wirePrivacyCard("bk-privacy");
    document.getElementById("bk-read").onclick = readWhen;
    document.getElementById("bk-when").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); readWhen(); } });
    document.getElementById("book-form").onsubmit = async (e) => {
      e.preventDefault();
      const number = document.getElementById("bk-number").value.trim();
      if (!number) return formError("Add the place's phone number.");
      if (!document.getElementById("bk-date")) {
        if (!document.getElementById("bk-when").value.trim()) return formError("Write when suits you, for example \"Kal shaam 5 ke baad\".");
        await readWhen();
        if (!document.getElementById("bk-date")) return;
      }
      const budget = readBudget();
      if (budget.error) return formError(budget.error);
      startCall({
        mode: "booking",
        to: number,
        business_name: document.getElementById("bk-name").value.trim() || null,
        service: document.getElementById("bk-service-other").value.trim() || pressedChip("bk-service"),
        date: document.getElementById("bk-date").value,
        earliest: document.getElementById("bk-earliest").value || null,
        latest: document.getElementById("bk-latest").value || null,
        auto_accept: document.getElementById("bk-auto").checked,
        max_price: budget.value,
        privacy: readPrivacy("bk-privacy"),
      }, document.getElementById("bk-start"));
    };
  }

  async function readWhen() {
    const text = document.getElementById("bk-when").value.trim();
    const box = document.getElementById("bk-understood");
    if (!text) { formError("Write when suits you first, for example \"Kal shaam 5 ke baad\"."); return; }
    formError("");
    box.innerHTML = `<p class="hint">Checking…</p>`;
    try {
      const r = await api("/api/intake", { method: "POST", body: JSON.stringify({ text }) });
      const span = r.earliest && r.latest ? `${fmtHm(r.earliest)} to ${fmtHm(r.latest)}` : r.earliest ? `after ${fmtHm(r.earliest)}` : r.latest ? `before ${fmtHm(r.latest)}` : "any time";
      box.innerHTML = `
        <div class="understood" aria-live="polite">
          <div class="when">${esc(fmtDate(r.date))}, ${esc(span)}</div>
          <div class="why">${esc(sentence(r.explanation))} Change it below if that's wrong.</div>
          <div class="row3">
            <div class="field"><label for="bk-date">Day</label><input id="bk-date" type="date" value="${esc(r.date)}"></div>
            <div class="field"><label for="bk-earliest">From</label><input id="bk-earliest" type="time" value="${esc(r.earliest || "")}"></div>
            <div class="field"><label for="bk-latest">Until</label><input id="bk-latest" type="time" value="${esc(r.latest || "")}"></div>
          </div>
        </div>`;
      if (r.service && !pressedChip("bk-service") && !document.getElementById("bk-service-other").value) {
        document.getElementById("bk-service-other").value = r.service;
      }
      const budgetInput = document.getElementById("bk-budget");
      if (r.max_price && !budgetInput.value) budgetInput.value = String(r.max_price);
    } catch (err) {
      box.innerHTML = "";
      formError(`Couldn't read that: ${err.message}`);
    }
  }

  function sentence(text) {
    const t = String(text || "").trim();
    return t && !/[.!?]$/.test(t) ? t + "." : t;
  }

  // --- Live call --------------------------------------------------------------------

  function initials(text) {
    const words = String(text || "").replace(/[^A-Za-z\s]/g, " ").trim().split(/\s+/).filter(Boolean);
    return words.length ? words.slice(0, 2).map((w) => w[0].toUpperCase()).join("") : "";
  }

  async function renderCall(id) {
    state.currentCallId = id;
    document.getElementById("takeover").classList.add("hidden");
    view.innerHTML = `
      <div class="call-layout">
        <div class="call-screen" id="call-screen">
          <div class="call-top">
            <a class="icon-btn" href="#/" aria-label="Back to home">${icon("back", 22)}</a>
            <span class="call-timer" id="call-timer"></span>
            <button class="end-btn" id="hangup" type="button">${icon("phone-off", 16)} <span>End</span></button>
          </div>
          <div class="call-who">
            <div class="avatar-wrap"><span class="ring"></span><span class="ring r2"></span><div class="avatar" id="avatar"></div></div>
            <h1 id="call-title">…</h1>
            <p class="call-state" id="call-state" aria-live="polite"></p>
            <div class="tags" id="call-tags"></div>
          </div>
          <div id="call-error"></div>
          <div id="result"></div>
          <div id="reach"></div>
          <div id="want" aria-live="assertive"></div>
          <ul class="earlier" id="earlier"></ul>
          <div class="thread" id="transcript" aria-live="polite"></div>
          <button class="how-link" id="how-btn" type="button">${icon("info", 14)} How your assistant decided</button>
          <div class="end-actions hidden" id="end-actions">
            <a class="btn light" href="#/">Done</a>
            <button class="delete-btn" type="button" id="delete-btn">${icon("trash", 16)} <span>Delete this call</span></button>
            <p class="fine">Deleting removes the transcript and details. Call audio is never saved.</p>
          </div>
          <div class="composer" id="composer">
            <div class="quick" id="quick-replies"></div>
            <form class="reply" id="reply-form">
              <input id="reply-input" type="text" placeholder="Type a reply" aria-label="Reply" autocomplete="off">
              <button class="send" type="submit" aria-label="Send">${icon("send", 18)}</button>
            </form>
          </div>
        </div>
        <aside class="side-steps" aria-label="How your assistant decided"><h2>How your assistant decided</h2><ol class="steps" id="side-steps"></ol></aside>
      </div>`;

    let call;
    try {
      call = await api(`/api/calls/${id}`);
    } catch (err) {
      document.getElementById("call-title").textContent = "Call not found";
      document.getElementById("call-state").textContent = err.message;
      return;
    }
    const live = { id, call, seen: new Set(), bubbles: new Map(), outcome: null, verification: null, connectedAt: null, speakerTimer: null, question: null, steps: [], typedAnswers: new Set() };
    const title = callTitle(call);
    document.getElementById("call-title").textContent = title;
    document.getElementById("avatar").innerHTML = initials(title) ? esc(initials(title)) : icon(call.mode === "incoming" ? "phone-in" : "phone", 34);
    const r = call.request || {};
    const tags = [];
    if (call.simulated) tags.push('<span class="tag sim">Rehearsal</span>');
    if (call.transport === "web") tags.push('<span class="tag">Test line</span>');
    if (call.mode === "booking") tags.push(`<span class="tag">${esc(r.service || "Appointment")}, ${esc(fmtDate(r.date))}</span>`);
    if (call.mode === "booking" && r.max_price) tags.push(`<span class="tag">Up to Rs ${esc(Number(r.max_price).toLocaleString("en-PK"))}</span>`);
    document.getElementById("call-tags").innerHTML = tags.join("");

    const replies = (state.profile.quick_replies || []).slice(0, 6);
    document.getElementById("quick-replies").innerHTML = replies.map((t) => `<button type="button">${esc(t)}</button>`).join("");
    document.querySelectorAll("#quick-replies button").forEach((b) => { b.onclick = () => sendReply(live, b.textContent); });
    document.getElementById("reply-form").onsubmit = (e) => {
      e.preventDefault();
      const input = document.getElementById("reply-input");
      if (input.value.trim()) sendReply(live, input.value.trim());
      input.value = "";
    };
    document.getElementById("how-btn").onclick = () => openStepsSheet(live);
    wireHangup(live);
    wireDelete(live);

    state.timers.push(setInterval(() => {
      if (!live.connectedAt || OVER.includes(live.status)) return;
      const s = Math.floor((Date.now() - live.connectedAt) / 1000);
      document.getElementById("call-timer").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }, 1000));

    setStatus(live, call.status);
    const source = new EventSource(withKey(`/api/calls/${id}/events`));
    source.onmessage = (e) => onCallEvent(live, JSON.parse(e.data));
    source.onerror = () => { if (OVER.includes(live.status)) source.close(); };
    state.callSource = source;
  }

  function onCallEvent(live, ev) {
    if (ev.id) {
      if (live.seen.has(ev.id)) return;
      live.seen.add(ev.id);
    }
    switch (ev.type) {
      case "status": setStatus(live, ev.status, ev.detail); break;
      case "transcript": upsertBubble(live, ev); break;
      case "relay": showWant(ev); break;
      case "question": if (ev.answer_type === "text") live.typedAnswers.add(ev.question_id); showQuestion(live, ev); break;
      case "question_resolved": resolveQuestion(live, ev); break;
      case "proposal": addNote(proposalText(ev), ev.verdict === "decline" || ev.verdict === "explore" ? "bad" : ev.verdict === "accept" ? "good" : ""); break;
      case "agent": addStep(live, ev.agent, ev.text); break;
      case "outcome": live.outcome = ev; renderResult(live); break;
      case "verification": live.verification = ev; renderResult(live); break;
      case "error": document.getElementById("call-error").innerHTML = `<div class="call-error">${esc(ev.message)}</div>`; break;
      default: break;
    }
  }

  function rupees(n) {
    return `Rs ${Number(n).toLocaleString("en-PK")}`;
  }

  function proposalText(ev) {
    const offer = `Offered ${fmtHm(ev.time)}${ev.date ? ", " + fmtDate(ev.date) : ""}${ev.price ? `, ${rupees(ev.price)}` : ""}`;
    if (ev.verdict === "decline") return `${offer}. Turned down: you asked for ${ev.window}.`;
    if (ev.verdict === "accept") return `${offer}. Fits what you asked for, accepted.`;
    if (ev.verdict === "ask_price") return `${offer}. Asking the fee first.`;
    if (ev.verdict === "explore") return `${offer}. Over your ${rupees(ev.budget)} limit, so asking for something cheaper.`;
    if (ev.verdict === "ask_user") return `${offer}. Asking you.`;
    return "Asking them for the exact time.";
  }

  function setStatus(live, status) {
    live.status = status;
    const text = STATUS_TEXT[status] || status;
    const stateEl = document.getElementById("call-state");
    if (!stateEl) return;
    if (!document.getElementById("call-screen").dataset.speaker) stateEl.textContent = text;
    if ((status === "connected" || status === "answered") && !live.connectedAt) {
      live.connectedAt = Date.now();
      alertUser("normal");
    }
    const over = OVER.includes(status);
    document.getElementById("composer").classList.toggle("hidden", over);
    document.getElementById("hangup").classList.toggle("hidden", over);
    document.getElementById("end-actions").classList.toggle("hidden", !over);
    if (over) {
      document.getElementById("call-screen").removeAttribute("data-speaker");
      stateEl.textContent = text;
      closeSheet();
    }
  }

  function upsertBubble(live, ev) {
    let bubble = live.bubbles.get(ev.turn_id);
    if (!bubble) {
      bubble = document.createElement("div");
      bubble.className = `bubble ${ev.role}`;
      bubble.dir = "auto";
      bubble.innerHTML = `<span class="who"></span><span class="text"></span>`;
      bubble.querySelector(".who").textContent = { caller: "Them", agent: "Your assistant", user: "You" }[ev.role] || ev.role;
      document.getElementById("transcript").appendChild(bubble);
      live.bubbles.set(ev.turn_id, bubble);
    }
    bubble.querySelector(".text").textContent = ev.text;
    bubble.classList.toggle("partial", !ev.final);
    if (ev.role !== "user") {
      if (ev.final) quietSpeaker(live, ev.role);
      else showSpeaker(live, ev.role);
    }
    if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 320) bubble.scrollIntoView({ block: "nearest" });
  }

  function showSpeaker(live, role) {
    const screen = document.getElementById("call-screen");
    screen.dataset.speaker = role;
    document.getElementById("call-state").innerHTML = role === "caller" ? '<b class="caller-c">They are speaking…</b>' : '<b class="agent-c">Your assistant is speaking…</b>';
    clearTimeout(live.speakerTimer);
    live.speakerTimer = setTimeout(() => quietSpeaker(live, role), 1500);
  }

  function quietSpeaker(live, role) {
    const screen = document.getElementById("call-screen");
    if (screen && screen.dataset.speaker === role) {
      screen.removeAttribute("data-speaker");
      document.getElementById("call-state").textContent = STATUS_TEXT[live.status] || "";
    }
  }

  function showWant(ev) {
    alertUser(ev.urgent ? "urgent" : "normal");
    const box = document.getElementById("want");
    const previous = box.querySelector(".en");
    if (previous) {
      const li = document.createElement("li");
      li.textContent = previous.textContent;
      document.getElementById("earlier").prepend(li);
    }
    box.innerHTML = `<div class="want"><div class="label">${ev.urgent ? `<span class="urgent">${icon("alert", 14)}</span> Needs you now` : "What they want"}</div>
      <div class="en"></div>${ev.message_ur ? '<div class="ur" lang="ur"></div>' : ""}</div>`;
    box.querySelector(".en").textContent = ev.message_en || "";
    if (ev.message_ur) box.querySelector(".ur").textContent = ev.message_ur;
  }

  // --- Bottom sheets -------------------------------------------------------------------

  function openSheet(html, dismissible) {
    const root = document.getElementById("sheet-root");
    root.innerHTML = `<div class="backdrop" id="backdrop"></div><section class="sheet" role="dialog" aria-modal="true"><div class="grabber"></div>${html}</section>`;
    if (dismissible) document.getElementById("backdrop").onclick = closeSheet;
    return root.querySelector(".sheet");
  }

  function closeSheet() {
    const root = document.getElementById("sheet-root");
    if (root) root.innerHTML = "";
  }

  function showQuestion(live, ev) {
    live.question = ev.question_id;
    alertUser("urgent");
    if (ev.answer_type === "text") return showTextQuestion(live, ev);
    const sheet = openSheet(`
      <p class="kicker">Your assistant needs you</p>
      <p class="q" id="q-text"></p>
      ${ev.question_ur ? '<p class="ur" lang="ur" id="q-ur"></p>' : ""}
      <div class="options">${ev.options.map((o, i) => `<button class="btn" type="button" data-i="${i}">${esc(o)}</button>`).join("")}</div>
      <div class="timer"><div id="q-bar"></div></div>
      <p class="fine">No answer in ${esc(ev.timeout)} seconds? Your assistant asks them to wait or to send a message.</p>`, false);
    sheet.setAttribute("role", "alertdialog");
    sheet.querySelector("#q-text").textContent = ev.question;
    if (ev.question_ur) sheet.querySelector("#q-ur").textContent = ev.question_ur;
    startTimer(sheet, ev.timeout);
    sheet.querySelectorAll(".options .btn").forEach((btn) => {
      btn.onclick = async () => {
        sheet.querySelectorAll(".options .btn").forEach((b) => { b.disabled = true; });
        try {
          await api(`/api/calls/${live.id}/answer`, { method: "POST", body: JSON.stringify({ question_id: ev.question_id, answer: ev.options[Number(btn.dataset.i)] }) });
        } catch (err) {
          closeSheet();
          addNote(`Your answer arrived too late: ${err.message}`, "bad");
        }
      };
    });
    sheet.querySelector(".options .btn").focus();
  }

  function startTimer(sheet, seconds) {
    const bar = sheet.querySelector("#q-bar");
    bar.style.transition = `transform ${seconds}s linear`;
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = "scaleX(0)"; }));
  }

  function showTextQuestion(live, ev) {
    const asker = live.call.mode === "booking" ? "The receptionist asked" : "They asked";
    const sheet = openSheet(`
      <p class="kicker">Your assistant needs you</p>
      ${ev.their_words ? `<div class="asked"><span class="asked-label">${asker}</span><p class="asked-q" dir="auto" id="q-heard"></p></div>` : ""}
      <p class="q" id="q-text"></p>
      ${ev.question_ur ? '<p class="ur" lang="ur" id="q-ur"></p>' : ""}
      <form id="q-form" class="answer-form" novalidate>
        <input id="q-input" type="text" autocomplete="off" maxlength="200" aria-labelledby="q-text">
        <div class="options">
          <button class="btn" type="submit" id="q-send" disabled>${icon("send", 18)} Send to your assistant</button>
          <button class="btn plain" type="button" id="q-decline">Don't share</button>
        </div>
      </form>
      <div class="timer"><div id="q-bar"></div></div>
      <p class="fine">They're waiting on the line. No answer in ${esc(ev.timeout)} seconds? Your assistant tells them it will ask you later.</p>`, false);
    sheet.setAttribute("role", "alertdialog");
    sheet.querySelector("#q-text").textContent = ev.question;
    if (ev.their_words) sheet.querySelector("#q-heard").textContent = `"${ev.their_words.replace(/^"|"$/g, "")}"`;
    if (ev.question_ur) sheet.querySelector("#q-ur").textContent = ev.question_ur;
    const input = sheet.querySelector("#q-input");
    const send = sheet.querySelector("#q-send");
    input.placeholder = ev.placeholder || "Type your answer";
    input.oninput = () => { send.disabled = !input.value.trim(); };
    const submit = async (payload) => {
      sheet.querySelectorAll("button, input").forEach((el) => { el.disabled = true; });
      try {
        await api(`/api/calls/${live.id}/answer`, { method: "POST", body: JSON.stringify(Object.assign({ question_id: ev.question_id }, payload)) });
      } catch (err) {
        closeSheet();
        addNote(`Your answer arrived too late: ${err.message}`, "bad");
      }
    };
    sheet.querySelector("#q-form").onsubmit = (e) => { e.preventDefault(); if (input.value.trim()) submit({ answer: input.value.trim() }); };
    sheet.querySelector("#q-decline").onclick = () => submit({ declined: true });
    startTimer(sheet, ev.timeout);
    input.focus();
  }

  function resolveQuestion(live, ev) {
    if (live.question === ev.question_id) { closeSheet(); live.question = null; }
    if (ev.declined) addNote("You chose not to share that.", "");
    else if (ev.answered_by !== "user") addNote("No reply in time, so your assistant carried on.", "");
    else if (!live.typedAnswers.has(ev.question_id)) addNote(`You chose: ${ev.answer}`, "good");
  }

  function addStep(live, agent, text) {
    live.steps.push({ agent, text });
    const item = () => {
      const li = document.createElement("li");
      const lower = text.toLowerCase();
      if (lower.includes(": decline") || lower.includes("not confirmed")) li.className = "decline";
      else if (lower.includes(": accept") || lower.includes("confirmed in")) li.className = "accept";
      li.innerHTML = `<span><span class="agent-name"></span> <span class="t"></span></span>`;
      li.querySelector(".agent-name").textContent = agent;
      li.querySelector(".t").textContent = text;
      return li;
    };
    document.getElementById("side-steps").appendChild(item());
    const sheetList = document.getElementById("sheet-steps");
    if (sheetList) sheetList.appendChild(item());
  }

  function openStepsSheet(live) {
    openSheet(`<p class="kicker">How your assistant decided</p><ol class="steps" id="sheet-steps"></ol>
      <div class="options"><button class="btn" type="button" id="close-steps">Close</button></div>`, true);
    const list = document.getElementById("sheet-steps");
    list.innerHTML = document.getElementById("side-steps").innerHTML || '<li>Nothing yet.</li>';
    document.getElementById("close-steps").onclick = closeSheet;
  }

  function addNote(text, tone) {
    const note = document.createElement("div");
    note.className = `note ${tone || ""}`;
    note.textContent = text;
    document.getElementById("transcript").appendChild(note);
  }

  const GOOD = ["booked", "handled", "message_taken"];
  const WARN = ["hostile", "scam_suspected"];
  const REACH = ["refused", "not_booked", "ended_early", "busy", "no-answer", "failed", "canceled", "message_taken", "other"];

  function renderResult(live) {
    const o = live.outcome;
    if (!o) return;
    const v = live.verification;
    let headline = o.summary_en || "The call ended.";
    let sub = "";
    let warn = WARN.includes(o.outcome);
    let tone = warn ? "warn" : GOOD.includes(o.outcome) ? "" : "neutral";
    let actions = "";
    if (live.call.mode === "booking" && v) {
      if (v.verified === true) {
        headline = `Booked: ${fmtDate(v.booking_date)}, ${fmtHm(v.booking_time)}`;
        sub = "Checked against what they said on the call.";
        actions = `<div class="actions"><a class="btn" href="${esc(withKey(`/api/calls/${live.id}/calendar.ics`))}">${icon("calendar", 18)} Add to calendar</a></div>`;
      } else if (v.verified === false) {
        warn = true;
        tone = "warn";
        headline = "Not confirmed";
        sub = "Check with them before you go.";
      }
    }
    const ur = (v && v.summary_ur) || o.summary_ur;
    const next = v && v.action_items && v.action_items.length ? v.action_items : o.follow_up ? [o.follow_up] : [];
    const issues = v && v.issues && v.issues.length ? v.issues : [];
    const box = document.getElementById("result");
    box.innerHTML = `
      <div class="result ${tone}" role="status">
        <div class="head"><span class="badge">${icon(warn ? "alert" : tone === "neutral" ? "info" : "check", 18)}</span>
          <div><div class="headline"></div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}${!v ? '<div class="sub">Checking the call…</div>' : ""}</div></div>
        ${ur ? '<div class="ur" lang="ur"></div>' : ""}
        ${next.length ? `<ul>${next.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
        ${issues.length ? `<ul class="issues">${issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}
        ${actions}
      </div>`;
    box.querySelector(".headline").textContent = headline;
    if (ur) box.querySelector(".ur").textContent = ur;
    document.getElementById("want").innerHTML = "";
    document.getElementById("earlier").innerHTML = "";
    const reach = REACH.includes(o.outcome) || (v && v.verified === false);
    if (reach && !document.querySelector("#reach .reach")) renderReach(live);
    if (v) alertUser(warn ? "urgent" : "normal");
  }

  function windowText(r) {
    if (r.earliest && r.latest) return `between ${fmtHm(r.earliest)} and ${fmtHm(r.latest)}`;
    if (r.earliest) return `after ${fmtHm(r.earliest)}`;
    if (r.latest) return `before ${fmtHm(r.latest)}`;
    return "at any time";
  }

  function draftMessage(call) {
    const r = call.request || {};
    const privacy = r.privacy || state.profile.privacy || {};
    const me = privacy.name === false ? "" : ` This is ${state.profile.name}.`;
    if (call.mode === "booking") {
      const what = r.service ? `a ${r.service.toLowerCase()} appointment` : "an appointment";
      return `Assalam-o-alaikum.${me} I'd like to book ${what} on ${fmtDate(r.date)}, ${windowText(r)}. Please message me a time that's free. Thank you.`;
    }
    return `Assalam-o-alaikum.${me} I missed your call. Please message me what you need. Thank you.`;
  }

  function renderReach(live) {
    const r = live.call.request || {};
    const number = live.call.mode === "incoming" ? r.from : r.to;
    if (!number || !/^\+?[\d\s-]{8,}$/.test(number)) return;
    const digits = number.replace(/\D/g, "");
    const box = document.getElementById("reach");
    box.innerHTML = `
      <div class="reach">
        <div class="label">Reach them another way</div>
        <textarea id="draft" rows="3" aria-label="Message to send"></textarea>
        <div class="actions">
          <a class="btn primary" id="wa-link" target="_blank" rel="noopener">${icon("chat", 18)} WhatsApp</a>
          <a class="btn" id="sms-link">${icon("sms", 18)} Text</a>
          <button class="btn" type="button" id="copy-draft">${icon("copy", 18)} Copy</button>
        </div>
      </div>`;
    const draft = document.getElementById("draft");
    draft.value = draftMessage(live.call);
    const update = () => {
      const text = encodeURIComponent(draft.value.trim());
      document.getElementById("wa-link").href = `https://wa.me/${digits}?text=${text}`;
      document.getElementById("sms-link").href = `sms:+${digits}?&body=${text}`;
    };
    draft.oninput = update;
    update();
    document.getElementById("copy-draft").onclick = async (e) => {
      const btn = e.currentTarget;
      try { await navigator.clipboard.writeText(draft.value); btn.lastChild.textContent = " Copied"; }
      catch (_) { draft.select(); btn.lastChild.textContent = " Press copy"; }
      setTimeout(() => { btn.lastChild.textContent = " Copy"; }, 2000);
    };
  }

  async function sendReply(live, text) {
    try {
      await api(`/api/calls/${live.id}/reply`, { method: "POST", body: JSON.stringify({ text }) });
    } catch (err) {
      addNote(`Couldn't send: ${err.message}`, "bad");
    }
  }

  function wireHangup(live) {
    const btn = document.getElementById("hangup");
    const label = btn.querySelector("span");
    let armed = false;
    btn.onclick = async () => {
      if (!armed) {
        armed = true;
        label.textContent = "Tap again";
        setTimeout(() => { armed = false; label.textContent = "End"; }, 3000);
        return;
      }
      btn.disabled = true;
      try { await api(`/api/calls/${live.id}/hangup`, { method: "POST" }); } catch (err) { addNote(err.message, "bad"); }
    };
  }

  function wireDelete(live) {
    const btn = document.getElementById("delete-btn");
    const label = btn.querySelector("span");
    let armed = false;
    btn.onclick = async () => {
      if (!armed) {
        armed = true;
        label.textContent = "Tap again to delete";
        setTimeout(() => { armed = false; label.textContent = "Delete this call"; }, 3000);
        return;
      }
      btn.disabled = true;
      try {
        await api(`/api/calls/${live.id}`, { method: "DELETE" });
        location.hash = "#/";
      } catch (err) {
        btn.disabled = false;
        addNote(err.message, "bad");
      }
    };
  }

  // --- History & settings ---------------------------------------------------------------

  function renderHistory() {
    view.innerHTML = `<div class="page-head">${backLink()}<h1>Calls</h1></div><ul class="call-list" id="recent"><li class="empty">Loading…</li></ul>`;
    loadRecent(30);
  }

  function renderSettings() {
    const p = state.profile;
    view.innerHTML = `
      <div class="page-head">${backLink()}<h1>Settings</h1></div>
      <form class="form-card" id="settings-form">
        <div class="field"><label for="st-name">Your name</label><input id="st-name" type="text" value="${esc(p.name)}" maxlength="40">
          <span class="hint">Your assistant introduces itself as your assistant.</span></div>
        <div class="field"><span class="label">When it talks about you, it says</span>
          ${chipGroup("st-gender", ["woh aa rahi hain", "woh aa rahe hain"], p.gender === "male" ? "woh aa rahe hain" : "woh aa rahi hain")}</div>
        <div class="field"><span class="label">What your assistant may say about you</span>
          ${privacyCard("st-privacy", p.privacy || {}, true)}
          <span class="hint">These are your defaults. You can change them before each call.</span></div>
        <div class="field ${p.privacy && p.privacy.personal ? "" : "hidden"}" id="st-about-field"><label for="st-about">Personal details it may share</label>
          <textarea id="st-about" maxlength="400" placeholder="Age 34. First visit to this clinic.">${esc(p.about_me || "")}</textarea>
          <span class="hint">Only shared when someone asks. Leave out anything you'd rather type each time.</span></div>
        <div class="field"><label for="st-standing">What it can do without asking</label>
          <textarea id="st-standing">${esc(p.standing_instructions || "")}</textarea></div>
        <div class="field"><label for="st-replies">Quick replies, one per line</label>
          <textarea id="st-replies" rows="6">${esc((p.quick_replies || []).join("\n"))}</textarea>
          <span class="hint">Shown as buttons during a call. Your assistant says them in Urdu.</span></div>
        <div class="field"><label class="switch"><span class="text"><strong>Book automatically</strong><span class="hint">When an offered time fits.</span></span>
          <input type="checkbox" id="st-auto" ${p.auto_accept ? "checked" : ""}></label></div>
        <div id="form-error"></div>
        <button class="btn primary block" type="submit">Save</button>
      </form>
      <section class="data-note">
        <h2>${icon("lock", 16)} Your data</h2>
        <p>Calls, transcripts and these settings are saved in your own Google Cloud project, behind your passcode. Call audio is never saved. Delete any call from its page.</p>
      </section>`;
    wireChips("st-gender");
    wirePrivacyCard("st-privacy", (privacy) => {
      document.getElementById("st-about-field").classList.toggle("hidden", !privacy.personal);
    });
    document.getElementById("settings-form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.submitter || document.querySelector("#settings-form .btn.primary");
      try {
        state.profile = await api("/api/profile", {
          method: "PUT",
          body: JSON.stringify({
            name: document.getElementById("st-name").value.trim() || p.name,
            gender: pressedChip("st-gender") === "woh aa rahe hain" ? "male" : "female",
            standing_instructions: document.getElementById("st-standing").value.trim(),
            quick_replies: document.getElementById("st-replies").value.split("\n").map((s) => s.trim()).filter(Boolean),
            auto_accept: document.getElementById("st-auto").checked,
            privacy: readPrivacy("st-privacy"),
            about_me: document.getElementById("st-about").value.trim(),
          }),
        });
        btn.textContent = "Saved";
        setTimeout(() => { btn.textContent = "Save"; }, 2000);
      } catch (err) {
        formError(err.message);
      }
    };
  }

  boot();
})();
