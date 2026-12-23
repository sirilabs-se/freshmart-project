/* Shared interface parts, as standard web components. */
const ICONS = {
  alert: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.500v5M12 16h.01",
  key: "M8 20a4 4 0 100-8 4 4 0 000 8zM11 13l9-9M15.500 8.500l3 3M18.500 5.500l2 2",
  shield: "M12 3l7 3v5c0 4.500-3 8-7 10-4-2-7-5.500-7-10V6z",
  eye: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  eyeOff: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 100-6 3 3 0 000 6zM4 20L20 4",
  facebook: "M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z",
  twitter: "M23 3a10.9 10.9 0 01-3.14 1.53 4.48 4.48 0 00-7.86 3v1A10.66 10.66 0 013 4s-4 9 5 13a11.64 11.64 0 01-7 2c9 5 20 0 20-11.5a4.5 4.5 0 00-.08-.83A7.72 7.72 0 0023 3z",
  instagram: "M7 2h10a5 5 0 015 5v10a5 5 0 01-5 5H7a5 5 0 01-5-5V7a5 5 0 015-5zM12 16a4 4 0 100-8 4 4 0 000 8zM17.5 6.5h.01",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5",
  cart: "M3 4h2l2.4 11.2a1.5 1.5 0 001.5 1.2h8.3a1.5 1.5 0 001.5-1.2L20.5 8H6M9.5 20.5h.01M17 20.5h.01",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c1-4 4-5.5 7.500-5.500s6.500 1.500 7.500 5.500",
  pin: "M12 21s7-6.200 7-11.500a7 7 0 10-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  heart: "M12 20s-8-4.800-8-10.600A4.400 4.400 0 0112 7a4.400 4.400 0 018 2.400C20 15.200 12 20 12 20z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  filter: "M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM8 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  chevron: "M9 5l7 7-7 7",
  star: "M12 2.800l2.800 5.900 6.400.8-4.700 4.400 1.200 6.400L12 17.200l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.8z",
  truck: "M3 6h11v10H3zM14 9.500h4l3 3.500v3h-7zM7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.500 2",
  bag: "M5 8h14l1 12.500H4zM8.500 10.500V7a3.500 3.500 0 017 0v3.500",
  list: "M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.01M4.500 12h.01M4.500 17.500h.01",
  down: "M6 9l6 6 6-6",
  check: "M5 12.500l4.500 4.500L19 7.500",
  dot: "M12 13a1 1 0 100-2 1 1 0 000 2z",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
};

const icon = (name, className = "size-6") =>
  `<svg viewBox="0 0 24 24" class="${className}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${ICONS[name]}"/></svg>`;

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const pageParams = new URLSearchParams(location.search);
const homePage = session.user ? "home.html" : "index.html";

/* Seedling icon: Font Awesome Free 6.4.0, https://fontawesome.com, licence CC BY 4.0 */
const logoMark = (className) =>
  `<svg viewBox="0 0 512 512" class="${className}" aria-hidden="true" focusable="false"><path fill="currentColor" d="M512 32c0 113.6-84.6 207.5-194.2 222c-7.1-53.4-30.6-101.6-65.3-139.3C290.8 46.3 364 0 448 0h32c17.7 0 32 14.3 32 32zM0 96C0 78.3 14.3 64 32 64H64c123.7 0 224 100.3 224 224v32V480c0 17.7-14.3 32-32 32s-32-14.3-32-32V320C100.3 320 0 219.7 0 96z"/></svg>`;

const logo = (onDark = false) => `
  <a href="${homePage}" class="flex min-h-11 w-fit shrink-0 items-center gap-3 rounded-control ${onDark ? "text-white" : "text-brand-800"}">
    <span class="grid size-10 shrink-0 place-items-center rounded-control md:size-12 ${onDark ? "bg-white text-brand-800" : "bg-brand-800 text-white"}">
      ${logoMark("size-5")}
    </span>
    <span>
      <span class="block text-lg font-bold leading-tight md:text-2xl md:leading-7">FreshMart</span>
      <span class="hidden text-xs md:block ${onDark ? "text-brand-100" : "text-muted"}">Fresh • Organic • Local</span>
    </span>
  </a>`;

/* Redraws an element without losing the keyboard position inside it. */
function redraw(element, html) {
  const key = element.contains(document.activeElement) && document.activeElement.dataset.focus;
  const [action, id] = (key || "").split(":");
  element.innerHTML = html;
  if (!key) return;
  const target =
    element.querySelector(`[data-focus="${key}"]`) ||
    element.querySelector(`[data-focus="${action === "add" ? "inc" : "add"}:${id}"]`) ||
    element.querySelector("[data-focus-fallback]");
  target?.focus();
}

function quantityControl(product, quantity) {
  const name = escapeHtml(product.name);
  return `
    <div class="stepper" role="group" aria-label="Quantity of ${name}">
      <button type="button" data-cart="dec" data-id="${product.id}" data-focus="dec:${product.id}" aria-label="Remove one ${name}">${icon("minus", "size-5")}</button>
      <span class="min-w-6 text-center font-semibold tabular-nums">${quantity}</span>
      <button type="button" data-cart="inc" data-id="${product.id}" data-focus="inc:${product.id}" aria-label="Add one more ${name}">${icon("plus", "size-5")}</button>
    </div>`;
}

const stars = ({ rating, reviews }) => {
  const row = (className) => `<span class="flex w-max ${className}">${icon("star", "size-4 fill-current stroke-0!").repeat(5)}</span>`;
  return `
    <p class="mt-1.5 flex items-center gap-1.5 text-sm text-muted">
      <span class="sr-only">Rated ${rating} out of 5, ${reviews} reviews</span>
      <span class="relative" aria-hidden="true">
        ${row("text-line")}
        <span class="absolute inset-y-0 left-0 overflow-hidden" style="width: ${(rating / 5) * 100}%">${row("text-offer-400")}</span>
      </span>
      <span aria-hidden="true">(${reviews})</span>
    </p>`;
};

const priceText = ({ price, was }) => `
  <span class="${was ? "text-offer-800" : ""}">${was ? `<span class="sr-only">Now </span>` : ""}${formatPrice(price)}</span>
  ${was ? `<span class="block text-sm font-normal text-muted sm:inline"><span class="sr-only">Was </span><s>${formatPrice(was)}</s></span>` : ""}`;

const productLink = ({ id, name }) =>
  `<a href="product.html?id=${id}" class="rounded-sm after:absolute after:inset-0">${name}</a>`;

/* <product-card product="apples" note="You buy this every 2 weeks"> */
class ProductCard extends HTMLElement {
  connectedCallback() {
    if (this.product) return;
    this.product = findProduct(this.getAttribute("product"));
    this.className = "group relative flex h-full overflow-hidden rounded-card border border-line bg-white transition duration-300 ease-soft hover:border-brand-200 hover:shadow-card";
    this.innerHTML = this.template(this.product);
    this.update();
    this.onCartChange = (event) => [null, this.product.id].includes(event.detail.id) && this.update();
    document.addEventListener("cart:change", this.onCartChange);
  }

  disconnectedCallback() {
    document.removeEventListener("cart:change", this.onCartChange);
  }

  template(product) {
    const { id, name, size, price, was, compare, origin, organic } = product;
    const note = this.getAttribute("note");
    const isSaved = saved.ids.has(id);
    const badge = was
      ? `<span class="rounded-full bg-offer-400 px-2.5 py-1 text-xs font-bold text-ink">Save ${Math.round((1 - price / was) * 100)}%</span>`
      : organic
        ? `<span class="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">Organic</span>`
        : "";
    return `
      <div class="flex min-w-0 grow flex-col">
        <div class="relative">
          ${productImage(id, "aspect-square w-full px-4 pt-9 pb-3 transition-transform duration-500 ease-soft group-hover:scale-105 sm:p-7")}
          <div class="absolute left-3 top-3">${badge}</div>
        </div>
        <div class="flex grow flex-col p-3 pt-0 sm:p-4 sm:pt-0">
          <h3 class="font-semibold leading-snug">${productLink(product)}</h3>
          <p class="mt-0.5 text-sm text-muted">${size}, ${origin}</p>
          ${note ? `<p class="mt-0.5 text-sm font-medium text-brand-800">${escapeHtml(note)}</p>` : ""}
          ${stars(product)}
          <p class="pt-2 text-lg font-bold tabular-nums">${priceText(product)}</p>
          <p class="text-sm text-muted tabular-nums">${compare}</p>
          <div class="relative z-10 mt-auto pt-3" data-action></div>
        </div>
      </div>
      <button type="button" data-save="${id}" aria-pressed="${isSaved}" aria-label="Save ${name}"
        class="icon-btn absolute! right-1.5 top-1.5 z-10 text-brand-800 aria-pressed:[&_svg]:fill-current">${icon("heart")}</button>`;
  }

  update() {
    const { id, name } = this.product;
    const quantity = cart.quantity(id);
    redraw(
      this.querySelector("[data-action]"),
      quantity
        ? quantityControl(this.product, quantity)
        : `<button type="button" class="btn btn-primary w-full" data-cart="inc" data-id="${id}" data-focus="add:${id}" aria-label="Add ${name} to cart">${icon("plus", "size-5")}Add</button>`,
    );
  }
}

/* A small card, for things bought before. */
class ProductTile extends ProductCard {
  template(product) {
    return `
      <div class="flex min-w-0 grow flex-col p-3 text-center">
        ${productImage(product.id, "mx-auto size-20 transition-transform duration-500 ease-soft group-hover:scale-105")}
        <h3 class="mt-2 text-sm font-semibold leading-snug">${productLink(product)}</h3>
        <p class="text-sm text-muted">${product.size}</p>
        <p class="mt-1 font-bold tabular-nums">${formatPrice(product.price)}</p>
        <div class="relative z-10 mt-auto pt-3" data-action></div>
      </div>`;
  }
}

/* A wide card, for offers. */
class ProductDeal extends ProductCard {
  template(product) {
    return `
      <div class="grid min-w-0 grow grid-cols-[2fr_3fr] items-center gap-4 p-4">
        ${productImage(product.id, "w-full transition-transform duration-500 ease-soft group-hover:scale-105")}
        <div class="flex h-full min-w-0 flex-col">
          <p class="w-fit rounded-full bg-offer-400 px-2.5 py-1 text-xs font-bold text-ink">Save ${formatPrice(product.was - product.price)}</p>
          <h3 class="mt-2 text-lg font-bold leading-snug">${productLink(product)}</h3>
          <p class="text-sm text-muted">${product.size}, ${product.origin}</p>
          <p class="mt-1 text-lg font-bold tabular-nums">${priceText(product)}</p>
          <p class="text-sm text-muted tabular-nums">${product.compare}</p>
          <div class="relative z-10 mt-auto pt-3" data-action></div>
        </div>
      </div>`;
  }
}

/* <product-image product="milk" class="size-20"> */
class ProductImage extends HTMLElement {
  connectedCallback() {
    this.innerHTML = productImage(this.getAttribute("product"), "size-full");
  }
}

class CategoryTiles extends HTMLElement {
  connectedCallback() {
    const pictures = { produce: "carrots", meat: "salmon", dairy: "milk", bakery: "bread", pantry: "coffee", beverages: "juice", frozen: "peas", organic: "spinach", deals: "strawberries" };
    this.innerHTML = `
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-9">
        ${SECTIONS.map(({ id, name }) => `
          <li class="max-sm:last:col-span-2"><a href="products.html?category=${id}" class="group flex h-full items-center gap-2 rounded-card border border-line bg-white p-2.5 text-sm font-semibold leading-tight transition duration-300 ease-soft hover:border-brand-200 hover:shadow-card active:scale-[0.98] sm:flex-col sm:p-4 sm:text-center">
            ${productImage(pictures[id], "size-12 shrink-0 transition-transform duration-500 ease-soft group-hover:scale-110 sm:size-16")}
            <span>${name}${session.user ? `<span class="mt-1 block text-xs font-normal text-muted">${CATEGORY_NOTES[id]}</span>` : ""}</span>
          </a></li>`).join("")}
      </ul>`;
  }
}

const ACCOUNT_LINKS = [["profile.html", "Profile"], ["orders.html", "Orders"], ["lists.html", "Shopping lists"], ["addresses.html", "Addresses"]];

const avatar = ({ firstName, lastName }) =>
  `<span class="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800" aria-hidden="true">${escapeHtml(firstName[0] + lastName[0])}</span>`;

const accountMenu = (user) => `
  <button type="button" popovertarget="account" class="flex min-h-11 items-center gap-2 rounded-control px-1 text-left text-sm transition-colors hover:bg-brand-50 sm:px-2">
    ${avatar(user)}
    <span class="sr-only xl:not-sr-only"><span class="block font-semibold">Hi, ${escapeHtml(user.firstName)}</span><span class="block text-xs text-muted">${user.membership}</span></span>
    ${icon("down", "hidden size-4 lg:block")}
  </button>
  <div id="account" popover class="inset-auto m-0 w-64 rounded-card border border-line bg-white p-2 text-ink shadow-float open:animate-enter">
    <p class="border-b border-line px-3 pb-3 pt-2"><span class="block font-bold">${escapeHtml(`${user.firstName} ${user.lastName}`)}</span><span class="wrap-anywhere text-sm text-muted">${escapeHtml(user.email)}</span></p>
    <ul class="pt-2">
      ${ACCOUNT_LINKS.map(([href, label]) => `<li><a href="${href}" class="flex min-h-11 items-center rounded-control px-3 transition-colors hover:bg-brand-50">${label}</a></li>`).join("")}
      <li><button type="button" data-sign-out class="flex min-h-11 w-full items-center rounded-control px-3 text-left font-semibold text-brand-800 transition-colors hover:bg-brand-50">Sign out</button></li>
    </ul>
  </div>`;

class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.draw();
    document.addEventListener("cart:change", () => this.update(true));
    document.addEventListener("account:change", () => this.draw());
  }

  draw() {
    const isListing = location.pathname.endsWith("products.html") && !pageParams.has("q");
    const current = isListing ? (pageParams.get("category") ?? "produce") : null;
    const categoryLinks = (className) =>
      SECTIONS.map(({ id, name }) =>
        `<li><a href="products.html?category=${id}" ${id === current ? 'aria-current="page"' : ""} class="${className}">${name}</a></li>`).join("");

    const deliveryText = `${icon("pin", "size-5 shrink-0 text-brand-800")}
      <span class="min-w-0"><span class="block text-muted">Deliver to</span><span class="block max-w-40 truncate font-semibold">${addresses.items.length ? escapeHtml(addresses.default().street) : "Add an address"}</span></span>`;

    this.className = "sticky -top-9 z-30 block border-b border-line bg-white";
    this.innerHTML = `
      <a href="#main" class="skip-link">Skip to content</a>
      <header>
        <div class="bg-brand-800 text-white lg:bg-brand-900">
          <div class="shell flex h-9 items-center justify-between gap-4 text-xs sm:text-sm">
            <p class="flex items-center gap-2">${icon("truck", "size-4")}Free delivery from ${FREE_DELIVERY_FROM} SEK</p>
            <p class="flex items-center gap-2">${icon("clock", "size-4")}<span><span class="max-sm:sr-only">Open </span>07:00–22:00</span></p>
          </div>
        </div>
        <div class="shell flex items-center gap-2 py-2.5 lg:gap-6 lg:py-4">
          <button type="button" class="icon-btn -ml-2.5 lg:hidden" data-open="menu" aria-haspopup="dialog" aria-label="Open menu">${icon("menu")}</button>
          ${logo()}
          <search-box input-id="search-wide" class="hidden grow lg:block"></search-box>
          <div class="ml-auto flex items-center gap-1">
            ${session.user ? `<button type="button" data-delivery aria-haspopup="dialog" class="hidden min-h-11 items-center gap-2 rounded-control px-3 text-left text-sm transition-colors hover:bg-brand-50 lg:flex">${deliveryText}</button>` : ""}
            ${session.user ? accountMenu(session.user) : `<a href="login.html" class="icon-btn sm:flex! sm:w-auto! sm:gap-2 sm:px-3">${icon("user")}<span class="sr-only font-semibold sm:not-sr-only">Sign in</span></a>`}
            <button type="button" class="btn btn-primary px-4" data-open="cart" aria-haspopup="dialog">
              <span class="relative">${icon("cart")}<span data-cart-count></span></span>
              <span data-cart-total class="hidden whitespace-nowrap tabular-nums sm:inline"></span>
              <span data-cart-label class="sr-only"></span>
            </button>
          </div>
        </div>
        <div class="shell pb-3 lg:hidden"><search-box input-id="search-narrow"></search-box></div>
        <nav aria-label="Categories" class="hidden bg-brand-800 lg:block [&_:focus-visible]:-outline-offset-4 [&_:focus-visible]:outline-white">
          <ul class="shell flex gap-1 *:first:-ml-3">${categoryLinks("relative flex min-h-11 items-center rounded-control px-3 font-medium text-brand-100 transition-colors hover:bg-brand-700 hover:text-white aria-[current=page]:text-white after:absolute after:inset-x-3 after:bottom-0 after:h-0.75 after:origin-left after:scale-x-0 after:rounded-full after:bg-offer-400 after:transition-transform after:duration-300 after:ease-soft hover:after:scale-x-100 aria-[current=page]:after:scale-x-100")}</ul>
        </nav>
      </header>

      <dialog id="menu" class="panel panel-left" aria-label="Menu">
        <div class="flex h-full flex-col overflow-y-auto">
          <div class="flex items-center justify-between border-b border-line px-4 py-2.5">
            ${logo()}
            <button type="button" class="icon-btn" data-close aria-label="Close menu">${icon("close")}</button>
          </div>
          <nav aria-label="Menu" class="p-4">
            <ul>${categoryLinks("flex min-h-12 items-center rounded-control px-3 text-lg font-semibold transition-colors hover:bg-brand-50 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-800")}</ul>
            ${session.user ? `<button type="button" data-delivery aria-haspopup="dialog" class="mt-4 flex min-h-14 w-full items-center gap-3 rounded-control bg-brand-50 px-3 text-left text-sm transition-colors hover:bg-brand-100">${deliveryText}</button>` : ""}
            <ul class="mt-4 border-t border-line pt-4">
              ${(session.user ? ACCOUNT_LINKS : [["login.html", "Sign in"], ["register.html", "Create account"]])
                .map(([href, label]) => `<li><a href="${href}" class="flex min-h-11 items-center rounded-control px-3 transition-colors hover:bg-brand-50">${label}</a></li>`).join("")}
            </ul>
          </nav>
        </div>
      </dialog>`;

    this.update();
    this.querySelector("#account")?.addEventListener("beforetoggle", (event) => this.placeAccountMenu(event.target));
  }

  placeAccountMenu(menu) {
    const button = this.querySelector("[popovertarget]").getBoundingClientRect();
    menu.style.top = `${button.bottom + 8}px`;
    menu.style.right = `${document.documentElement.clientWidth - button.right}px`;
  }

  update(animate = false) {
    const { count, subtotal } = cart.totals();
    this.querySelector("[data-cart-count]").innerHTML = count
      ? `<span class="absolute -right-3 -top-2.5 grid h-5 min-w-5 place-items-center rounded-full bg-offer-400 px-1 text-xs font-bold tabular-nums text-ink ${animate ? "animate-bump" : ""}">${count}</span>`
      : "";
    this.querySelector("[data-cart-total]").textContent = formatPrice(subtotal);
    this.querySelector("[data-cart-total]").classList.toggle("ml-2", count > 0);
    this.querySelector("[data-cart-label]").textContent = `, ${count} ${count === 1 ? "item" : "items"}, open cart`;
  }
}

const cartLine = ({ product, quantity }) => `
  <li class="grid grid-cols-[4.5rem_1fr_auto] gap-x-4 py-4">
    <span class="row-span-2 self-start rounded-control bg-tile p-2">${productImage(product.id, "w-full")}</span>
    <div>
      <a href="product.html?id=${product.id}" class="font-semibold hover:underline">${product.name}</a>
      <p class="text-sm text-muted">${product.size}, ${formatPrice(product.price)} each</p>
    </div>
    <p class="text-right font-semibold tabular-nums">${formatPrice(product.price * quantity)}</p>
    <div class="col-span-2 mt-2 flex items-center justify-between">
      <div class="w-32">${quantityControl(product, quantity)}</div>
      <button type="button" class="icon-btn text-muted hover:text-danger" data-cart="remove" data-id="${product.id}" data-focus="remove:${product.id}" aria-label="Remove ${product.name}">${icon("trash", "size-5")}</button>
    </div>
  </li>`;

/* A line that cannot be changed, for checkout and orders. */
const orderLine = ({ product, quantity }) => `
  <li class="flex items-center gap-4 py-3">
    <span class="size-14 shrink-0 rounded-control bg-tile p-1.5">${productImage(product.id, "size-full")}</span>
    <span class="min-w-0 grow"><a href="product.html?id=${product.id}" class="font-semibold hover:underline">${product.name}</a><span class="block text-sm text-muted">${quantity} × ${formatPrice(product.price)}</span></span>
    <span class="font-semibold tabular-nums">${formatPrice(product.price * quantity)}</span>
  </li>`;

const totalsList = ({ subtotal, discount, delivery, total }) => `
  <dl class="grid grid-cols-2 gap-y-1.5 tabular-nums [&_dd]:text-right">
    <dt class="text-muted">Subtotal</dt><dd>${formatPrice(subtotal)}</dd>
    ${discount ? `<dt class="text-muted">Discount</dt><dd class="font-semibold text-offer-800">−${formatPrice(discount)}</dd>` : ""}
    <dt class="text-muted">Delivery</dt><dd>${delivery ? formatPrice(delivery) : "Free"}</dd>
    <dt class="pt-1 text-lg font-bold">Total</dt><dd class="pt-1 text-lg font-bold">${formatPrice(total)}</dd>
  </dl>`;

const deliveryProgress = ({ subtotal, untilFree }) => `
  <p class="text-sm">${untilFree ? `Add <strong class="tabular-nums">${formatPrice(untilFree)}</strong> more for free delivery` : "<strong>You have free delivery</strong>"}</p>
  <progress class="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full bg-brand-200 [&::-moz-progress-bar]:bg-brand-800 [&::-webkit-progress-bar]:bg-brand-200 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand-800 [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:duration-500"
    max="${FREE_DELIVERY_FROM}" value="${Math.min(subtotal, FREE_DELIVERY_FROM)}" aria-label="Progress to free delivery"></progress>`;

/* The same empty message is used for the cart, orders, lists and addresses. */
const emptyState = ({ picture, title, text, href, action }) => `
  <div class="grid place-content-center justify-items-center gap-2 p-8 text-center sm:p-12">
    ${productImage(picture, "size-36")}
    <p class="text-lg font-bold">${title}</p>
    <p class="max-w-72 text-muted">${text}</p>
    ${href ? `<a href="${href}" class="btn btn-primary mt-4">${action}</a>` : ""}
  </div>`;

const EMPTY_CART = { picture: "carrots", title: "Your cart is empty", text: "Add something fresh and it will show up here.", href: "products.html?category=produce", action: "Shop fresh produce" };

class CartDrawer extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<dialog id="cart" class="panel panel-right" aria-labelledby="cart-title"><div class="flex h-full flex-col" data-body></div><p id="cart-status" role="status" class="sr-only"></p></dialog>`;
    this.body = this.querySelector("[data-body]");
    this.update();
    document.addEventListener("cart:change", () => this.update());
  }

  update() {
    const totals = cart.totals();
    const heading = `
      <div class="flex items-center justify-between border-b border-line py-2.5 pl-5 pr-3">
        <h2 id="cart-title" class="text-xl font-bold">Your cart</h2>
        <button type="button" class="icon-btn" data-close data-focus-fallback aria-label="Close cart">${icon("close")}</button>
      </div>`;
    redraw(this.body, totals.count
      ? `${heading}
        <div class="bg-brand-50 px-5 py-4">${deliveryProgress(totals)}</div>
        <ul class="grow divide-y divide-line overflow-y-auto overscroll-contain px-5">${cart.lines().map(cartLine).join("")}</ul>
        <div class="border-t border-line p-5">
          ${totalsList(totals)}
          <a href="checkout.html" class="btn btn-primary mt-4 w-full">Go to checkout</a>
          <a href="cart.html" class="btn mt-1 w-full text-brand-800 hover:bg-brand-50">View cart</a>
        </div>`
      : `${heading}<div class="grid grow">${emptyState(EMPTY_CART)}</div>`);
  }
}

class AccountNav extends HTMLElement {
  connectedCallback() {
    const page = location.pathname.split("/").pop();
    const current = page === "order.html" ? "orders.html" : page;
    this.innerHTML = `
      <nav aria-label="Account" class="lg:sticky lg:top-36">
        <ul class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
          ${ACCOUNT_LINKS.map(([href, label]) => `<li><a href="${href}" ${href === current ? 'aria-current="page"' : ""} class="flex min-h-11 items-center justify-center rounded-control border border-line bg-white px-4 font-medium transition-colors hover:border-brand-800 aria-[current=page]:border-brand-800 aria-[current=page]:bg-brand-800 aria-[current=page]:text-white lg:justify-start">${label}</a></li>`).join("")}
        </ul>
      </nav>`;
  }
}

/* Header for the sign-in pages: <auth-header href="register.html" action="Create account"> */
class AuthHeader extends HTMLElement {
  connectedCallback() {
    this.className = "block border-b border-line bg-white";
    this.innerHTML = `
      <a href="#main" class="skip-link">Skip to content</a>
      <header class="shell flex items-center justify-between gap-4 py-3">
        ${logo()}
        <div class="flex items-center gap-2">
          <a href="help.html" class="hidden min-h-11 items-center px-3 text-sm text-muted transition-colors hover:text-brand-800 sm:flex">Need help?</a>
          <a href="${this.getAttribute("href")}" class="btn btn-primary">${this.getAttribute("action")}</a>
        </div>
      </header>`;
  }
}

/* Green side of the sign-in pages: <auth-aside heading="" text="" points="One|Two|Three">, with an optional action or note. */
class AuthAside extends HTMLElement {
  connectedCallback() {
    const get = (name) => this.getAttribute(name);
    this.className = "relative hidden flex-col items-center justify-center overflow-hidden bg-brand-800 bg-linear-to-br from-brand-800 to-brand-600 p-8 text-center text-white md:flex [&_:focus-visible]:outline-white";
    this.innerHTML = `
      <span class="absolute -right-12 -top-12 size-24 rounded-full bg-white/5"></span>
      <span class="absolute -bottom-10 -left-10 size-20 rounded-full bg-white/5"></span>
      <span class="grid size-16 place-items-center rounded-full bg-white text-brand-800">${get("icon") ? icon(get("icon"), "size-7") : logoMark("size-7")}</span>
      <p class="mt-5 text-3xl font-bold tracking-tight text-balance">${get("heading")}</p>
      <p class="mt-3 max-w-sm text-brand-100 text-balance">${get("text")}</p>
      <ul class="mt-6 space-y-3 text-left">${get("points").split("|").map((point) => `<li class="flex items-center gap-3"><span class="grid size-4 shrink-0 place-items-center rounded-full bg-offer-400 text-brand-900">${icon("check", "size-3 [stroke-width:4]")}</span>${point}</li>`).join("")}</ul>
      ${get("action") ? `
        <div class="mt-7 w-full max-w-sm rounded-card bg-brand-700 p-4">
          <p class="mb-3 text-sm">${get("action-text")}</p>
          <a href="${get("href")}" class="btn w-full bg-offer-400 text-ink hover:opacity-90">${get("action")}</a>
        </div>` : ""}
      ${get("note") ? `
        <div class="mt-7 w-full max-w-sm rounded-card bg-brand-700 p-4 text-sm">
          <p class="mb-2 flex items-center justify-center gap-2 font-semibold">${icon("shield", "size-4")}${get("note-title")}</p>
          <p class="text-brand-100">${get("note")}</p>
        </div>` : ""}`;
  }
}

/* The fields of an address form. The prefix keeps ids unique when a page has more than one. */
function addressFields(prefix = "") {
  const field = ({ name, label, empty, wide, hint, attributes = "" }) => {
    const id = prefix + name;
    return `
      <div class="${wide ? "sm:col-span-2" : ""}">
        <label for="${id}" class="label">${label}${empty ? "" : ` <span class="font-normal text-muted">(optional)</span>`}</label>
        ${hint ? `<p id="${id}-hint" class="mb-1.5 text-sm text-muted">${hint}</p>` : ""}
        <input id="${id}" name="${name}" type="text" ${empty ? `required data-empty="${empty}"` : ""} ${attributes} aria-describedby="${hint ? `${id}-hint ` : ""}${id}-error" class="field">
        <p id="${id}-error" class="error" hidden></p>
      </div>`;
  };
  return [
    { name: "label", label: "Name", empty: "Give the address a name", wide: true, hint: "For example Home or Work" },
    { name: "street", label: "Street and number", empty: "Enter the street and number", wide: true, attributes: 'autocomplete="address-line1"' },
    { name: "details", label: "Floor or door code", wide: true, attributes: 'autocomplete="address-line2"' },
    { name: "postcode", label: "Postcode", empty: "Enter the postcode", attributes: 'autocomplete="postal-code" inputmode="numeric" data-rule="postcode"' },
    { name: "city", label: "City", empty: "Enter the city", attributes: 'autocomplete="address-level2"' },
  ].map(field).join("");
}

/* Asks before something is deleted. Returns a promise that is true when the person agrees. */
function askToConfirm({ title, text, action }) {
  const dialog = document.createElement("dialog");
  dialog.className = "modal";
  dialog.setAttribute("aria-labelledby", "confirm-title");
  dialog.setAttribute("aria-describedby", "confirm-text");
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="confirm-title" class="text-xl font-bold">${escapeHtml(title)}</h2>
      <p id="confirm-text" class="mt-2 text-muted">${escapeHtml(text)}</p>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <button class="btn btn-secondary">Keep</button>
        <button value="yes" class="btn bg-danger text-white hover:opacity-90">${escapeHtml(action)}</button>
      </div>
    </form>`;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "yes");
      setTimeout(() => dialog.remove(), 300);
    }));
}

class SiteFooter extends HTMLElement {
  connectedCallback() {
    // On phones a link group opens on tap. From sm it is a plain heading with a list that is always shown.
    const group = (title, links, id) => `
      <div class="group border-t border-brand-700 sm:border-0">
        <h2 class="font-bold text-white">
          <button type="button" aria-expanded="false" aria-controls="${id}" class="flex min-h-11 w-full items-center justify-between sm:hidden">${title}${icon("down", "size-5 transition-transform group-data-open:rotate-180")}</button>
          <span class="hidden sm:block">${title}</span>
        </h2>
        <ul id="${id}" class="hidden pb-3 group-data-open:block sm:block sm:pb-0 sm:pt-1">${links.map(([href, label]) => `<li><a href="${href}" class="flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline sm:min-h-9 sm:text-sm">${label}</a></li>`).join("")}</ul>
      </div>`;
    this.className = "mt-10 block bg-brand-900 text-brand-100 [&_:focus-visible]:outline-white";
    this.innerHTML = `
      <footer class="shell grid pb-3 pt-6 sm:grid-cols-[2fr_1fr_1fr] sm:gap-x-6 sm:pt-8">
        <div class="pb-4">
          ${logo(true)}
          <p class="mt-3 max-w-sm text-sm">Groceries delivered across Stockholm, every day from 07:00 to 22:00. Delivery is free from ${FREE_DELIVERY_FROM} SEK.</p>
          <ul class="-ml-2.5 mt-1 flex gap-1">${[["facebook", "Facebook"], ["twitter", "Twitter"], ["instagram", "Instagram"]].map(([id, name]) => `<li><a href="${id}.html" aria-label="FreshMart on ${name}" class="grid size-11 place-items-center rounded-control transition-colors hover:bg-brand-800 hover:text-white">${icon(id, "size-5")}</a></li>`).join("")}</ul>
        </div>
        ${group("Your account", ACCOUNT_LINKS.toSpliced(2, 0, ["order.html", "Track orders"]), "footer-account")}
        ${group("Customer service", [["contact.html", "Contact us"], ["delivery.html", "Delivery"], ["returns.html", "Returns"], ["faq.html", "Questions and answers"], ["help.html", "Help center"]], "footer-service")}
        <div class="flex flex-col gap-x-6 border-t border-brand-700 pt-3 text-sm sm:col-span-3 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p>© 2026 FreshMart. All rights reserved.</p>
          <ul class="flex flex-wrap gap-x-6">${[["privacy.html", "Privacy policy"], ["terms.html", "Terms of service"], ["cookies.html", "Cookie policy"]].map(([href, label]) => `<li><a href="${href}" class="flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline">${label}</a></li>`).join("")}</ul>
        </div>
      </footer>`;

    this.addEventListener("click", (event) => {
      const button = event.target.closest("[aria-expanded]");
      if (!button) return;
      const open = button.closest(".group").toggleAttribute("data-open");
      button.setAttribute("aria-expanded", open);
    });
  }
}

/* Short messages at the top right, below the header, also read out by screen readers. */
class ToastMessage extends HTMLElement {
  connectedCallback() {
    this.setAttribute("role", "status");
    this.setAttribute("popover", "manual");
    this.className = "pointer-events-none fixed inset-auto right-4 m-0 max-w-[calc(100vw-2rem)] justify-items-end overflow-visible bg-transparent open:grid *:[grid-area:1/1]";
  }

  /* One message at a time: a new one slides in over the old one and replaces it. */
  show(text, isProblem = false) {
    const header = document.querySelector("site-header");
    this.style.top = `${Math.max(header?.getBoundingClientRect().bottom ?? 0, 0) + 12}px`;
    if (!this.matches(":popover-open") || document.querySelector("dialog[open]")) {
      this.hidePopover();
      this.showPopover(); // The popover layer keeps it above an open dialog.
    }

    const chip = document.createElement("div");
    chip.className = `pointer-events-auto flex animate-slide-in items-center gap-3 rounded-control ${isProblem ? "bg-danger" : "bg-brand-600"} p-4 text-white shadow-float [&_:focus-visible]:-outline-offset-4 [&_:focus-visible]:outline-white`;
    chip.innerHTML = `
      ${isProblem ? icon("alert", "size-5 shrink-0") : `<span class="grid size-4 shrink-0 place-items-center rounded-full bg-white text-brand-600">${icon("check", "size-3 [stroke-width:4]")}</span>`}
      <span class="wrap-anywhere">${escapeHtml(text)}</span>
      <button type="button" class="-my-2.5 -mr-3.5 -ml-1.5 grid size-11 shrink-0 place-items-center rounded-control transition-opacity hover:opacity-80" aria-label="Close message">${icon("close", "size-4 [stroke-width:3]")}</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      this.dismiss(chip);
      document.getElementById("main")?.focus({ preventScroll: true });
    });
    chip.addEventListener("animationend", () => {
      chip.classList.remove("animate-slide-in");
      while (chip.previousElementSibling) chip.previousElementSibling.remove();
    }, { once: true });
    this.append(chip);

    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.dismiss(chip), 5000);
  }

  dismiss(chip) {
    const remove = () => {
      chip.remove();
      if (!this.children.length) this.hidePopover();
    };
    chip.classList.replace("animate-slide-in", "animate-slide-out") || chip.classList.add("animate-slide-out");
    chip.addEventListener("animationend", remove, { once: true });
  }
}

customElements.define("product-card", ProductCard);
customElements.define("product-tile", ProductTile);
customElements.define("product-deal", ProductDeal);
customElements.define("product-image", ProductImage);
customElements.define("category-tiles", CategoryTiles);
customElements.define("site-header", SiteHeader);
customElements.define("cart-drawer", CartDrawer);
customElements.define("account-nav", AccountNav);
customElements.define("auth-header", AuthHeader);
customElements.define("auth-aside", AuthAside);
customElements.define("site-footer", SiteFooter);
customElements.define("toast-message", ToastMessage);

const toast = (text, isProblem) => document.querySelector("toast-message").show(text, isProblem);

// Linked, but not part of this mockup. Remove this list and its check below when they are built.
const PLACEHOLDER_PAGES = ["contact.html", "delivery.html", "returns.html", "faq.html", "help.html", "terms.html", "privacy.html", "cookies.html", "facebook.html", "twitter.html", "instagram.html"];

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("button, a");
  if (!trigger) {
    // A click on the dimmed area around a panel closes it.
    if (event.target.matches("dialog.panel, dialog.modal")) {
      const box = event.target.getBoundingClientRect();
      const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
      if (outside) event.target.close();
    }
    return;
  }

  const { cart: action, id, save, open, addAll } = trigger.dataset;
  if (action) {
    const { name } = findProduct(id);
    const next = { inc: cart.quantity(id) + 1, dec: cart.quantity(id) - 1, remove: 0 }[action];
    const inCartPanel = Boolean(trigger.closest("#cart")); // Before the panel is redrawn.
    cart.setQuantity(id, next);
    const isFirst = action === "inc" && next === 1;
    const text = isFirst ? `${name} added to cart` : next > 0 ? `${name}: ${cart.quantity(id)} in cart` : `${name} removed from cart`;
    // In the open cart panel the change is visible, so it is only read out. A message outside an open dialog is not.
    if (inCartPanel) document.getElementById("cart-status").textContent = text;
    else toast(text);
  } else if (save) {
    const isSaved = saved.toggle(save);
    trigger.setAttribute("aria-pressed", isSaved);
    toast(`${findProduct(save).name} ${isSaved ? "saved" : "no longer saved"}`);
  } else if (addAll) {
    // For example "milk bread", or with quantities "milk:2 bread:1".
    const items = Object.fromEntries(addAll.split(" ").map((item) => item.split(":")).map(([productId, quantity = 1]) => [productId, Number(quantity)]));
    const before = cart.totals().count;
    cart.addAll(items);
    const added = cart.totals().count - before;
    toast(added ? `${added} ${added === 1 ? "item" : "items"} added to cart` : "You already have the most you can order");
  } else if ("signOut" in trigger.dataset) {
    session.signOut();
    location.href = "index.html";
  } else if (open) {
    document.getElementById(open).showModal();
  } else if ("close" in trigger.dataset) {
    trigger.closest("dialog").close();
  } else if (trigger.href) {
    const page = trigger.pathname.split("/").pop();
    if (PLACEHOLDER_PAGES.includes(page)) {
      event.preventDefault();
      toast("This page is not part of the mockup");
    }
  }
});
