/* Sample data for the store admin mockup. Money is in öre, as in docs/data-model.md. */
const STORE = { name: "FreshMart", prefix: "FM" };

const STAFF = {
  owner: { name: "Sara Lindqvist" },
  staff: { name: "Johan Ek" },
  anna: { name: "Anna Berg" },
};

// id: [name, size, price in öre]. Product names are the store's own content, so they do not change with the language.
const PRODUCTS = Object.fromEntries(Object.entries({
  milk: ["Milk 3%", "1 l", 1890],
  bread: ["Sourdough bread", "750 g", 3990],
  bananas: ["Bananas", "1 kg", 2490],
  coffee: ["Dark roast coffee", "450 g", 6990],
  tomatoes: ["Cherry tomatoes", "250 g", 2310],
  eggs: ["Free-range eggs", "12 pieces", 4590],
  apples: ["Apples Ingrid Marie", "1 kg", 3290],
  carrots: ["Carrots", "1 kg", 1590],
  potatoes: ["Potatoes, firm", "2 kg", 2990],
  salmon: ["Salmon fillet", "400 g", 8990],
  chicken: ["Chicken breast fillet", "900 g", 10990],
  mince: ["Beef mince 12%", "500 g", 6490],
  butter: ["Butter", "500 g", 5490],
  cheese: ["Hushållsost cheese", "1.1 kg", 9990],
  yoghurt: ["Greek yoghurt 10%", "1 kg", 4290],
  oats: ["Rolled oats", "1.5 kg", 2890],
  pasta: ["Spaghetti", "1 kg", 2190],
  rice: ["Jasmine rice", "2 kg", 4990],
  flour: ["Wheat flour", "2 kg", 2490],
  juice: ["Orange juice", "1 l", 2990],
  spinach: ["Baby spinach", "65 g", 2490],
  lemons: ["Lemons", "3 pieces", 1990],
  avocados: ["Avocados, ready to eat", "2 pieces", 3490],
  peppers: ["Sweet peppers", "3 pieces", 3490],
  onions: ["Yellow onions", "1 kg", 1490],
  garlic: ["Garlic", "3 pieces", 1290],
  cucumber: ["Cucumber", "1 piece", 1490],
  lettuce: ["Romaine lettuce", "2 pieces", 2490],
  broccoli: ["Broccoli", "500 g", 2290],
  peas: ["Frozen green peas", "1 kg", 2990],
  icecream: ["Vanilla ice cream", "1 l", 4490],
  crispbread: ["Rye crispbread", "520 g", 2690],
  jam: ["Lingonberry jam", "400 g", 3290],
  ketchup: ["Tomato ketchup", "1 kg", 3490],
  oil: ["Extra virgin olive oil", "750 ml", 9490],
  tea: ["Green tea", "20 bags", 3290],
  chocolate: ["Dark chocolate 70%", "100 g", 2490],
  cream: ["Whipping cream 40%", "5 dl", 2890],
  cod: ["Cod loins, frozen", "400 g", 7990],
  sausage: ["Falukorv sausage", "800 g", 3990],
  soap: ["Dish soap, unscented", "500 ml", 2490],
  paper: ["Kitchen paper", "4 rolls", 3990],
  longjuice: ["Organic cold-pressed apple and elderflower juice with fresh ginger and lemon from Österlen, in a returnable glass bottle", "1 l", 5490],
}).map(([id, [name, size, price]]) => [id, { id, name, size, price }]));

const FREE_DELIVERY_FROM = 50000;
const DELIVERY_FEE = 4900;

/* The sample orders, placed relative to now so that the list always looks like today. */
function seedOrders(now = new Date()) {
  const at = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString();
  const later = (iso, minutes) => new Date(new Date(iso).getTime() + minutes * 60000).toISOString();

  const order = (number, minutesAgo, status, customer, items, extra = {}) => {
    const lines = Object.entries(items).map(([id, quantity]) => {
      const [ordered, now] = Array.isArray(quantity) ? quantity : [quantity, quantity];
      return { id, ordered, quantity: now };
    });
    const subtotal = lines.reduce((sum, line) => sum + PRODUCTS[line.id].price * line.ordered, 0);
    const placedAt = at(minutesAgo);
    const history = [{ at: placedAt, actor: customer.name, customer: true, type: "placed", data: {} }];
    const steps = ["packed", "out_for_delivery", "delivered"];
    const reached = status === "cancelled" ? (extra.cancelledAfter ?? 0) : steps.indexOf(status) + 1;
    const step = (type, minutes, actor, data = {}) => history.push({ at: later(placedAt, minutes), actor: actor.name, type, data });
    const changes = lines.filter((line) => line.quantity < line.ordered).map(({ id, ordered, quantity }) => ({ id, from: ordered, to: quantity }));
    if (changes.length) step("quantities", 15, STAFF.staff, { changes });
    if (reached >= 1) step("packed", 20, STAFF.staff);
    if (reached >= 2) step("sent", 45, STAFF.anna);
    const result = {
      number: STORE.prefix + number,
      placedAt,
      status,
      ...customer,
      note: extra.note ?? "",
      promoCode: extra.promo ? "FIRSTTIME20" : "",
      promoPercent: extra.promo ? 20 : 0,
      deliveryFee: subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE,
      items: lines,
      payment: null,
      cancelReason: "",
      history,
    };
    if (status === "delivered") {
      const { total, cash } = orderTotals(result);
      const amount = extra.method === "cash" ? cash : total;
      result.payment = { method: extra.method, amount, by: STAFF.staff.name, at: later(placedAt, 90) };
      step("delivered", 90, STAFF.staff, { method: extra.method, amount });
    }
    if (status === "cancelled") {
      result.cancelReason = extra.reason;
      step("cancelled", 30, extra.reason === "customer_asked" ? customer : STAFF.anna, { reason: extra.reason });
      if (extra.reason === "customer_asked") history.at(-1).customer = true;
    }
    return result;
  };

  const people = {
    erik: { name: "Erik Johansson", phone: "070 123 45 67", street: "Götgatan 21", details: "Door code 4512, 3rd floor", postcode: "11621", city: "Stockholm" },
    lina: { name: "Lina Karlsson", phone: "073 555 01 22", street: "Hornsgatan 104", details: "Door code 1987", postcode: "11726", city: "Stockholm" },
    omar: { name: "Omar Haddad", phone: "076 210 33 90", street: "Sankt Eriksgatan 58", details: "", postcode: "11234", city: "Stockholm" },
    maja: { name: "Maja-Lena Åkerström Lindqvist de la Cruz", phone: "070 987 65 43", street: "Drottningholmsvägen 192", details: "Building B, door code 7734, 5th floor, the door on the left", postcode: "11243", city: "Stockholm" },
    peter: { name: "Peter Nilsson", phone: "072 444 18 07", street: "Fleminggatan 12", details: "Door code 2020", postcode: "11226", city: "Stockholm" },
    sofia: { name: "Sofia Andersson", phone: "070 300 70 70", street: "Folkungagatan 44", details: "2nd floor", postcode: "11622", city: "Stockholm" },
    ahmed: { name: "Ahmed Yusuf", phone: "073 112 98 41", street: "Ringvägen 9", details: "Door code 5566", postcode: "11726", city: "Stockholm" },
    karin: { name: "Karin Berglund", phone: "070 765 43 21", street: "Valhallavägen 77", details: "Door code 0412", postcode: "11427", city: "Stockholm" },
    jonas: { name: "Jonas Lund", phone: "076 909 09 11", street: "Odengatan 30", details: "", postcode: "11351", city: "Stockholm" },
    elin: { name: "Elin Svensson", phone: "072 600 11 23", street: "Götgatan 3", details: "Door code 3131", postcode: "11621", city: "Stockholm" },
    hanna: { name: "Hanna Ström", phone: "073 404 40 40", street: "Kungsholmsgatan 15", details: "Door code 1234", postcode: "11227", city: "Stockholm" },
    david: { name: "David Larsson", phone: "070 818 28 38", street: "Bondegatan 6", details: "", postcode: "11633", city: "Stockholm" },
    ingrid: { name: "Ingrid Holm", phone: "076 707 17 27", street: "Sveavägen 120", details: "Door code 9090, 4th floor", postcode: "11350", city: "Stockholm" },
  };

  const longNote = "Please ring the bell twice and wait, I use a walker and it takes me a while to get to the door. If nobody opens, call me on my mobile and I will come down. Do not leave the bag outside the door, the neighbour's dog has opened bags before. The milk and the fish should go in the cool bag if you have one. Thank you so much, you are always so kind!";
  const fortyItems = Object.fromEntries(Object.keys(PRODUCTS).filter((id) => id !== "longjuice").slice(0, 40).map((id, index) => [id, (index % 3) + 1]));

  return [
    order("001229", 2900, "cancelled", people.karin, { apples: 2, carrots: 1, peas: 2 }, { reason: "out_of_stock", cancelledAfter: 0 }),
    order("001230", 1700, "cancelled", people.jonas, { coffee: 1, bread: 1 }, { reason: "customer_asked" }),
    order("001231", 1500, "delivered", people.hanna, { milk: 2, bread: 1, salmon: 1, spinach: 1 }, { method: "card" }),
    order("001232", 1450, "delivered", people.david, { salmon: 3, coffee: 2, avocados: 2, peppers: 1 }, { method: "cash", note: "Leave it with the neighbour at number 8 if I'm not home." }),
    order("001233", 400, "delivered", people.ingrid, { coffee: [2, 1], avocados: [1, 0], milk: 2, eggs: 1 }, { method: "cash" }),
    order("001234", 260, "out_for_delivery", people.elin, { pasta: 2, mince: 1, tomatoes: 2, cheese: 1 }),
    order("001235", 250, "out_for_delivery", people.peter, { chicken: 1, rice: 1, broccoli: 2, lemons: 1 }, { note: "Call when you are outside, the bell is broken." }),
    order("001236", 240, "out_for_delivery", people.erik, { milk: 2, bread: 1, bananas: 1, coffee: 1, tomatoes: 1 }, { note: "Please ring twice." }),
    order("001237", 190, "packed", people.sofia, { yoghurt: 2, oats: 1, bananas: 1, juice: 2 }, { promo: true }),
    order("001238", 175, "packed", people.ahmed, { milk: [2, 1], eggs: [1, 0], bread: 1, butter: 1, cheese: 1 }),
    order("001239", 140, "placed", people.karin, fortyItems, { note: "Big order for the weekend. Thank you!" }),
    order("001240", 95, "placed", people.maja, { longjuice: 2, apples: 1, eggs: 1, cream: 1 }, { note: longNote }),
    order("001241", 70, "placed", people.omar, { mince: 2, pasta: 1, tomatoes: 3, onions: 1, garlic: 1, cheese: 1 }),
    order("001242", 45, "placed", people.lina, { salmon: 1, potatoes: 1, lemons: 1, cream: 1 }, { promo: true }),
    order("001243", 20, "placed", people.jonas, { coffee: 1, milk: 1 }),
  ];
}

/* Two orders that arrive while the list is open. */
function newOrders(now = new Date()) {
  const base = { status: "placed", note: "", promoCode: "", promoPercent: 0, payment: null, cancelReason: "" };
  return [
    { ...base, number: STORE.prefix + "001244", placedAt: new Date(now - 60000).toISOString(), name: "Nora Falk", phone: "070 222 33 44", street: "Tegnérgatan 8", details: "Door code 8080", postcode: "11140", city: "Stockholm", deliveryFee: DELIVERY_FEE, items: [{ id: "bread", ordered: 1, quantity: 1 }, { id: "butter", ordered: 1, quantity: 1 }, { id: "jam", ordered: 1, quantity: 1 }] },
    { ...base, number: STORE.prefix + "001245", placedAt: now.toISOString(), name: "Viktor Sandberg", phone: "076 333 44 55", street: "Hantverkargatan 50", details: "", postcode: "11221", city: "Stockholm", deliveryFee: DELIVERY_FEE, note: "Back door, please.", items: [{ id: "chicken", ordered: 2, quantity: 2 }, { id: "rice", ordered: 1, quantity: 1 }] },
  ].map((order) => ({ ...order, history: [{ at: order.placedAt, actor: order.name, customer: true, type: "placed", data: {} }] }));
}
