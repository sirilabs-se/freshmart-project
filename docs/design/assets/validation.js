/* Form rules only: no page code here. */
const PASSWORD_RULES = [
  { label: "At least 8 characters", test: (value) => value.length >= 8 },
  { label: "One uppercase letter", test: (value) => /\p{Lu}/u.test(value) },
  { label: "One number", test: (value) => /\d/.test(value) },
  { label: "One special character, like ! or ?", test: (value) => /[^\p{L}\d\s]/u.test(value) },
];

/* From 0 to 4: one point for each rule that is met. */
const passwordStrength = (value) => PASSWORD_RULES.filter((rule) => rule.test(value)).length;

const FIELD_RULES = {
  email: { test: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), message: "Enter an email address like name@example.com" },
  phone: { test: (value) => /^\+?[\d\s-]{7,}$/.test(value), message: "Enter a phone number like 070 123 45 67" },
  postcode: { test: (value) => /^\d{3}\s?\d{2}$/.test(value), message: "Enter a postcode with 5 digits, like 111 31" },
  password: { test: (value) => PASSWORD_RULES.every((rule) => rule.test(value)), message: "Choose a password that meets all the rules" },
};

/* Returns a message, or an empty string when the value is fine. */
function fieldProblem({ value, required, rule, matches, emptyMessage }) {
  const text = value.trim();
  if (!text) return required ? emptyMessage : "";
  if (matches !== undefined && value !== matches) return "The passwords do not match";
  // Spaces count in a password, so it is checked as typed.
  return rule && !FIELD_RULES[rule].test(rule === "password" ? value : text) ? FIELD_RULES[rule].message : "";
}
