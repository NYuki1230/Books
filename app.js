import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

const cfg = window.BOOKS_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const FIELDS = ["title", "author", "genre", "series", "started_on", "finished_on", "format", "rating", "pages", "memo"];
const F = [
  { k: "genre", l: "Genre", get: (b) => b.genre },
  { k: "year", l: "Finished", get: (b) => (b.finished_on ? b.finished_on.slice(0, 4) : "In Progress") },
  { k: "format", l: "Format", get: (b) => b.format },
  { k: "rating", l: "Rating", get: (b) => (b.rating ? String(b.rating) : "Not Rated") },
  { k: "author", l: "Author", get: (b) => b.author },
];

let sb = null;
let books = [];
let editId = null;
let confirmDelete = false;
let loggedIn = false;
const sel = { genre: "", year: "", format: "", rating: "", author: "" };

/* ---------- 表示のまとめ ---------- */
const msg = (kind, title, body = "") =>
  `<div class="msg ${kind}"><i></i><div><b>${esc(title)}</b>${body ? `<span>${esc(body)}</span>` : ""}</div></div>`;
let bannerTimer;
const banner = (html) => {
  clearTimeout(bannerTimer);
  $("banner").innerHTML = html;
  // 成功のお知らせだけ、数秒で消す。エラーとオフラインは出したままにする
  if (html.includes('class="msg ok"')) bannerTimer = setTimeout(() => { $("banner").innerHTML = ""; }, 4000);
};
const offlineMsg = () => msg("warn", "You're offline.", "Check your connection. Books reloads when it's back.");

function view(name) {
  $("auth").hidden = name !== "auth";
  $("app").hidden = name !== "app";
  $("bAdd").hidden = name !== "app";
  $("barNote").textContent = name === "app" ? `${books.length} Books` : "";
}

/* ---------- 起動 ---------- */
init();

function init() {
  registerSW();
  wireEvents();
  if (!cfg.url || !cfg.key) {
    view("auth");
    $("loginForm").querySelectorAll("input,button").forEach((e) => (e.disabled = true));
    banner(msg("warn", "Not connected.", "Add the Supabase Project URL and publishable key to config.js."));
    return;
  }
  sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_event, session) => {
    // コールバックの中で Supabase を直接 await しない(待ちが固まることがあるため)
    setTimeout(() => (session ? enter() : leave()), 0);
  });
  sb.auth.getSession().then(({ data }) => { if (!data.session) leave(); });
}

function enter() {
  if (loggedIn) return;
  loggedIn = true;
  view("app");
  load();
}
function leave() {
  loggedIn = false;
  books = [];
  $("iPass").value = "";
  view("auth");
}

/* ---------- 読み込み ---------- */
async function load() {
  if (!navigator.onLine) { banner(offlineMsg()); render(); return; }
  const { data, error } = await sb.from("books").select("*").order("started_on", { ascending: false, nullsFirst: false }).limit(2000);
  if (error) {
    banner(msg("err", "Couldn't load your books.", "Reload the page. If it keeps happening, sign in again."));
    return;
  }
  banner("");
  books = data.map((r) => {
    const o = { id: r.id };
    for (const k of FIELDS) o[k] = r[k] == null ? "" : String(r[k]);
    return o;
  });
  render();
  loadRecs();
}

/* ---------- For You ---------- */
// おすすめは Supabase の recs 表にある(読むだけ)。表や行がなければ、この欄は出さない。
async function loadRecs() {
  const { data, error } = await sb.from("recs").select("content, updated_on").maybeSingle();
  const c = !error && data && data.content;
  $("forYou").hidden = !c;
  if (!c) return;
  const list = (arr) => (arr || []).map((t) => `<li>${esc(t)}</li>`).join("");
  const items = (c.items || []).map((i) =>
    `<div class="rec"><b>${esc(i.title)}</b><span class="m">${i.genre ? `<span class="tag">${esc(i.genre)}</span>` : ""}${esc(i.author)}</span><p>${esc(i.reason)}</p></div>`).join("");
  $("forYouBody").innerHTML =
    (items ? `<h3>Picks</h3>${items}` : "") +
    (c.facts && c.facts.length ? `<h3>What I noticed</h3><ul>${list(c.facts)}</ul>` : "");
  $("forYouDate").textContent = `Updated ${data.updated_on}`;
}

// 貼り付けた JSON を、recs 表に保存する。形が違うときは、保存せずに理由を出す。
function parseRecs(text) {
  let c;
  try { c = JSON.parse(text); } catch { return { error: "This is not valid JSON.", hint: "Paste the whole text Claude gave you, from { to }." }; }
  if (!c || typeof c !== "object" || Array.isArray(c)) return { error: "The JSON must be an object.", hint: 'It should start with { "items": [ ... ].' };
  if (!Array.isArray(c.items) || !c.items.length) return { error: "No items found.", hint: '"items" must be a list with at least one book.' };
  const bad = c.items.findIndex((i) => !i || !i.title || !i.author || !i.reason);
  if (bad >= 0) return { error: `Item ${bad + 1} is incomplete.`, hint: "Each item needs title, author and reason." };
  if (c.facts != null && !Array.isArray(c.facts)) return { error: '"facts" must be a list.', hint: "Use [ \"...\", \"...\" ]." };
  return { content: { facts: c.facts || [], items: c.items } };
}
async function saveRecs() {
  const r = parseRecs($("iRecs").value);
  if (r.error) { $("recsMsg").innerHTML = msg("err", r.error, r.hint); return; }
  if (!navigator.onLine) { $("recsMsg").innerHTML = offlineMsg(); return; }
  const { data: u } = await sb.auth.getUser();
  if (!u || !u.user) { $("recsMsg").innerHTML = msg("err", "You're signed out.", "Sign in again."); return; }
  const d = new Date(), pad = (n) => String(n).padStart(2, "0");
  const { error } = await sb.from("recs").upsert(
    { user_id: u.user.id, content: r.content, updated_on: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` },
    { onConflict: "user_id" });
  if (error) { $("recsMsg").innerHTML = msg("err", "Couldn't save.", "Try again. If it keeps happening, run sql/recs-write.sql in Supabase."); return; }
  $("dlgRecs").close();
  await loadRecs();
  $("forYou").querySelector("details").open = true;
  banner(msg("ok", "Updated.", "For You"));
}

/* ---------- 描画 ---------- */
const cmp = (a, b) => (b.started_on || "").localeCompare(a.started_on || "") || (b.finished_on || "").localeCompare(a.finished_on || "");

function render() {
  $("barNote").textContent = `${books.length} Books`;
  const done = books.filter((b) => b.finished_on);
  const now = books.filter((b) => !b.finished_on).sort(cmp);
  const pages = done.reduce((s, b) => s + (+b.pages || 0), 0);

  $("secReading").hidden = now.length === 0;
  $("reading").innerHTML = now.map((b) =>
    `<button class="nowcard" type="button" data-id="${esc(b.id)}"><b>${esc(b.title)}</b>${b.started_on ? `<span class="cap">Started ${esc(b.started_on)}</span>` : ""}</button>`
  ).join("");

  const year = String(new Date().getFullYear());
  const thisYear = done.filter((b) => (b.finished_on || "").startsWith(year)).length;
  const withPages = done.filter((b) => +b.pages > 0).length;
  const avg = withPages ? Math.round(pages / withPages) : 0;
  $("figs").innerHTML = [
    [books.length, "Total"], [thisYear, "This Year"], [pages.toLocaleString("en-US"), "Pages Read"], [avg.toLocaleString("en-US"), "Avg Pages"],
  ].map(([n, l]) => `<div><p class="cap">${l}</p><div class="num">${n}</div></div>`).join("");

  renderFilters();
  renderList();
  renderInsights(done);

  $("dlAuthor").innerHTML = [...new Set(books.map((b) => b.author))].map((a) => `<option value="${esc(a)}">`).join("");
  $("dlGenre").innerHTML = [...new Set(books.map((b) => b.genre).filter(Boolean))].sort().map((a) => `<option value="${esc(a)}">`).join("");
}

/* ---------- Insights ---------- */
const countBy = (f) => Object.entries(books.reduce((m, b) => { const k = f(b); if (k) m[k] = (m[k] || 0) + 1; return m; }, {}));
const bars = (rows, empty) => {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const mx = Math.max(1, ...rows.map((r) => r[1]));
  return rows.map(([k, n]) => `<div><span>${esc(k)}</span><div class="tr"><div class="fl" style="width:${(n / mx) * 100}%"></div></div><span class="v">${n}</span></div>`).join("");
};
const cols = (id, xl, rows, fmt) => {
  const mx = Math.max(1, ...rows.map((r) => r[1]));
  const top = rows.map((r) => r[1]).lastIndexOf(mx); // 最大の年(同数なら新しい年)だけ、グラデーションにする
  $(id).innerHTML = rows.map(([, n], i) => `<div${i === top ? ' class="peak"' : ""}><span class="v">${fmt(n)}</span><div class="c" style="height:${(n / mx) * 85}%"></div></div>`).join("");
  $(xl).innerHTML = rows.map(([y]) => `<span>${esc(y)}</span>`).join("");
};
function renderInsights(done) {
  $("insights").hidden = books.length === 0;
  const years = [...new Set(done.map((b) => b.finished_on.slice(0, 4)))].sort();
  const inYear = (y) => done.filter((b) => b.finished_on.startsWith(y));
  cols("chBooks", "xlBooks", years.map((y) => [y, inYear(y).length]), (n) => String(n));
  cols("chPages", "xlPages", years.map((y) => [y, inYear(y).reduce((s, b) => s + (+b.pages || 0), 0)]), (n) => n.toLocaleString("en-US"));
  const desc = (a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "ja");
  $("byGenre").innerHTML = bars(countBy((b) => b.genre).sort(desc).slice(0, 8), "No genres yet.");
  $("byAuthor").innerHTML = bars(countBy((b) => b.author).filter((x) => x[1] > 1).sort(desc).slice(0, 8), "No author with 2 or more books yet.");
}

function renderFilters() {
  const parts = F.map((f) => {
    const opts = [...new Set(books.map(f.get))].filter((o) => o !== "" && o != null);
    opts.sort((a, b) =>
      f.k === "year" ? (a === "In Progress" ? -1 : b === "In Progress" ? 1 : b - a)
      : f.k === "rating" ? (a === "Not Rated" ? 1 : b === "Not Rated" ? -1 : b - a)
      : String(a).localeCompare(String(b), "ja"));
    if (sel[f.k] && !opts.includes(sel[f.k])) sel[f.k] = "";
    return `<select data-k="${f.k}" aria-label="${f.l}" class="${sel[f.k] ? "on" : ""}"><option value="">${f.l}</option>${opts.map((o) =>
      `<option value="${esc(o)}"${sel[f.k] === o ? " selected" : ""}>${esc(o)} (${books.filter((b) => f.get(b) === o).length})</option>`).join("")}</select>`;
  });
  const any = Object.values(sel).some(Boolean);
  $("filters").innerHTML = parts.join("") + (any ? `<button class="btn" id="bClear" type="button">Clear</button>` : "");
}

const SHOW = 3;
let expanded = false;
function renderList() {
  const all = books.filter((b) => F.every((f) => !sel[f.k] || f.get(b) === sel[f.k])).sort(cmp);
  const rs = expanded ? all : all.slice(0, SHOW);
  $("list").innerHTML = rs.length
    ? rs.map((b) => {
        const extra = [b.format, b.pages ? b.pages + "p" : "", b.rating ? "Rating " + b.rating : ""].filter(Boolean).join(" · ");
        return `<button class="row${b.finished_on ? "" : " now1"}" type="button" data-id="${esc(b.id)}"><span><span class="t">${esc(b.title)}</span><span class="m">${b.genre ? `<span class="tag">${esc(b.genre)}</span>` : ""}${esc(b.author)}${extra ? " · " + esc(extra) : ""}</span></span><span class="r">${esc(b.started_on || "-")} →<br>${esc(b.finished_on || "In Progress")}</span></button>`;
      }).join("")
    : `<p class="empty">${books.length ? "No books match." : "No books yet. Tap + Add Book."}</p>`;
  $("cnt").textContent = books.length ? `${all.length} of ${books.length} Books` : "";
  $("more").hidden = all.length <= SHOW;
  $("more").textContent = expanded ? "Show Less" : `Show All (${all.length})`;
}

/* ---------- フォーム ---------- */
// iPhone の日付欄は、空のとき何も出ない。空かどうかを印にして、薄い案内を出す
function syncDates() { ["iStarted", "iFinished"].forEach((id) => $(id).classList.toggle("empty", !$(id).value)); }
function openForm(id) {
  const b = id ? books.find((x) => x.id === id) : null;
  editId = b ? b.id : null;
  confirmDelete = false;
  const v = b || { format: "Paper" };
  $("iTitle").value = v.title || "";
  $("iAuthor").value = v.author || "";
  $("iGenre").value = v.genre || "";
  $("iSeries").value = v.series || "";
  $("iStarted").value = v.started_on || "";
  $("iFinished").value = v.finished_on || "";
  syncDates();
  $("iFormat").value = v.format || "Paper";
  $("iRating").value = v.rating || "";
  $("iPages").value = v.pages || "";
  $("iMemo").value = v.memo || "";
  $("fTitle").textContent = b ? "Edit Book" : "Add Book";
  $("bSave").textContent = b ? "Save" : "Add Book";
  $("bDelete").hidden = !b;
  $("bDelete").textContent = "Delete";
  $("formMsg").innerHTML = "";
  $("dlg").showModal();
  $("iTitle").focus();
}

const clean = (s) => s.trim().replace(/（/g, "(").replace(/）/g, ")");

async function save(e) {
  e.preventDefault();
  if (!sb) return;
  const v = {
    title: clean($("iTitle").value), author: clean($("iAuthor").value), genre: clean($("iGenre").value),
    series: clean($("iSeries").value), started_on: $("iStarted").value || null, finished_on: $("iFinished").value || null,
    format: $("iFormat").value, rating: $("iRating").value ? +$("iRating").value : null,
    pages: $("iPages").value ? Math.round(+$("iPages").value) : null, memo: clean($("iMemo").value),
  };
  if (!v.title || !v.author) { $("formMsg").innerHTML = msg("err", "Enter a Title and an Author.", "Both are required."); return; }
  if (v.started_on && v.finished_on && v.finished_on < v.started_on) { $("formMsg").innerHTML = msg("err", "Check the dates.", "Finished must be on or after Started."); return; }
  if (!navigator.onLine) { $("formMsg").innerHTML = offlineMsg(); return; }
  $("bSave").disabled = true;
  v.updated_at = new Date().toISOString();
  const q = editId ? sb.from("books").update(v).eq("id", editId) : sb.from("books").insert(v);
  const { error } = await q;
  $("bSave").disabled = false;
  if (error) { $("formMsg").innerHTML = msg("err", "Couldn't save.", "Try again. If it keeps happening, reload the page."); return; }
  $("dlg").close();
  await load();
  banner(msg("ok", editId ? "Updated." : "Added.", v.title));
}

async function remove() {
  if (!editId || !sb) return;
  if (!confirmDelete) { confirmDelete = true; $("bDelete").textContent = "Tap again to delete"; return; }
  if (!navigator.onLine) { $("formMsg").innerHTML = offlineMsg(); return; }
  const b = books.find((x) => x.id === editId);
  const { error } = await sb.from("books").delete().eq("id", editId);
  if (error) { $("formMsg").innerHTML = msg("err", "Couldn't delete.", "Try again."); return; }
  $("dlg").close();
  await load();
  banner(msg("ok", "Deleted.", b ? b.title : ""));
}

/* ---------- JSON の読み込み・書き出し ---------- */
const num = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) ? n : null; };
const dateOrNull = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? x : null);

async function importJson(file) {
  let rows;
  try {
    const j = JSON.parse(await file.text());
    rows = Array.isArray(j) ? j : j.books;
    if (!Array.isArray(rows)) throw new Error("no books");
  } catch { banner(msg("err", "Couldn't read the file.", "Choose a Books JSON file.")); return; }
  const out = rows.filter((r) => r && r.id && r.title && r.author).map((r) => ({
    id: String(r.id), title: String(r.title), author: String(r.author), genre: String(r.genre || ""), series: String(r.series || ""),
    started_on: dateOrNull(r.started_on), finished_on: dateOrNull(r.finished_on), format: String(r.format || "Paper"),
    rating: [1, 2, 3, 4, 5].includes(num(r.rating)) ? num(r.rating) : null, pages: num(r.pages) > 0 ? num(r.pages) : null, memo: String(r.memo || ""),
  }));
  if (!out.length) { banner(msg("err", "No books to import.")); return; }
  if (!confirm(`Import ${out.length} books? Books with an existing id are skipped.`)) return;
  if (!navigator.onLine) { banner(offlineMsg()); return; }
  const { data, error } = await sb.from("books").upsert(out, { onConflict: "id", ignoreDuplicates: true }).select("id");
  if (error) { banner(msg("err", "Couldn't import.", "Try again.")); return; }
  await load();
  banner(msg("ok", `Imported ${data.length} books.`, `Skipped ${out.length - data.length} already in the list.`));
}

function exportJson() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const body = { exported_at: iso, source: "Books app", books: books.map((b) => ({ id: b.id, ...Object.fromEntries(FIELDS.map((k) => [k, b[k]])) })) };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 1)], { type: "application/json" }));
  a.download = `Books Export_${ymd}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- イベント ---------- */
function wireEvents() {
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sb) return;
    const email = $("iEmail").value.trim();
    const password = $("iPass").value;
    if (!email || !password) { banner(msg("err", "Enter your email and password.")); return; }
    if (!navigator.onLine) { banner(offlineMsg()); return; }
    $("bLogin").disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    $("bLogin").disabled = false;
    if (error) { banner(msg("err", "Couldn't sign in.", "Email or password is wrong. Try again.")); return; }
    $("iPass").value = "";
    banner("");
  });

  $("bAdd").addEventListener("click", () => openForm(null));
  $("bookForm").addEventListener("submit", save);
  ["iStarted", "iFinished"].forEach((id) => $(id).addEventListener("input", syncDates));
  $("bCancel").addEventListener("click", () => $("dlg").close());
  $("bRecs").addEventListener("click", () => { $("iRecs").value = ""; $("recsMsg").innerHTML = ""; $("dlgRecs").showModal(); $("iRecs").focus(); });
  $("bRecsCancel").addEventListener("click", () => $("dlgRecs").close());
  $("recsForm").addEventListener("submit", (e) => { e.preventDefault(); saveRecs(); });
  $("bDelete").addEventListener("click", remove);

  $("more").addEventListener("click", () => { expanded = !expanded; renderList(); if (!expanded) $("list").scrollIntoView({ block: "start" }); });
  $("filters").addEventListener("change", (e) => {
    const s = e.target.closest("select");
    if (!s) return;
    sel[s.dataset.k] = s.value;
    renderFilters();
    renderList();
  });
  $("filters").addEventListener("click", (e) => {
    if (e.target.id !== "bClear") return;
    for (const k in sel) sel[k] = "";
    renderFilters();
    renderList();
  });
  const open = (e) => { const t = e.target.closest("[data-id]"); if (t) openForm(t.dataset.id); };
  $("list").addEventListener("click", open);
  $("reading").addEventListener("click", open);

  $("bExport").addEventListener("click", exportJson);
  $("bOut").addEventListener("click", async () => { if (sb) await sb.auth.signOut(); });

  addEventListener("offline", () => { if (loggedIn) banner(offlineMsg()); });
  addEventListener("online", () => { if (loggedIn) load(); else banner(""); });
}

function registerSW() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
