/* Deliveries, made for a phone in one hand: the orders that are out, grouped by postcode. */
const main = document.getElementById("main");
document.title = `${t("nav_deliveries")} | ${STORE.name} ${t("admin")}`;

// Only the address goes to Google Maps: never the name, phone or door code.
const mapLink = (order) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.street}, ${order.postcode.slice(0, 3)} ${order.postcode.slice(3)} ${order.city}`)}`;

function card(order) {
  const { total } = orderTotals(order);
  return `
    <li class="card p-4">
      <div class="flex items-baseline justify-between gap-3">
        <a href="order.html?number=${order.number}" class="link">${order.number}</a>
        <span class="text-lg font-bold tabular-nums">${money(total)}</span>
      </div>
      <p class="mt-2 text-lg font-semibold wrap-anywhere">${escapeHtml(order.name)}</p>
      <address class="mt-1 text-lg not-italic wrap-anywhere">${escapeHtml(order.street)}<br>${formatPostcode(order.postcode)} ${escapeHtml(order.city)}</address>
      ${order.details ? `<p class="mt-2 rounded-control bg-tile px-3 py-2 text-lg font-semibold wrap-anywhere"><span class="block text-sm font-normal text-muted">${t("door_code")}</span>${escapeHtml(order.details)}</p>` : ""}
      ${order.note ? `<p class="mt-2 flex items-start gap-2 rounded-control border border-offer-400 bg-offer-100 p-3 whitespace-pre-line wrap-anywhere"><span class="sr-only">${t("note")}:</span>${icon("note", "mt-0.5 size-5 shrink-0")}<span>${escapeHtml(order.note)}</span></p>` : ""}
      <div class="mt-4 grid grid-cols-2 gap-3">
        <a href="${mapLink(order)}" target="_blank" rel="noopener" class="btn btn-secondary min-h-14 text-lg">${icon("map", "size-6")}${t("map")}<span class="sr-only">: ${escapeHtml(order.street)} (${t("opens_new_tab")})</span></a>
        <a href="tel:${order.phone.replace(/\s/g, "")}" class="btn btn-secondary min-h-14 text-lg">${icon("phone", "size-6")}${t("call")}<span class="sr-only">: ${escapeHtml(order.name)}</span></a>
      </div>
      <button type="button" data-deliver="${order.number}" class="btn btn-primary mt-3 min-h-14 w-full text-lg">${t("deliver")}<span class="sr-only">: ${order.number}</span></button>
    </li>`;
}

function render() {
  const out = orders.all().filter((order) => order.status === "out_for_delivery").sort((a, b) => a.postcode.localeCompare(b.postcode) || a.street.localeCompare(b.street));
  const groups = Object.groupBy(out, (order) => order.postcode);
  main.innerHTML = `
    <div class="mx-auto max-w-xl">
      <h1 tabindex="-1" class="text-2xl font-bold tracking-tight">${t("nav_deliveries")}</h1>
      <p class="mt-1 text-muted">${plural("orders_out", out.length)}</p>
      ${out.length
        ? Object.entries(groups).map(([postcode, list]) => `
          <section class="mt-6" aria-labelledby="group-${postcode}">
            <h2 id="group-${postcode}" class="flex items-baseline justify-between gap-3 text-lg font-bold">${t("postcode_group", { postcode: formatPostcode(postcode) })}<span class="text-sm font-semibold text-muted">${plural("orders", list.length)}</span></h2>
            <ul class="mt-2 grid gap-3">${list.map(card).join("")}</ul>
          </section>`).join("")
        : `<div class="card mt-6 grid justify-items-center gap-2 px-6 py-12 text-center">
            <span class="grid size-14 place-items-center rounded-full bg-tile text-muted">${icon("truck", "size-7")}</span>
            <h2 class="mt-2 text-lg font-bold">${t("nothing_to_deliver")}</h2>
            <p class="text-muted">${t("nothing_to_deliver_text")}</p>
            <a href="orders.html?tab=packed" class="btn btn-secondary mt-4">${t("see_packed")}</a>
          </div>`}
    </div>`;
}

main.addEventListener("click", (event) => {
  const button = event.target.closest("[data-deliver]");
  if (!button) return;
  openPaymentSheet(orders.find(button.dataset.deliver), (problem) => {
    if (problem) toast(problem === "conflict" ? t("changed_by", { name: STAFF.anna.name.split(" ")[0] }) : t("save_failed"), true);
    render();
    // The card is gone, so the heading gets the focus.
    main.querySelector("h1").focus();
  });
});

render();
