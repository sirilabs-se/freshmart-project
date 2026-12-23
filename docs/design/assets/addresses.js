/* Addresses page */
const box = document.getElementById("addresses");
const dialog = document.getElementById("address-dialog");
const form = document.getElementById("address-form");
form.insertAdjacentHTML("afterbegin", addressFields());
const FIELDS = ["label", "street", "details", "postcode", "city"];

function render() {
  document.getElementById("addresses-empty").hidden = addresses.items.length > 0;
  document.getElementById("addresses-empty").innerHTML = emptyState({ picture: "apples", title: "No addresses yet", text: "Add one to make checkout faster." });
  box.innerHTML = addresses.items.map((address) => {
    const label = escapeHtml(address.label);
    return `
      <li class="card flex flex-col p-5 sm:p-6">
        <div class="flex min-h-8 flex-wrap items-center justify-between gap-2">
          <h2 class="wrap-anywhere text-lg font-bold">${label}</h2>
          ${address.isDefault ? `<span class="rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-brand-800">Default</span>` : ""}
        </div>
        <p class="wrap-anywhere mt-2 grow">${escapeHtml(address.street)}<br>${address.details ? `${escapeHtml(address.details)}<br>` : ""}${escapeHtml(address.postcode)} ${escapeHtml(address.city)}</p>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" class="btn btn-secondary" data-edit="${address.id}" aria-label="Edit ${label}">Edit</button>
          ${address.isDefault ? "" : `<button type="button" class="btn btn-soft" data-default="${address.id}" aria-label="Make default: ${label}">Make default</button>`}
          <button type="button" class="icon-btn ml-auto text-muted hover:text-danger" data-delete="${address.id}" aria-label="Delete ${label}">${icon("trash", "size-5")}</button>
        </div>
      </li>`;
  }).join("");
}

function openForm(address) {
  form.reset();
  clearErrors(form);
  document.getElementById("address-title").textContent = address ? "Edit address" : "New address";
  form.dataset.id = address?.id ?? "";
  FIELDS.forEach((field) => (form.elements[field].value = address?.[field] ?? ""));
  dialog.showModal();
}

document.getElementById("new-address").addEventListener("click", () => openForm());
form.addEventListener("form:valid", ({ detail }) => {
  const id = form.dataset.id;
  addresses.save(id ? { id, ...detail } : detail);
  dialog.close();
  box.querySelector(`[data-edit="${id}"]`)?.focus(); // The list was redrawn, so the old button is gone.
  toast("Address saved");
});

box.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-edit], [data-default], [data-delete]");
  if (!button) return;
  const { edit, default: makeDefault, delete: remove } = button.dataset;
  const address = addresses.items.find(({ id }) => id === (edit ?? makeDefault ?? remove));
  if (edit) return openForm(address);
  if (makeDefault) {
    addresses.setDefault(makeDefault);
    toast(`${address.label} is now your default address`);
  } else {
    if (!(await askToConfirm({ title: `Delete “${address.label}”?`, text: "The address will be removed from your account.", action: "Delete address" }))) return;
    addresses.remove(remove);
    toast(`${address.label} deleted`);
  }
  document.getElementById("title").focus();
});
document.addEventListener("account:change", render);
render();
