/* Shopping lists page */
const box = document.getElementById("lists");
const dialog = document.getElementById("list-dialog");
const form = document.getElementById("list-form");
const openLists = new Set();

function render() {
  document.getElementById("lists-empty").hidden = lists.items.length > 0;
  document.getElementById("lists-empty").innerHTML = emptyState({ picture: "eggs", title: "No lists yet", text: "Make a list for the things you buy often." });
  box.innerHTML = lists.items.map(({ id, name, products }) => {
    const items = products.map(findProduct).filter(Boolean);
    const total = items.reduce((sum, product) => sum + Math.round(product.price * 100), 0) / 100;
    return `
      <li class="card p-4 sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="wrap-anywhere text-lg font-bold">${escapeHtml(name)}</h2>
            <p class="text-sm text-muted">${items.length} ${items.length === 1 ? "product" : "products"}, ${formatPrice(total)}</p>
          </div>
          <button type="button" class="icon-btn text-muted hover:text-danger" data-delete="${id}" aria-label="Delete ${escapeHtml(name)}">${icon("trash", "size-5")}</button>
        </div>
        ${items.length ? `
          <details class="group mt-3" data-list="${id}" ${openLists.has(id) ? "open" : ""}>
            <summary class="flex min-h-11 w-fit list-none items-center gap-2 rounded-control font-semibold text-brand-800 [&::-webkit-details-marker]:hidden">
              ${icon("down", "size-5 transition-transform duration-200 group-open:rotate-180")}
              <span class="group-open:hidden">Show products</span><span class="hidden group-open:inline">Hide products</span><span class="sr-only"> in ${escapeHtml(name)}</span>
            </summary>
            <ul class="mt-1 divide-y divide-line">
              ${items.map((product) => `
                <li class="flex items-center gap-3 py-2">
                  <span class="size-12 shrink-0 rounded-control bg-tile p-1">${productImage(product.id, "size-full")}</span>
                  <a href="product.html?id=${product.id}" class="min-w-0 grow font-medium hover:underline">${product.name}<span class="block text-sm font-normal text-muted">${formatPrice(product.price)}</span></a>
                  <button type="button" class="icon-btn text-muted hover:text-danger" data-remove="${product.id}" aria-label="Remove ${product.name} from ${escapeHtml(name)}">${icon("close", "size-5")}</button>
                </li>`).join("")}
            </ul>
          </details>
          <button type="button" class="btn btn-primary mt-3" data-add-all="${products.join(" ")}" aria-label="Add all to cart from ${escapeHtml(name)}">Add all to cart</button>`
        : `<p class="mt-3 text-muted">This list is empty. Open a product and choose “Add to list”.</p>`}
      </li>`;
  }).join("");
}

box.addEventListener("toggle", (event) => {
  const { list } = event.target.dataset;
  if (event.target.open) openLists.add(list);
  else openLists.delete(list);
}, true);

box.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete], [data-remove]");
  if (!button) return;
  if (button.dataset.remove) {
    lists.removeProduct(button.closest("[data-list]").dataset.list, button.dataset.remove);
    toast(`${findProduct(button.dataset.remove).name} removed from the list`);
  } else {
    const { name } = lists.find(button.dataset.delete);
    if (!(await askToConfirm({ title: `Delete “${name}”?`, text: "The list will be removed. This cannot be undone.", action: "Delete list" }))) return;
    lists.remove(button.dataset.delete);
    toast(`${name} deleted`);
  }
  render();
  document.getElementById("title").focus();
});

document.getElementById("new-list").addEventListener("click", () => {
  form.reset();
  clearErrors(form);
  dialog.showModal();
});
form.addEventListener("form:valid", ({ detail }) => {
  lists.create(detail.name.trim());
  dialog.close();
  render();
  toast(`${detail.name.trim()} created`);
});

const savedProducts = [...saved.ids].filter(findProduct);
document.getElementById("saved").innerHTML = savedProducts.map((id) => `<li><product-card product="${id}"></product-card></li>`).join("");
document.getElementById("saved-empty").hidden = savedProducts.length > 0;
render();
