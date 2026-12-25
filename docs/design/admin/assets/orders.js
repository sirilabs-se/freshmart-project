/* The order list: tabs by status, search, and new orders that arrive without moving the list. */
const TABS = ["placed", "packed", "out_for_delivery", "delivered", "cancelled"];
const TAB_KEY = "freshmart-admin-tab";
const ARRIVED_KEY = "freshmart-admin-arrived";
const ARRIVAL_DELAY = 15000; // The real list checks every 30 seconds.

const main = document.getElementById("main");
const state = pageParams.get("state"); // loading, empty, error or denied: set from the mockup panel
let tab = TABS.includes(pageParams.get("tab")) ? pageParams.get("tab") : sessionStorage.getItem(TAB_KEY) ?? "placed";
let query = "";
let waiting = []; // New orders that are not shown yet.

document.title = plainText(`${t("nav_orders")} | ${STORE.name} ${t("admin")}`);

const normalise = (text) => text.toLowerCase().replace(/[\s-]/g, "");
const matches = (order) => {
  const wanted = normalise(query);
  return !wanted || [order.number, order.name, order.phone].some((value) => normalise(value).includes(wanted));
};
const visibleOrders = () => (state === "empty" ? [] : orders.all().filter(matches));

/* Phones and tablets get cards, wider screens a table. */

/* New: oldest first, so that the next one to pack is on top. The other tabs: newest first. */
function ordersIn(status) {
  const list = visibleOrders().filter((order) => order.status === status);
  return list.sort((a, b) => (status === "placed" ? 1 : -1) * a.placedAt.localeCompare(b.placedAt));
}

const noteMark = (order) =>
  order.note ? `<span class="inline-flex items-center gap-1 text-brand-800" title="${escapeHtml(t("has_note"))}">${icon("note", "size-5 shrink-0")}<span class="sr-only">${t("has_note")}</span></span>` : "";
const orderLink = (order) => `order.html?number=${order.number}`;

function rowsTable(list) {
  const head = ["col_order", "col_time", "col_name", "col_postcode", "col_items", "col_total"];
  return `
    <table class="card hidden w-full border-separate border-spacing-0 overflow-hidden lg:table">
      <thead class="bg-tile text-left text-sm text-muted">
        <tr>${head.map((key, index) => `<th scope="col" class="px-4 py-3 font-semibold ${index > 3 ? "text-right" : ""}">${t(key)}</th>`).join("")}<th scope="col" class="px-4 py-3"><span class="sr-only">${t("col_note")}</span></th></tr>
      </thead>
      <tbody>
        ${list.map((order) => `
          <tr class="relative transition-colors hover:bg-brand-50 [&>td]:border-t [&>td]:border-line">
            <td class="px-4 py-3"><a href="${orderLink(order)}" class="font-semibold text-brand-800 underline decoration-brand-200 underline-offset-4 after:absolute after:inset-0 hover:decoration-brand-800">${order.number}</a></td>
            <td class="px-4 py-3 whitespace-nowrap">${listTime(order.placedAt)}</td>
            <td class="max-w-64 px-4 py-3 break-words">${escapeHtml(order.name)}</td>
            <td class="px-4 py-3 whitespace-nowrap">${formatPostcode(order.postcode)}</td>
            <td class="px-4 py-3 text-right tabular-nums">${itemCount(order)}</td>
            <td class="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">${money(orderTotals(order).total)}</td>
            <td class="w-12 px-4 py-3">${noteMark(order)}</td>
          </tr>`).join("")}
      </tbody>
    </table>`;
}

function rowsCards(list) {
  return `
    <ul class="grid gap-2 md:grid-cols-2 lg:hidden">
      ${list.map((order) => `
        <li><a href="${orderLink(order)}" class="card block p-4 transition-colors hover:border-brand-800 active:bg-brand-50">
          <span class="flex items-baseline justify-between gap-3"><span class="font-semibold text-brand-800">${order.number}</span><span class="text-sm text-muted">${listTime(order.placedAt)}</span></span>
          <span class="mt-1 flex items-start justify-between gap-3"><span class="min-w-0 font-medium wrap-anywhere">${escapeHtml(order.name)}</span>${noteMark(order)}</span>
          <span class="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted">
            <span>${formatPostcode(order.postcode)} · ${plural("items", itemCount(order))}</span>
            <span class="text-base font-semibold text-ink tabular-nums">${money(orderTotals(order).total)}</span>
          </span>
        </a></li>`).join("")}
    </ul>`;
}

function emptyMessage() {
  const counts = TABS.map((status) => [status, ordersIn(status).length]).filter(([, count]) => count);
  if (query) {
    const elsewhere = counts.map(([status, count]) => `<button type="button" class="btn btn-secondary" data-tab="${status}">${t(`tab_${status}`)} (${count})</button>`).join("");
    return message("search", t("no_results", { query: escapeHtml(query) }), counts.length ? t("found_in") : t("no_results_hint"), counts.length ? `<div class="mt-2 flex flex-wrap justify-center gap-2">${elsewhere}</div>` : "");
  }
  return message("inbox", t(`empty_${tab}`), t("empty_hint"));
}

const message = (iconName, title, text, action = "") => `
  <div class="card grid justify-items-center gap-2 px-6 py-12 text-center">
    <span class="grid size-14 place-items-center rounded-full bg-tile text-muted">${icon(iconName, "size-7")}</span>
    <h2 class="mt-2 text-lg font-bold">${title}</h2>
    <p class="max-w-md text-muted">${text}</p>
    ${action}
  </div>`;

function renderPanel() {
  const list = ordersIn(tab);
  document.getElementById("panel").innerHTML = list.length ? rowsTable(list) + rowsCards(list) : emptyMessage();
}

function renderTabs() {
  document.getElementById("tabs").innerHTML = TABS.map((status) => {
    const count = ordersIn(status).length + (status === "placed" && !query ? waiting.length : 0);
    const selected = status === tab;
    return `
      <button type="button" role="tab" id="tab-${status}" aria-controls="panel" aria-selected="${selected}" tabindex="${selected ? 0 : -1}" data-tab="${status}"
        class="flex min-h-12 shrink-0 items-center gap-2 border-b-[3px] px-3 font-semibold whitespace-nowrap transition-colors ${selected ? "border-brand-800 text-brand-800" : "border-transparent text-muted hover:text-ink"}">
        ${t(`tab_${status}`)}<span class="min-w-7 rounded-full px-2 py-0.5 text-sm tabular-nums ${selected ? "bg-brand-800 text-white" : "bg-tile text-ink ring-1 ring-inset ring-line"}">${count}</span>
      </button>`;
  }).join("");
  document.getElementById("panel").setAttribute("aria-labelledby", `tab-${tab}`);
}

function showTab(status, focus = false) {
  tab = status;
  sessionStorage.setItem(TAB_KEY, tab);
  renderTabs();
  renderPanel();
  if (focus) document.getElementById(`tab-${tab}`).focus();
}

function renderPage() {
  main.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-bold tracking-tight">${t("nav_orders")}</h1>
      <div role="search" class="w-full sm:w-96">
        <label for="search" class="sr-only">${t("search_label")}</label>
        <div class="relative">
          <span class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted">${icon("search", "size-5")}</span>
          <input id="search" type="search" autocomplete="off" placeholder="${t("search_placeholder")}" class="field pl-10">
        </div>
      </div>
    </div>
    <div id="tabs" role="tablist" aria-label="${t("tabs_label")}" class="-mx-4 mt-4 flex overflow-x-auto border-b border-line px-4 lg:mx-0 lg:px-0"></div>
    <div id="panel" role="tabpanel" tabindex="0" class="mt-4 rounded-card"></div>
    <div id="arrived" class="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4 md:left-[6.5rem] lg:left-60"></div>
    <p id="announce" class="sr-only" aria-live="polite"></p>`;
  renderTabs();
  renderPanel();
}

/* "2 new orders" floats over the list, so nothing moves until the person chooses to see them. */
function showArrived() {
  waiting = newOrders().filter((order) => !orders.find(order.number));
  if (!waiting.length) return;
  renderTabs();
  const text = plural("new_orders", waiting.length);
  document.getElementById("arrived").innerHTML = `
    <button type="button" id="show-new" class="btn btn-primary pointer-events-auto animate-enter rounded-full shadow-float">${icon("up", "size-5")}${text}</button>`;
  document.getElementById("announce").textContent = text;
}

function addArrived() {
  orders.add(waiting);
  sessionStorage.setItem(ARRIVED_KEY, "yes");
  const count = waiting.length;
  waiting = [];
  document.getElementById("arrived").innerHTML = "";
  showTab("placed");
  document.getElementById("announce").textContent = t("new_orders_added", { count });
  document.getElementById("tab-placed").focus();
}

/* ---------- States shown from the mockup panel ---------- */
function renderState() {
  if (state === "denied") {
    document.querySelectorAll("admin-shell nav, [popovertarget=mockup-panel] ~ *").forEach((element) => (element.hidden = true));
    main.innerHTML = message("lock", t("denied_title"), t("denied_text"), `<a href="../index.html" class="btn btn-primary mt-4">${t("to_the_shop")}</a>`);
    return true;
  }
  if (state === "loading") {
    main.innerHTML = `
      <h1 class="text-2xl font-bold tracking-tight">${t("nav_orders")}</h1>
      <div class="card mt-6 grid gap-4 p-4" aria-busy="true">
        <p class="sr-only" role="status">${t("loading")}</p>
        ${Array.from({ length: 6 }, () => `<div class="flex animate-pulse items-center gap-4" aria-hidden="true"><span class="h-4 w-24 rounded-full bg-line"></span><span class="h-4 w-14 rounded-full bg-line"></span><span class="h-4 grow rounded-full bg-line"></span><span class="h-4 w-20 rounded-full bg-line"></span></div>`).join("")}
      </div>`;
    return true;
  }
  if (state === "error") {
    main.innerHTML = `<h1 class="text-2xl font-bold tracking-tight">${t("nav_orders")}</h1>
      <div class="mt-6" role="alert">${message("alert", t("load_failed_title"), t("load_failed_text"), `<a href="orders.html" class="btn btn-primary mt-4">${icon("refresh", "size-5")}${t("try_again")}</a>`)}</div>`;
    return true;
  }
  return false;
}

addMockupControls(`
  ${mockupLinks(t("mock_states"), [["orders.html", t("mock_state_normal")], ["?state=loading", t("loading")], ["?state=empty", t("mock_state_empty")], ["?state=error", t("load_failed_title")], ["?state=denied", t("denied_title")]])}
  <button type="button" id="mock-arrive" class="btn btn-secondary w-full">${t("mock_new_orders")}</button>`);

if (!renderState()) {
  renderPage();
  if (!sessionStorage.getItem(ARRIVED_KEY) && state !== "empty") setTimeout(showArrived, ARRIVAL_DELAY);

  document.getElementById("search").addEventListener("input", ({ target }) => {
    query = target.value.trim();
    renderTabs();
    renderPanel();
  });

  main.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button?.dataset.tab) showTab(button.dataset.tab, button.role === "tab");
    else if (button?.id === "show-new") addArrived();
  });

  // Arrow keys move between the tabs, as in the ARIA tabs pattern.
  document.getElementById("tabs").addEventListener("keydown", (event) => {
    const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -TABS.length, End: TABS.length };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = Math.min(TABS.length - 1, Math.max(0, TABS.indexOf(tab) + moves[event.key]));
    showTab(TABS[next], true);
  });
}

document.getElementById("mock-arrive").addEventListener("click", () => {
  document.getElementById("mockup-panel").hidePopover();
  if (state) return (location.href = "orders.html");
  sessionStorage.removeItem(ARRIVED_KEY);
  showArrived();
});
