/* Shop logic only: no HTML or styling here. */
const FREE_DELIVERY_FROM = 500;
const DELIVERY_FEE = 49;
const CART_KEY = "freshmart-cart";
const SAVED_KEY = "freshmart-saved";
const SESSION_KEY = "freshmart-session";
const PROMO_KEY = "freshmart-promo";
const ORDERS_KEY = "freshmart-orders";
const CANCELLED_KEY = "freshmart-cancelled";
const ADDRESSES_KEY = "freshmart-addresses";
const LISTS_KEY = "freshmart-lists";

const SECTIONS = [...CATEGORIES, ...COLLECTIONS];

const findProduct = (id) => PRODUCTS.find((product) => product.id === id);
const formatPrice = (amount) => `${amount.toFixed(2)} SEK`;

function readStored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage can be blocked. The page still works until it is reloaded. */
  }
}

/* The header listens to this, to show the current name and address. */
const accountChanged = () => document.dispatchEvent(new CustomEvent("account:change"));

const session = {
  user: readStored(SESSION_KEY, null),
  signIn(user) {
    this.user = user;
    writeStored(SESSION_KEY, user);
    accountChanged();
  },
  signOut() {
    this.signIn(null);
  },
};

const PROMO_CODES = { FIRSTTIME20: { percent: 20, label: "20% off your first order" } };

const toLines = (items) =>
  Object.entries(items)
    .map(([id, quantity]) => ({ product: findProduct(id), quantity }))
    .filter((line) => line.product);

/* The only place where totals are calculated. Works in öre to avoid rounding errors. */
function calculateTotals(items, promo) {
  const lines = toLines(items);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.product.price * 100) * line.quantity, 0);
  const discount = Math.round((subtotal * (PROMO_CODES[promo]?.percent ?? 0)) / 100);
  const freeFrom = FREE_DELIVERY_FROM * 100;
  const delivery = count === 0 || subtotal >= freeFrom ? 0 : DELIVERY_FEE * 100;
  return {
    count,
    subtotal: subtotal / 100,
    discount: discount / 100,
    delivery: delivery / 100,
    untilFree: Math.max(0, freeFrom - subtotal) / 100,
    total: (subtotal - discount + delivery) / 100,
  };
}

const cart = {
  // A few items to start with, so the mockup is not empty.
  items: readStored(CART_KEY, { milk: 2, bread: 1, salmon: 1 }),
  promo: readStored(PROMO_KEY, null),

  quantity(id) {
    return this.items[id] ?? 0;
  },

  setQuantity(id, quantity) {
    if (quantity > 0) this.items[id] = Math.min(quantity, 99);
    else delete this.items[id];
    this.changed(id);
  },

  addAll(items) {
    Object.entries(items).forEach(([id, quantity]) => this.setQuantity(id, this.quantity(id) + quantity));
  },

  clear() {
    this.items = {};
    this.promo = null;
    this.changed();
  },

  applyPromo(code) {
    const name = code.trim().toUpperCase();
    if (!PROMO_CODES[name]) return false;
    this.promo = name;
    this.changed();
    return true;
  },

  removePromo() {
    this.promo = null;
    this.changed();
  },

  /* Without an id, everything may have changed. */
  changed(id = null) {
    writeStored(CART_KEY, this.items);
    writeStored(PROMO_KEY, this.promo);
    document.dispatchEvent(new CustomEvent("cart:change", { detail: { id } }));
  },

  lines() {
    return toLines(this.items);
  },

  totals() {
    return calculateTotals(this.items, this.promo);
  },
};

const saved = {
  ids: new Set(readStored(SAVED_KEY, ["strawberries"])),
  toggle(id) {
    if (!this.ids.delete(id)) this.ids.add(id);
    writeStored(SAVED_KEY, [...this.ids]);
    return this.ids.has(id);
  },
};

const SORTERS = {
  popular: () => 0,
  "price-low": (a, b) => a.price - b.price,
  "price-high": (a, b) => b.price - a.price,
  name: (a, b) => a.name.localeCompare(b.name),
};

function filterProducts(products, { types = [], organic, swedish, offer, maxPrice = Infinity, sort = "popular" }) {
  return products
    .filter((product) => !types.length || types.includes(product.type))
    .filter((product) => !organic || product.organic)
    .filter((product) => !swedish || product.origin === "Sweden")
    .filter((product) => !offer || product.was)
    .filter((product) => product.price <= maxPrice)
    .sort(SORTERS[sort]);
}

function productsIn(section) {
  return PRODUCTS.filter(section.includes ?? ((product) => product.category === section.id));
}

function searchProducts(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return PRODUCTS.filter((product) => {
    const category = CATEGORIES.find((item) => item.id === product.category).name;
    const text = `${product.name} ${product.type} ${category}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/* Names with a word that starts with the search text come first. */
function searchSuggestions(query) {
  const text = query.trim().toLowerCase();
  if (!text) return { sections: [], products: [] };
  const nameMatches = ({ name }) => ` ${name.toLowerCase()}`.includes(` ${text}`);
  return {
    sections: SECTIONS.filter(nameMatches).slice(0, 2),
    products: searchProducts(query).sort((a, b) => nameMatches(b) - nameMatches(a)).slice(0, 5),
  };
}

/* Dates are stored as YYYY-MM-DD. */
const toIsoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const formatDate = (iso, options = { day: "numeric", month: "long", year: "numeric" }) =>
  new Intl.DateTimeFormat("en-GB", options).format(new Date(`${iso}T12:00`));
const formatDay = (iso) => formatDate(iso, { weekday: "long", day: "numeric", month: "long" });

const DELIVERY_TIMES = ["08:00–10:00", "14:00–16:00", "18:00–20:00"];

function deliveryDays(count = 3) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index + 1);
    return toIsoDate(date);
  });
}

/* `done` is how many of the ORDER_STEPS are finished. */
const ORDER_STEPS = ["Order placed", "Packed", "Out for delivery", "Delivered"];
const ORDER_STATUS = {
  processing: { label: "Processing", done: 1 },
  out: { label: "Out for delivery", done: 2 },
  delivered: { label: "Delivered", done: 4 },
  cancelled: { label: "Cancelled", done: 0 },
};

const orders = {
  placed: readStored(ORDERS_KEY, []),
  cancelled: readStored(CANCELLED_KEY, []),

  all() {
    return [...this.placed, ...SAMPLE_ORDERS].map((order) =>
      this.cancelled.includes(order.id) ? { ...order, status: "cancelled" } : order);
  },

  find(id) {
    return this.all().find((order) => order.id === id);
  },

  filter(status, text) {
    const query = text.trim().toLowerCase();
    return this.all().filter((order) => {
      const words = [order.id, ...toLines(order.items).map((line) => line.product.name)].join(" ").toLowerCase();
      return (status === "all" || order.status === status) && words.includes(query);
    });
  },

  place(details) {
    const number = 1237 + this.placed.length;
    const order = { id: `FM${String(number).padStart(6, "0")}`, placed: toIsoDate(new Date()), status: "processing", items: { ...cart.items }, promo: cart.promo, ...details };
    this.placed.unshift(order);
    writeStored(ORDERS_KEY, this.placed);
    cart.clear();
    return order;
  },

  cancel(id) {
    this.cancelled.push(id);
    writeStored(CANCELLED_KEY, this.cancelled);
  },
};

const hasBought = (productId) => Boolean(session.user) && orders.all().some((order) => order.status !== "cancelled" && productId in order.items);

const newId = () => Date.now().toString(36);

const addresses = {
  items: readStored(ADDRESSES_KEY, SAMPLE_ADDRESSES),

  default() {
    return this.items.find((address) => address.isDefault) ?? this.items[0];
  },

  /* Returns the id of the saved address. */
  save({ id = newId(), ...fields }) {
    const existing = this.items.find((address) => address.id === id);
    if (existing) Object.assign(existing, fields);
    else this.items.push({ id, isDefault: !this.items.length, ...fields });
    this.store();
    return id;
  },

  setDefault(id) {
    this.items.forEach((address) => (address.isDefault = address.id === id));
    this.store();
  },

  remove(id) {
    this.items = this.items.filter((address) => address.id !== id);
    if (this.items.length && !this.items.some((address) => address.isDefault)) this.items[0].isDefault = true;
    this.store();
  },

  store() {
    writeStored(ADDRESSES_KEY, this.items);
    accountChanged();
  },
};

const lists = {
  items: readStored(LISTS_KEY, SAMPLE_LISTS),

  find(id) {
    return this.items.find((list) => list.id === id);
  },

  create(name, products = []) {
    this.items.push({ id: newId(), name, products });
    this.store();
  },

  /* Returns false if the product was already in the list. */
  addProduct(id, productId) {
    const { products } = this.find(id);
    if (products.includes(productId)) return false;
    products.push(productId);
    this.store();
    return true;
  },

  removeProduct(id, productId) {
    const list = this.find(id);
    list.products = list.products.filter((item) => item !== productId);
    this.store();
  },

  remove(id) {
    this.items = this.items.filter((list) => list.id !== id);
    this.store();
  },

  store() {
    writeStored(LISTS_KEY, this.items);
  },
};
