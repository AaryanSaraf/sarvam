const $ = (s, el = document) => el.querySelector(s);
const main = $("#main"), dock = $("#dock"), sheet = $("#sheet"), toastEl = $("#toast");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (p) => "₹" + (p / 100).toLocaleString("en-IN", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 });
const num = (n) => +Number(n).toFixed(2);
const PENS = ["#1d4ed8", "#0b7a43", "#7a2bb0", "#a3470b", "#0b6f84", "#b3206b", "#4d5b0a", "#3f3f91"];
const LANGS = { "hi-IN": "Hinglish", "en-IN": "English", "ta-IN": "தமிழ்", "te-IN": "తెలుగు", "kn-IN": "ಕನ್ನಡ", "ml-IN": "മലയാളം", "mr-IN": "मराठी", "bn-IN": "বাংলা", "gu-IN": "ગુજરાતી", "pa-IN": "ਪੰਜਾਬੀ", "od-IN": "ଓଡ଼ିଆ" };
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

const tableId = location.pathname.match(/^\/t\/([\w-]+)$/)?.[1];
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let table, live = false, me = store.get("me:" + tableId), lang = store.get("lang") || "hi-IN";
let stamped = new Set(), recorder = null, busy = "";

async function api(path, options = {}) {
  if (options.json) options = { ...options, body: JSON.stringify(options.json), headers: { "Content-Type": "application/json" } };
  let r;
  try { r = await fetch("/api" + path, options); } catch { throw new Error("No connection. Check your internet and try again."); }
  if (r.status === 204) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(typeof data.detail === "string" ? data.detail : "Something's missing or wrong there. Check it and try again."), { status: r.status });
  return data;
}
const form = (data) => { const f = new FormData(); for (const [k, v] of Object.entries(data)) f.append(k, v); return f; };

let toastTimer;
function toast(message, good) {
  toastEl.textContent = message;
  toastEl.className = "show" + (good ? " good" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.className = ""), 4500);
}
/** Run something, showing any error instead of failing silently. */
const attempt = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { toast(e.message); } };

function update(next) {
  if (!next || (table && next.version < table.version)) return;
  table = next;
  if (me && !table.members.includes(me)) me = null;
  render();
}

// ---------- home

function home() {
  main.innerHTML = `<section class="home">
    <h1 lang="hi">किसने खाया?</h1>
    <p class="lead">Snap the bill. Everyone says what they ate. The split comes out exact, discount included.</p>
    <form>
      <label>Your name<input class="field" name="host" maxlength="24" required autocomplete="given-name"></label>
      <button class="btn" name="go" value="photo" ${live ? "" : "disabled"}>Add a photo of the bill</button>
      <button class="btn plain" name="go" value="sample">Try it with a sample bill</button>
      <input type="file" accept="image/jpeg,image/png,application/pdf" hidden>
    </form>
    ${live ? "" : '<p class="note nokey" style="margin-top:1rem">Photos and voice need a Sarvam key. Add SARVAM_API_KEY to .env and reload. The sample bill works without it, by tapping.</p>'}
  </section>`;
  const f = $("form"), file = $("[type=file]");
  f.host.value = store.get("name") || "";
  const open = attempt(async (bill) => {
    const host = f.host.value.trim();
    f.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      const t = await api("/tables", { method: "POST", body: form(bill ? { host, bill } : { host }) });
      store.set("name", host);
      store.set("me:" + t.id, t.payer);
      location.href = "/t/" + t.id;
    } finally { f.querySelectorAll("button").forEach((b) => (b.disabled = b.value === "photo" && !live)); }
  });
  f.onsubmit = (e) => { e.preventDefault(); e.submitter?.value === "photo" ? file.click() : open(); };
  file.onchange = attempt(async () => { if (file.files[0]) await open(await shrink(file.files[0])); file.value = ""; });
}

/** Phone photos are huge. 2200px keeps small print readable and uploads fast. */
async function shrink(file) {
  if (file.type === "application/pdf") return file;
  let image;
  try { image = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("That photo can't be opened. Use a JPG or PNG."); }
  const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width * scale, height: image.height * scale });
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob((b) => done(new File([b], "bill.jpg", { type: "image/jpeg" })), "image/jpeg", 0.88));
}

// ---------- the table

const pen = (name) => `style="color:${PENS[Math.max(table.members.indexOf(name), 0) % PENS.length]}"`;
const written = (names) => names.map((n) => `<span class="pen" ${pen(n)}>${esc(n)}</span>`).join(" + ");

function lineHTML(item) {
  const s = table.split.items.find((i) => i.id === item.id);
  const claims = table.claims.filter((c) => c.item === item.id).map((c) => {
    const units = c.units.split("/").map(Number).reduce((a, b) => a / b);
    return `<span>${written(c.people)}${item.qty > 1 || units !== 1 ? ` <span class="pen"><small>× ${num(units)}</small></span>` : ""}${c.shared && c.people.length === 1 ? ' <span class="pen"><small>+ who?</small></span>' : ""}</span>`;
  }).join("");
  const key = item.id + (s.over ? "over" : "left");
  const fresh = stamped.has(key) ? "" : " new";
  const stamp = s.over ? `<span class="stamp${fresh}">Too many claims</span>`
    : s.left ? `<span class="stamp${fresh}"><span lang="hi">लावारिस</span>${item.qty > 1 ? " × " + num(s.left) : ""}</span>` : "";
  return `<li><button class="line" data-item="${esc(item.id)}"><span>${item.qty > 1 ? `<span class="qty">${item.qty} × </span>` : ""}${esc(item.name)}</span><span class="amt">${money(item.amount)}</span><span class="who">${claims}${stamp}</span></button></li>`;
}

function render() {
  if (table.status === "reading") {
    dock.hidden = true;
    main.innerHTML = `<div class="top"><a href="/" lang="hi">किसने खाया?</a></div><section class="reading"><div class="receipt"><p>Reading your bill…</p><div class="scan"></div></div></section>`;
    return;
  }
  const { split, printed_total: printed, paid, payer } = table;
  const off = printed > paid && printed ? Math.round((1 - paid / printed) * 100) : 0;
  main.innerHTML = `
    <div class="top"><a href="/" lang="hi">किसने खाया?</a><button class="btn" data-do="share">Invite friends</button></div>
    <section class="receipt">
      <h2>${esc(table.place || "The bill")}</h2>
      <p class="sub">${table.items.length ? "Tap a line to fix who had it" : "Nothing on it yet"}</p>
      ${table.error || table.warning ? `<p class="warn">${esc(table.error || table.warning)}</p>` : ""}
      <ul class="lines">${table.items.map(lineHTML).join("")}</ul>
      <dl class="sums">
        ${table.charges.map((c) => `<dt class="off">${esc(c.name)}</dt><dd class="off">${money(c.amount)}</dd>`).join("")}
        ${printed && printed !== paid ? `<dt>Printed total</dt><dd class="struck">${money(printed)}</dd>` : ""}
        <dt class="big">Actually paid</dt><dd class="big">${money(paid)}</dd>
        ${off ? `<dt class="off">Everyone gets</dt><dd class="off">${off}% off</dd>` : ""}
      </dl>
      ${table.items.length ? "" : '<a class="btn wide edit" href="/">Try another photo</a>'}
      <button class="btn plain wide edit" data-do="edit">${table.items.length ? "Edit bill or amount paid" : "Type the bill in"}</button>
    </section>
    <section class="owes">
      <h2>Who owes what</h2>
      <ul>
        ${table.members.map((m) => `<li><span class="name">${esc(m)}</span><span class="tag">${m === payer ? "paid the bill" : m === me ? "you" : ""}</span><span class="sum">${money(split.people[m])}</span></li>`).join("")}
        ${split.unclaimed ? `<li class="loose"><span class="name" lang="hi">लावारिस</span><span class="tag">unclaimed</span><span class="sum">${money(split.unclaimed)}</span></li>` : ""}
      </ul>
      ${payHTML()}
    </section>`;
  stamped = new Set(table.split.items.filter((i) => i.left || i.over).map((i) => i.id + (i.over ? "over" : "left")));
  renderDock();
}

function payHTML() {
  const { split, payer, upi } = table;
  if (!split.settled) return table.items.length ? '<p class="note">Amounts are final once every item is claimed.</p>' : "";
  if (!me) return "";
  if (me === payer) return upi ? '<p class="note">All claimed. Friends can now pay you from their own link.</p>' : '<button class="btn wide" data-do="edit" style="margin-top:1rem">Add your UPI ID so friends can pay</button>';
  const amount = split.people[me];
  if (!amount) return "";
  if (!upi) return `<p class="note">All claimed. Pay ${esc(payer)} ${money(amount)}.</p>`;
  const link = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(payer)}&am=${(amount / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent((table.place || "Dinner").slice(0, 40))}`;
  return `<div class="pay"><a class="btn wide" href="${esc(link)}">Pay ${esc(payer)} ${money(amount)}</a><button class="btn plain wide" data-do="copy-upi">Copy UPI ID: ${esc(upi)}</button></div>`;
}

let heard = "";
function renderDock() {
  dock.hidden = !table.items.length;
  const typed = $("#say")?.value || "", focused = document.activeElement?.id === "say";
  dock.innerHTML = `<div class="dock-in">
    ${heard ? `<div class="heard" aria-live="polite">${heard}</div>` : ""}
    <div class="row">
      <form><input class="field" id="say" maxlength="500" enterkeyhint="send" aria-label="Type what you had" placeholder="${recorder ? "Listening… tap to stop" : busy || "Biryani meri, naan do mere…"}" ${recorder || busy ? "disabled" : ""}></form>
      <button class="mic ${recorder ? "on" : ""}" data-do="mic" aria-label="${recorder ? "Stop recording" : "Say what you had"}" ${busy ? "disabled" : ""}>${recorder ? STOP : MIC}</button>
    </div>
    <div class="under">
      <button class="link" data-do="who">${me ? "Speaking as " + esc(me) : "Pick your name"}</button>
      <span class="row"><button class="link" data-do="callout" ${busy ? "disabled" : ""}>Call it out</button><select id="lang" aria-label="Call-out language">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === lang ? "selected" : ""}>${v}</option>`).join("")}</select></span>
    </div></div>`;
  const input = $("#say");
  input.value = typed;
  if (focused) input.focus();
  $("form", dock).onsubmit = (e) => { e.preventDefault(); if (input.value.trim()) say({ text: input.value.trim() }); };
  $("#lang").onchange = (e) => { lang = e.target.value; store.set("lang", lang); };
}

// ---------- speaking

const say = attempt(async (claim) => {
  if (!me) return pickName(() => say(claim));
  busy = "Matching to the bill…";
  if ($("#say")) $("#say").value = "";
  renderDock();
  try {
    const r = await api(`/tables/${tableId}/say`, { method: "POST", body: form({ person: me, ...claim }) });
    const out = [`<q>${esc(r.heard)}</q>`];
    if (r.changes.length) out.push(r.changes.map(esc).join(". ") + ".");
    if (r.missing.length) out.push(`Not on the bill: ${r.missing.map(esc).join(", ")}.`);
    if (r.question) out.push(`<span class="ask">${esc(r.question)}</span>`);
    if (out.length === 1) out.push('<span class="ask">Nothing matched the bill. Try naming the dish.</span>');
    heard = out.join("<br>");
    update(r.table);
  } finally { busy = ""; renderDock(); }
});

/** Record, then convert to 16 kHz mono WAV so every browser sends the same format. */
const mic = attempt(async () => {
  if (recorder) return recorder.stop();
  if (!me) return pickName(mic);
  if (!live) throw new Error("Voice needs a Sarvam key. Add SARVAM_API_KEY to .env and reload.");
  if (!navigator.mediaDevices) throw new Error("The mic only works over https. Type what you had instead.");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { throw new Error("The mic is blocked. Allow it in your browser, or type what you had."); }
  const chunks = [], rec = new MediaRecorder(stream);
  rec.ondataavailable = (e) => chunks.push(e.data);
  const limit = setTimeout(() => rec.state === "recording" && rec.stop(), 28000);
  rec.onstop = attempt(async () => {
    clearTimeout(limit);
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    renderDock();
    await say({ audio: await toWav(new Blob(chunks, { type: rec.mimeType })) });
  });
  rec.start();
  recorder = rec;
  heard = "";
  renderDock();
});

async function toWav(blob) {
  const context = new AudioContext();
  let audio;
  try { audio = await context.decodeAudioData(await blob.arrayBuffer()); } catch { throw new Error("Didn't catch that. Hold on a little longer."); } finally { context.close(); }
  const rate = 16000, offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * rate)), rate);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new File([view], "claim.wav", { type: "audio/wav" });
}

const callout = attempt(async () => {
  const player = new Audio();
  player.play().catch(() => {}); // unlocks sound on iPhone while we're still inside the tap
  busy = "Finding the culprits…";
  renderDock();
  try {
    const r = await api(`/tables/${tableId}/callout`, { method: "POST", body: form({ language: lang }) });
    heard = `<span class="ask" lang="${lang.slice(0, 2)}">${esc(r.text)}</span>`;
    player.src = "data:audio/mpeg;base64," + r.audio;
    await player.play().catch(() => toast("Your browser blocked the sound. Tap Call it out again."));
  } finally { busy = ""; renderDock(); }
});

// ---------- sheets

function openSheet(html) {
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
}
sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("[data-close]")) sheet.close(); });

function pickName(then) {
  openSheet(`<h2 id="sheet-title">Who are you?</h2><div class="stack">
    <div class="chips">${table.members.map((m) => `<button class="chip" ${pen(m)} data-name="${esc(m)}">${esc(m)}</button>`).join("")}</div>
    <form class="stack"><label>Not listed? Add your name<input class="field" name="name" maxlength="24" autocomplete="given-name" required></label><button class="btn">Join the table</button></form></div>`);
  const done = (name) => { me = name; store.set("me:" + tableId, name); sheet.close(); render(); if (typeof then === "function") then(); };
  sheet.querySelectorAll("[data-name]").forEach((b) => (b.onclick = () => done(b.dataset.name)));
  $("form", sheet).onsubmit = attempt(async (e) => {
    e.preventDefault();
    const r = await api(`/tables/${tableId}/members`, { method: "POST", json: { name: e.target.name.value } });
    table = r.table;
    done(r.name);
  });
}

function itemSheet(id) {
  const item = table.items.find((i) => i.id === id), s = table.split.items.find((i) => i.id === id);
  if (!item) return;
  if (!me) return pickName(() => itemSheet(id));
  const claims = table.claims.filter((c) => c.item === id);
  const sharing = new Set(claims.find((c) => c.shared)?.people || [me]);
  const act = attempt(async (json) => { update(await api(`/tables/${tableId}/claims`, { method: "POST", json: { item: id, ...json } })); sheet.close(); });
  const counts = Array.from({ length: Math.min(item.qty, 8) }, (_, i) => i + 1);
  openSheet(`<h2 id="sheet-title">${esc(item.name)}, ${money(item.amount)}</h2><div class="stack">
    ${claims.length ? `<ul class="had">${claims.map((c, i) => `<li><span>${written(c.people)}${item.qty > 1 ? ` × ${num(c.units.split("/").map(Number).reduce((a, b) => a / b))}` : ""}</span><button class="x" data-drop="${i}" aria-label="Remove ${esc(c.people.join(" and "))}">✕</button></li>`).join("")}</ul>` : ""}
    ${s.over ? '<button class="btn wide" data-split>They shared it. Split equally</button>' : ""}
    <div><p style="font-weight:600;margin-bottom:.35rem">I had</p><div class="chips">${counts.map((n) => `<button class="chip" data-mine="${n}">${item.qty > 1 ? n : "all of it"}</button>`).join("")}</div></div>
    <div><p style="font-weight:600;margin-bottom:.35rem">Or it was shared by</p><div class="chips">${table.members.map((m) => `<button class="chip" data-with="${esc(m)}" aria-pressed="${sharing.has(m)}">${esc(m)}</button>`).join("")}</div></div>
    <button class="btn wide" data-shared>Save as shared</button><button class="btn plain wide" data-close>Close</button></div>`);
  sheet.querySelectorAll("[data-drop]").forEach((b) => (b.onclick = () => act({ action: "release", people: claims[b.dataset.drop].people })));
  sheet.querySelectorAll("[data-mine]").forEach((b) => (b.onclick = () => act({ action: "claim", people: [me], units: +b.dataset.mine })));
  sheet.querySelectorAll("[data-with]").forEach((b) => (b.onclick = () => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); sharing[on ? "add" : "delete"](b.dataset.with); }));
  if (s.over) $("[data-split]", sheet).onclick = () => act({ action: "share_all" });
  $("[data-shared]", sheet).onclick = attempt(async () => {
    if (sharing.size < 2) throw new Error("Pick at least two people who shared it.");
    const old = claims.find((c) => c.shared);
    const left = old?.people.filter((p) => !sharing.has(p)) || [];
    if (left.length) await api(`/tables/${tableId}/claims`, { method: "POST", json: { item: id, action: "release", people: left } });
    await act({ action: "claim", people: [...sharing], shared: true });
  });
}

function editSheet() {
  const row = (i = { id: "", name: "", qty: 1, amount: 0 }) => `<div class="edit-line" data-id="${esc(i.id)}"><input class="field" aria-label="Item" maxlength="80" value="${esc(i.name)}"><input class="field" aria-label="Quantity" inputmode="numeric" value="${i.qty}"><input class="field" aria-label="Line total in rupees" inputmode="decimal" value="${i.amount ? i.amount / 100 : ""}"><button type="button" class="x" aria-label="Remove item">✕</button></div>`;
  openSheet(`<h2 id="sheet-title">Edit the bill</h2><form class="stack">
    <label>Amount actually paid, after any app discount<input class="field" name="paid" inputmode="decimal" value="${table.paid / 100}"></label>
    <label>Who paid<select class="field" name="payer">${table.members.map((m) => `<option ${m === table.payer ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
    <label>Their UPI ID (optional, anyone with the link can see it)<input class="field" name="upi" placeholder="name@bank" autocapitalize="none" value="${esc(table.upi)}"></label>
    <div><p style="font-weight:600">Item, quantity, line total</p><div class="stack" id="rows" style="gap:.4rem">${table.items.map(row).join("")}</div><button type="button" class="link" data-add>Add an item</button></div>
    <button class="btn">Save bill</button><button type="button" class="btn plain" data-close>Cancel</button></form>`);
  const rows = $("#rows");
  $("[data-add]", sheet).onclick = () => { rows.insertAdjacentHTML("beforeend", row()); rows.lastElementChild.firstElementChild.focus(); };
  rows.onclick = (e) => e.target.closest(".x")?.parentElement.remove();
  const rupees = (v, what) => { const n = Number(String(v).replace(/[₹,\s]/g, "")); if (!Number.isFinite(n) || n < 0 || v === "") throw new Error(`Check ${what}.`); return Math.round(n * 100); };
  $("form", sheet).onsubmit = attempt(async (e) => {
    e.preventDefault();
    const items = [...rows.children].map((r) => {
      const [name, qty, amount] = [...r.querySelectorAll("input")].map((i) => i.value.trim());
      if (!name && !amount) return null;
      if (!name || !/^[1-9]\d?$/.test(qty)) throw new Error(`Check the name and quantity of ${name || "the unnamed item"}.`);
      return { id: r.dataset.id, name, qty: +qty, amount: rupees(amount, `the price of ${name}`) };
    }).filter(Boolean);
    const f = e.target;
    update(await api(`/tables/${tableId}/bill`, { method: "PUT", json: { items, paid: rupees(f.paid.value, "the amount paid"), payer: f.payer.value, upi: f.upi.value } }));
    sheet.close();
  });
}

// ---------- wiring

const copy = async (text, message) => { await navigator.clipboard.writeText(text); toast(message, true); };
const actions = {
  mic, callout, who: pickName, edit: editSheet,
  share: attempt(async () => {
    if (navigator.share) { try { await navigator.share({ title: "Kisne khaya?", text: "Say what you ate:", url: location.href }); } catch (e) { if (e.name !== "AbortError") throw e; } }
    else await copy(location.href, "Link copied. Send it to your friends.");
  }),
  "copy-upi": attempt(() => copy(table.upi, "UPI ID copied.")),
};
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-do]"), line = e.target.closest("[data-item]");
  if (button) actions[button.dataset.do]();
  else if (line) itemSheet(line.dataset.item);
});

async function poll() {
  try {
    if (!document.hidden) update(await api(`/tables/${tableId}?v=${table.version}`));
  } catch {} // the next poll retries
  setTimeout(poll, table.status === "reading" ? 1200 : 2000);
}

try {
  live = (await api("/config")).live;
  if (!tableId) home();
  else {
    update(await api("/tables/" + tableId));
    if (!me && table.status === "ready") pickName();
    poll();
  }
} catch (e) {
  main.innerHTML = `<section class="home"><h1 lang="hi">किसने खाया?</h1><p class="lead">${esc(e.message)}</p><a class="btn" href="/">Start a new table</a></section>`;
}
