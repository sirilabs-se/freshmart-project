/* Product list page: connects the filter form to the product grid. */
const PAGE_SIZE = 8;
const isSearch = pageParams.has("q");
const query = pageParams.get("q")?.trim() ?? "";
const category = SECTIONS.find(({ id }) => id === pageParams.get("category")) ?? SECTIONS[0];
const available = isSearch ? searchProducts(query) : productsIn(category);
const title = !isSearch ? category.name : query ? `Results for “${query}”` : "All products";

const form = document.getElementById("filters");
const grid = document.getElementById("grid");
const empty = document.getElementById("empty");
const more = document.getElementById("more");
const chips = document.getElementById("chips");
const sort = document.getElementById("sort");
let visible = PAGE_SIZE;

document.getElementById("crumb-home").href = homePage;
document.title = `${title} | FreshMart`;
document.getElementById("title").textContent = title;
document.getElementById("crumb").textContent = title;
document.getElementById("intro").textContent = isSearch ? "" : category.intro;

// The "Organic" and "Weekly deals" pages do not need their own filter.
if (!isSearch && category.id === "organic") form.elements.organic.parentElement.hidden = true;
if (!isSearch && category.id === "deals") form.elements.offer.parentElement.hidden = true;

const types = [...new Set(available.map((product) => product.type))];
document.getElementById("types").innerHTML = types.map((type) => `
  <label class="flex min-h-11 items-center gap-3"><input type="checkbox" name="type" value="${type}" class="size-5">${type}</label>`).join("");

const priceLimit = Math.max(10, Math.ceil(Math.max(0, ...available.map((product) => product.price)) / 10) * 10);
const price = form.elements.maxPrice;
price.max = priceLimit;
price.value = priceLimit;

function readFilters() {
  const data = new FormData(form);
  return {
    types: data.getAll("type"),
    organic: data.has("organic"),
    swedish: data.has("swedish"),
    offer: data.has("offer"),
    maxPrice: Number(data.get("maxPrice")),
    sort: sort.value,
  };
}

function render(firstNew = Infinity) {
  const filters = readFilters();
  const products = filterProducts(available, filters);
  const shown = products.slice(0, visible);

  grid.innerHTML = shown.map(({ id }, index) => `<li class="${index >= firstNew ? "animate-enter" : ""}"><product-card product="${id}"></product-card></li>`).join("");
  grid.hidden = !products.length;
  empty.hidden = products.length > 0;
  more.hidden = shown.length === products.length;

  const countText = `${products.length} ${products.length === 1 ? "product" : "products"}`;
  document.getElementById("count").textContent = countText;
  document.querySelectorAll("[data-result-count]").forEach((element) => (element.textContent = `Show ${countText}`));
  document.getElementById("price-value").textContent = `${filters.maxPrice} SEK`;
  price.setAttribute("aria-valuetext", `${filters.maxPrice} SEK`);

  const active = [...form.querySelectorAll("input:checked")].map((input) => ({ name: input.name, value: input.value, label: input.parentElement.textContent.trim() }));
  if (filters.maxPrice < priceLimit) active.push({ name: "maxPrice", value: "", label: `Up to ${filters.maxPrice} SEK` });
  chips.hidden = !active.length;
  chips.innerHTML = active.map(({ name, value, label }) => `
    <button type="button" data-chip="${name}" data-value="${value}" aria-label="Remove filter: ${label}" class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brand-200 bg-white pl-4 pr-3 text-sm font-semibold text-brand-800 transition duration-200 hover:bg-brand-100 active:scale-95">${label}${icon("close", "size-4")}</button>`).join("")
    + `<button type="button" data-clear class="link min-h-11 px-2 text-sm">Clear all</button>`;
  document.getElementById("filter-count").textContent = active.length ? ` (${active.length})` : "";

  document.getElementById("empty-title").textContent = available.length ? "No products match these filters" : `Nothing found for “${query}”`;
  document.getElementById("empty-text").textContent = available.length ? "Remove a filter or raise the price to see more." : "Check the spelling, or try a shorter word like “apple”.";
  document.getElementById("empty-clear").hidden = !available.length;
  document.getElementById("empty-browse").hidden = available.length > 0;
}

function refresh() {
  visible = PAGE_SIZE;
  render();
}

function clearFilters() {
  form.reset();
  price.value = priceLimit;
  refresh();
  document.getElementById("title").focus();
}

form.addEventListener("input", refresh);
form.addEventListener("submit", (event) => event.preventDefault());
sort.addEventListener("change", refresh);

document.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-chip]");
  if (chip) {
    if (chip.dataset.chip === "maxPrice") price.value = priceLimit;
    else form.querySelector(`[name="${chip.dataset.chip}"][value="${chip.dataset.value}"]`).checked = false;
    refresh();
    (chips.hidden ? document.getElementById("title") : chips.querySelector("button")).focus();
  } else if (event.target.closest("[data-clear]")) {
    clearFilters();
  }
});

more.addEventListener("click", () => {
  const firstNew = visible;
  visible += PAGE_SIZE;
  render(firstNew);
  grid.children[firstNew].querySelector("a").focus();
});

/* One filter form: in the sidebar on wide screens, in a side panel on small ones. */
const wide = matchMedia("(min-width: 64rem)");
function placeFilters() {
  document.getElementById(wide.matches ? "filter-sidebar" : "filter-panel-body").append(form);
  if (wide.matches) document.getElementById("filter-panel").close();
}
wide.addEventListener("change", placeFilters);
placeFilters();
render();
