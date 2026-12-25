/* The packing slip: one A4 page in black and white. Long orders continue on the next page with the table header repeated. */
const order = orders.find(pageParams.get("number") ?? "FM001241");
const slip = document.getElementById("slip");
if (order) renderSlip();
else slip.innerHTML = `<h1 class="text-[13pt] font-bold">${t("order_not_found")}</h1><a href="orders.html" class="btn btn-primary mt-4 print:hidden">${t("nav_orders")}</a>`;

function renderSlip() {
  document.title = `${t("packing_slip")} ${order.number} | ${STORE.name}`;

  document.getElementById("toolbar").innerHTML = `
    <a href="order.html?number=${order.number}" class="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800">${icon("back", "size-5")}${t("order_title", { number: order.number })}</a>
    <button type="button" id="print" class="btn btn-primary">${icon("print", "size-5")}${t("print")}</button>`;
  document.getElementById("print").addEventListener("click", () => window.print());

  // Every printed page says which order it belongs to, in case the pages get separated.
  const pageHeader = document.createElement("style");
  pageHeader.textContent = `@page { @top-left { content: "${STORE.name} · ${order.number}"; font-size: 9pt; } }`;
  document.head.append(pageHeader);

  const { total, cash } = orderTotals(order);
  const box = `<span class="inline-block size-5 border-2 border-ink align-middle" aria-hidden="true"></span>`;
  const lines = order.items.filter((item) => item.quantity > 0);
  const missing = order.items.filter((item) => item.quantity === 0);

  slip.innerHTML = `
    <header class="flex items-start justify-between gap-6 border-b-2 border-ink pb-3">
      <div>
        <p class="text-[13pt] font-bold">${escapeHtml(STORE.name)}</p>
        <h1 class="text-[11pt]">${t("packing_slip")}</h1>
      </div>
      <div class="text-right">
        <p class="text-[20pt] leading-none font-bold">${order.number}</p>
        <p class="mt-1">${t("placed_at", { when: formatWhen(order.placedAt) })}</p>
      </div>
    </header>

    <section class="mt-4 grid gap-4 break-inside-avoid sm:grid-cols-2 sm:gap-6 print:grid-cols-2 print:gap-6">
      <div>
        <h2 class="text-[9pt] font-bold uppercase">${t("customer")}</h2>
        <p class="mt-1 text-[12pt] font-bold wrap-anywhere">${escapeHtml(order.name)}</p>
        <p>${escapeHtml(order.phone)}</p>
      </div>
      <div>
        <h2 class="text-[9pt] font-bold uppercase">${t("address")}</h2>
        <p class="mt-1 text-[12pt] wrap-anywhere">${escapeHtml(order.street)}<br>${formatPostcode(order.postcode)} ${escapeHtml(order.city)}</p>
        ${order.details ? `<p class="mt-1 font-bold wrap-anywhere">${escapeHtml(order.details)}</p>` : ""}
      </div>
    </section>

    ${order.note ? `<section class="mt-4 border-2 border-ink p-3 break-inside-avoid"><h2 class="text-[9pt] font-bold uppercase">${t("note")}</h2><p class="mt-1 whitespace-pre-line wrap-anywhere">${escapeHtml(order.note)}</p></section>` : ""}

    <table class="mt-5 w-full border-collapse">
      <thead>
        <tr class="border-b-2 border-ink text-left text-[9pt] uppercase">
          <th scope="col" class="w-10 py-1.5"><span class="sr-only">${t("col_packed")}</span></th>
          <th scope="col" class="w-12 py-1.5 sm:w-16 print:w-16">${t("col_quantity")}</th>
          <th scope="col" class="py-1.5">${t("col_product")}</th>
          <th scope="col" class="w-20 py-1.5 sm:w-24 print:w-24">${t("col_size")}</th>
        </tr>
      </thead>
      <tbody>
        ${lines.map((item) => `
          <tr class="border-b border-ink break-inside-avoid">
            <td class="py-2">${box}</td>
            <td class="py-2 text-[12pt] font-bold tabular-nums">${item.quantity}</td>
            <td class="py-2 pr-3 wrap-anywhere">${escapeHtml(product(item.id).name)}</td>
            <td class="py-2">${escapeHtml(product(item.id).size)}</td>
          </tr>`).join("")}
      </tbody>
    </table>
    ${missing.length ? `<p class="mt-3 break-inside-avoid"><span class="font-bold">${t("missing_items")}:</span> ${missing.map((item) => escapeHtml(product(item.id).name)).join(", ")}</p>` : ""}

    <section class="mt-6 flex flex-wrap items-end justify-between gap-4 border-t-2 border-ink pt-3 break-inside-avoid">
      <p>${plural("items", itemCount(order))} · ${plural("lines", lines.length)}</p>
      ${order.payment
        ? `<p class="text-[13pt] font-bold">${t("paid_by", { method: methodName(order.payment.method), amount: money(order.payment.amount) })}</p>`
        : `<div class="text-right"><p class="text-[9pt] font-bold uppercase">${t("to_pay_at_door")}</p><p class="text-[13pt] font-bold tabular-nums">${t("pay_card", { amount: money(total) })}</p><p class="text-[13pt] font-bold tabular-nums">${t("pay_cash", { amount: money(cash) })}</p></div>`}
    </section>`;
}
