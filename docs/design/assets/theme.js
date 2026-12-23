/*
 * Design tokens and shared component styles (Tailwind v4).
 * Change the look here. Pages and scripts use only these tokens.
 * Load this file before the Tailwind browser script.
 * To move to a real build, copy the CSS below into your Tailwind entry file.
 */
const themeCss = `
@import "tailwindcss";

@theme {
  --color-*: initial;
  --color-white: #ffffff;
  --color-transparent: transparent;
  --color-current: currentColor;

  --color-brand-50: #eef6f2;
  --color-brand-100: #d8eae1;
  --color-brand-200: #b3d4c5;
  --color-brand-600: #1c6f56;
  --color-brand-700: #145c47;
  --color-brand-800: #0d4f3c;
  --color-brand-900: #083a2c;

  --color-offer-100: #fdefd0;
  --color-offer-400: #f6b13d;
  --color-offer-800: #86430b;

  --color-ink: #15231c;
  --color-muted: #55645c;
  --color-line: #dfe6e1;
  --color-control: #7d8c84;
  --color-page: #f0fdfa;
  --color-tile: #f3f6f2;
  --color-danger: #b42318;

  --font-sans: ui-sans-serif, system-ui, sans-serif;

  --radius-control: 0.75rem;
  --radius-card: 1.25rem;

  --shadow-card: 0 10px 28px -12px rgb(8 58 44 / 0.22);
  --shadow-float: 0 18px 50px -12px rgb(8 58 44 / 0.28);

  --ease-soft: cubic-bezier(0.2, 0.8, 0.2, 1);
  --animate-bump: bump 320ms var(--ease-soft);
  --animate-enter: enter 320ms var(--ease-soft) both;
  --animate-slide-in: slide 300ms cubic-bezier(0.4, 0, 0.2, 1) both;
  --animate-slide-out: slide 300ms cubic-bezier(0.4, 0, 0.2, 1) reverse both;
  --animate-hop: hop 2s ease-in-out 2;

  @keyframes bump { 40% { transform: scale(1.25); } }
  @keyframes enter { from { opacity: 0; transform: translateY(8px); } }
  @keyframes hop { 0%, 20%, 50%, 80%, 100% { transform: none; } 40% { transform: translateY(-10px); } 60% { transform: translateY(-5px); } }
  @keyframes slide { from { transform: translateX(calc(100% + 1rem)); } }
}

@layer base {
  html { scroll-padding-top: 9rem; -webkit-text-size-adjust: 100%; }
  body { @apply bg-page text-ink font-sans antialiased; }
  h1, h2, h3 { text-wrap: balance; }
  button, summary, select, [type="checkbox"], [type="range"] { cursor: pointer; }
  :focus-visible { outline: 3px solid var(--color-brand-600); outline-offset: 2px; }
  [tabindex="-1"]:focus { outline: none; }
  [type="checkbox"], [type="range"] { accent-color: var(--color-brand-800); }
  body:has(dialog[open]) { overflow: hidden; }
}

@layer components {
  .shell { @apply mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8; }

  .btn {
    @apply inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 font-semibold
      transition duration-200 ease-soft active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50;
  }
  .btn-primary { @apply bg-brand-800 text-white hover:bg-brand-700; }
  .btn-secondary { @apply border border-control bg-white text-ink hover:border-brand-800 hover:bg-brand-50; }
  .btn-soft { @apply bg-brand-50 text-brand-800 hover:bg-brand-100; }

  .icon-btn {
    @apply relative inline-grid size-11 shrink-0 place-items-center rounded-control text-ink
      transition duration-200 ease-soft hover:bg-brand-50 active:scale-95;
  }

  .field {
    @apply min-h-11 w-full rounded-control border border-control bg-white px-3.5 text-base text-ink
      transition-colors duration-200 placeholder:text-muted hover:border-brand-800;
  }
  /* On focus the border itself gets thicker, instead of a second line around it. */
  .field:focus-visible { border-color: var(--color-brand-800); outline: 2px solid var(--color-brand-800); outline-offset: -2px; }

  .link { @apply font-semibold text-brand-800 underline decoration-brand-200 underline-offset-4 transition-colors hover:decoration-brand-800; }

  .stepper { @apply flex h-11 items-center justify-between rounded-control bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-800; }
  .stepper button { @apply grid size-11 place-items-center rounded-control transition duration-200 hover:bg-brand-200 active:scale-90; }

  .skip-link { @apply fixed left-4 top-4 z-50 -translate-y-24 rounded-control bg-brand-800 px-5 py-3 font-semibold text-white transition-transform focus:translate-y-0; }

  .field[aria-invalid="true"] { border-color: var(--color-danger); }
  .field[aria-invalid="true"]:focus-visible { outline-color: var(--color-danger); }
  .error { @apply mt-1.5 text-sm font-medium text-danger; }
  .label { @apply mb-1.5 block font-semibold; }
  .card { @apply rounded-card border border-line bg-white; }

  /* A radio button shown as a card. */
  .choice {
    @apply flex min-h-14 cursor-pointer items-center gap-3 rounded-control border border-control bg-white px-4 py-3 transition duration-200 hover:border-brand-800;
  }
  .choice:has(:checked) { @apply border-brand-800 bg-brand-50 ring-1 ring-inset ring-brand-800; }
  .choice:has(:disabled) { @apply cursor-not-allowed border-line bg-tile text-muted; }
  .choice input { @apply size-5 shrink-0 accent-brand-800; }

  .modal {
    @apply m-auto w-[calc(100%-2rem)] max-w-lg rounded-card bg-white p-6 text-ink shadow-float;
    opacity: 0;
    transform: translateY(12px);
    transition: opacity 220ms, transform 220ms var(--ease-soft), overlay 220ms allow-discrete, display 220ms allow-discrete;
  }
  .modal[open] { opacity: 1; transform: none; }
  @starting-style { .modal[open] { opacity: 0; transform: translateY(12px); } }
  .modal::backdrop { background: rgb(8 58 44 / 0.45); }

  /* Side panels: native dialogs that slide in. */
  .panel {
    @apply fixed inset-y-0 m-0 h-dvh max-h-none w-full max-w-md bg-white text-ink shadow-float;
    transition: transform 320ms var(--ease-soft), overlay 320ms allow-discrete, display 320ms allow-discrete;
  }
  .panel-right { left: auto; right: 0; transform: translateX(100%); }
  .panel-left { left: 0; right: auto; transform: translateX(-100%); }
  .panel[open] { transform: none; }
  @starting-style {
    .panel-right[open] { transform: translateX(100%); }
    .panel-left[open] { transform: translateX(-100%); }
  }
  .panel::backdrop {
    background: rgb(8 58 44 / 0);
    transition: background 320ms, overlay 320ms allow-discrete, display 320ms allow-discrete;
  }
  .panel[open]::backdrop { background: rgb(8 58 44 / 0.45); }
  @starting-style { .panel[open]::backdrop { background: rgb(8 58 44 / 0); } }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after, ::backdrop {
    animation-duration: 1ms !important;
    transition-duration: 1ms !important;
  }
}
`;

const themeStyle = document.createElement("style");
themeStyle.type = "text/tailwindcss";
themeStyle.textContent = themeCss;
document.head.append(themeStyle);
