/* Sign in, register, password and profile forms. Nothing is sent: this is a mockup. */
const EMAIL_KEY = "freshmart-last-email";
const byId = (id) => document.getElementById(id);
const on = (id, type, handler) => byId(id)?.addEventListener(type, handler);

/* Swaps the form for a message, and moves focus to its heading. */
function showResult(hideId, showId) {
  byId(hideId).hidden = true;
  byId(showId).hidden = false;
  byId(showId).querySelector("h1").focus();
}

on("login-form", "form:valid", ({ detail }) => {
  // Type "wrong" as the password to see the error.
  if (detail.password === "wrong") {
    byId("login-error").hidden = false;
    byId("login-error").focus();
    return;
  }
  session.signIn(SAMPLE_USER);
  location.href = "home.html";
});

on("google", "click", () => {
  session.signIn(SAMPLE_USER);
  location.href = "home.html";
});

on("register-form", "form:valid", ({ detail }) => {
  writeStored(EMAIL_KEY, detail.email);
  location.href = "verify-email.html";
});

/* Shows how long the reset link still works. */
let countdown;
function startCountdown() {
  const end = Date.now() + 60 * 60 * 1000;
  const tick = () => {
    const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    byId("countdown").textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    if (seconds) return;
    clearInterval(countdown);
    toast("The reset link has expired. Send a new one.", true);
  };
  clearInterval(countdown);
  countdown = setInterval(tick, 1000);
  tick();
}

on("forgot-form", "form:valid", ({ detail }) => {
  byId("sent-to").textContent = detail.email;
  showResult("forgot", "forgot-sent");
  startCountdown();
});

on("reset-form", "form:valid", () => showResult("reset", "reset-done"));

if (byId("verify-sent")) {
  byId("sent-to").textContent = readStored(EMAIL_KEY, SAMPLE_USER.email);
  if (pageParams.has("verified")) showResult("verify-sent", "verify-done");
}

on("resend", "click", ({ currentTarget: button }) => {
  const label = button.querySelector("span");
  const text = label.textContent;
  let seconds = 30;
  const tick = () => {
    button.disabled = seconds > 0;
    label.textContent = seconds > 0 ? `Send again in ${seconds} s` : text;
    if (seconds-- > 0) setTimeout(tick, 1000);
  };
  tick();
  if (byId("countdown")) startCountdown();
  toast("We sent a new email");
});

if (byId("profile-form")) {
  ["firstName", "lastName", "email", "phone"].forEach((field) => (byId("profile-form").elements[field].value = session.user[field] ?? ""));
}
on("profile-form", "form:valid", ({ detail }) => {
  session.signIn({ ...session.user, ...detail });
  toast("Your details are saved");
});
on("password-form", "form:valid", ({ target }) => {
  target.reset();
  document.querySelectorAll("[data-password-rules]").forEach((element) => showPasswordRules(element, ""));
  toast("Your password is changed");
});
on("preferences", "change", () => toast("Your choice is saved"));
if (byId("google")) byId("google").insertAdjacentHTML("afterbegin", GOOGLE_LOGO);
