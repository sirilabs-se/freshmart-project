/* "Deliver to" pop-up: choose a saved address or add a new one. The choice becomes the default address. */
function openDeliveryDialog() {
  const dialog = document.createElement("dialog");
  dialog.id = "delivery-dialog";
  dialog.className = "modal";
  dialog.setAttribute("aria-labelledby", "delivery-title");
  dialog.innerHTML = `
    <div class="mb-4 flex items-start justify-between gap-4">
      <h2 id="delivery-title" class="text-xl font-bold">Where should we deliver?</h2>
      <button type="button" class="icon-btn -mr-2 -mt-1" data-close aria-label="Close">${icon("close")}</button>
    </div>
    <form data-saved>
      <fieldset class="space-y-3">
        <legend class="sr-only">Saved addresses</legend>
        ${addresses.items.map(({ id, label, street, details, postcode, city, isDefault }) => `
          <label class="choice"><input type="radio" name="address" value="${id}" ${isDefault ? "checked" : ""}>
            <span class="min-w-0 wrap-anywhere"><span class="block font-semibold">${escapeHtml(label)}</span><span class="block text-sm text-muted">${escapeHtml([street, details, `${postcode} ${city}`].filter(Boolean).join(", "))}</span></span>
          </label>`).join("")}
      </fieldset>
      <button class="btn btn-primary mt-5 w-full">Deliver here</button>
      <button type="button" class="btn btn-secondary mt-3 w-full" data-add>Add a new address</button>
      <p class="mt-2 text-center"><a href="addresses.html" class="link inline-flex min-h-11 items-center">Edit saved addresses</a></p>
    </form>
    <form data-form data-new novalidate class="grid gap-4 sm:grid-cols-2" hidden>
      ${addressFields("delivery-")}
      <div class="sm:col-span-2">
        <button class="btn btn-primary w-full">Save and deliver here</button>
        <button type="button" class="btn btn-secondary mt-3 w-full" data-back>Back to saved addresses</button>
      </div>
    </form>`;
  document.body.append(dialog);

  const savedForm = dialog.querySelector("[data-saved]");
  const newForm = dialog.querySelector("[data-new]");
  const showNew = (isNew) => {
    savedForm.hidden = isNew;
    newForm.hidden = !isNew;
    (isNew ? newForm.elements.label : savedForm.querySelector("[data-add]")).focus();
  };
  const deliverTo = (id) => {
    addresses.setDefault(id);
    dialog.close();
    toast(`Delivering to ${addresses.default().street}`);
  };

  savedForm.addEventListener("submit", (event) => {
    event.preventDefault();
    deliverTo(savedForm.elements.address.value);
  });
  newForm.addEventListener("form:valid", ({ detail }) => deliverTo(addresses.save(detail)));
  dialog.querySelector("[data-add]").addEventListener("click", () => showNew(true));
  dialog.querySelector("[data-back]").addEventListener("click", () => showNew(false));
  dialog.addEventListener("close", () => {
    // The header may have been redrawn, so find its button again.
    [...document.querySelectorAll("[data-delivery], [data-open=menu]")].find((button) => button.checkVisibility())?.focus();
    setTimeout(() => dialog.remove(), 300);
  });

  dialog.showModal();
  if (!addresses.items.length) {
    showNew(true);
    dialog.querySelector("[data-back]").hidden = true;
  }
}

document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-delivery]")) return;
  document.getElementById("menu").close();
  openDeliveryDialog();
});
