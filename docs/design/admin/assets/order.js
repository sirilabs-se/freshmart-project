/* One order: packing, the next step, cancelling, payment and history. */
const main = document.getElementById("main");
const order = orders.find(pageParams.get("number") ?? "FM001241");
const NEXT_STEP = {
  placed: { action: "mark_packed", status: "packed", event: "packed", toast: "packed_toast" },
  packed: { action: "send_out", status: "out_for_delivery", event: "sent", toast: "sent_toast" },
  out_for_delivery: { action: "deliver_and_pay" },
};
const canEdit = () => ["placed", "packed"].includes(order.status);
const canCancel = () => ["placed", "packed", "out_for_delivery"].includes(order.status);

let draft = {}; // Lowered quantities that are not saved yet: { productId: quantity }.
const picked = new Set(); // Packing ticks are only a help and are never saved.
let problem = ""; // "offline" or "conflict" after a failed save.
let busy = false;

const quantity = (item) => draft[item.id] ?? item.quantity;
const changes = () => order.items.filter((item) => quantity(item) < item.quantity);

/* ---------- Parts of the page ---------- */
function packingLine(item) {
  const { name, size, price } = product(item.id);
  const now = quantity(item);
  const pickedId = `pick-${item.id}`;
  const badge = now === 0
    ? `<span class="inline-flex items-center gap-1 rounded-full border border-danger px-2 py-0.5 text-sm font-semibold text-danger">${icon("alert", "size-4")}${t("missing")}</span>`
    : now < item.ordered
      ? `<span class="inline-flex items-center gap-1 rounded-full bg-offer-100 px-2 py-0.5 text-sm font-semibold text-offer-800">${icon("minus", "size-4")}${t("reduced_from", { count: item.ordered })}</span>`
      : "";
  const stepper = canEdit()
    ? `<div role="group" aria-label="${escapeHtml(t("quantity_of", { name }))}" class="stepper w-32 shrink-0">
        <button type="button" id="dec-${item.id}" data-dec="${item.id}" aria-label="${escapeHtml(t("one_less", { name }))}" ${now === 0 ? 'aria-disabled="true" class="cursor-not-allowed opacity-40"' : ""}>${icon("minus", "size-5")}</button>
        <span class="grow pr-11 text-center font-semibold tabular-nums">${now}</span>
      </div>`
    : `<span class="w-32 shrink-0 text-center font-semibold tabular-nums">${t("quantity_short", { count: now })}</span>`;
  return `
    <li class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3 has-[:checked]:bg-brand-50 sm:flex-nowrap">
      <label for="${pickedId}" class="flex min-h-11 min-w-0 grow basis-full items-center gap-3 sm:basis-auto">
        <input type="checkbox" id="${pickedId}" data-pick="${item.id}" class="size-6 shrink-0" ${picked.has(item.id) ? "checked" : ""}>
        <span class="min-w-0"><span class="block font-medium wrap-anywhere">${escapeHtml(name)}</span><span class="block text-sm text-muted">${escapeHtml(size)} · ${money(price)}</span>${badge ? `<span class="mt-1 block">${badge}</span>` : ""}</span>
      </label>
      <div class="ml-9 flex grow items-center justify-between gap-4 sm:ml-0 sm:grow-0">
        ${stepper}
        <span class="w-24 text-right font-semibold tabular-nums">${money(price * now)}</span>
      </div>
    </li>`;
}

function saveBar() {
  const count = changes().length;
  if (!count || !canEdit()) return "";
  return `
    <div id="save-bar" class="sticky bottom-20 z-10 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-control bg-white p-3 shadow-float ring-1 ring-line md:bottom-4">
      <p class="font-semibold">${plural("unsaved_changes", count)}</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" id="undo" class="btn btn-secondary">${t("undo")}</button>
        <button type="button" id="save-quantities" class="btn btn-primary">${t("save_quantities")}</button>
      </div>
    </div>`;
}

function packingCard() {
  const lines = order.items.length;
  return `
    <section class="card min-w-0 p-4 sm:p-6" aria-labelledby="packing-title">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="packing-title" class="text-lg font-bold">${t("packing_list")}</h2>
        <p class="text-sm font-semibold text-muted" aria-live="polite">${t("picked_count", { picked: picked.size, total: lines })}</p>
      </div>
      <p class="mt-1 text-sm text-muted">${canEdit() ? t("packing_hint_edit") : order.status === "cancelled" ? t("packing_hint_cancelled") : t("packing_hint")}</p>
      <ul class="mt-3">${order.items.map(packingLine).join("")}</ul>
      ${saveBar()}
    </section>`;
}

function customerCard() {
  return `
    <section class="card p-4 sm:p-6" aria-labelledby="customer-title">
      <h2 id="customer-title" class="text-lg font-bold">${t("customer")}</h2>
      <p class="mt-2 font-semibold wrap-anywhere">${escapeHtml(order.name)}</p>
      ${order.phone ? `<a href="tel:${order.phone.replace(/\s/g, "")}" class="link mt-1 inline-flex min-h-11 items-center gap-2">${icon("phone", "size-5")}${escapeHtml(order.phone)}</a>` : ""}
      <h3 class="mt-3 text-sm font-semibold text-muted">${t("address")}</h3>
      <address class="mt-1 not-italic wrap-anywhere">${escapeHtml(order.street)}<br>${formatPostcode(order.postcode)} ${escapeHtml(order.city)}</address>
      ${order.details ? `<p class="mt-2 rounded-control bg-tile px-3 py-2 font-semibold wrap-anywhere"><span class="block text-sm font-normal text-muted">${t("door_code")}</span>${escapeHtml(order.details)}</p>` : ""}
      ${order.note ? `
        <h3 class="mt-4 flex items-center gap-2 text-sm font-semibold text-muted">${icon("note", "size-4")}${t("note")}</h3>
        <p class="mt-1 rounded-control border border-offer-400 bg-offer-100 p-3 whitespace-pre-line wrap-anywhere">${escapeHtml(order.note)}</p>` : ""}
    </section>`;
}

function totalsCard() {
  const totals = orderTotals(order);
  const ordered = orderTotals(order, Object.fromEntries(order.items.map((item) => [item.id, item.ordered])));
  const row = (label, value, strong = false) => `<div class="flex justify-between gap-4 ${strong ? "border-t border-line pt-2 text-lg font-bold" : ""}"><dt>${label}</dt><dd class="tabular-nums">${value}</dd></div>`;
  const paid = order.payment;
  return `
    <section class="card p-4 sm:p-6" aria-labelledby="totals-title">
      <h2 id="totals-title" class="text-lg font-bold">${t("totals")}</h2>
      <dl class="mt-3 grid gap-2">
        ${row(t("subtotal"), money(totals.subtotal))}
        ${totals.discount ? row(t("discount", { code: order.promoCode, percent: order.promoPercent }), `− ${money(totals.discount)}`) : ""}
        ${row(t("delivery"), totals.delivery ? money(totals.delivery) : t("free"))}
        ${row(t("total"), money(totals.total), true)}
        ${ordered.total !== totals.total ? `<div class="flex justify-between gap-4 text-sm text-muted"><dt>${t("total_when_ordered")}</dt><dd class="tabular-nums">${money(ordered.total)}</dd></div>` : ""}
      </dl>
      ${paid
        ? `<p class="mt-4 flex items-start gap-2 rounded-control bg-brand-50 p-3">${icon(paid.method, "size-5 shrink-0 text-brand-800")}<span><span class="font-semibold">${t("paid_by", { method: methodName(paid.method), amount: money(paid.amount) })}</span><span class="block text-sm text-muted">${t("collected_by", { name: escapeHtml(paid.by), when: formatWhen(paid.at) })}</span></span></p>
          ${isOwner() ? `<button type="button" id="correct-payment" class="btn btn-secondary mt-3 w-full">${t("correct_payment")}</button>` : ""}`
        : order.status !== "cancelled"
          ? `<div class="mt-4 rounded-control bg-tile p-3"><p class="text-sm font-semibold text-muted">${t("to_pay_at_door")}</p><p class="mt-1 tabular-nums">${t("pay_card", { amount: money(totals.total) })}</p><p class="tabular-nums">${t("pay_cash", { amount: money(totals.cash) })}</p></div>`
          : ""}
    </section>`;
}

function historyCard() {
  const events = [...order.history].reverse();
  return `
    <section class="card p-4 sm:p-6" aria-labelledby="history-title">
      <h2 id="history-title" class="text-lg font-bold">${t("history")}</h2>
      <ol class="mt-3 grid gap-3">
        ${events.map((event) => `
          <li class="grid gap-0.5 border-l-2 border-line pl-3">
            <span class="text-sm text-muted"><time datetime="${event.at}">${formatWhen(event.at)}</time></span>
            <span class="wrap-anywhere"><span class="font-semibold">${escapeHtml(event.actor)}</span> ${event.customer ? `<span class="text-sm text-muted">(${t("customer_word")})</span> ` : ""}${escapeHtml(eventText(event))}</span>
          </li>`).join("")}
      </ol>
    </section>`;
}

function problemBanner() {
  if (problem === "conflict") return `<div class="mt-4">${conflictMessage()}</div>`;
  if (problem === "offline") return `
    <div role="alert" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger bg-white p-4">
      <p class="flex items-start gap-3 font-semibold text-danger">${icon("alert", "size-5 shrink-0")}${t("save_failed_kept")}</p>
      <button type="button" id="dismiss" class="btn btn-secondary">${t("close")}</button>
    </div>`;
  return "";
}

function actions() {
  const next = NEXT_STEP[order.status];
  return `
    <div class="flex flex-wrap gap-2">
      ${next ? `<button type="button" id="next-step" class="btn btn-primary grow sm:grow-0" ${busy ? 'aria-disabled="true"' : ""}>${busy ? `${spinner()}${t("saving")}` : t(next.action)}</button>` : ""}
      <a href="packing-slip.html?number=${order.number}" class="btn btn-secondary">${icon("print", "size-5")}${t("print_slip")}</a>
      ${canCancel() ? `<button type="button" id="cancel" class="btn btn-secondary text-danger">${t("cancel_order")}</button>` : ""}
    </div>`;
}

function render() {
  const focused = document.activeElement;
  const focusWasInMain = main.contains(focused) && focused !== main;
  main.innerHTML = `
    <a href="orders.html?tab=${order.status}" class="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800">${icon("back", "size-5")}${t("nav_orders")}</a>
    ${problemBanner()}
    <div id="content" class="contents">
      <div class="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 tabindex="-1" class="text-2xl font-bold tracking-tight">${t("order_title", { number: order.number })}</h1>
          <p class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">${statusBadge(order.status)}<span>${t("placed_at", { when: formatWhen(order.placedAt) })}</span></p>
        </div>
        ${actions()}
      </div>
      ${order.status === "cancelled" ? `<p class="mt-4 flex items-center gap-2 rounded-control border border-line bg-white p-4">${icon("close", "size-5 shrink-0 text-muted")}<span>${t("cancelled_because", { reason: t(`reason_${order.cancelReason}`) })}</span></p>` : ""}
      <div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        ${packingCard()}
        <div class="grid content-start gap-6">${customerCard()}${totalsCard()}${historyCard()}</div>
      </div>
    </div>`;
  // Nothing can be changed until the person reloads after someone else's change.
  document.getElementById("content").inert = problem === "conflict";
  document.title = plainText(`${t("order_title", { number: order.number })} | ${STORE.name} ${t("admin")}`);
  // Keep the focus where it was. If that button is gone, for example "Cancel order" after cancelling, the heading gets it.
  const same = focusWasInMain && focused.id && document.getElementById(focused.id);
  if (same && !same.disabled && same.checkVisibility()) same.focus();
  else if (focusWasInMain) main.querySelector("h1").focus();
}

/* ---------- Saving ---------- */
async function save(change, success) {
  busy = true;
  render();
  try {
    await saveOrder(order, change);
    problem = "";
    toast(success);
  } catch (reason) {
    problem = reason;
  }
  busy = false;
  render();
  if (problem) {
    // The focus goes to the button that helps: "Reload" after someone else's change, otherwise "Close" on the message.
    const alert = main.querySelector("[role=alert]");
    alert.scrollIntoView({ block: "center" });
    alert.querySelector("button").focus();
  }
}

async function saveQuantities() {
  if (!canEdit() || !changes().length) return;
  // With nothing left, the order is cancelled instead.
  if (order.items.every((item) => quantity(item) === 0)) {
    const cancel = await askToConfirm({ title: t("nothing_left_title"), html: `<p>${t("nothing_left_text")}</p>`, action: t("cancel_order"), cancel: t("keep_editing"), danger: true });
    if (cancel) cancelOrder("out_of_stock");
    return;
  }
  const before = orderTotals(order).total;
  const after = orderTotals(order, draft).total;
  const list = changes().map((item) => `<li>${escapeHtml(product(item.id).name)}: ${quantity(item) === 0 ? t("missing").toLowerCase() : `${item.quantity} → ${quantity(item)}`}</li>`).join("");
  const agreed = await askToConfirm({
    title: t("confirm_quantities_title"),
    html: `
      <ul class="list-inside list-disc space-y-1 wrap-anywhere">${list}</ul>
      <dl class="mt-4 grid gap-1 rounded-control bg-tile p-3">
        <div class="flex justify-between gap-4"><dt>${t("old_total")}</dt><dd class="tabular-nums line-through">${money(before)}</dd></div>
        <div class="flex justify-between gap-4 text-lg font-bold"><dt>${t("new_total")}</dt><dd class="tabular-nums">${money(after)}</dd></div>
      </dl>
      <p class="mt-3 text-sm text-muted">${t("confirm_quantities_text")}</p>`,
    action: t("save_quantities"),
    cancel: t("keep_editing"),
  });
  if (!agreed) return;
  const saved = changes().map((item) => ({ id: item.id, from: item.quantity, to: quantity(item) }));
  await save((changed) => {
    for (const { id, to } of saved) changed.items.find((item) => item.id === id).quantity = to;
    addEvent(changed, "quantities", { changes: saved });
  }, t("quantities_saved"));
  if (!problem) draft = {};
  render();
}

function correctPayment() {
  const current = order.payment.method;
  const { total, cash } = orderTotals(order);
  const amounts = { card: total, cash };
  const dialog = openDialog(`
    <form novalidate>
      <div class="flex items-start justify-between gap-3"><h2 id="{title-id}" class="text-xl font-bold">${t("correct_payment")}</h2>${closeButton()}</div>
      <p class="mt-2 text-muted">${t("now_paid_by", { method: methodName(current), amount: money(order.payment.amount) })}</p>
      <fieldset class="mt-4">
        <legend class="mb-2 font-semibold">${t("new_method")}</legend>
        <div class="grid gap-2">
          ${["card", "cash"].map((method) => `
            <label class="choice"><input type="radio" name="method" value="${method}" ${method === current ? "disabled" : "checked"}>${icon(method, "size-5 shrink-0 text-muted")}<span>${t(`pay_${method}`, { amount: money(amounts[method]) })}${method === current ? ` <span class="text-sm">(${t("current")})</span>` : ""}</span></label>`).join("")}
        </div>
      </fieldset>
      <label for="comment" class="label mt-4">${t("comment")}</label>
      <p id="comment-hint" class="mb-1.5 text-sm text-muted">${t("comment_hint")}</p>
      <textarea id="comment" rows="3" maxlength="500" required aria-describedby="comment-hint comment-error" class="field py-2.5"></textarea>
      <p id="comment-error" class="error" hidden>${t("comment_required")}</p>
      <div id="correct-problem" class="mt-3" role="alert"></div>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" data-close class="btn btn-secondary">${t("go_back")}</button>
        <button id="save-correction" class="btn btn-primary">${t("save_correction")}</button>
      </div>
    </form>`);
  const form = dialog.querySelector("form");
  const comment = form.elements.comment;
  const button = dialog.querySelector("#save-correction");
  const problemArea = dialog.querySelector("#correct-problem");
  // The dialog stays open while saving. If saving fails, the error is shown here and the method and comment are kept.
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dialog.hasAttribute("data-saving")) return;
    const text = comment.value.trim();
    dialog.querySelector("#comment-error").hidden = Boolean(text);
    if (text) comment.removeAttribute("aria-invalid");
    else comment.setAttribute("aria-invalid", "true");
    if (!text) return comment.focus();
    const method = form.elements.method.value;
    problemArea.innerHTML = "";
    setSaving(dialog, true, button);
    try {
      await saveOrder(order, (changed) => {
        changed.payment = { ...changed.payment, method, amount: amounts[method] };
        addEvent(changed, "corrected", { from: current, to: method, comment: text });
      });
      setSaving(dialog, false, button);
      dialog.close();
      toast(t("payment_corrected"));
      render();
    } catch (failure) {
      showSaveProblem(dialog, problemArea, failure, button, order);
    }
  });
}

/* Unsaved quantity changes are dropped when the order is cancelled. */
function cancelOrder(selected = "") {
  cancelWithReason(order, {
    title: t("cancel_order"),
    selected,
    onDone: () => {
      draft = {};
      render();
    },
  });
}

/* ---------- Events ---------- */
main.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button || busy) return;
  if (button.dataset.dec) {
    const item = order.items.find((line) => line.id === button.dataset.dec);
    if (quantity(item) > 0) draft[item.id] = quantity(item) - 1;
    render();
  } else if (button.id === "undo") {
    draft = {};
    render();
    document.getElementById("packing-title").scrollIntoView({ block: "nearest" });
  } else if (button.id === "save-quantities") {
    saveQuantities();
  } else if (button.id === "next-step") {
    if (changes().length) {
      toast(t("save_first"), true);
      return document.getElementById("save-quantities").focus();
    }
    const next = NEXT_STEP[order.status];
    if (!next.status) {
      return openPaymentSheet(order, (reason = "") => {
        problem = reason;
        render();
      });
    }
    await save((changed) => {
      changed.status = next.status;
      addEvent(changed, next.event);
    }, t(next.toast, { number: order.number }));
  } else if (button.id === "cancel") {
    cancelOrder();
  } else if (button.id === "correct-payment") {
    correctPayment();
  } else if (button.id === "dismiss") {
    problem = "";
    render();
  } else if (button.matches("[data-reload]")) {
    reloadAfterConflict(order);
  }
});

main.addEventListener("change", ({ target }) => {
  if (!target.dataset.pick) return;
  if (target.checked) picked.add(target.dataset.pick);
  else picked.delete(target.dataset.pick);
  render();
});

const exampleLinks = [
  ["FM001241", t("status_placed")],
  ["FM001239", t("mock_forty")],
  ["FM001240", t("mock_long")],
  ["FM001238", t("mock_reduced")],
  ["FM001236", t("status_out_for_delivery")],
  ["FM001233", t("status_delivered")],
  ["FM001229", t("status_cancelled")],
];
addMockupControls(`
  ${mockupLinks(t("mock_examples"), exampleLinks.map(([number, label]) => [`order.html?number=${number}`, `${number}: ${label}`]))}
  <button type="button" id="mock-conflict" class="btn btn-secondary w-full">${t("mock_conflict")}</button>`);
document.getElementById("mock-conflict").addEventListener("click", ({ target }) => {
  sessionStorage.setItem(CONFLICT_KEY, "yes");
  target.textContent = t("mock_conflict_set");
});

if (order) render();
else main.innerHTML = `<h1 class="text-2xl font-bold">${t("order_not_found")}</h1><a href="orders.html" class="btn btn-primary mt-4">${t("nav_orders")}</a>`;
