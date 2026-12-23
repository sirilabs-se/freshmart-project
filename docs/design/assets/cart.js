/* Cart page */
const linesBox = document.getElementById("cart-lines");
const summaryBox = document.getElementById("cart-summary");
const promoForm = document.getElementById("promo-form");
const promoApplied = document.getElementById("promo-applied");

function render() {
  const totals = cart.totals();
  const cartFull = document.getElementById("cart-full");
  const hadFocus = cartFull.contains(document.activeElement);
  document.getElementById("cart-count").textContent = totals.count ? `${totals.count} ${totals.count === 1 ? "item" : "items"}` : "";
  cartFull.hidden = !totals.count;
  document.getElementById("cart-empty").hidden = totals.count > 0;
  document.getElementById("cart-empty").innerHTML = emptyState(EMPTY_CART);
  if (!totals.count) {
    if (hadFocus) document.getElementById("title").focus();
    return;
  }
  redraw(linesBox, cart.lines().map(cartLine).join(""));
  // The focused line may be gone: continue from the page heading.
  if (hadFocus && !cartFull.contains(document.activeElement)) document.getElementById("title").focus();
  document.getElementById("cart-progress").innerHTML = deliveryProgress(totals);
  summaryBox.innerHTML = totalsList(totals);
  promoForm.hidden = Boolean(cart.promo);
  promoApplied.hidden = !cart.promo;
  if (cart.promo) document.getElementById("promo-label").textContent = `${cart.promo}: ${PROMO_CODES[cart.promo].label}`;
}

promoForm.addEventListener("form:valid", (event) => {
  if (cart.applyPromo(event.detail.code)) {
    promoForm.reset();
    document.getElementById("promo-remove").focus();
    toast("Promo code added");
    return;
  }
  const error = document.getElementById("promo-error");
  error.textContent = "This code does not exist. Check the spelling and try again.";
  error.hidden = false;
  document.getElementById("promo").setAttribute("aria-invalid", "true");
  document.getElementById("promo").focus();
});

document.getElementById("promo-remove").addEventListener("click", () => {
  cart.removePromo();
  document.getElementById("promo").focus();
});

document.getElementById("clear-cart").addEventListener("click", async () => {
  const agreed = await askToConfirm({ title: "Clear your cart?", text: "All items will be removed. This cannot be undone.", action: "Clear cart" });
  if (!agreed) return;
  cart.clear();
  document.getElementById("title").focus();
});

document.getElementById("save-list").addEventListener("click", () => {
  lists.create(`Cart from ${formatDate(toIsoDate(new Date()), { day: "numeric", month: "long" })}`, cart.lines().map((line) => line.product.id));
  toast("Cart saved as a shopping list");
});

document.addEventListener("cart:change", render);
render();
