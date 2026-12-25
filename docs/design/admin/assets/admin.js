/*
 * Store admin: the layout, account menu, status badges, messages, dialogs and the payment sheet.
 * The look comes from ../assets/theme.js, like the shop. The shop's components only have English texts,
 * so the admin has its own, with the same classes.
 */
const ICONS = {
  inbox: "M3 13h5l1.500 3h5l1.500-3h5M5.500 5h13l2.500 8v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6z",
  truck: "M3 6h11v10H3zM14 9.500h4l3 3.500v3h-7zM7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  box: "M3.500 7.500L12 3l8.500 4.500v9L12 21l-8.500-4.500zM3.500 7.500L12 12l8.500-4.500M12 12v9",
  tag: "M3 12.500V4a1 1 0 011-1h8.500L21 11.500 12.500 20zM7.500 7.500h.01",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  percent: "M19 5L5 19M7 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM17 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM8 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  store: "M4 10v10h16V10M3 10l1.500-6h15L21 10zM9.500 20v-5h5v5",
  logout: "M15 4h4a1 1 0 011 1v14a1 1 0 01-1 1h-4M10 16l4-4-4-4M14 12H4",
  note: "M5 4h14a1 1 0 011 1v11a1 1 0 01-1 1H9l-4 3.500V5a1 1 0 011-1z",
  phone: "M5 4h3.500l1.500 4-2 1.500a11 11 0 005.500 5.500l1.500-2 4 1.500V19a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z",
  map: "M12 21s7-6.200 7-11.500a7 7 0 10-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  check: "M5 12.500l4.500 4.500L19 7.500",
  close: "M6 6l12 12M18 6L6 18",
  alert: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.500v5M12 16h.01",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5",
  back: "M19 12H5M11 6l-6 6 6 6",
  print: "M7 9V3h10v6M7 17H4v-7a1 1 0 011-1h14a1 1 0 011 1v7h-3M7 14h10v7H7z",
  minus: "M5 12h14",
  refresh: "M20 11a8 8 0 10-2.300 5.700M20 4v7h-7",
  down: "M6 9l6 6 6-6",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  cash: "M3 7h18v10H3zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM6 10v4M18 10v4",
  lock: "M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1zM8 11V7.500a4 4 0 018 0V11",
  up: "M12 19V5M6 11l6-6 6 6",
};

const icon = (name, className = "size-6") =>
  `<svg viewBox="0 0 24 24" class="${className}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${ICONS[name]}"/></svg>`;

/* Seedling icon: Font Awesome Free 6.4.0, https://fontawesome.com, licence CC BY 4.0 */
const logoMark = (className) =>
  `<svg viewBox="0 0 512 512" class="${className}" aria-hidden="true" focusable="false"><path fill="currentColor" d="M512 32c0 113.6-84.6 207.5-194.2 222c-7.1-53.4-30.6-101.6-65.3-139.3C290.8 46.3 364 0 448 0h32c17.7 0 32 14.3 32 32zM0 96C0 78.3 14.3 64 32 64H64c123.7 0 224 100.3 224 224v32V480c0 17.7-14.3 32-32 32s-32-14.3-32-32V320C100.3 320 0 219.7 0 96z"/></svg>`;

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const pageParams = new URLSearchParams(location.search);
const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

/* ---------- Mockup state: who is signed in, and whether saving fails ---------- */
const ROLE_KEY = "freshmart-admin-role";
const OFFLINE_KEY = "freshmart-admin-offline";
const CONFLICT_KEY = "freshmart-admin-conflict";
const mock = {
  get role() {
    return localStorage.getItem(ROLE_KEY) === "staff" ? "staff" : "owner";
  },
  get offline() {
    return sessionStorage.getItem(OFFLINE_KEY) === "yes";
  },
  get conflict() {
    return sessionStorage.getItem(CONFLICT_KEY) === "yes";
  },
};
const isOwner = () => mock.role === "owner";
const person = () => STAFF[mock.role];

/* ---------- Orders ---------- */
const ORDERS_KEY = "freshmart-admin-orders";
const orders = {
  list: null,
  all() {
    return (this.list ??= readJson(ORDERS_KEY) ?? seedOrders());
  },
  find(number) {
    return this.all().find((order) => order.number === number);
  },
  add(list) {
    this.all().push(...list.filter((order) => !this.find(order.number)));
    this.save();
  },
  save() {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(this.list));
  },
};

const product = (id) => PRODUCTS[id];
const itemCount = (order) => order.items.reduce((sum, item) => sum + item.quantity, 0);

/* Totals as in docs/data-model.md. After a reduction the delivery fee stays as it was. Cash is rounded to whole kronor, 50 öre up. */
function orderTotals(order, quantities = {}) {
  const subtotal = order.items.reduce((sum, item) => sum + product(item.id).price * (quantities[item.id] ?? item.quantity), 0);
  const discount = Math.round((subtotal * order.promoPercent) / 100);
  const total = subtotal - discount + order.deliveryFee;
  return { subtotal, discount, delivery: order.deliveryFee, total, cash: Math.round(total / 100) * 100 };
}

const methodName = (method) => t(`method_${method}`);

function addEvent(order, type, data = {}) {
  order.history.push({ at: new Date().toISOString(), actor: person().name, type, data });
}

function eventText({ type, data }) {
  if (type === "delivered") return t("event_delivered", { method: methodName(data.method), amount: money(data.amount) });
  if (type === "cancelled") return t("event_cancelled", { reason: t(`reason_${data.reason}`) });
  if (type === "corrected") return t("event_corrected", { from: methodName(data.from), to: methodName(data.to), comment: data.comment });
  if (type === "quantities") {
    const changes = data.changes.map(({ id, from, to }) => (to === 0 ? t("change_missing", { name: product(id).name }) : t("change_reduced", { name: product(id).name, from, to })));
    return t("event_quantities", { changes: changes.join("; ") });
  }
  return t(`event_${type}`);
}

/* Pretends to save on the server. Fails while the mockup has no connection, or once Anna has changed the order. */
const SAVE_DELAY = 800;
function saveOrder(order, change) {
  return new Promise((resolve, reject) =>
    setTimeout(() => {
      if (mock.offline) return reject("offline");
      if (mock.conflict) return reject("conflict");
      change(order);
      orders.save();
      resolve(order);
    }, SAVE_DELAY));
}

/* Anna's change, applied when the person reloads after a conflict. */
function reloadAfterConflict(order) {
  sessionStorage.removeItem(CONFLICT_KEY);
  order.history.push({ at: new Date().toISOString(), actor: STAFF.anna.name, type: "changed", data: {} });
  orders.save();
  location.reload();
}

const conflictMessage = () => `
  <div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger bg-white p-4">
    <p class="flex items-start gap-3 font-semibold text-danger">${icon("alert", "size-5 shrink-0")}${t("changed_by", { name: STAFF.anna.name.split(" ")[0] })}</p>
    <button type="button" class="btn btn-secondary" data-reload>${icon("refresh", "size-5")}${t("reload")}</button>
  </div>`;

/* ---------- Status badges: icon, word and colour ---------- */
const STATUSES = {
  placed: { icon: "inbox", style: "bg-offer-100 text-offer-800" },
  packed: { icon: "box", style: "bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200" },
  out_for_delivery: { icon: "truck", style: "bg-brand-800 text-white" },
  delivered: { icon: "check", style: "bg-brand-100 text-brand-800" },
  cancelled: { icon: "close", style: "border border-line bg-tile text-muted" },
};
const statusBadge = (status) =>
  `<span class="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${STATUSES[status].style}">${icon(STATUSES[status].icon, "size-4 shrink-0")}${t(`status_${status}`)}</span>`;

/* ---------- Layout ---------- */
const NAV = [
  { href: "orders.html", icon: "inbox", label: "nav_orders" },
  { href: "deliveries.html", icon: "truck", label: "nav_deliveries" },
  { href: "products.html", icon: "tag", label: "nav_products", owner: true },
  { href: "categories.html", icon: "grid", label: "nav_categories", owner: true },
  { href: "promo-codes.html", icon: "percent", label: "nav_promo_codes", owner: true },
  { href: "settings.html", icon: "settings", label: "nav_settings", owner: true },
];
// Owner pages that are designed later.
const PLACEHOLDER_PAGES = NAV.filter((link) => link.owner).map((link) => link.href);

const initials = (name) => name.split(" ").map((part) => part[0]).slice(0, 2).join("");

class AdminShell extends HTMLElement {
  connectedCallback() {
    const current = this.getAttribute("current");
    const links = NAV.filter((link) => isOwner() || !link.owner);
    const isCurrent = (link) => link.href === `${current}.html`;
    const placeholder = (link) => (link.owner ? " data-placeholder" : "");

    const sideLink = (link) => `
      <a href="${link.href}"${placeholder(link)} ${isCurrent(link) ? 'aria-current="page"' : ""}
        class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-control px-1 py-2 text-center text-xs font-semibold hyphens-auto break-words transition-colors lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-base ${isCurrent(link) ? "bg-brand-50 text-brand-800 shadow-[inset_3px_0_0_var(--color-brand-800)]" : "text-muted hover:bg-tile hover:text-ink"}">
        ${icon(link.icon, "size-6 shrink-0")}<span class="min-w-0 max-w-full">${t(link.label)}</span></a>`;

    // All links fit in the phone bar: six for owners, with long Swedish words broken at soft hyphens.
    const barLink = (link) => `
      <a href="${link.href}"${placeholder(link)} ${isCurrent(link) ? 'aria-current="page"' : ""}
        class="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center text-[0.6875rem] font-semibold leading-tight ${isCurrent(link) ? "text-brand-800 shadow-[inset_0_3px_0_var(--color-brand-800)]" : "text-muted"}">
        ${icon(link.icon, "size-6 shrink-0")}<span class="max-w-full">${t(link.label)}</span></a>`;

    const brand = (className) => `
      <a href="orders.html" class="flex min-h-11 min-w-0 items-center gap-3 rounded-control ${className}">
        <span class="grid size-10 shrink-0 place-items-center rounded-control bg-brand-800 text-white">${logoMark("size-5")}</span>
        <span class="min-w-0 leading-tight"><span class="block truncate font-bold text-brand-800">${escapeHtml(STORE.name)}</span><span class="block text-xs text-muted">${t("admin")}</span></span>
      </a>`;

    const { name } = person();
    this.innerHTML = `
      <a href="#main" class="skip-link">${t("skip_to_content")}</a>
      <div class="min-h-dvh md:grid md:grid-cols-[6.5rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="${t("menu")}" class="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto border-r border-line bg-white p-2 md:flex lg:p-4">
          ${brand("mb-4 hidden lg:flex")}
          ${links.map(sideLink).join("")}
        </nav>
        <div class="flex min-w-0 flex-col">
          <header class="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-white px-4 lg:px-8">
            ${brand("lg:hidden")}
            <div class="ml-auto flex shrink-0 items-center gap-2">
              <button type="button" popovertarget="mockup-panel" class="btn min-h-11 border-2 border-dashed border-offer-400 px-3 text-sm text-offer-800 hover:bg-offer-100">${t("mockup")}</button>
              <button type="button" popovertarget="account-menu" aria-label="${t("account_menu", { name })}" class="flex min-h-11 items-center gap-2 rounded-control px-1.5 transition-colors hover:bg-tile">
                <span class="grid size-9 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800" aria-hidden="true">${initials(name)}</span>
                <span class="hidden text-left leading-tight sm:block"><span class="block font-semibold">${escapeHtml(name)}</span><span class="block text-xs text-muted">${t(`role_${mock.role}`)}</span></span>
                ${icon("down", "size-4 text-muted")}
              </button>
            </div>
          </header>
          <main id="main" tabindex="-1" class="grow px-4 pt-6 pb-28 md:pb-10 lg:px-8"></main>
        </div>
      </div>

      <nav aria-label="${t("menu")}" class="fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden ${links.length === 6 ? "grid-cols-6" : "grid-cols-2"}">
        ${links.map(barLink).join("")}
      </nav>

      <div id="account-menu" popover class="menu fixed top-16 right-4 w-[min(18rem,calc(100vw-2rem))]">
        <div class="px-3 py-2">
          <p class="font-semibold wrap-anywhere">${escapeHtml(name)}</p>
          <p class="text-sm text-muted">${t(`role_${mock.role}`)} · ${escapeHtml(STORE.name)}</p>
        </div>
        <fieldset class="border-y border-line px-3 py-2">
          <legend class="float-left mb-1 flex items-center gap-2 text-sm font-semibold text-muted">${icon("settings", "size-4")}${t("language")}</legend>
          <div class="clear-left grid grid-cols-2 gap-2">
            ${[["sv", "Svenska"], ["en", "English"]].map(([code, label]) => `
              <label class="choice min-h-11 py-2"><input type="radio" name="language" value="${code}" ${lang === code ? "checked" : ""}><span lang="${code}">${label}</span></label>`).join("")}
          </div>
        </fieldset>
        <a href="../index.html" class="menu-link mt-1">${icon("store", "size-5 text-muted")}${t("to_the_shop")}</a>
        <a href="../login.html" class="menu-link">${icon("logout", "size-5 text-muted")}${t("sign_out")}</a>
      </div>

      <div id="mockup-panel" popover class="menu fixed top-16 right-4 w-[min(20rem,calc(100vw-2rem))] space-y-3 border-2 border-dashed border-offer-400 p-4">
        <p class="font-semibold">${t("mockup_only")}</p>
        <fieldset>
          <legend class="mb-1 text-sm font-semibold text-muted">${t("view_as")}</legend>
          <div class="grid grid-cols-2 gap-2">
            ${["owner", "staff"].map((role) => `<label class="choice min-h-11 py-2"><input type="radio" name="mock-role" value="${role}" ${mock.role === role ? "checked" : ""}>${t(`role_${role}`)}</label>`).join("")}
          </div>
        </fieldset>
        <label class="flex min-h-11 items-center gap-3"><input type="checkbox" id="mock-offline" class="size-5 shrink-0" ${mock.offline ? "checked" : ""}>${t("mock_offline")}</label>
        <div id="mockup-extra" class="space-y-3"></div>
        <button type="button" data-reset class="btn btn-secondary w-full">${t("mock_reset")}</button>
      </div>

      <admin-toast></admin-toast>`;
  }
}

/* Adds page-specific controls to the mockup panel. */
const addMockupControls = (html) => document.getElementById("mockup-extra").insertAdjacentHTML("beforeend", html);
const mockupLinks = (title, links) => `
  <div>
    <p class="mb-1 text-sm font-semibold text-muted">${title}</p>
    <ul class="grid gap-1">${links.map(([href, label]) => `<li><a href="${href}" class="menu-link px-2 text-sm">${label}</a></li>`).join("")}</ul>
  </div>`;

/* ---------- Messages ---------- */
class AdminToast extends HTMLElement {
  connectedCallback() {
    this.setAttribute("role", "status");
    this.className = "pointer-events-none fixed top-20 right-4 z-40 grid max-w-[calc(100vw-2rem)] justify-items-end";
  }

  show(text, isProblem = false) {
    const chip = document.createElement("div");
    chip.className = `pointer-events-auto flex animate-slide-in items-center gap-3 rounded-control ${isProblem ? "bg-danger" : "bg-brand-600"} p-4 text-white shadow-float [&_:focus-visible]:outline-white`;
    chip.innerHTML = `
      ${isProblem ? icon("alert", "size-5 shrink-0") : `<span class="grid size-4 shrink-0 place-items-center rounded-full bg-white text-brand-600">${icon("check", "size-3 [stroke-width:4]")}</span>`}
      <span class="wrap-anywhere">${escapeHtml(text)}</span>
      <button type="button" class="-my-2.5 -mr-3.5 -ml-1.5 grid size-11 shrink-0 place-items-center rounded-control transition-opacity hover:opacity-80" aria-label="${t("close_message")}">${icon("close", "size-4 [stroke-width:3]")}</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      chip.remove();
      document.getElementById("main").focus({ preventScroll: true });
    });
    this.replaceChildren(chip);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => chip.remove(), 5000);
  }
}

customElements.define("admin-shell", AdminShell);
customElements.define("admin-toast", AdminToast);

const toast = (text, isProblem) => document.querySelector("admin-toast").show(text, isProblem);

/* ---------- Dialogs ---------- */
let dialogCount = 0;
function openDialog(html, { sheet = false } = {}) {
  const dialog = document.createElement("dialog");
  const titleId = `dialog-title-${++dialogCount}`;
  dialog.className = sheet ? "sheet" : "modal";
  dialog.setAttribute("aria-labelledby", titleId);
  dialog.innerHTML = html.replaceAll("{title-id}", titleId);
  document.body.append(dialog);
  dialog.showModal();
  dialog.addEventListener("close", () => setTimeout(() => dialog.remove(), 350));
  // While it saves, Escape does not close it, so that an error is always seen. setSaving() sets closedby="none";
  // this is for browsers that do not know closedby yet.
  dialog.addEventListener("cancel", (event) => dialog.hasAttribute("data-saving") && event.preventDefault());
  return dialog;
}

/*
 * Shows that a dialog is saving. Nothing in it can be changed or closed until the save is done.
 * The button keeps the focus (aria-disabled, not disabled), so that the focus is not lost.
 */
function setSaving(dialog, saving, button) {
  dialog.toggleAttribute("data-saving", saving);
  dialog.setAttribute("closedby", saving ? "none" : "any");
  const form = dialog.querySelector("form");
  if (saving) form.setAttribute("aria-busy", "true");
  else form.removeAttribute("aria-busy");
  dialog.querySelectorAll("fieldset, textarea, [data-close], #not-delivered").forEach((element) => (element.disabled = saving));
  if (saving) {
    button.setAttribute("aria-disabled", "true");
    button.innerHTML = `${spinner()}${t("saving")}`;
  } else {
    button.removeAttribute("aria-disabled");
  }
}

/* After a failed save: the error in the dialog, and the focus on the button that helps. */
function showSaveProblem(dialog, area, failure, button, order) {
  setSaving(dialog, false, button);
  if (failure === "conflict") {
    area.innerHTML = conflictMessage();
    const reload = area.querySelector("[data-reload]");
    reload.addEventListener("click", () => reloadAfterConflict(order));
    button.hidden = true;
    reload.focus();
  } else {
    area.innerHTML = problemBox(t("save_failed_kept"));
    button.textContent = t("try_again");
    button.focus();
  }
}

const closeButton = () =>
  `<button type="button" data-close class="icon-btn -mt-2 -mr-2" aria-label="${t("close")}">${icon("close", "size-5")}</button>`;

/* Asks before something that cannot be undone. Resolves true when the person agrees. */
function askToConfirm({ title, html, action, cancel = t("go_back"), danger = false }) {
  const dialog = openDialog(`
    <form method="dialog">
      <h2 id="{title-id}" class="text-xl font-bold">${title}</h2>
      <div class="mt-3">${html}</div>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <button value="no" class="btn btn-secondary">${cancel}</button>
        <button value="yes" class="btn ${danger ? "bg-danger text-white hover:opacity-90" : "btn-primary"}">${action}</button>
      </div>
    </form>`);
  return new Promise((resolve) => dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes")));
}

const CANCEL_REASONS = ["customer_asked", "not_home", "refused", "out_of_stock", "other"];

const spinner = () =>
  `<svg viewBox="0 0 24 24" class="size-5 animate-spin" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" opacity=".3"/><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;

const problemBox = (text) =>
  `<p class="flex items-start gap-2 rounded-control border border-danger p-3 font-semibold text-danger">${icon("alert", "size-5 shrink-0")}${text}</p>`;

/*
 * Cancels an order with a reason. Used by "Cancel order" and "Could not deliver".
 * The dialog stays open while saving. Without a connection the chosen reason is kept, so that the person can try again.
 */
function cancelWithReason(order, { title, reasons = CANCEL_REASONS, selected = "", onDone }) {
  const dialog = openDialog(`
    <form novalidate>
      <div class="flex items-start justify-between gap-3"><h2 id="{title-id}" class="text-xl font-bold">${title}</h2>${closeButton()}</div>
      <fieldset id="reasons" class="mt-3" aria-describedby="reason-error">
        <legend class="mb-3 text-muted">${t("cancel_text", { number: order.number })}</legend>
        <div class="grid gap-2">${reasons.map((reason) => `<label class="choice"><input type="radio" name="reason" value="${reason}" ${reason === selected ? "checked" : ""}>${t(`reason_${reason}`)}</label>`).join("")}</div>
      </fieldset>
      <p id="reason-error" class="error" hidden>${t("choose_reason")}</p>
      <div id="reason-problem" class="mt-3" role="alert"></div>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" data-close class="btn btn-secondary">${t("go_back")}</button>
        <button id="confirm-cancel" class="btn bg-danger text-white hover:opacity-90">${t("cancel_order")}</button>
      </div>
    </form>`);
  const form = dialog.querySelector("form");
  const button = dialog.querySelector("#confirm-cancel");
  const problem = dialog.querySelector("#reason-problem");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dialog.hasAttribute("data-saving")) return;
    const reason = form.elements.reason.value;
    dialog.querySelector("#reason-error").hidden = Boolean(reason);
    if (!reason) return dialog.querySelector("[name=reason]").focus();
    problem.innerHTML = "";
    setSaving(dialog, true, button);
    try {
      await saveOrder(order, (changed) => {
        changed.status = "cancelled";
        changed.cancelReason = reason;
        addEvent(changed, "cancelled", { reason });
      });
      setSaving(dialog, false, button);
      dialog.close();
      toast(t("cancelled_toast", { number: order.number }));
      onDone();
    } catch (failure) {
      showSaveProblem(dialog, problem, failure, button, order);
    }
  });
}

/*
 * The payment sheet: one tap chooses card or cash, a second on "Confirm paid" saves.
 * Without a connection the choice is kept, so that the person can try again.
 */
function openPaymentSheet(order, onDone) {
  const { total, cash } = orderTotals(order);
  const amounts = { card: total, cash };
  const dialog = openDialog(`
    <form novalidate>
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0"><h2 id="{title-id}" class="text-xl font-bold">${t("order_title", { number: order.number })}</h2><p class="text-muted wrap-anywhere">${escapeHtml(order.name)}</p></div>
        ${closeButton()}
      </div>
      <fieldset class="mt-4 grid gap-3" id="methods">
        <legend class="sr-only">${t("payment_method")}</legend>
        ${["card", "cash"].map((method) => `
          <label class="choice min-h-16 text-lg font-semibold"><input type="radio" name="method" value="${method}">${icon(method, "size-6 shrink-0 text-muted")}<span>${t(`pay_${method}`, { amount: money(amounts[method]) })}</span></label>`).join("")}
      </fieldset>
      <p class="mt-2 text-sm text-muted">${t("cash_rounded")}</p>
      <div id="pay-problem" class="mt-3" role="alert"></div>
      <button id="confirm-paid" class="btn btn-primary mt-3 min-h-14 w-full text-lg" disabled>${t("confirm_paid")}</button>
      <div class="my-4 border-t border-line"></div>
      <button type="button" id="not-delivered" class="btn btn-secondary min-h-14 w-full text-danger">${t("could_not_deliver")}</button>
    </form>`, { sheet: true });

  const form = dialog.querySelector("form");
  const confirm = dialog.querySelector("#confirm-paid");
  const problem = dialog.querySelector("#pay-problem");
  form.addEventListener("change", () => (confirm.disabled = false));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const method = form.elements.method.value;
    if (!method || dialog.hasAttribute("data-saving")) return;
    problem.innerHTML = "";
    setSaving(dialog, true, confirm);
    try {
      await saveOrder(order, (changed) => {
        changed.status = "delivered";
        changed.payment = { method, amount: amounts[method], by: person().name, at: new Date().toISOString() };
        addEvent(changed, "delivered", { method, amount: amounts[method] });
      });
      setSaving(dialog, false, confirm);
      dialog.close();
      toast(t("delivered_toast", { number: order.number, method: methodName(method), amount: money(amounts[method]) }));
      onDone();
    } catch (failure) {
      showSaveProblem(dialog, problem, failure, confirm, order);
    }
  });

  // "Could not deliver" is disabled while the payment is saving, so that an order is never both delivered and cancelled.
  dialog.querySelector("#not-delivered").addEventListener("click", () => {
    if (dialog.hasAttribute("data-saving")) return;
    dialog.close();
    cancelWithReason(order, { title: t("could_not_deliver"), reasons: ["not_home", "refused", "customer_asked", "other"], onDone });
  });
  return dialog;
}

/* ---------- Shared clicks and choices ---------- */
document.addEventListener("click", (event) => {
  const target = event.target;
  if (target.matches("dialog.modal, dialog.sheet")) {
    // A click on the dimmed area around a dialog closes it.
    const box = target.getBoundingClientRect();
    const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    if (outside && !target.hasAttribute("data-saving")) target.close();
    return;
  }
  const trigger = target.closest("a, button");
  if (!trigger) return;
  if (trigger.matches("[data-placeholder]")) {
    event.preventDefault();
    trigger.closest("[popover]")?.hidePopover();
    toast(t("not_in_mockup"));
  } else if (trigger.matches("[data-close]")) {
    if (!trigger.closest("dialog").hasAttribute("data-saving")) trigger.closest("dialog").close();
  } else if (trigger.matches("[data-reset]")) {
    localStorage.removeItem(ORDERS_KEY);
    sessionStorage.clear();
    location.href = location.pathname;
  }
});

document.addEventListener("change", ({ target }) => {
  if (target.name === "language") {
    localStorage.setItem(LANG_KEY, target.value);
    location.reload();
  } else if (target.name === "mock-role") {
    localStorage.setItem(ROLE_KEY, target.value);
    location.reload();
  } else if (target.id === "mock-offline") {
    if (target.checked) sessionStorage.setItem(OFFLINE_KEY, "yes");
    else sessionStorage.removeItem(OFFLINE_KEY);
  }
});
