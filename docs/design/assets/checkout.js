/* Checkout page */
const form = document.getElementById("checkout-form");

const radioCards = (name, options) => options.map(({ value, label }, index) => `
  <label class="choice"><input type="radio" name="${name}" value="${value}" ${index === 0 ? "checked" : ""}><span class="font-semibold">${label}</span></label>`).join("");

document.getElementById("days").innerHTML = radioCards("date", deliveryDays().map((value) => ({ value, label: formatDate(value, { weekday: "short", day: "numeric", month: "short" }) })));
document.getElementById("times").innerHTML = radioCards("time", DELIVERY_TIMES.map((value) => ({ value, label: value })));

const fillIn = (fields, values) => fields.forEach((field) => {
  const input = form.elements[field];
  input.value = values[field] ?? "";
  if (isInvalid(input)) checkField(input);
});
const fillInAddress = () => fillIn(["street", "details", "postcode", "city"], addresses.default() ?? {});

if (session.user) {
  const { firstName, lastName, email, phone } = session.user;
  fillIn(["name", "email", "phone"], { name: `${firstName} ${lastName}`, email, phone });
  fillInAddress();
  document.addEventListener("account:change", fillInAddress);
}
document.getElementById("guest-note").hidden = Boolean(session.user);

function render() {
  const totals = cart.totals();
  document.getElementById("checkout-full").hidden = !totals.count;
  document.getElementById("checkout-empty").hidden = totals.count > 0;
  document.getElementById("checkout-empty").innerHTML = emptyState(EMPTY_CART);
  document.getElementById("items").innerHTML = cart.lines().map(orderLine).join("");
  document.getElementById("totals").innerHTML = totalsList(totals);
  document.getElementById("pay-note").textContent = `You pay ${formatPrice(totals.total)} when the order arrives.`;
}

form.addEventListener("form:valid", ({ detail }) => {
  document.removeEventListener("cart:change", render);
  const order = orders.place({
    name: detail.name,
    phone: detail.phone,
    address: [detail.street, detail.details, `${detail.postcode} ${detail.city}`].filter(Boolean).join(", "),
    note: detail.note,
    slot: { date: detail.date, time: detail.time },
    payment: "Pay on delivery",
  });
  location.href = `confirmation.html?id=${order.id}`;
});

document.addEventListener("cart:change", render);
render();
