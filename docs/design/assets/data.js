/* Sample data. Prices are in SEK. `compare` is the price per kg, litre or piece. */
const CATEGORIES = [
  { id: "produce", name: "Fresh produce", intro: "Fruit and vegetables, picked ripe and packed the same day." },
  { id: "meat", name: "Meat & seafood", intro: "From the counter, cut and packed to order." },
  { id: "dairy", name: "Dairy & eggs", intro: "Milk, yoghurt, cheese and eggs from Swedish farms." },
  { id: "bakery", name: "Bakery", intro: "Baked this morning in Stockholm." },
  { id: "pantry", name: "Pantry", intro: "The basics worth keeping at home." },
  { id: "beverages", name: "Beverages", intro: "Juice, water and soft drinks." },
  { id: "frozen", name: "Frozen", intro: "Frozen within hours of harvest." },
];

/* Groups that cut across the categories. */
const COLLECTIONS = [
  { id: "organic", name: "Organic", intro: "Certified organic, from every part of the shop.", includes: (product) => product.organic },
  { id: "deals", name: "Weekly deals", intro: "New prices every Monday, while stocks last.", includes: (product) => product.was },
];

/* Shown under the categories to signed-in customers. */
const CATEGORY_NOTES = {
  produce: "In your last order",
  meat: "Frequently bought",
  dairy: "In your routine",
  bakery: "New arrivals",
  pantry: "Essentials",
  beverages: "On sale",
  frozen: "Popular picks",
  organic: "Your favourite",
  deals: "New every Monday",
};

const SAMPLE_USER = { firstName: "Sarah", lastName: "Johnson", email: "sarah.j@example.com", phone: "070 555 01 23", membership: "Premium member" };

const PRODUCTS = [
  { id: "apples", name: "Honeycrisp apples", category: "produce", type: "Fruit", size: "1 kg", price: 39.9, was: 49.9, compare: "39.90 SEK/kg", origin: "Sweden", organic: true, rating: 4.8, reviews: 324 },
  { id: "spinach", name: "Baby spinach", category: "produce", type: "Vegetables", size: "200 g", price: 24.9, compare: "124.50 SEK/kg", origin: "Sweden", organic: true, rating: 4.6, reviews: 189 },
  { id: "carrots", name: "Carrots", category: "produce", type: "Vegetables", size: "1 kg", price: 18.9, compare: "18.90 SEK/kg", origin: "Sweden", organic: true, rating: 4.7, reviews: 203 },
  { id: "tomatoes", name: "Vine tomatoes", category: "produce", type: "Vegetables", size: "500 g", price: 29.9, compare: "59.80 SEK/kg", origin: "Netherlands", rating: 4.4, reviews: 156 },
  { id: "avocados", name: "Ripe avocados", category: "produce", type: "Fruit", size: "2 pieces", price: 34.9, compare: "17.45 SEK/piece", origin: "Spain", rating: 4.2, reviews: 94 },
  { id: "peppers", name: "Sweet peppers", category: "produce", type: "Vegetables", size: "3 pieces", price: 34.9, was: 42.9, compare: "11.63 SEK/piece", origin: "Spain", rating: 4.5, reviews: 78 },
  { id: "broccoli", name: "Broccoli", category: "produce", type: "Vegetables", size: "400 g", price: 22.9, compare: "57.25 SEK/kg", origin: "Sweden", organic: true, rating: 4.6, reviews: 112 },
  { id: "bananas", name: "Bananas", category: "produce", type: "Fruit", size: "1 kg", price: 26.9, compare: "26.90 SEK/kg", origin: "Ecuador", organic: true, rating: 4.7, reviews: 265 },
  { id: "strawberries", name: "Strawberries", category: "produce", type: "Fruit", size: "500 g", price: 49.9, was: 59.9, compare: "99.80 SEK/kg", origin: "Sweden", rating: 4.9, reviews: 217 },
  { id: "potatoes", name: "New potatoes", category: "produce", type: "Vegetables", size: "2 kg", price: 32.9, compare: "16.45 SEK/kg", origin: "Sweden", rating: 4.5, reviews: 143 },
  { id: "cucumber", name: "Cucumber", category: "produce", type: "Vegetables", size: "350 g", price: 16.9, compare: "48.29 SEK/kg", origin: "Sweden", rating: 4.3, reviews: 88 },
  { id: "lemons", name: "Lemons", category: "produce", type: "Fruit", size: "4 pieces", price: 21.9, compare: "5.48 SEK/piece", origin: "Italy", organic: true, rating: 4.6, reviews: 71 },
  { id: "salmon", name: "Salmon fillet", category: "meat", type: "Fish", size: "500 g", price: 129, compare: "258.00 SEK/kg", origin: "Norway", rating: 4.8, reviews: 156 },
  { id: "milk", name: "Whole milk", category: "dairy", type: "Milk", size: "1 litre", price: 17.9, compare: "17.90 SEK/litre", origin: "Sweden", organic: true, rating: 4.7, reviews: 342 },
  { id: "eggs", name: "Free-range eggs", category: "dairy", type: "Eggs", size: "12 pieces", price: 44.9, compare: "3.74 SEK/piece", origin: "Sweden", rating: 4.9, reviews: 892 },
  { id: "yoghurt", name: "Greek yoghurt", category: "dairy", type: "Yoghurt", size: "500 g", price: 32.9, compare: "65.80 SEK/kg", origin: "Greece", rating: 4.6, reviews: 231 },
  { id: "bread", name: "Sourdough loaf", category: "bakery", type: "Bread", size: "700 g", price: 54.9, compare: "78.43 SEK/kg", origin: "Sweden", rating: 4.8, reviews: 203 },
  { id: "coffee", name: "Dark roast coffee", category: "pantry", type: "Coffee", size: "450 g", price: 69.9, was: 79.9, compare: "155.33 SEK/kg", origin: "Colombia", organic: true, rating: 4.7, reviews: 267 },
  { id: "juice", name: "Orange juice", category: "beverages", type: "Juice", size: "1 litre", price: 29.9, was: 36.9, compare: "29.90 SEK/litre", origin: "Spain", rating: 4.6, reviews: 174 },
  { id: "water", name: "Sparkling water", category: "beverages", type: "Water", size: "1.5 litres", price: 14.9, compare: "9.93 SEK/litre", origin: "Sweden", rating: 4.5, reviews: 138 },
  { id: "elderflower", name: "Elderflower drink", category: "beverages", type: "Soft drinks", size: "750 ml", price: 34.9, compare: "46.53 SEK/litre", origin: "Sweden", rating: 4.8, reviews: 92 },
  { id: "peas", name: "Garden peas", category: "frozen", type: "Vegetables", size: "600 g", price: 27.9, compare: "46.50 SEK/kg", origin: "Sweden", rating: 4.4, reviews: 97 },
];

/* Longer texts for the product page. */
const PRODUCT_DETAILS = {
  apples: { description: "Crisp, juicy and sweet with a little acidity. Good for lunch boxes and for baking.", storage: "In the fridge, up to 3 weeks" },
  spinach: { description: "Small, tender leaves, washed and ready to eat. Use it raw in salads or stir it into warm dishes.", storage: "In the fridge, up to 5 days" },
  carrots: { description: "Sweet, crunchy carrots grown in Swedish soil. Good raw, roasted or in soup.", storage: "In the fridge, up to 3 weeks" },
  tomatoes: { description: "Ripened on the vine for more flavour. Good in salads and quick pasta sauces.", storage: "At room temperature, up to 1 week" },
  avocados: { description: "Ready to eat today, with a smooth and buttery texture.", storage: "At room temperature, then in the fridge for 2 days" },
  peppers: { description: "One red, one yellow and one green pepper. Sweet when roasted, crunchy when raw.", storage: "In the fridge, up to 10 days" },
  broccoli: { description: "Firm green heads with a mild taste. Steam for four minutes to keep the bite.", storage: "In the fridge, up to 1 week" },
  bananas: { description: "Yellow with a hint of green, so they last through the week.", storage: "At room temperature, up to 5 days" },
  strawberries: { description: "Picked the same morning and packed by hand. Sweet enough to eat as they are.", storage: "In the fridge, up to 2 days" },
  potatoes: { description: "Thin-skinned potatoes that keep their shape. Just rinse and boil.", storage: "Dark and cool, up to 2 weeks" },
  cucumber: { description: "Fresh and crunchy with a thin skin, so there is no need to peel.", storage: "In the fridge, up to 1 week" },
  lemons: { description: "Unwaxed lemons, so you can use both the juice and the zest.", storage: "In the fridge, up to 4 weeks" },
  salmon: { description: "Boneless fillet with the skin on, cut to order at our counter.", storage: "In the fridge, up to 2 days" },
  milk: { description: "Full-flavoured whole milk with 3 percent fat, from organic Swedish farms.", storage: "In the fridge, use within 5 days of opening" },
  eggs: { description: "Twelve medium eggs from hens that roam outdoors.", storage: "In the fridge, up to 4 weeks" },
  yoghurt: { description: "Thick and creamy with 10 percent fat. Good with berries or in cold sauces.", storage: "In the fridge, use within 5 days of opening" },
  bread: { description: "Naturally leavened for 24 hours and baked on stone, with a crisp crust.", storage: "At room temperature, up to 4 days" },
  coffee: { description: "Dark roasted whole beans with notes of cocoa and toasted nuts.", storage: "Dry and airtight, up to 6 months" },
  juice: { description: "Pressed from ripe oranges, with pulp and no added sugar.", storage: "In the fridge, use within 4 days of opening" },
  water: { description: "Swedish spring water with fine bubbles and a clean taste.", storage: "Cool and dark, up to 12 months" },
  elderflower: { description: "Lightly sparkling, with the taste of Swedish elderflower and a little lemon.", storage: "In the fridge, use within 3 days of opening" },
  peas: { description: "Small, sweet peas, frozen within three hours of picking.", storage: "In the freezer, up to 12 months" },
};

const SAMPLE_REVIEWS = [
  { name: "Elin", rating: 5, date: "2026-12-14", text: "Fresh every time, and it was well packed." },
  { name: "Johan", rating: 4, date: "2026-12-09", text: "Good quality for the price. I will buy it again." },
];

const SAMPLE_ADDRESSES = [
  { id: "home", label: "Home", street: "Österlånggatan 15", details: "2nd floor, door code 1234", postcode: "111 31", city: "Stockholm", isDefault: true },
  { id: "work", label: "Work", street: "Sveavägen 48", details: "Reception", postcode: "111 34", city: "Stockholm", isDefault: false },
];

const SAMPLE_LISTS = [
  { id: "basics", name: "Weekly basics", products: ["milk", "bread", "eggs", "bananas", "apples", "carrots", "potatoes", "yoghurt", "tomatoes", "cucumber"] },
  { id: "breakfast", name: "Weekend breakfast", products: ["yoghurt", "strawberries", "bread", "eggs", "coffee", "milk", "bananas"] },
  { id: "salmon", name: "Salmon dinner", products: ["salmon", "potatoes", "lemons", "spinach", "peas", "broccoli", "cucumber"] },
];

const SAMPLE_ORDERS = [
  { id: "FM001236", placed: "2026-12-20", status: "processing", items: { eggs: 1, lemons: 1, coffee: 1, bananas: 1 }, slot: { date: "2026-12-21", time: "14:00–16:00" } },
  { id: "FM001235", placed: "2026-12-19", status: "out", items: { spinach: 2, bread: 1, milk: 2, tomatoes: 1 }, slot: { date: "2026-12-20", time: "18:00–20:00" } },
  { id: "FM001234", placed: "2026-12-12", status: "delivered", items: { milk: 1, bread: 1, salmon: 1, spinach: 1, bananas: 1, potatoes: 1 }, slot: { date: "2026-12-13", time: "08:00–10:00" } },
  { id: "FM001233", placed: "2026-12-05", status: "delivered", items: { salmon: 3, coffee: 2, avocados: 2, peppers: 1 }, slot: { date: "2026-12-06", time: "14:00–16:00" } },
  { id: "FM001232", placed: "2026-11-28", status: "cancelled", items: { apples: 2, carrots: 1, peas: 2 }, slot: { date: "2026-11-29", time: "18:00–20:00" } },
].map((order) => ({ ...order, name: "Sarah Johnson", phone: "070 555 01 23", address: "Österlånggatan 15, 111 31 Stockholm", payment: "Pay on delivery" }));
