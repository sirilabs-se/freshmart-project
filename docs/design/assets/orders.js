/* Orders, order details and order confirmation */
const STATUS_STYLES = {
  processing: "bg-offer-100 text-offer-800",
  out: "bg-brand-800 text-white",
  delivered: "bg-brand-100 text-brand-800",
  cancelled: "border border-line bg-tile text-muted",
};
const statusBadge = (status) => `<span class="w-fit rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLES[status]}">${ORDER_STATUS[status].label}</span>`;
const reorderItems = (order) => toLines(order.items).map(({ product, quantity }) => `${product.id}:${quantity}`).join(" ");

// Without an id the newest order is shown, so the page can be opened on its own.
const requestedOrder = () => (pageParams.has("id") ? orders.find(pageParams.get("id")) : orders.all()[0]);
const deliveryText = ({ status, slot }) =>
  ({ delivered: "Delivered", cancelled: "Was planned for" }[status] ?? "Arrives") + ` ${formatDay(slot.date)}, ${slot.time}`;

async function cancelOrder(id) {
  const agreed = await askToConfirm({ title: "Cancel this order?", text: `Order ${id} will not be delivered. This cannot be undone.`, action: "Cancel order" });
  if (agreed) {
    orders.cancel(id);
    toast(`Order ${id} cancelled`);
  }
  return agreed;
}

const orderFacts = (order) => `
  <dl class="grid gap-5 sm:grid-cols-2">
    <div><dt class="text-sm text-muted">Delivery time</dt><dd class="font-semibold">${formatDay(order.slot.date)}<br>${order.slot.time}</dd></div>
    <div><dt class="text-sm text-muted">Address</dt><dd class="font-semibold">${escapeHtml(order.name)}<br>${escapeHtml(order.address)}</dd></div>
    <div><dt class="text-sm text-muted">Phone</dt><dd class="font-semibold">${escapeHtml(order.phone)}</dd></div>
    <div><dt class="text-sm text-muted">Payment</dt><dd class="font-semibold">${order.payment}</dd></div>
    ${order.note ? `<div class="sm:col-span-2"><dt class="text-sm text-muted">Note to the driver</dt><dd class="wrap-anywhere font-semibold">${escapeHtml(order.note)}</dd></div>` : ""}
  </dl>`;

/* ---------- orders.html ---------- */
function startOrderList(box) {
  const form = document.getElementById("order-filter");
  const render = () => {
    const found = orders.filter(form.elements.status.value, form.elements.text.value);
    document.getElementById("order-count").textContent = `${found.length} ${found.length === 1 ? "order" : "orders"}`;
    box.innerHTML = found.map((order) => {
      const lines = toLines(order.items);
      const totals = calculateTotals(order.items, order.promo);
      return `
        <li class="card p-4 sm:p-6">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 class="text-lg font-bold"><a href="order.html?id=${order.id}" class="hover:underline">Order ${order.id}</a></h2>
              <p class="text-sm text-muted">Placed ${formatDate(order.placed)}</p>
            </div>
            ${statusBadge(order.status)}
          </div>
          <ul class="mt-4 flex flex-wrap gap-2" aria-label="Products">
            ${lines.slice(0, 5).map(({ product, quantity }) => `<li class="size-14 rounded-control bg-tile p-1.5">${productImage(product.id, "size-full")}<span class="sr-only">${quantity} × ${product.name}</span></li>`).join("")}
            ${lines.length > 5 ? `<li class="grid size-14 place-items-center rounded-control bg-tile text-sm font-semibold">+${lines.length - 5}</li>` : ""}
          </ul>
          <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-lg font-bold tabular-nums">${formatPrice(totals.total)}</p>
              <p class="text-sm text-muted">${deliveryText(order)}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              ${order.status === "processing" ? `<button type="button" class="btn text-danger hover:underline" data-cancel="${order.id}" aria-label="Cancel order ${order.id}">Cancel</button>` : ""}
              <a href="order.html?id=${order.id}" class="btn btn-secondary" aria-label="${order.status === "out" ? "Track order" : "View details for order"} ${order.id}">${order.status === "out" ? "Track order" : "View details"}</a>
              ${["delivered", "cancelled"].includes(order.status) ? `<button type="button" class="btn btn-primary" data-add-all="${reorderItems(order)}" aria-label="Order again: ${order.id}">Order again</button>` : ""}
            </div>
          </div>
        </li>`;
    }).join("");
    document.getElementById("orders-empty").hidden = found.length > 0;
    document.getElementById("orders-empty").innerHTML = emptyState({ picture: "bread", title: "No orders found", text: "Try another status, or search for a different product or order number." });
  };
  form.addEventListener("input", render);
  form.addEventListener("submit", (event) => event.preventDefault());
  box.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-cancel]");
    if (button && (await cancelOrder(button.dataset.cancel))) {
      render();
      document.getElementById("title").focus();
    }
  });
  render();
}

/* ---------- order.html ---------- */
function orderProgress({ status }) {
  const { done } = ORDER_STATUS[status];
  return `<ol class="grid gap-y-1 sm:grid-cols-4">${ORDER_STEPS.map((step, index) => {
    const state = index < done ? "done" : index === done ? "current" : "next";
    return `
      <li class="relative flex items-center gap-3 pb-4 last:pb-0 sm:flex-col sm:items-start sm:pb-0" ${state === "current" ? 'aria-current="step"' : ""}>
        ${index < ORDER_STEPS.length - 1 ? `<span class="absolute left-4 top-4 h-full w-0.5 sm:h-0.5 sm:w-full ${index < done ? "bg-brand-800" : "bg-line"}" aria-hidden="true"></span>` : ""}
        <span class="relative grid size-8 shrink-0 place-items-center rounded-full ${{ done: "bg-brand-800 text-white", current: "border-2 border-brand-800 bg-offer-400 text-ink", next: "border-2 border-line bg-white text-muted" }[state]}">
          ${state === "done" ? icon("check", "size-4") : `<span class="text-sm font-bold">${index + 1}</span>`}
        </span>
        <span class="${state === "next" ? "text-muted" : "font-semibold"}">${step}<span class="sr-only">${{ done: ", done", current: ", in progress", next: ", not started" }[state]}</span></span>
      </li>`;
  }).join("")}</ol>`;
}

function startOrderDetails(box) {
  const order = requestedOrder();
  if (!order) {
    document.getElementById("title").textContent = "Order not found";
    box.innerHTML = `<div class="card">${emptyState({ picture: "bread", title: "We can’t find this order", text: "Check the order number, or look in your list of orders.", href: "orders.html", action: "See all orders" })}</div>`;
    return;
  }
  document.title = `Order ${order.id} | FreshMart`;
  document.getElementById("title").textContent = `Order ${order.id}`;
  document.getElementById("placed").textContent = `Placed ${formatDate(order.placed)}`;
  document.getElementById("status").innerHTML = statusBadge(order.status);
  box.innerHTML = `
    <section class="card p-5 sm:p-6" aria-labelledby="progress-title">
      <h2 id="progress-title" class="mb-5 text-lg font-bold">${deliveryText(order)}</h2>
      ${order.status === "cancelled" ? `<p class="text-muted">This order was cancelled. You have not been charged.</p>` : orderProgress(order)}
    </section>
    <div class="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
      <section class="card p-5 sm:p-6" aria-labelledby="items-title">
        <h2 id="items-title" class="text-lg font-bold">Products</h2>
        <ul class="mt-2 divide-y divide-line">${toLines(order.items).map(orderLine).join("")}</ul>
        <div class="mt-2 border-t border-line pt-4">${totalsList(calculateTotals(order.items, order.promo))}</div>
      </section>
      <section class="card p-5 sm:p-6" aria-labelledby="facts-title">
        <h2 id="facts-title" class="mb-4 text-lg font-bold">Delivery and payment</h2>
        ${orderFacts(order)}
      </section>
    </div>
    <div class="flex flex-wrap gap-3">
      <button type="button" class="btn btn-primary" data-add-all="${reorderItems(order)}">Order again</button>
      ${order.status === "processing" ? `<button type="button" class="btn btn-secondary text-danger" id="cancel">Cancel order</button>` : ""}
    </div>`;
  document.getElementById("cancel")?.addEventListener("click", async () => {
    if (await cancelOrder(order.id)) {
      startOrderDetails(box);
      document.getElementById("title").focus();
    }
  });
}

/* ---------- confirmation.html ---------- */
function startConfirmation(box) {
  const order = requestedOrder();
  if (!order) {
    location.replace("orders.html");
    return;
  }
  document.getElementById("order-number").textContent = order.id;
  document.getElementById("order-link").href = `order.html?id=${order.id}`;
  box.innerHTML = `
    ${orderFacts(order)}
    <h2 class="mt-6 border-t border-line pt-6 text-lg font-bold">Products</h2>
    <ul class="divide-y divide-line">${toLines(order.items).map(orderLine).join("")}</ul>
    <div class="border-t border-line pt-4">${totalsList(calculateTotals(order.items, order.promo))}</div>`;
}

const pages = { "order-list": startOrderList, "order-details": startOrderDetails, "confirmation-details": startConfirmation };
Object.entries(pages).forEach(([id, start]) => {
  const box = document.getElementById(id);
  if (box) start(box);
});
