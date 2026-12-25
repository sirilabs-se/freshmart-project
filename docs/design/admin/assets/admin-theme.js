/*
 * Admin additions to the shared theme in ../assets/theme.js. Load after theme.js and before the Tailwind script.
 * Only tokens are used.
 */
themeStyle.textContent += `
@layer components {
  /* A dialog that slides up from the bottom: the payment sheet. On wider screens it floats. */
  .sheet {
    @apply fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-card bg-white p-5 text-ink shadow-float sm:bottom-6 sm:rounded-card;
    padding-bottom: max(1.25rem, env(safe-area-inset-bottom));
    transform: translateY(100%);
    transition: transform 320ms var(--ease-soft), overlay 320ms allow-discrete, display 320ms allow-discrete;
  }
  .sheet[open] { transform: none; }
  @starting-style { .sheet[open] { transform: translateY(100%); } }
  .sheet::backdrop { background: color-mix(in srgb, var(--color-brand-900) 45%, transparent); }

  /* Menus that open from a button: the account menu and the mockup panel. */
  .menu { @apply m-0 rounded-card border border-line bg-white p-2 text-ink shadow-float; inset: auto; }
  .menu-link { @apply flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left font-medium transition-colors hover:bg-tile; }
}
`;
