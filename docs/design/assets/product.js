/* Product page: fills in the product from ?id= */
if (pageParams.has("id") && !findProduct(pageParams.get("id"))) location.replace("404.html");
const product = findProduct(pageParams.get("id")) ?? PRODUCTS[0];
const details = PRODUCT_DETAILS[product.id];
const section = CATEGORIES.find(({ id }) => id === product.category);
const isSaved = saved.ids.has(product.id);

document.title = `${product.name} | FreshMart`;
document.getElementById("crumb-home").href = homePage;
document.getElementById("crumb-category").href = `products.html?category=${section.id}`;
document.getElementById("crumb-category").textContent = section.name;
document.getElementById("crumb").textContent = product.name;

document.getElementById("picture").innerHTML = productImage(product.id, "mx-auto aspect-square w-full max-w-lg p-8 sm:p-12");
document.getElementById("badge").innerHTML = product.was
  ? `<span class="rounded-full bg-offer-400 px-3 py-1 text-sm font-bold text-ink">Save ${formatPrice(product.was - product.price)}</span>`
  : product.organic ? `<span class="rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-brand-800">Organic</span>` : "";
document.getElementById("name").textContent = product.name;
document.getElementById("size").textContent = `${product.size}, ${product.origin}`;
document.getElementById("rating").innerHTML = stars(product);
document.getElementById("price").innerHTML = priceText(product);
document.getElementById("compare").textContent = product.compare;
document.getElementById("description").textContent = details.description;

const saveButton = document.getElementById("save");
saveButton.dataset.save = product.id;
saveButton.setAttribute("aria-pressed", isSaved);

document.getElementById("facts").innerHTML = [
  ["Size", product.size],
  ["Country of origin", product.origin],
  ["Comparison price", product.compare],
  ["Organic", product.organic ? "Yes, certified" : "No"],
  ["How to store", details.storage],
].map(([label, value]) => `<div class="grid gap-x-4 py-3 sm:grid-cols-[12rem_1fr]"><dt class="text-muted">${label}</dt><dd class="font-medium">${value}</dd></div>`).join("");

document.getElementById("review-summary").innerHTML = `
  <p class="text-4xl font-bold tabular-nums">${product.rating}<span class="text-lg font-normal text-muted"> out of 5</span></p>${stars(product)}`;
document.getElementById("reviews").innerHTML = SAMPLE_REVIEWS.map(({ name, rating, date, text }) => `
  <li class="py-4 first:pt-0">
    <p class="font-semibold">${name} <span class="font-normal text-muted">gave ${rating} out of 5</span></p>
    <p class="mt-1">${text}</p>
    <p class="mt-1 text-sm text-muted">${formatDate(date)}</p>
  </li>`).join("");

const sameCategory = PRODUCTS.filter((item) => item.category === product.category && item.id !== product.id);
const others = PRODUCTS.filter((item) => item.category !== product.category);
document.getElementById("related").innerHTML = [...sameCategory, ...others].slice(0, 4)
  .map(({ id }) => `<li><product-card product="${id}"></product-card></li>`).join("");

const buy = document.getElementById("buy");
function showBuyButton() {
  const quantity = cart.quantity(product.id);
  redraw(buy, quantity
    ? quantityControl(product, quantity)
    : `<button type="button" class="btn btn-primary w-full" data-cart="inc" data-id="${product.id}" data-focus="add:${product.id}">${icon("cart", "size-5")}Add to cart</button>`);
}
document.addEventListener("cart:change", showBuyButton);
showBuyButton();

/* "Add to list" dialog */
const listDialog = document.getElementById("list-dialog");
document.getElementById("list-options").innerHTML = lists.items.length
  ? lists.items.map(({ id, name }) => `<li><button type="button" class="btn btn-secondary w-full justify-start!" data-list="${id}">${escapeHtml(name)}</button></li>`).join("")
  : `<li class="text-muted">You have no lists yet. Create one under Shopping lists.</li>`;
listDialog.addEventListener("click", (event) => {
  const option = event.target.closest("[data-list]");
  if (!option) return;
  const { name } = lists.find(option.dataset.list);
  const added = lists.addProduct(option.dataset.list, product.id);
  listDialog.close();
  toast(added ? `${product.name} added to ${name}` : `${product.name} is already in ${name}`);
});
