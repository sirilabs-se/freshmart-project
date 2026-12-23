/* Product artwork, drawn for this mockup. Replace with photos by changing productImage(). */
const appleShape = "M100 72c-14-13-54-10-54 34 0 36 27 64 42 64 6 0 8-3 12-3s6 3 12 3c15 0 42-28 42-64 0-44-40-47-54-34z";
const pepperShape = "M100 70c-12-12-50-6-48 30 2 32 14 68 32 70 7 1 10-5 16-5s9 6 16 5c18-2 30-38 32-70 2-36-36-42-48-30z";
const leafShape = "M100 176c-2-22-40-40-40-84 0-34 24-54 40-64 16 10 40 30 40 64 0 44-38 62-40 84z";

const apple = (body, shade) => `
  <path fill="${body}" d="${appleShape}"/>
  <path fill="${shade}" d="M128 66c14 4 26 16 26 40 0 36-27 64-42 64-3 0-5-1-7-2 30-14 44-62 23-102z"/>
  <path fill="none" stroke="#6b4423" stroke-width="6" stroke-linecap="round" d="M100 78c-1-14 2-24 9-32"/>
  <path fill="#5c9a41" d="M108 60c6-18 24-24 42-20-4 18-22 28-42 20z"/>
  <ellipse cx="68" cy="98" rx="7" ry="14" fill="#fff" opacity=".4" transform="rotate(18 68 98)"/>`;

const pepper = (body, shade) => `
  <path fill="${body}" d="${pepperShape}"/>
  <path fill="${shade}" d="M126 64c14 2 23 14 22 36-2 32-14 68-32 70-4 0-7-1-9-3 20-20 32-68 19-103z"/>
  <path fill="none" stroke="${shade}" stroke-width="4" stroke-linecap="round" d="M88 82c-8 22-6 52 2 74"/>
  <path fill="#4c8a3a" d="M76 70c6-10 16-12 20-12 0-10-2-18-8-26l13-4c6 9 8 19 8 30 6 0 13 4 17 12-18 8-34 8-50 0z"/>
  <path fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".4" d="M66 92c-2 10-1 20 2 30"/>`;

const tomato = `
  <ellipse cx="100" cy="112" rx="50" ry="46" fill="#dc3d2a"/>
  <path fill="#bd2c1e" d="M132 77c34 24 18 80-32 81-6 0-11-1-16-2 44-6 66-42 48-79z"/>
  <path fill="#4c8a3a" d="M100 60l8 12 18-4-9 14 15 10-20 0-12 14-10-14-21 2 14-12-10-14 19 5z"/>
  <ellipse cx="68" cy="104" rx="7" ry="12" fill="#fff" opacity=".4" transform="rotate(24 68 104)"/>`;

const carrot = `
  <path fill="#5c9a41" d="M96 70C82 56 78 38 82 22c12 8 17 22 18 34 2-16 8-30 20-38 4 18-2 38-14 52z"/>
  <path fill="#f0812a" d="M100 64c18 0 27 10 24 26-5 32-12 60-20 88-1 5-7 5-8 0-8-28-15-56-20-88-3-16 6-26 24-26z"/>
  <path fill="#d9681a" d="M114 67c9 4 12 12 10 23-5 32-12 60-20 88-1 3-3 4-5 3 11-38 20-78 15-114z"/>
  <path fill="none" stroke="#c45a12" stroke-width="3" stroke-linecap="round" d="M80 94h14M104 112h14M88 130h12"/>`;

const leaf = (body, vein) => `
  <path fill="${body}" d="${leafShape}"/>
  <path fill="none" stroke="${vein}" stroke-width="4" stroke-linecap="round" d="M100 186V56M100 128l-22-22M100 128l22-22M100 98L82 80M100 98l18-18"/>`;

const strawberry = `
  <path fill="#dd2f3c" d="M100 66c22-16 54-4 52 26-2 34-34 72-52 80-18-8-50-46-52-80-2-30 30-42 52-26z"/>
  <path fill="#bd2030" d="M134 60c11 5 19 16 18 32-2 34-34 72-52 80l-5-3c32-26 52-70 39-109z"/>
  <path fill="#ffd98a" d="M72 92l4 8-7-1zM98 98l4 8h-7zM124 92l3 8-7 0zM84 120l4 8h-7zM112 122l4 8h-7zM98 144l4 8h-7z"/>
  <path fill="#4c8a3a" d="M100 78l-14 8-4-13-20 0 14-12-6-13 18 4 12-20 12 20 18-4-6 13 14 12h-20l-4 13z"/>`;

const at = (art, x, y, scale, angle = 0) =>
  `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${angle} 100 100)">${art}</g>`;

const lemonSlice = `
  <circle cx="134" cy="136" r="36" fill="#f3c01f"/><circle cx="134" cy="136" r="31" fill="#fff6cf"/>
  ${[0, 60, 120, 180, 240, 300].map((angle) => `<path fill="#fadb55" transform="rotate(${angle} 134 136)" d="M134 132l-10-21c6-4 14-4 20 0z"/>`).join("")}`;

const cucumberSlice = (x, y) => `
  <circle cx="${x}" cy="${y}" r="27" fill="#3f7d3a"/><circle cx="${x}" cy="${y}" r="23" fill="#d7ebb4"/>
  ${[0, 60, 120, 180, 240, 300].map((angle) => `<ellipse cx="${x}" cy="${y - 11}" rx="2.6" ry="5" fill="#a9cf7c" transform="rotate(${angle} ${x} ${y})"/>`).join("")}`;

const egg = (x, y, fill) => `<path fill="${fill}" d="M${x} ${y}c11 0 19 18 19 30s-8 20-19 20-19-8-19-20 8-30 19-30z"/>`;

const bottle = (drink, shade, cap, label) => `<path fill="${drink}" d="M86 38h28v24c0 14 24 20 24 46v62c0 7-5 12-12 12H74c-7 0-12-5-12-12v-62c0-26 24-32 24-46z"/><path fill="${shade}" d="M114 62c0 14 24 20 24 46v62c0 7-5 12-12 12h-14c6 0 8-6 8-12v-62c0-22-14-30-14-46V38h8z"/><rect x="82" y="20" width="36" height="20" rx="5" fill="${cap}"/><path fill="#fff" d="M62 112h76v46H62z"/><path fill="#e3ebe7" d="M120 112h18v46h-18z"/>${label}`;

const ARTWORK = {
  apples: at(apple("#e2574c", "#c33d38"), 48, 12, 0.72, 10) + at(apple("#d94136", "#b52d2b"), -8, 38, 0.8, -6),
  spinach: at(leaf("#3f8a44", "#8fc27a"), -6, 26, 0.78, -38) + at(leaf("#3f8a44", "#8fc27a"), 50, 26, 0.78, 38) + at(leaf("#57a255", "#b4dc9c"), 14, 14, 0.86),
  carrots: at(carrot, -14, 18, 0.88, 24) + at(carrot, 38, 18, 0.88, -24) + at(carrot, 10, 10, 0.92),
  tomatoes: `<path fill="none" stroke="#4c8a3a" stroke-width="7" stroke-linecap="round" d="M38 62c38-22 86-24 126-4M100 46l2-18"/>` + at(tomato, -16, 22, 0.72) + at(tomato, 72, 20, 0.72) + at(tomato, 26, 58, 0.76),
  avocados: at(`<path fill="#2f5a34" d="M100 24c-22 0-28 24-34 46-6 20-20 32-20 58 0 30 24 50 54 50s54-20 54-50c0-26-14-38-20-58-6-22-12-46-34-46z"/><path fill="#234828" d="M128 58c8 26 26 42 26 70 0 30-24 50-54 50-7 0-14-1-20-3 48-10 64-60 48-117z"/>`, 44, 4, 0.78, 18) + at(`<path fill="#2f5a34" d="M100 24c-22 0-28 24-34 46-6 20-20 32-20 58 0 30 24 50 54 50s54-20 54-50c0-26-14-38-20-58-6-22-12-46-34-46z"/><path fill="#a8c85f" d="M100 32c-17 0-21 21-27 42-6 20-19 31-19 54 0 26 21 42 46 42s46-16 46-42c0-23-13-34-19-54-6-21-10-42-27-42z"/><path fill="#e9efae" d="M100 44c-11 0-14 17-19 34-6 19-17 29-17 50 0 20 16 32 36 32s36-12 36-32c0-21-11-31-17-50-5-17-8-34-19-34z"/><circle cx="100" cy="126" r="22" fill="#7a4a24"/><circle cx="93" cy="119" r="6" fill="#a87040"/>`, -14, 34, 0.82, -12),
  peppers: at(pepper("#f3b62c", "#d99816"), 62, 8, 0.7, 14) + at(pepper("#5fa044", "#447f30"), -20, 14, 0.7, -14) + at(pepper("#d93a2b", "#b5271d"), 16, 44, 0.8),
  broccoli: `<path fill="#a9cc7a" d="M82 104h38c0 24 4 44 14 66-20 10-48 10-66 0 10-22 14-42 14-66z"/><path fill="#8db55f" d="M108 110h12c0 22 4 40 14 60-8 4-16 6-24 7 4-22 2-44-2-67z"/><g fill="#3c7f3f"><circle cx="58" cy="90" r="30"/><circle cx="144" cy="90" r="30"/><circle cx="82" cy="60" r="32"/><circle cx="122" cy="62" r="32"/><circle cx="101" cy="96" r="30"/></g><g fill="#559c52"><circle cx="50" cy="80" r="14"/><circle cx="76" cy="48" r="16"/><circle cx="116" cy="48" r="15"/><circle cx="146" cy="78" r="13"/><circle cx="98" cy="86" r="15"/></g>`,
  bananas: `<g stroke-linejoin="round"><path fill="#e7b81e" d="M62 34c-18 62 16 124 92 126 9 0 12-10 4-15-46-22-64-58-74-110z"/><path fill="#fad443" d="M56 34c-34 62-10 130 66 146 9 2 13-8 6-14-40-28-52-72-50-130z"/><path fill="none" stroke="#dba915" stroke-width="4" stroke-linecap="round" d="M62 56c-12 48 4 86 44 108"/><path fill="#7a5a1e" d="M54 38l4-18 24-2 3 20c-10 5-22 5-31 0z"/><path fill="#7a5a1e" d="M122 180c9 2 13-8 6-14l-9 4zM154 160c9 0 12-10 4-15l-8 5z"/></g>`,
  strawberries: at(strawberry, 60, 6, 0.66, 16) + at(strawberry, -4, 14, 0.68, -14) + at(strawberry, 30, 60, 0.72, 4),
  potatoes: `<path fill="#c99a55" d="M96 50c30-16 72-4 76 26 4 28-26 44-54 40-32-4-50-50-22-66z"/><path fill="#dcb26d" d="M40 84c22-24 70-10 78 20 8 34-22 60-54 52C32 148 20 106 40 84z"/><path fill="#e8c585" d="M104 112c22-14 58-4 60 24 2 24-24 38-48 34-28-4-34-44-12-58z"/><g fill="#a87a3b"><ellipse cx="60" cy="108" rx="4" ry="2.5"/><ellipse cx="82" cy="130" rx="4" ry="2.5"/><ellipse cx="72" cy="90" rx="3" ry="2"/><ellipse cx="134" cy="72" rx="4" ry="2.5"/><ellipse cx="152" cy="90" rx="3" ry="2"/><ellipse cx="124" cy="136" rx="4" ry="2.5"/><ellipse cx="144" cy="152" rx="3" ry="2"/></g>`,
  cucumber: `<g transform="rotate(-32 100 90)"><rect x="12" y="62" width="172" height="46" rx="23" fill="#4a8d42"/><path fill="#37702f" d="M14 92c4 10 12 16 21 16h126c13 0 23-10 23-23 0-3 0-5-1-8-4 10-14 15-26 15z"/><path stroke="#7bb565" stroke-width="4" stroke-linecap="round" d="M38 74h44M96 74h30M140 76h16"/></g>${cucumberSlice(92, 148)}${cucumberSlice(140, 138)}`,
  lemons: `<g transform="rotate(-18 84 84)"><path fill="#f6cc2f" d="M18 84c8-4 10-8 16-18 20-30 78-30 98 0 6 10 8 14 18 18-10 4-12 8-18 18-20 30-78 30-98 0-6-10-8-14-16-18z"/><path fill="#e2b01a" d="M122 54c4 4 7 8 10 12 6 10 8 14 18 18-10 4-12 8-18 18-18 27-66 30-90 9 44 8 80-20 80-57z"/><ellipse cx="60" cy="68" rx="14" ry="6" fill="#fff" opacity=".45" transform="rotate(-24 60 68)"/></g>${lemonSlice}`,
  salmon: `<path fill="#c9c4bb" d="M26 120c4 24 40 36 82 32 42-4 68-22 68-44l-6-14-140 14z"/><path fill="#f28a5f" d="M24 108c10-40 60-60 100-54 34 5 56 30 52 54-4 22-40 32-76 34-42 2-80-10-76-34z"/><path fill="none" stroke="#fbc3a3" stroke-width="6" stroke-linecap="round" d="M58 76c14 14 18 36 14 58M88 62c16 18 22 46 16 74M120 60c14 18 18 44 12 70M148 72c8 14 10 30 6 46"/>`,
  milk: `<path fill="#fff" d="M62 78h76v96H62z"/><path fill="#dfe8e4" d="M120 78h18v96h-18z"/><path fill="#1c6f56" d="M62 78l16-34h60l-18 34zM62 122h76v34H62z"/><path fill="#145c47" d="M138 44v34h-18zM120 122h18v34h-18z"/><path fill="#0d4f3c" d="M78 28h60v16H78z"/><path fill="#1c6f56" d="M90 88c10 12 13 17 13 22a13 13 0 01-26 0c0-5 3-10 13-22z"/><path fill="none" stroke="#9fb3aa" stroke-width="2.5" d="M62 78h76v96H62z"/>`,
  eggs: `${[46, 82, 118, 154].map((x) => egg(x, 64, "#e0a878")).join("")}${[64, 100, 136].map((x) => egg(x, 78, "#f0c49c")).join("")}<path fill="#b8b2a4" d="M18 112c8 0 10 10 18 10s10-10 18-10 10 10 18 10 10-10 18-10 10 10 20 10 10-10 18-10 10 10 18 10 10-10 18-10 10 8 18 8l-8 40c-2 8-6 12-14 12H40c-8 0-12-4-14-12z"/><path fill="#a29c8d" d="M22 138h156l-4 18H26z"/>`,
  yoghurt: `<path fill="#e3ebe7" d="M48 70h104l-12 96c-1 6-5 8-10 8H70c-5 0-9-2-10-8z"/><path fill="#cbd7d1" d="M126 70h26l-12 96c-1 6-5 8-10 8h-14z"/><path fill="#3b78b5" d="M51 94h98l-6 48H57z"/><path fill="#2d629a" d="M124 94h25l-6 48h-24z"/><rect x="42" y="52" width="116" height="20" rx="8" fill="#3b78b5"/><path fill="#fff" d="M78 118c0-14 10-18 22-18s22 4 22 18c0 12-12 16-22 16s-22-4-22-16z"/><path fill="none" stroke="#3b78b5" stroke-width="3" stroke-linecap="round" d="M90 120c4-8 16-8 18-2s-8 8-10 3"/>`,
  bread: `<path fill="#a8672c" d="M20 118c0-40 36-66 82-66s78 26 78 62c0 28-26 44-80 44s-80-14-80-40z"/><path fill="#c98540" d="M26 112c2-34 34-54 76-54s72 22 72 50c0 24-26 34-74 34s-76-8-74-30z"/><g fill="#f3d9a8"><path d="M58 78c14 6 20 20 18 38-12-6-20-20-18-38zM92 68c14 8 20 24 17 44-13-8-20-24-17-44zM128 72c12 8 17 22 14 38-11-7-17-21-14-38z"/></g>`,
  coffee: `<path fill="#3a2b22" d="M56 44h88l8 130H48z"/><path fill="#2a1e17" d="M120 44h24l8 130h-28z"/><path fill="#f6b13d" d="M53 92h94l3 46H50z"/><path fill="#241812" d="M56 30h88v18H56z"/><g transform="rotate(28 100 115)"><ellipse cx="100" cy="115" rx="13" ry="18" fill="#3a2b22"/><path fill="none" stroke="#f6b13d" stroke-width="3" d="M101 98c-7 11 6 22-2 34"/></g>`,
  juice: bottle("#f59a2c", "#d97f14", "#1c6f56", `<circle cx="98" cy="136" r="16" fill="#f59a2c"/><path fill="#4c8a3a" d="M98 121c2-8 10-10 16-9-1 7-8 11-16 9z"/>`),
  water: bottle("#8cc4e4", "#5fa6cf", "#2d629a", `<g fill="#3b78b5"><circle cx="90" cy="142" r="8"/><circle cx="107" cy="134" r="6"/><circle cx="95" cy="123" r="4.500"/></g>`),
  elderflower: bottle("#cfdc7c", "#b0c052", "#0d4f3c", `<g fill="#8db55f"><circle cx="98" cy="125" r="6.500"/><circle cx="109" cy="133" r="6.500"/><circle cx="105" cy="146" r="6.500"/><circle cx="91" cy="146" r="6.500"/><circle cx="87" cy="133" r="6.500"/></g><circle cx="98" cy="136" r="5" fill="#f6b13d"/>`),
  peas: `<path fill="#2f7d5d" d="M50 34h100l6 140H44z"/><path fill="#236449" d="M126 34h24l6 140h-28z"/><path fill="#d8eae1" d="M48 24h104v14H48z"/><path fill="#eef6f2" d="M62 70h76v66H62z"/><path fill="#5c9a41" d="M66 112c10 26 58 26 68 0z"/><g fill="#8cc463"><circle cx="80" cy="108" r="10"/><circle cx="100" cy="105" r="11"/><circle cx="120" cy="108" r="10"/></g>`,
};

/* Pictures sit beside the product name, so they are decorative for screen readers. */
function productImage(id, className = "") {
  return `<svg viewBox="0 0 200 200" class="${className}" aria-hidden="true" focusable="false">${ARTWORK[id] ?? ""}</svg>`;
}

const GOOGLE_LOGO = `<svg viewBox="0 0 48 48" class="size-5" aria-hidden="true" focusable="false"><path fill="#ea4335" d="M24 9.500c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285f4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z"/><path fill="#fbbc05" d="M10.500 28.600a14.500 14.500 0 010-9.200l-8-6.200a24 24 0 000 21.600z"/><path fill="#34a853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
