/* Shows form errors next to the field. A valid form sends a "form:valid" event with its values. */
function checkField(input) {
  const message = fieldProblem({
    value: input.type === "checkbox" ? (input.checked ? "yes" : "") : input.value,
    required: input.required,
    rule: input.dataset.rule,
    matches: input.dataset.matches && document.getElementById(input.dataset.matches).value,
    emptyMessage: input.dataset.empty,
  });
  const error = document.getElementById(`${input.id}-error`);
  if (!error) return true;
  error.textContent = message;
  error.hidden = !message;
  input.removeAttribute("aria-invalid");
  if (message) input.setAttribute("aria-invalid", "true");
  return !message;
}

function clearErrors(form) {
  form.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
  form.querySelectorAll(".error").forEach((error) => (error.hidden = true));
}

const isInvalid = (input) => input.getAttribute?.("aria-invalid") === "true";

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!form.matches("[data-form]")) return;
  event.preventDefault();
  const invalid = [...form.elements].filter((input) => input.id && input.matches("input, select, textarea")).filter((input) => !checkField(input));
  if (invalid.length) {
    invalid[0].focus();
    return;
  }
  form.dispatchEvent(new CustomEvent("form:valid", { bubbles: true, detail: Object.fromEntries(new FormData(form)) }));
});

// After a first error, the message updates while the person types.
document.addEventListener("input", (event) => {
  if (isInvalid(event.target)) checkField(event.target);
  const copy = document.querySelector(`[data-matches="${event.target.id}"]`);
  if (copy && isInvalid(copy)) checkField(copy);
  const strength = document.querySelector(`[data-password-strength="${event.target.id}"]`);
  if (strength) showPasswordStrength(strength, event.target.value);
  const rules = document.querySelector(`[data-password-rules="${event.target.id}"]`);
  if (rules) showPasswordRules(rules, event.target.value);
});

document.addEventListener("click", (event) => {
  const toggle = event.target.closest("[data-show-password]");
  if (!toggle) return;
  const input = document.getElementById(toggle.dataset.showPassword);
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  toggle.innerHTML = icon(show ? "eyeOff" : "eye", "size-5");
  toggle.setAttribute("aria-label", toggle.getAttribute("aria-label").replace(/^\w+/, show ? "Hide" : "Show"));
});

function showPasswordRules(element, value) {
  element.innerHTML = PASSWORD_RULES.map(({ label, test }) => {
    const met = test(value);
    return `<li class="flex items-center gap-2 transition-colors ${met ? "font-medium text-brand-800" : "text-muted"}">${icon(met ? "check" : "dot", "size-4 shrink-0")}${label}<span class="sr-only">${met ? ", done" : ", not done"}</span></li>`;
  }).join("");
}

const STRENGTHS = [
  { label: "Weak", color: "bg-danger" },
  { label: "Fair", color: "bg-offer-400" },
  { label: "Good", color: "bg-offer-400" },
  { label: "Strong", color: "bg-brand-600" },
];

function showPasswordStrength(element, value) {
  const points = passwordStrength(value);
  const { label, color } = STRENGTHS[Math.max(points, 1) - 1];
  element.innerHTML = `
    <div class="mb-1.5 flex gap-1" aria-hidden="true">${STRENGTHS.map((_, index) => `<span class="h-1 grow rounded-full transition-colors ${index < points ? color : "bg-line"}"></span>`).join("")}</div>
    Password strength: ${label}`;
}

/* The rules are shown while the person is in the password field, until all are met or Escape is pressed. */
document.querySelectorAll("[data-rules-popup]").forEach((popup) => {
  const input = document.getElementById(popup.dataset.rulesPopup);
  const update = () => (popup.hidden = document.activeElement !== input || passwordStrength(input.value) === PASSWORD_RULES.length);
  ["focus", "blur", "input"].forEach((type) => input.addEventListener(type, update));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") popup.hidden = true;
  });
});

document.querySelectorAll("[data-password-strength]").forEach((element) => showPasswordStrength(element, ""));
document.querySelectorAll("[data-show-password]").forEach((toggle) => (toggle.innerHTML = icon("eye", "size-5")));
document.querySelectorAll("[data-password-rules]").forEach((element) => showPasswordRules(element, ""));
