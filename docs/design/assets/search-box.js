/* Search field with suggestions while typing. Works with the arrow keys, Enter and Escape. */
class SearchBox extends HTMLElement {
  connectedCallback() {
    const id = this.getAttribute("input-id");
    this.innerHTML = `
      <form action="products.html" role="search" class="relative">
        <label for="${id}" class="sr-only">Search groceries</label>
        <input id="${id}" name="q" type="search" required value="${escapeHtml(pageParams.get("q") ?? "")}" placeholder="Search groceries" autocomplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" class="field pr-14">
        <button class="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-control bg-brand-800 text-white transition-colors duration-200 hover:bg-brand-700" aria-label="Search">${icon("search")}</button>
        <ul id="${id}-list" role="listbox" aria-label="Suggestions" hidden class="absolute inset-x-0 top-full z-50 mt-1.5 max-h-[60vh] animate-enter overflow-y-auto rounded-control border border-line bg-white p-2 shadow-float"></ul>
      </form>`;
    this.input = this.querySelector("input");
    this.list = this.querySelector("ul");

    this.input.addEventListener("input", () => this.suggest());
    this.input.addEventListener("focus", () => this.suggest());
    this.input.addEventListener("blur", () => this.close());
    this.input.addEventListener("keydown", (event) => this.onKey(event));
    this.list.addEventListener("mousedown", (event) => event.preventDefault()); // Keeps the focus in the field.
    this.list.addEventListener("click", (event) => this.choose(event.target.closest("[role=option]")));
  }

  get options() {
    return [...this.list.children];
  }

  suggest() {
    const { sections, products } = searchSuggestions(this.input.value);
    const option = (href, content) =>
      `<li role="option" aria-selected="false" data-href="${href}" class="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-3 py-1.5 transition-colors hover:bg-brand-50 aria-selected:bg-brand-100">${content}</li>`;
    this.list.innerHTML = [
      ...sections.map(({ id, name }) => option(`products.html?category=${id}`, `<span class="grid size-10 shrink-0 place-items-center text-brand-800">${icon("search", "size-5")}</span><span class="font-semibold">All in ${name}</span>`)),
      ...products.map(({ id, name, size, price }) => option(`product.html?id=${id}`, `
        ${productImage(id, "size-10 shrink-0")}
        <span class="min-w-0 grow"><span class="block truncate font-semibold">${name}</span><span class="block truncate text-sm text-muted">${size}${hasBought(id) ? ", bought before" : ""}</span></span>
        <span class="shrink-0 text-sm font-semibold tabular-nums">${formatPrice(price)}</span>`)),
    ].join("");
    this.options.forEach((item, index) => (item.id = `${this.list.id}-${index}`));
    this.input.removeAttribute("aria-activedescendant");
    this.toggle(this.options.length > 0);
  }

  toggle(open) {
    this.list.hidden = !open;
    this.input.setAttribute("aria-expanded", open);
  }

  close() {
    this.select(null);
    this.toggle(false);
  }

  select(option) {
    this.options.forEach((item) => item.setAttribute("aria-selected", item === option));
    if (!option) return this.input.removeAttribute("aria-activedescendant");
    this.input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  }

  choose(option) {
    if (option) location.href = option.dataset.href;
  }

  onKey(event) {
    if (this.list.hidden) {
      if (event.key === "ArrowDown") this.suggest();
      return;
    }
    const { options } = this;
    const current = options.findIndex((item) => item.getAttribute("aria-selected") === "true");
    if (event.key === "ArrowDown") this.select(options[(current + 1) % options.length]);
    else if (event.key === "ArrowUp") this.select(options.at(current === -1 ? -1 : current - 1));
    else if (event.key === "Escape") this.close();
    else if (event.key === "Enter" && current !== -1) this.choose(options[current]);
    else return;
    event.preventDefault();
  }
}
customElements.define("search-box", SearchBox);
