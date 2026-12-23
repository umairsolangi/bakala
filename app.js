/**
 * Bakala Express — Pilot Build (v0.1)
 * Lightweight, zero-dependency single-page prototype for validating
 * core neighborhood grocery ordering and tracking workflows.
 *
 * Modules inside this file:
 *  1. Config & Seed Data
 *  2. Persistence & State Store (localStorage with safe fallback)
 *  3. Utilities (formatting, validation, HTML escaping, downloads, toasts)
 *  4. Hash Router & Loading Transitions
 *  5. View Renderers (Shops, Shop Detail, Cart/Checkout, Orders, Error)
 *  6. Feedback Drawer & Confirmation Modal
 *  7. Event Delegation & App Initialization
 */
(function () {
  'use strict';

  /* ========================================================================
   * 1. CONFIG & SEED DATA
   * ======================================================================== */
  const CONFIG = {
    pilotVersion: '0.3.0-pilot',
    storageKey: 'bakala_express_pilot_state_v4',
    deliveryFee: 50,
    currency: 'Rs.',
    sectorLabel: 'Sector 4B, Baldia Town, Karachi',
    promoCodes: {
      BAKALA50: { type: 'flat', value: 50, minSubtotal: 250, label: 'Rs. 50 off (free delivery)' },
      PILOT10: { type: 'percent', value: 10, minSubtotal: 200, label: '10% pilot tester discount' }
    }
  };

  /** Order lifecycle matching Bakala Express backend statuses */
  const ORDER_STEPS = [
    { key: 'pending', label: 'Pending', nextAction: 'Confirm Order (Seller)' },
    { key: 'confirmed_by_seller', label: 'Confirmed', nextAction: 'Start Preparing' },
    { key: 'preparing', label: 'Preparing', nextAction: 'Mark Ready for Rider' },
    { key: 'ready_for_pickup', label: 'Ready', nextAction: 'Rider Picked Up' },
    { key: 'picked_up', label: 'On the Way', nextAction: 'Mark Delivered' },
    { key: 'delivered', label: 'Delivered', nextAction: null }
  ];

  const CATEGORY_THEMES = {
    'Grocery & General': { bg: '#e6f6ed', fg: '#046c35', glyph: '🛒' },
    'Prepared Foods': { bg: '#ffedd5', fg: '#9a3412', glyph: '🥟' },
    'Dairy & Bakery': { bg: '#fef3c7', fg: '#92400e', glyph: '🥛' },
    'Daily Essentials': { bg: '#f3e8ff', fg: '#6b21a8', glyph: '🫓' },
    'Fresh Produce': { bg: '#dcfce7', fg: '#166534', glyph: '🥬' },
    'Refreshments': { bg: '#fce7f3', fg: '#9d174d', glyph: '🍧' },
    'Hardware & Tools': { bg: '#e2e8f0', fg: '#334155', glyph: '🛠️' },
    'Health & Pharmacy': { bg: '#dbeafe', fg: '#1e40af', glyph: '💊' },
    'Fresh Meat': { bg: '#fee2e2', fg: '#991b1b', glyph: '🍗' },
    'Wholesale & Bakery': { bg: '#fef9c3', fg: '#854d0e', glyph: '🥚' },
    'Wholesale & Snacks': { bg: '#ede9fe', fg: '#5b21b6', glyph: '🍿' },
    'Novelties & Gifts': { bg: '#fae8ff', fg: '#86198f', glyph: '🎁' }
  };

  const CATEGORY_PHOTOS = {
    'Grocery & General': 'https://tse1.mm.bing.net/th/id/OIP.mfgLUNblNLXXVp5ga6JLygHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Prepared Foods': 'https://tse3.mm.bing.net/th/id/OIP.UOaYlQ5Q831Q4nd6PSWwjwHaEL?w=320&h=320&c=7&rs=1&p=0',
    'Dairy & Bakery': 'https://tse3.mm.bing.net/th/id/OIP.Z-qKi1yZ2RnN6x8mKy3N3gHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Fresh Produce': 'https://tse2.mm.bing.net/th/id/OIP.rgFjI2CL_LUwYXXD48T4ggHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Daily Essentials': 'https://tse3.mm.bing.net/th/id/OIP.RcUrDk2257QDxAQD_fUw4wHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Health & Pharmacy': 'https://tse3.mm.bing.net/th/id/OIP.YRNhl9BFTc2UEseJfRzkMwHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Fresh Meat': 'https://tse3.mm.bing.net/th/id/OIP.VE0z5i_dMmHOJp-HGGxybAHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Refreshments': 'https://tse1.mm.bing.net/th/id/OIP.XH-TvmIygP64HsGTTWsloQHaEK?w=320&h=320&c=7&rs=1&p=0',
    'Hardware & Tools': 'https://tse3.mm.bing.net/th/id/OIP.cJxFPai_mzr773CEK_1LzgHaHI?w=320&h=320&c=7&rs=1&p=0',
    'Wholesale & Bakery': 'https://tse2.mm.bing.net/th/id/OIP.2RdrM33aqzFBCznCeZOOkQHaFj?w=320&h=320&c=7&rs=1&p=0',
    'Wholesale & Snacks': 'https://tse2.mm.bing.net/th/id/OIP.0HVA-aqtHnzy_c9qLwy0kAHaHa?w=320&h=320&c=7&rs=1&p=0',
    'Novelties & Gifts': 'https://tse3.mm.bing.net/th/id/OIP.DhrDCVUpRYbngddNh48KcAHaJ4?w=320&h=320&c=7&rs=1&p=0'
  };

  /** Maps each of the 41 Sector 4B shops to its matching Excel catalog categories (all 23 categories / 295 items) */
  const SHOP_EXCEL_CATEGORY_MAP = {
    // Vegetables & Fruits
    '4B-019': ['Vegetables'],
    '4B-035': ['Vegetables'],
    '4B-011': ['Fruits'],
    // Specialty Spices
    '4B-030': ['Spices & Sauces'],
    // General Stores (Full Grocery, Household, Personal Care, Baby Care, Frozen & Snacks)
    '4B-001': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-002': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-003': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-004': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-009': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-022': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-039': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    '4B-041': ['Atta, Rice & Daal', 'Oil & Ghee', 'Spices & Sauces', 'Breakfast & Pasta', 'Beverages', 'Personal Care', 'Household', 'Baby Care', 'Frozen Food', 'Snacks & Sweets'],
    // Dairy & Bakery
    '4B-006': ['Bakery'],
    '4B-014': ['Bakery', 'Dairy & Eggs'],
    '4B-021': ['Dairy & Eggs'],
    '4B-028': ['Dairy & Eggs'],
    '4B-040': ['Dairy & Eggs'],
    '4B-010': ['Dairy & Eggs', 'Bakery'],
    // Fresh Meat & Seafood
    '4B-034': ['Meat & Seafood'],
    '4B-038': ['Meat & Seafood'],
    // Prepared & Fast Foods
    '4B-005': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-015': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-017': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-020': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-023': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-027': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-029': ['Fast Food & Ready to Eat', 'Frozen Food'],
    '4B-036': ['Fast Food & Ready to Eat', 'Frozen Food'],
    // Wholesale Snacks & Refreshments
    '4B-018': ['Snacks & Sweets', 'Beverages'],
    '4B-025': ['Beverages', 'Snacks & Sweets'],
    '4B-031': ['Beverages', 'Snacks & Sweets'],
    '4B-032': ['Beverages', 'Snacks & Sweets'],
    // Daily Essentials (Tandoors & Ice Depot)
    '4B-008': ['Bakery'],
    '4B-012': ['Bakery'],
    '4B-016': ['Bakery'],
    '4B-026': ['Beverages'],
    // Health & Pharmacy
    '4B-033': ['Pharmacy & Pet', 'Baby Care', 'Personal Care'],
    '4B-037': ['Pharmacy & Pet', 'Baby Care', 'Personal Care'],
    // Hardware, Tools & Appliances
    '4B-007': ['Kitchen Appliances', 'Home Appliances', 'Mobile & Audio'],
    '4B-013': ['Kitchen Appliances', 'Home Appliances', 'Mobile & Audio'],
    // Novelties, Gifts, Crockery, Clothing & Stationery
    '4B-024': ['Crockery & Home', 'Stationery & Toys', 'Clothing & Shoes']
  };

  function enrichShopsWithExcelCatalog(shops) {
    const master = Array.isArray(window.BAKALA_EXCEL_CATALOG) ? window.BAKALA_EXCEL_CATALOG : [];
    if (master.length === 0) return shops;

    const tandoorIds = new Set(['4B-008', '4B-012', '4B-016']);
    const tandoorBakeryNames = new Set(['Sheermal', 'Taftan', 'White Bread', 'Brown Bread', 'Burger Bun', 'Pizza Base']);

    return shops.map((shop) => {
      const targetCats = SHOP_EXCEL_CATEGORY_MAP[shop.id] || [];
      if (targetCats.length === 0) return shop;

      const existingProducts = (shop.products || []).map((p) => ({
        ...p,
        subCategory: p.subCategory || 'Shop Specials'
      }));
      const seenNames = new Set(existingProducts.map((p) => p.name.toLowerCase()));

      const added = [];
      master.forEach((item) => {
        if (!targetCats.includes(item.cat)) return;
        if (tandoorIds.has(shop.id) && item.cat === 'Bakery' && !tandoorBakeryNames.has(item.name)) return;
        if (seenNames.has(item.name.toLowerCase())) return;
        seenNames.add(item.name.toLowerCase());

        added.push({
          id: `${shop.id}-${item.id}`,
          name: item.name,
          subCategory: item.cat,
          unit: item.unit,
          price: item.price,
          stock: item.price >= 5000 ? 6 : 24,
          imageUrl: item.imageUrl,
          desc: `${item.cat} · ${item.unit}`
        });
      });

      return {
        ...shop,
        products: [...existingProducts, ...added]
      };
    });
  }

  /** Creates a fresh deep copy of all 41 Sector 4B vendors with verified Karachi PKR prices */
  function createSeedState() {
    const now = Date.now();
    const seed = {
      shops: [
        {
          id: '4B-001',
          name: 'Saqib General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '07:00 AM – 01:00 AM',
          peakHours: '05:00 PM – 09:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Neighborhood grocery store stocking cooking oil, packed milk, sugar, and daily kitchen staples.',
          products: [
            { id: 'p-001-1', name: 'Dalda Cooking Oil (1L Pouch)', unit: '1L Pouch', price: 625, stock: 18, glyph: '🫗', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.mfgLUNblNLXXVp5ga6JLygHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Refined cooking oil pouch for everyday kitchen use.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 625)' },
            { id: 'p-001-2', name: "Olper's Milk (1L)", unit: '1L Carton', price: 372, stock: 24, glyph: '🥛', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.ZM0tcaDJXaIjd5NVl9cO1wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Full-cream UHT dairy milk carton.', sourceOrNotes: 'Metro Online Pakistan reference (~PKR 372)' },
            { id: 'p-001-3', name: 'White Sugar (1 kg)', unit: '1 Kg', price: 180, stock: 30, glyph: '🧂', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.80IZU6FDXm04_lz3spXanQAAAA?w=320&h=320&c=7&rs=1&p=0', desc: 'Fine refined white sugar pack.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 165-200/kg)' }
          ]
        },
        {
          id: '4B-002',
          name: 'Siddique Bhai General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '10:00 AM – 01:00 AM',
          peakHours: '04:00 PM – 08:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'High-footfall neighborhood general store for tea, detergents, rice, and family groceries.',
          products: [
            { id: 'p-002-1', name: 'Tapal Danedar Tea (900g Pack)', unit: '900g Pack', price: 1600, stock: 10, glyph: '🫖', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.ymQyyXN5heu23_grF66DQwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Rich Kenyan blend black tea family pack.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 1,450-1,750)' },
            { id: 'p-002-2', name: 'Surf Excel Washing Powder (1 kg)', unit: '1 Kg Pack', price: 640, stock: 15, glyph: '🧼', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.B3rwdB3ROCXNzID0myXlFQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Stain-removal laundry detergent powder.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 600-680)' },
            { id: 'p-002-3', name: 'Super Kernel Basmati Rice (1 kg)', unit: '1 Kg', price: 380, stock: 22, glyph: '🍚', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.cPtmTIdoYCKsH1-SrGvn6wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Long-grain aromatic Pakistani basmati rice.', sourceOrNotes: 'Metro Online / Naheed.pk range (PKR 250-450/kg)' }
          ]
        },
        {
          id: '4B-003',
          name: 'Paracha General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '07:00 AM – 03:00 AM',
          peakHours: '08:00 PM – 12:00 AM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Late-night Sector 4B flagship grocery store carrying bulk cooking oil, atta, and lentils.',
          products: [
            { id: 'p-003-1', name: 'Dalda Cooking Oil (4.5L Bottle)', unit: '4.5L Bottle', price: 2965, stock: 8, glyph: '🫗', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.nfgZOSgR0gMT6rMUMpEMeAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Family-size cooking oil bottle.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 2,965)' },
            { id: 'p-003-2', name: 'Chakki Atta (5 kg Pack)', unit: '5 Kg Bag', price: 750, stock: 16, glyph: '🌾', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.78t8pPKzMk32wGA-OemQVwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Whole wheat chakki flour bag.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 650-850)' },
            { id: 'p-003-3', name: 'Daal Masoor (1 kg)', unit: '1 Kg', price: 330, stock: 20, glyph: '🫘', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.t9HzT0KqoCoQhkHCKXSxRQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Cleaned red lentils pack.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 330)' }
          ]
        },
        {
          id: '4B-004',
          name: 'Ishfaq General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '07:00 AM – 10:00 PM',
          peakHours: '08:00 AM – 11:00 AM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Morning neighborhood karyana store for household cleaners, soaps, and recipe masalas.',
          products: [
            { id: 'p-004-1', name: 'Surf Excel Washing Powder (500g)', unit: '500g Pack', price: 310, stock: 18, glyph: '🧼', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.n32_fNktEcoWaTi9_ZwaHgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Convenient 500g laundry detergent pack.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 310)' },
            { id: 'p-004-2', name: 'Lifebuoy Soap Bar (Standard)', unit: 'Bar', price: 120, stock: 35, glyph: '🫧', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.poQq78KWY6AtgkpQsNF9BwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Germ-protection bath soap bar.', sourceOrNotes: 'Naheed.pk range (PKR 110-130)' },
            { id: 'p-004-3', name: 'Shan Biryani Masala (50g-60g)', unit: 'Box', price: 155, stock: 28, glyph: '🌶️', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.JADqoJsYXUOJT_RKnilffAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Authentic Karachi biryani spice mix.', sourceOrNotes: 'Naheed.pk range (PKR 150-160)' }
          ]
        },
        {
          id: '4B-005',
          name: 'Jawed Fried Items',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '09:00 AM – 08:00 PM',
          peakHours: '04:00 PM – 07:00 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Evening frying counter serving hot crispy aloo samosas, mix pakoras, and fresh fries.',
          products: [
            { id: 'p-005-1', name: 'Aloo Samosa (1 pc)', unit: 'Piece', price: 40, stock: 50, glyph: '🥟', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.UOaYlQ5Q831Q4nd6PSWwjwHaEL?w=320&h=320&c=7&rs=1&p=0', desc: 'Hot spiced potato samosa with chutney.', sourceOrNotes: 'Karachi street food range (PKR 30-50/pc)' },
            { id: 'p-005-2', name: 'Mix Pakora (Plate)', unit: 'Plate', price: 150, stock: 25, glyph: '🍤', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.71VpoBVMKJgOtnSlAXvgeAHaLG?w=320&h=320&c=7&rs=1&p=0', desc: 'Crisp gram-flour mixed vegetable pakoras.', sourceOrNotes: 'Karachi local snack shop range (PKR 100-200/plate)' },
            { id: 'p-005-3', name: 'Plain French Fries (Regular)', unit: 'Pack', price: 150, stock: 22, glyph: '🍟', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.KRaPBG-D8x53wBKZNYquTwHaE7?w=320&h=320&c=7&rs=1&p=0', desc: 'Freshly fried crispy salted potato fries.', sourceOrNotes: 'Karachi fast-food range (PKR 100-200)' }
          ]
        },
        {
          id: '4B-006',
          name: 'Manzoor Bakery',
          category: 'Dairy & Bakery',
          isOpen: true,
          hours: '06:00 AM – 12:00 AM',
          peakHours: '07:00 AM – 10:00 AM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Early-morning bakery serving crispy cake rusk, sweet cream rolls, and fresh cream cakes.',
          products: [
            { id: 'p-006-1', name: 'Cake Rusk (350g-400g Pack)', unit: 'Pack', price: 500, stock: 16, glyph: '🍪', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.KgphrimIu-uUeGj7HJ4auQHaF7?w=320&h=320&c=7&rs=1&p=0', desc: 'Golden crispy tea-time bakery cake rusk.', sourceOrNotes: 'Karachi bakery / Daraz range (PKR 450-650)' },
            { id: 'p-006-2', name: 'Bakery Cream Roll (1 pc)', unit: 'Piece', price: 50, stock: 24, glyph: '🥐', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.Vct4eXj5NgHdjf-VT1o6bwHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Flaky puff pastry filled with whipped cream.', sourceOrNotes: 'Karachi neighborhood bakery range (PKR 30-60)' },
            { id: 'p-006-3', name: 'Standard Cream Cake (1 kg)', unit: '1 Kg', price: 1500, stock: 5, glyph: '🎂', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.PGUOqO3k21mPIKJwc7H0WQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Freshly frosted bakery celebration cream cake.', sourceOrNotes: 'Karachi local bakery range (PKR 1,200-2,500/kg)' }
          ]
        },
        {
          id: '4B-007',
          name: 'Memon Hardwares',
          category: 'Hardware & Tools',
          isOpen: true,
          hours: '08:00 AM – 07:00 PM',
          peakHours: '11:00 AM – 03:00 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Local electrical and household hardware shop for LED bulbs, tapes, and locks.',
          products: [
            { id: 'p-007-1', name: 'Philips LED Bulb (12W)', unit: 'Piece', price: 450, stock: 20, glyph: '💡', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.JYn8aM_kkMjVPVbtCg6xuAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Cool daylight 12W energy-saving LED bulb.', sourceOrNotes: 'Daraz.pk / Pakistan hardware market range (PKR 350-700)' },
            { id: 'p-007-2', name: 'PVC Electrical Insulation Tape (1 Roll)', unit: 'Roll', price: 60, stock: 45, glyph: '🩹', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.-qrwNPWnROpsdQ_xgW0CFgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Adhesive PVC tape for electrical wiring.', sourceOrNotes: 'Daraz.pk / local hardware range (PKR 30-100/roll)' },
            { id: 'p-007-3', name: 'Standard Brass/Iron Padlock', unit: 'Piece', price: 350, stock: 14, glyph: '🔒', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.1ZiVHh-I23PJAqPNyG1l-AHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Everyday indoor door and cabinet padlock.', sourceOrNotes: 'Pakistan hardware market range (PKR 200-400 indoor)' }
          ]
        },
        {
          id: '4B-008',
          name: 'Al Madina Tandoor',
          category: 'Daily Essentials',
          isOpen: true,
          hours: '10:00 AM – 12:00 AM',
          peakHours: '08:00 PM – 10:00 PM',
          eta: '10–15 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Hot clay-oven tandoori roti, plain naan, and sesame roghni naan baked fresh to order.',
          products: [
            { id: 'p-008-1', name: 'Tandoori Plain Roti / Chapati (1 pc)', unit: 'Piece', price: 18, stock: 120, glyph: '🫓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.P4bQHivVHDAffO0a0fgZUwHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Hot clay-oven wheat chapati.', sourceOrNotes: 'Karachi tandoor market reality (PKR 15-20; official PKR 10-14)' },
            { id: 'p-008-2', name: 'Plain Naan (1 pc)', unit: 'Piece', price: 25, stock: 90, glyph: '🫓', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.6JbdSxn6H2H2LsYeayUMxwHaKd?w=320&h=320&c=7&rs=1&p=0', desc: 'Soft freshly baked tandoori naan.', sourceOrNotes: 'Karachi tandoor market reality (PKR 25-30; official PKR 15-18)' },
            { id: 'p-008-3', name: 'Roghni Naan (1 pc)', unit: 'Piece', price: 50, stock: 60, glyph: '🫓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.RcUrDk2257QDxAQD_fUw4wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Fluffy brushed naan topped with sesame seeds.', sourceOrNotes: 'Karachi tandoor range (PKR 40-70)' }
          ]
        },
        {
          id: '4B-009',
          name: 'Raheem General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '07:00 AM – 12:00 AM',
          peakHours: '06:00 PM – 09:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Everyday toiletries, bakery bread, cold drinks, and neighborhood home supplies.',
          products: [
            { id: 'p-009-1', name: 'Colgate Toothpaste (100g)', unit: 'Tube', price: 260, stock: 20, glyph: '🪥', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.lvcOj9ewQx4gwntnGDd6iQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Standard cavity-protection toothpaste tube.', sourceOrNotes: 'Metro Online / Naheed.pk range (PKR 236-350)' },
            { id: 'p-009-2', name: 'Dawn Bread (Large)', unit: 'Loaf', price: 220, stock: 14, glyph: '🍞', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.7ZNgMg1FmDK691SC8SqNfgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Large sliced white sandwich bread.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 150-280)' },
            { id: 'p-009-3', name: 'Pepsi (1.5L Bottle)', unit: '1.5L Bottle', price: 215, stock: 18, glyph: '🥤', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.cKArzNcBI6_O_h4eI-ue4QHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Chilled 1.5L family soft drink.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 210-220)' }
          ]
        },
        {
          id: '4B-010',
          name: 'Attack Wholesale Egg Shop',
          category: 'Wholesale & Bakery',
          isOpen: true,
          hours: '07:00 AM – 10:00 PM',
          peakHours: '08:00 AM – 11:00 AM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Wholesale and retail farm eggs supplier at official Karachi poultry rates.',
          products: [
            { id: 'p-010-1', name: 'Farm Eggs — Retail Pack (1 Dozen)', unit: '12 Eggs', price: 298, stock: 40, glyph: '🥚', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.2RdrM33aqzFBCznCeZOOkQHaFj?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh farm eggs (min 58g per egg).', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 298/doz)' },
            { id: 'p-010-2', name: 'Farm Eggs — Wholesale Rate (1 Dozen)', unit: '12 Eggs', price: 290, stock: 60, glyph: '🥚', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.2RdrM33aqzFBCznCeZOOkQHaFj?w=320&h=320&c=7&rs=1&p=0', desc: 'Bulk wholesale dozen rate for bakeries and homes.', sourceOrNotes: 'Commissioner Office Karachi official wholesale rate (PKR 290/doz)' },
            { id: 'p-010-3', name: 'Farm Eggs — Wholesale Tray (30 Eggs)', unit: '30 Eggs Tray', price: 725, stock: 25, glyph: '🧺', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.Bwdes_urfijj6VEtjqDIhAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Full 30-egg wholesale tray (2.5 dozen).', sourceOrNotes: 'Derived from Commissioner Karachi wholesale rate (2.5 x PKR 290)' }
          ]
        },
        {
          id: '4B-011',
          name: 'Rahil Fruits Shops',
          category: 'Fresh Produce',
          isOpen: true,
          hours: '08:00 AM – 10:00 PM',
          peakHours: '11:00 AM – 02:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Daily Karachi Sabzi Mandi fresh seasonal fruits: bananas, apples, and guavas.',
          products: [
            { id: 'p-011-1', name: 'Banana / Kela (1 kg)', unit: '1 Kg', price: 130, stock: 25, glyph: '🍌', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.rgFjI2CL_LUwYXXD48T4ggHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Sweet ripe Sindh bananas.', sourceOrNotes: 'Karachi market/CK price list range (PKR 100-150/kg)' },
            { id: 'p-011-2', name: 'Kala Kullu / Golden Apple (1 kg)', unit: '1 Kg', price: 290, stock: 18, glyph: '🍎', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.F9--eTFHzmnQ2FQ0qRf5MwHaJ4?w=320&h=320&c=7&rs=1&p=0', desc: 'Crisp highland Pakistani apples.', sourceOrNotes: 'Karachi market range (PKR 250-320/kg)' },
            { id: 'p-011-3', name: 'Guava / Amrood (1 kg)', unit: '1 Kg', price: 130, stock: 20, glyph: '🍐', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.iXIl3zNwxYyepvicbbMcRQHaE8?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh green seasonal guavas.', sourceOrNotes: 'Karachi Sabzi Mandi / retail range (PKR 120-140/kg)' }
          ]
        },
        {
          id: '4B-012',
          name: 'Lala Tandoor Shop',
          category: 'Daily Essentials',
          isOpen: true,
          hours: '07:00 AM – 10:00 PM',
          peakHours: '01:00 PM – 02:30 PM',
          eta: '10–15 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Busy lunch-hour tandoor specializing in affordable hot roti, plain naan, and parathas.',
          products: [
            { id: 'p-012-1', name: 'Tandoori Plain Roti / Chapati (1 pc)', unit: 'Piece', price: 15, stock: 140, glyph: '🫓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.P4bQHivVHDAffO0a0fgZUwHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh everyday clay-oven roti.', sourceOrNotes: 'Karachi tandoor market reality (PKR 15-20)' },
            { id: 'p-012-2', name: 'Plain Naan (1 pc)', unit: 'Piece', price: 25, stock: 100, glyph: '🫓', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.6JbdSxn6H2H2LsYeayUMxwHaKd?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic soft tandoori naan.', sourceOrNotes: 'Karachi tandoor market reality (PKR 25-30)' },
            { id: 'p-012-3', name: 'Tandoori Paratha (1 pc)', unit: 'Piece', price: 70, stock: 45, glyph: '🫓', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.Ol1h4TEDcdmd7vN-KXN6NwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Flaky layered tandoori paratha.', sourceOrNotes: 'Karachi tandoor range (PKR 60-130)' }
          ]
        },
        {
          id: '4B-013',
          name: 'Rehan Hardware',
          category: 'Hardware & Tools',
          isOpen: true,
          hours: '08:00 AM – 07:00 PM',
          peakHours: '12:00 PM – 04:00 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Hand tools, repair toolkits, and heavy-duty security padlocks for home and workshop use.',
          products: [
            { id: 'p-013-1', name: 'Steel Claw Hammer (16oz)', unit: 'Piece', price: 650, stock: 12, glyph: '🔨', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.cJxFPai_mzr773CEK_1LzgHaHI?w=320&h=320&c=7&rs=1&p=0', desc: 'Durable 16oz steel claw hammer with grip.', sourceOrNotes: 'Daraz.pk / local hardware range (PKR 400-1,200)' },
            { id: 'p-013-2', name: '6-in-1 Multi-Bit Screwdriver Set', unit: 'Set', price: 450, stock: 15, glyph: '🪛', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.NuBJdnYZ8OAHnP5Y5HLzIgHaH_?w=320&h=320&c=7&rs=1&p=0', desc: 'Household multi-bit precision screwdriver kit.', sourceOrNotes: 'Daraz.pk precision/pocket set range (PKR 250-600)' },
            { id: 'p-013-3', name: 'Heavy-Duty Gate / Shutter Padlock', unit: 'Piece', price: 850, stock: 10, glyph: '🔐', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.oDTnEkuePBHBWY8FxP_kMAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Hardened steel security lock for main gates.', sourceOrNotes: 'Pakistan hardware market range (PKR 600-1,500)' }
          ]
        },
        {
          id: '4B-014',
          name: 'Mazhar Bakery and Milk Shop',
          category: 'Dairy & Bakery',
          isOpen: true,
          hours: '06:00 AM – 12:00 AM',
          peakHours: '07:00 AM – 09:30 AM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Morning breakfast stop for fresh dairy milk, sliced bread, and bakery pastries.',
          products: [
            { id: 'p-014-1', name: 'Fresh Milk (1 Litre)', unit: '1 Litre', price: 250, stock: 35, glyph: '🥛', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.Z-qKi1yZ2RnN6x8mKy3N3gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Pure fresh milk at official Karachi rate.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 250/L)' },
            { id: 'p-014-2', name: 'Dawn Bread (Large)', unit: 'Loaf', price: 220, stock: 18, glyph: '🍞', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.7ZNgMg1FmDK691SC8SqNfgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Freshly stocked large sliced white loaf.', sourceOrNotes: 'Karachi retail range (PKR 150-280)' },
            { id: 'p-014-3', name: 'Bakery Cream Roll (1 pc)', unit: 'Piece', price: 50, stock: 22, glyph: '🥐', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.Vct4eXj5NgHdjf-VT1o6bwHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Sweet cream-filled bakery roll.', sourceOrNotes: 'Karachi neighborhood bakery range (PKR 30-60)' }
          ]
        },
        {
          id: '4B-015',
          name: 'Classic Junk Foods',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '04:00 PM – 12:00 AM',
          peakHours: '08:00 PM – 11:00 PM',
          eta: '20–30 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Evening and late-night fast food spot for crispy zingers, club sandwiches, and mayo fries.',
          products: [
            { id: 'p-015-1', name: 'Zinger Burger', unit: 'Burger', price: 380, stock: 25, glyph: '🍔', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.OuKPeC7DDwr97dj5IAse_QHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy fried chicken zinger fillet with mayo and lettuce.', sourceOrNotes: 'Karachi local diner / Foodpanda range (PKR 300-450)' },
            { id: 'p-015-2', name: 'Club Sandwich', unit: '4 Pieces', price: 420, stock: 18, glyph: '🥪', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.wugacLtHyQBX4AgYv2T2qgHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Toasted triple-decker chicken & egg club sandwich with fries.', sourceOrNotes: 'Karachi local fast-food range (PKR 350-450)' },
            { id: 'p-015-3', name: 'Mayo Garlic Fries', unit: 'Box', price: 220, stock: 30, glyph: '🍟', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.mUsA2ITgMr2DJz86NgdbawHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy fries drizzled with creamy garlic mayo sauce.', sourceOrNotes: 'Karachi fast-food range (PKR 180-300)' }
          ]
        },
        {
          id: '4B-016',
          name: 'Mama Bhatti Roti House',
          category: 'Daily Essentials',
          isOpen: true,
          hours: '12:00 PM – 12:00 AM',
          peakHours: '08:00 PM – 10:00 PM',
          eta: '10–15 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Popular dinner-time roti house delivering fresh tandoori chapati, plain naan, and roghni naan.',
          products: [
            { id: 'p-016-1', name: 'Tandoori Plain Roti / Chapati (1 pc)', unit: 'Piece', price: 20, stock: 120, glyph: '🫓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.P4bQHivVHDAffO0a0fgZUwHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Freshly baked hot tandoori roti.', sourceOrNotes: 'Karachi tandoor market reality (PKR 15-20)' },
            { id: 'p-016-2', name: 'Plain Naan (1 pc)', unit: 'Piece', price: 30, stock: 85, glyph: '🫓', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.6JbdSxn6H2H2LsYeayUMxwHaKd?w=320&h=320&c=7&rs=1&p=0', desc: 'Soft clay-oven plain naan.', sourceOrNotes: 'Karachi tandoor market reality (PKR 25-30)' },
            { id: 'p-016-3', name: 'Roghni Naan (1 pc)', unit: 'Piece', price: 60, stock: 50, glyph: '🫓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.RcUrDk2257QDxAQD_fUw4wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Rich buttered sesame roghni naan.', sourceOrNotes: 'Karachi tandoor range (PKR 40-70)' }
          ]
        },
        {
          id: '4B-017',
          name: 'Tariq Halwa Puri',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '06:00 AM – 01:00 PM',
          peakHours: '07:30 AM – 10:30 AM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Traditional Karachi nashta corner serving hot halwa puri plates, chana, aloo tarkari, and parathas.',
          products: [
            { id: 'p-017-1', name: 'Halwa Puri Breakfast Plate', unit: '2 Puris + Sides', price: 130, stock: 35, glyph: '🫓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.ddBjMm619NYOxYcVMK2UxwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: '2 hot puris served with chana, aloo tarkari, and suji halwa.', sourceOrNotes: 'Karachi street-side breakfast range (PKR 60-150)' },
            { id: 'p-017-2', name: 'Special Double Halwa Puri Serving', unit: '4 Puris + Sides', price: 250, stock: 25, glyph: '🍽️', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.ddBjMm619NYOxYcVMK2UxwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Generous double breakfast portion with extra halwa & chana.', sourceOrNotes: 'Karachi breakfast spot / delivery portion range (PKR 200-350)' },
            { id: 'p-017-3', name: 'Plain Breakfast Paratha', unit: 'Piece', price: 80, stock: 40, glyph: '🫓', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.Ol1h4TEDcdmd7vN-KXN6NwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy golden morning tawa paratha.', sourceOrNotes: 'Karachi tandoor/breakfast range (PKR 60-130)' }
          ]
        },
        {
          id: '4B-018',
          name: 'Rehan Confectionery Store',
          category: 'Wholesale & Snacks',
          isOpen: true,
          hours: '07:00 AM – 09:00 PM',
          peakHours: '02:00 PM – 06:00 PM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Confectionery and snack shop stocked with chips, biscuits, chocolates, and school-time treats.',
          products: [
            { id: 'p-018-1', name: "Lay's Potato Chips (Standard Pack)", unit: '30g-40g Pack', price: 40, stock: 60, glyph: '🥔', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.0HVA-aqtHnzy_c9qLwy0kAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic salted or masala crispy potato chips.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 40)' },
            { id: 'p-018-2', name: 'Peek Freans Sooper Classic Chocolate (132g)', unit: '132g Pack', price: 100, stock: 30, glyph: '🍪', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.hT9G0AuZzf-gK2ex-fQLkQAAAA?w=320&h=320&c=7&rs=1&p=0', desc: 'Soft-baked chocolate biscuits pack.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 100)' },
            { id: 'p-018-3', name: 'Cadbury Dairy Milk (Small Bar, ~27g)', unit: 'Bar', price: 90, stock: 40, glyph: '🍫', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.uSzZh95FMxxUvvM_XQs2VwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Smooth milk chocolate bar.', sourceOrNotes: 'Naheed.pk range (PKR 80-100)' }
          ]
        },
        {
          id: '4B-019',
          name: 'Abdullah Vegetables Shop',
          category: 'Fresh Produce',
          isOpen: true,
          hours: '07:00 AM – 07:00 PM',
          peakHours: '10:00 AM – 01:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Daily mandi-sourced onions, red tomatoes, ladyfinger, and fresh green cooking vegetables.',
          products: [
            { id: 'p-019-1', name: 'Onion / Pyaaz (1 kg)', unit: '1 Kg', price: 165, stock: 35, glyph: '🧅', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.uf7i_SohYYqgemlf-oefHAHaHX?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh red cooking onions.', sourceOrNotes: 'Karachi retail range (PKR 150-185/kg)' },
            { id: 'p-019-2', name: 'Tomato / Tamatar (1 kg)', unit: '1 Kg', price: 160, stock: 28, glyph: '🍅', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.r5J_YvAhJmqfXUh_Sj8fYAHaLG?w=320&h=320&c=7&rs=1&p=0', desc: 'Firm ripe red tomatoes.', sourceOrNotes: 'Karachi retail range (PKR 130-210/kg)' },
            { id: 'p-019-3', name: 'Okra / Bhindi (1 kg)', unit: '1 Kg', price: 130, stock: 20, glyph: '🫑', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.xumRcwl7KSMGud_gi7oWhwAAAA?w=320&h=320&c=7&rs=1&p=0', desc: 'Tender fresh green okra.', sourceOrNotes: 'Karachi market range (PKR 100-160/kg)' }
          ]
        },
        {
          id: '4B-020',
          name: 'Al Madina Fast Foods',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '04:00 PM – 12:00 AM',
          peakHours: '07:30 PM – 10:30 PM',
          eta: '20–30 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Neighborhood broast and fast-food kitchen serving quarter broast, zingers, and loaded fries.',
          products: [
            { id: 'p-020-1', name: 'Quarter Chicken Broast (with Bun & Fries)', unit: 'Quarter', price: 420, stock: 20, glyph: '🍗', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.N_US-DkcsEE49p--ZD1ypgHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy golden chicken broast served with bun, fries & garlic dip.', sourceOrNotes: 'Karachi Foodpanda / local range (PKR 325-500)' },
            { id: 'p-020-2', name: 'Zinger Burger', unit: 'Burger', price: 400, stock: 24, glyph: '🍔', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.OuKPeC7DDwr97dj5IAse_QHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Crunchy spicy zinger burger.', sourceOrNotes: 'Karachi local / Foodpanda range (PKR 300-450)' },
            { id: 'p-020-3', name: 'Loaded / Pizza Fries', unit: 'Box', price: 350, stock: 18, glyph: '🍟', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.-89XbUVO37McEhivfgPt2wHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Cheesy loaded fries with chicken chunks and sauces.', sourceOrNotes: 'Karachi fast-food range (PKR 280-450)' }
          ]
        },
        {
          id: '4B-021',
          name: 'Gujjar Milk Shop',
          category: 'Dairy & Bakery',
          isOpen: true,
          hours: '06:00 AM – 10:00 PM',
          peakHours: '06:30 PM – 09:00 PM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Trusted Sector 4B dairy for pure fresh milk, thick creamy dahi, and farm eggs.',
          products: [
            { id: 'p-021-1', name: 'Fresh Milk (1 Litre)', unit: '1 Litre', price: 250, stock: 45, glyph: '🥛', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.Z-qKi1yZ2RnN6x8mKy3N3gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh daily dairy milk.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 250/L)' },
            { id: 'p-021-2', name: 'Fresh Yogurt / Dahi (1 kg)', unit: '1 Kg', price: 320, stock: 24, glyph: '🥣', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.AiZ5qT7Gwf70k8kL0iMwvAHaE8?w=320&h=320&c=7&rs=1&p=0', desc: 'Thick homemade-style fresh dahi.', sourceOrNotes: 'Karachi local dairy market range (PKR 300-350/kg)' },
            { id: 'p-021-3', name: 'Farm Eggs (1 Dozen)', unit: '12 Eggs', price: 298, stock: 20, glyph: '🥚', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.2RdrM33aqzFBCznCeZOOkQHaFj?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh farm poultry eggs.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 298/doz)' }
          ]
        },
        {
          id: '4B-022',
          name: 'Zaheer General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '07:00 AM – 10:00 PM',
          peakHours: '11:00 AM – 02:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Convenient daytime karyana store for drinking water, tea biscuits, and cooking masalas.',
          products: [
            { id: 'p-022-1', name: 'Nestle Pure Life Water (1.5L)', unit: '1.5L Bottle', price: 90, stock: 36, glyph: '💧', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.vCQUEA8p5Jjo3ehdXvjvggHaH_?w=320&h=320&c=7&rs=1&p=0', desc: 'Sealed pure drinking water bottle.', sourceOrNotes: 'Metro Online / Naheed.pk range (PKR 60-99)' },
            { id: 'p-022-2', name: 'Peek Freans Sooper Original (156g)', unit: '156g Pack', price: 100, stock: 28, glyph: '🍪', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.cfAiNqZyT9vWmRx-1zfNOQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic soft-baked egg & milk biscuits.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 100)' },
            { id: 'p-022-3', name: 'Shan Chicken Masala (50g-60g)', unit: 'Box', price: 155, stock: 24, glyph: '🌶️', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.PEkv7BJR1Qi77NZBZBsbaQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Spiced curry recipe masala pack.', sourceOrNotes: 'Naheed.pk range (PKR 150-160)' }
          ]
        },
        {
          id: '4B-023',
          name: 'Memon Samoosa Corner',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '03:00 PM – 07:00 PM',
          peakHours: '04:00 PM – 06:30 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Dedicated afternoon tea-time samosa corner famous for crispy aloo & qeema samosas and pakoras.',
          products: [
            { id: 'p-023-1', name: 'Aloo Samosa (1 pc)', unit: 'Piece', price: 40, stock: 60, glyph: '🥟', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.UOaYlQ5Q831Q4nd6PSWwjwHaEL?w=320&h=320&c=7&rs=1&p=0', desc: 'Golden crispy spiced potato samosa.', sourceOrNotes: 'Karachi street food range (PKR 30-50/pc)' },
            { id: 'p-023-2', name: 'Qeema Samosa (1 pc)', unit: 'Piece', price: 70, stock: 45, glyph: '🥟', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.kd1aPSwtj-KYdpjRRc-ZRgHaKe?w=320&h=320&c=7&rs=1&p=0', desc: 'Savory minced meat crisp patti samosa.', sourceOrNotes: 'Karachi street food range (PKR 50-80/pc)' },
            { id: 'p-023-3', name: 'Mix Pakora (500g)', unit: '500g', price: 250, stock: 20, glyph: '🍤', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.71VpoBVMKJgOtnSlAXvgeAHaLG?w=320&h=320&c=7&rs=1&p=0', desc: 'Half-kilogram family pack of hot mix pakoras.', sourceOrNotes: 'Derived from Karachi market range (PKR 400-600/kg)' }
          ]
        },
        {
          id: '4B-024',
          name: 'Ali Gift Shop',
          category: 'Novelties & Gifts',
          isOpen: true,
          hours: '10:00 AM – 08:00 PM',
          peakHours: '04:00 PM – 07:30 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Neighborhood gift & novelty store for birthday mugs, plush teddy bears, and gift items.',
          products: [
            { id: 'p-024-1', name: 'Printed Ceramic Gift Mug', unit: 'Piece', price: 450, stock: 16, glyph: '☕', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.DhrDCVUpRYbngddNh48KcAHaJ4?w=320&h=320&c=7&rs=1&p=0', desc: 'Gift-boxed printed ceramic coffee/tea mug.', sourceOrNotes: 'Karachi gift shop range (PKR 350-500 simple; up to PKR 900+)' },
            { id: 'p-024-2', name: 'Mini / Pocket Plush Teddy Bear', unit: 'Piece', price: 500, stock: 14, glyph: '🧸', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.IDImnSEwrXxGRCALHBu9SQHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Soft compact plush teddy bear.', sourceOrNotes: 'Karachi gift shop range (PKR 300-600)' },
            { id: 'p-024-3', name: 'Medium Gift Plush Teddy Bear', unit: 'Piece', price: 1200, stock: 8, glyph: '🎁', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.NAj8hPW35M_YOR622TAR1AHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Medium-sized huggable stuffed teddy bear.', sourceOrNotes: 'Karachi gift shop range (PKR 1,000-2,500)' }
          ]
        },
        {
          id: '4B-025',
          name: 'Al Qadir Paan Shop',
          category: 'Refreshments',
          isOpen: true,
          hours: '08:00 AM – 08:00 PM',
          peakHours: '01:00 PM – 03:00 PM',
          eta: '10–15 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Freshly prepared sweet Karachi meetha paan, special dry-fruit paan, and chilled water.',
          products: [
            { id: 'p-025-1', name: 'Standard Meetha Paan (1 pc)', unit: 'Piece', price: 50, stock: 60, glyph: '🍃', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.0E4PCa5kzI6-raGsvR0bsQHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic sweet betel leaf paan with gulkand & saunf.', sourceOrNotes: 'Karachi local paan shop range (PKR 30-50)' },
            { id: 'p-025-2', name: 'Special Dry-Fruit / Malai Meetha Paan (1 pc)', unit: 'Piece', price: 100, stock: 35, glyph: '🍃', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.0E4PCa5kzI6-raGsvR0bsQHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Premium sweet paan garnished with nuts & malai.', sourceOrNotes: 'Karachi specialty paan range (PKR 80-150)' },
            { id: 'p-025-3', name: 'Nestle Pure Life Water (1.5L)', unit: '1.5L Bottle', price: 90, stock: 24, glyph: '💧', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.vCQUEA8p5Jjo3ehdXvjvggHaH_?w=320&h=320&c=7&rs=1&p=0', desc: 'Chilled sealed drinking water bottle.', sourceOrNotes: 'Metro Online / Naheed.pk range (PKR 60-99)' }
          ]
        },
        {
          id: '4B-026',
          name: 'Quetta Ice Depot',
          category: 'Daily Essentials',
          isOpen: true,
          hours: '08:00 AM – 08:00 PM',
          peakHours: '02:00 PM – 05:00 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'High-volume ice depot supplying full slabs, half blocks, and crushed ice for homes and events.',
          products: [
            { id: 'p-026-1', name: 'Commercial Ice Block (Full Standard Slab)', unit: 'Full Block', price: 350, stock: 30, glyph: '🧊', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.TX_eoOa3hWt7Y8jLt9pC0wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Full standard cooling ice block.', sourceOrNotes: 'Karachi ice factory/depot range (PKR 250-450/block)' },
            { id: 'p-026-2', name: 'Commercial Ice Block (Half Slab)', unit: 'Half Block', price: 180, stock: 40, glyph: '🧊', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.TX_eoOa3hWt7Y8jLt9pC0wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Half-slab cut ideal for water coolers.', sourceOrNotes: 'Proportional half cut of Karachi standard ice slab' },
            { id: 'p-026-3', name: 'Crushed / Quarter Ice Portion', unit: 'Quarter Portion', price: 100, stock: 50, glyph: '🧊', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.D3Zt0nYN1AGIuHEQK_jwrAAAAA?w=320&h=320&c=7&rs=1&p=0', desc: 'Ready-to-use quarter slab or crushed ice bag.', sourceOrNotes: 'Proportional quarter cut of Karachi standard ice slab' }
          ]
        },
        {
          id: '4B-027',
          name: 'Quetta Hotel',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '06:00 AM – 12:00 AM',
          peakHours: '08:00 PM – 11:00 PM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'All-day Karachi Quetta tea hotel serving hot doodh patti chai and crispy laccha parathas.',
          products: [
            { id: 'p-027-1', name: 'Doodh Patti Chai (Cup)', unit: 'Cup', price: 70, stock: 80, glyph: '☕', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.kTET9TOoUL9o_nBwMbrdcgHaE8?w=320&h=320&c=7&rs=1&p=0', desc: 'Thick rich Quetta-style milk tea.', sourceOrNotes: 'Karachi Quetta hotel / dhaba range (PKR 50-80)' },
            { id: 'p-027-2', name: 'Plain Paratha', unit: 'Piece', price: 80, stock: 60, glyph: '🫓', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.Ol1h4TEDcdmd7vN-KXN6NwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy golden layered Quetta hotel paratha.', sourceOrNotes: 'Karachi dhaba/tandoor range (PKR 60-130)' },
            { id: 'p-027-3', name: 'Chai & Paratha Combo', unit: '1 Cup + 1 Paratha', price: 150, stock: 50, glyph: '🫖', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.pX_dX5TxHh3YS-13-rgZEwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic Karachi evening combo of hot doodh patti & paratha.', sourceOrNotes: 'Combined from verified Karachi dhaba chai + paratha rates' }
          ]
        },
        {
          id: '4B-028',
          name: 'Raheel Milk Shop',
          category: 'Dairy & Bakery',
          isOpen: true,
          hours: '06:00 AM – 10:00 PM',
          peakHours: '07:00 AM – 09:30 AM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Neighborhood milk shop offering pure daily milk and rich malai yogurt.',
          products: [
            { id: 'p-028-1', name: 'Fresh Milk (1 Litre)', unit: '1 Litre', price: 250, stock: 40, glyph: '🥛', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.Z-qKi1yZ2RnN6x8mKy3N3gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh daily dairy milk.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 250/L)' },
            { id: 'p-028-2', name: 'Malai Yogurt / Dahi (1 kg)', unit: '1 Kg', price: 340, stock: 22, glyph: '🥣', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.AiZ5qT7Gwf70k8kL0iMwvAHaE8?w=320&h=320&c=7&rs=1&p=0', desc: 'Rich malai-topped thick dahi.', sourceOrNotes: 'Karachi local dairy market range (PKR 300-350+/kg)' },
            { id: 'p-028-3', name: 'Fresh Milk (Half Litre)', unit: '500 ml', price: 125, stock: 40, glyph: '🥛', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.Z-qKi1yZ2RnN6x8mKy3N3gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Half-litre fresh milk pack.', sourceOrNotes: 'Half of Commissioner Office Karachi official retail rate (PKR 250/L)' }
          ]
        },
        {
          id: '4B-029',
          name: 'Kathiawari Roll Point',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '03:00 PM – 10:00 PM',
          peakHours: '07:00 PM – 09:30 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'BBQ and paratha roll point serving chicken mayo garlic, beef seekh kabab, and zinger rolls.',
          products: [
            { id: 'p-029-1', name: 'Chicken Mayo Garlic Paratha Roll', unit: 'Roll', price: 240, stock: 30, glyph: '🌯', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP._F6sRL383FR7cebVdip4wQHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Charcoal-grilled chicken boti wrapped in paratha with garlic mayo.', sourceOrNotes: 'Karachi roll corner range (PKR 180-300)' },
            { id: 'p-029-2', name: 'Beef Seekh Kabab Roll', unit: 'Roll', price: 280, stock: 25, glyph: '🌯', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.5_CqCIYe-cU3NbSMG7Fk5QHaKB?w=320&h=320&c=7&rs=1&p=0', desc: 'Juicy spiced beef seekh kabab paratha roll with raita & onions.', sourceOrNotes: 'Karachi roll corner range (PKR 220-350)' },
            { id: 'p-029-3', name: 'Zinger Paratha Roll', unit: 'Roll', price: 320, stock: 20, glyph: '🌯', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.LKtY6n7sxWejTgAvM10_7AHaFj?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy fried zinger strips rolled in hot paratha.', sourceOrNotes: 'Karachi fast-food roll range (PKR 250-420)' }
          ]
        },
        {
          id: '4B-030',
          name: 'Ali Spices',
          category: 'Grocery & General',
          isOpen: true,
          hours: '08:00 AM – 10:00 PM',
          peakHours: '11:00 AM – 02:00 PM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Dedicated spice shop offering turmeric, red chili powder, whole cumin seeds, and masalas.',
          products: [
            { id: 'p-030-1', name: 'National Turmeric Powder / Haldi (50g)', unit: '50g Pack', price: 140, stock: 35, glyph: '🌶️', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.2X-Yz3TIBGG_AZ7NMfgBkgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Pure ground turmeric powder.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 140); specialty spice vendor' },
            { id: 'p-030-2', name: 'National Red Chili Powder (200g)', unit: '200g Pack', price: 380, stock: 25, glyph: '🌶️', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.RAUgCXjsFZCBIKXTualcogHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Fine red chili powder (pisi lal mirch).', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 380)' },
            { id: 'p-030-3', name: 'Whole White Cumin Seeds / Zeera (100g)', unit: '100g Pack', price: 180, stock: 30, glyph: '🌿', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.VIRy1YfoqMj9KPL8bVyMRgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Aromatic whole white cumin seeds.', sourceOrNotes: 'Metro Online range (PKR 170-340 for 100g-200g)' }
          ]
        },
        {
          id: '4B-031',
          name: 'Amjad Gola Ganda',
          category: 'Refreshments',
          isOpen: true,
          hours: '08:00 AM – 08:00 PM',
          peakHours: '04:30 PM – 07:30 PM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Karachi street-style shaved ice gola ganda with colorful syrups, condensed milk, khoya, and ice cream.',
          products: [
            { id: 'p-031-1', name: 'Classic Syrup Gola Ganda', unit: 'Cup / Plate', price: 150, stock: 40, glyph: '🍧', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.XH-TvmIygP64HsGTTWsloQHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Shaved ice topped with kala khatta & fruit syrups.', sourceOrNotes: 'Karachi street gola ganda range (PKR 150-400)' },
            { id: 'p-031-2', name: 'Special Condensed Milk & Khoya Gola Ganda', unit: 'Bowl', price: 250, stock: 30, glyph: '🍧', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.XH-TvmIygP64HsGTTWsloQHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Loaded with condensed milk, fresh khoya, and syrups.', sourceOrNotes: 'Karachi street gola ganda range (PKR 150-400)' },
            { id: 'p-031-3', name: 'Premium Ice Cream Gola Ganda', unit: 'Bowl', price: 350, stock: 20, glyph: '🍨', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.GdHqBmOiMYv6YAmQL8cUyAHaHT?w=320&h=320&c=7&rs=1&p=0', desc: 'Topped with ice cream scoop, dry fruits, and malai.', sourceOrNotes: 'Karachi specialty gola ganda range (PKR 150-400+)' }
          ]
        },
        {
          id: '4B-032',
          name: 'Razzaq Pan Shop',
          category: 'Refreshments',
          isOpen: true,
          hours: '08:00 AM – 10:00 PM',
          peakHours: '07:00 PM – 09:30 PM',
          eta: '10–15 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Evening paan and quick-refreshment kiosk serving meetha paan, malai paan, and snack packs.',
          products: [
            { id: 'p-032-1', name: 'Standard Meetha Paan (1 pc)', unit: 'Piece', price: 40, stock: 70, glyph: '🍃', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.0E4PCa5kzI6-raGsvR0bsQHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh sweet paan prepared to order.', sourceOrNotes: 'Karachi local paan shop range (PKR 30-50)' },
            { id: 'p-032-2', name: 'Special Silver-Foiled / Malai Paan (1 pc)', unit: 'Piece', price: 110, stock: 35, glyph: '🍃', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.0E4PCa5kzI6-raGsvR0bsQHaFc?w=320&h=320&c=7&rs=1&p=0', desc: 'Specialty malai paan wrapped in silver vark.', sourceOrNotes: 'Karachi specialty paan range (PKR 80-150)' },
            { id: 'p-032-3', name: "Lay's Potato Chips (Standard Pack)", unit: '30g-40g Pack', price: 40, stock: 45, glyph: '🥔', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.0HVA-aqtHnzy_c9qLwy0kAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Quick grab-and-go chips pack.', sourceOrNotes: 'Naheed.pk retail reference (~PKR 40)' }
          ]
        },
        {
          id: '4B-033',
          name: 'Zahid Medical Store',
          category: 'Health & Pharmacy',
          isOpen: true,
          hours: '10:00 AM – 02:00 AM',
          peakHours: '09:00 PM – 12:00 AM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Late-night Sector 4B pharmacy for fever relief, ORS hydration sachets, and essential medicines.',
          products: [
            { id: 'p-033-1', name: 'Panadol 500mg Tablets (Strip of 10)', unit: '10 Tablets', price: 30, stock: 80, glyph: '💊', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.YRNhl9BFTc2UEseJfRzkMwHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Paracetamol 500mg OTC pain & fever relief.', sourceOrNotes: 'Dvago.pk / Dawaai.pk range (PKR 20-30/strip)' },
            { id: 'p-033-2', name: 'Augmentin 625mg Tablets (Strip of 6)', unit: '6 Tablets', price: 300, stock: 25, glyph: '💊', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.Tl4gg8qHu7kCo_kF-QhnhAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Co-Amoxiclav 625mg antibiotic strip (prescription required).', sourceOrNotes: 'Dvago.pk range (PKR 280-320/strip; prescription medicine)' },
            { id: 'p-033-3', name: 'ORS Low Osmolar Sachet (1 pc)', unit: 'Sachet', price: 25, stock: 100, glyph: '🧃', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.lO0aMg1chRelpW61mUq7KQHaKh?w=320&h=320&c=7&rs=1&p=0', desc: 'Oral rehydration salts sachet for rapid hydration.', sourceOrNotes: 'Dvago.pk range (PKR 18-30/sachet)' }
          ]
        },
        {
          id: '4B-034',
          name: 'Waqar Chicken Shop',
          category: 'Fresh Meat',
          isOpen: true,
          hours: '08:00 AM – 08:00 PM',
          peakHours: '10:30 AM – 01:00 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Freshly dressed halal broiler chicken meat, live poultry, and farm eggs at Karachi official rates.',
          products: [
            { id: 'p-034-1', name: 'Broiler Chicken Meat (Cleaned, 1 kg)', unit: '1 Kg', price: 650, stock: 30, glyph: '🍗', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.VE0z5i_dMmHOJp-HGGxybAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Freshly cut cleaned broiler chicken (without liver & gizzard).', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 650/kg)' },
            { id: 'p-034-2', name: 'Live Broiler Chicken (1 kg)', unit: '1 Kg', price: 434, stock: 25, glyph: '🐓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.691Jo2f7nT05eE9dEJYp7gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Live broiler poultry by weight.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 434/kg)' },
            { id: 'p-034-3', name: 'Farm Eggs (1 Dozen)', unit: '12 Eggs', price: 298, stock: 24, glyph: '🥚', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.2RdrM33aqzFBCznCeZOOkQHaFj?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh farm eggs.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 298/doz)' }
          ]
        },
        {
          id: '4B-035',
          name: 'Asad Ullah Vegetables',
          category: 'Fresh Produce',
          isOpen: true,
          hours: '07:00 AM – 07:00 PM',
          peakHours: '09:30 AM – 12:30 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Morning vegetable vendor supplying daily potatoes, ginger, garlic, and fresh greens.',
          products: [
            { id: 'p-035-1', name: 'Potato / Aloo (1 kg)', unit: '1 Kg', price: 75, stock: 40, glyph: '🥔', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.AfVSrnikTH7N6X8qZAr81QHaKY?w=320&h=320&c=7&rs=1&p=0', desc: 'Clean fresh farm potatoes.', sourceOrNotes: 'Karachi retail range (PKR 65-90/kg)' },
            { id: 'p-035-2', name: 'Ginger / Adrak (1 kg)', unit: '1 Kg', price: 280, stock: 18, glyph: '🫚', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.ZQm2S_gBmJHHdRLREYxZggHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh aromatic cooking ginger.', sourceOrNotes: 'Karachi Sabzi Mandi retail translation (PKR 250-300+/kg)' },
            { id: 'p-035-3', name: 'Garlic / Lehsun (1 kg)', unit: '1 Kg', price: 200, stock: 22, glyph: '🧄', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.Q9Ivp39AoOo1Bye5xMQo7gHaGB?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh garlic bulbs.', sourceOrNotes: 'Karachi Sabzi Mandi retail translation (PKR 180-220+/kg)' }
          ]
        },
        {
          id: '4B-036',
          name: 'Mashallah Burger Point',
          category: 'Prepared Foods',
          isOpen: true,
          hours: '04:00 PM – 12:00 AM',
          peakHours: '08:00 PM – 10:30 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Neighborhood burger stand famous for Karachi anda shami bun kababs, zingers, and masala fries.',
          products: [
            { id: 'p-036-1', name: 'Anda Shami Bun Kabab', unit: 'Burger', price: 140, stock: 40, glyph: '🍔', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.msPaBNPGcsWm6zMOWmaFWwHaEK?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic Karachi street bun kabab with fried egg, chutney & onions.', sourceOrNotes: 'Karachi classic street vendor range (PKR 80-150)' },
            { id: 'p-036-2', name: 'Local Zinger Burger', unit: 'Burger', price: 350, stock: 24, glyph: '🍔', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.OuKPeC7DDwr97dj5IAse_QHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Crispy fried chicken zinger burger.', sourceOrNotes: 'Karachi standalone diner range (PKR 300-450)' },
            { id: 'p-036-3', name: 'Masala French Fries', unit: 'Pack', price: 200, stock: 30, glyph: '🍟', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.NtfGuMwWhWx0pwkRMrS_IgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Hot fries tossed in spicy chaat masala.', sourceOrNotes: 'Karachi fast-food range (PKR 180-300)' }
          ]
        },
        {
          id: '4B-037',
          name: 'Hafiz Medical Store',
          category: 'Health & Pharmacy',
          isOpen: true,
          hours: '10:00 AM – 12:00 AM',
          peakHours: '05:00 PM – 08:30 PM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Evening neighborhood pharmacy stocking OTC analgesics, pediatric syrups, and ready-to-drink ORS.',
          products: [
            { id: 'p-037-1', name: 'Disprin 300mg Tablets (Strip of 10)', unit: '10 Tablets', price: 32, stock: 75, glyph: '💊', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.XZo3jTrLjIAPdwaeoDQ1JAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Soluble aspirin 300mg pain relief strip.', sourceOrNotes: 'SmartMedics / Dvago range (PKR 30-35/strip)' },
            { id: 'p-037-2', name: 'Brufen Suspension Syrup (Bottle)', unit: 'Bottle', price: 150, stock: 28, glyph: '🧴', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.m1fTcp2vwbF5DPsPgtRwVgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Ibuprofen oral suspension for fever & pain.', sourceOrNotes: 'Dvago.pk / Dawaai.pk range (PKR 120-200/bottle)' },
            { id: 'p-037-3', name: 'Liquid ORS Ready-to-Use (500ml Bottle)', unit: '500ml Bottle', price: 120, stock: 32, glyph: '🥤', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.FZQ48CTsuFTyiBZfxcGdmgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Pre-mixed oral rehydration electrolyte drink.', sourceOrNotes: 'Dvago.pk / Dawaai.pk range (PKR 80-150/bottle)' }
          ]
        },
        {
          id: '4B-038',
          name: 'Noor Chicken Shop',
          category: 'Fresh Meat',
          isOpen: true,
          hours: '10:00 AM – 08:00 PM',
          peakHours: '11:00 AM – 01:30 PM',
          eta: '15–25 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Clean halal poultry shop offering whole and half-kg broiler chicken cuts freshly prepared.',
          products: [
            { id: 'p-038-1', name: 'Broiler Chicken Meat (Cleaned, 1 kg)', unit: '1 Kg', price: 650, stock: 28, glyph: '🍗', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.VE0z5i_dMmHOJp-HGGxybAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Cleaned curry-cut or karahi-cut fresh broiler meat.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 650/kg)' },
            { id: 'p-038-2', name: 'Broiler Chicken Meat (Cleaned, 500g)', unit: '500g', price: 325, stock: 30, glyph: '🍗', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.VE0z5i_dMmHOJp-HGGxybAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Half-kilogram cleaned broiler chicken pack.', sourceOrNotes: 'Half of Commissioner Office Karachi official retail rate (PKR 650/kg)' },
            { id: 'p-038-3', name: 'Live Broiler Chicken (1 kg)', unit: '1 Kg', price: 434, stock: 22, glyph: '🐓', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.691Jo2f7nT05eE9dEJYp7gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh live broiler poultry by weight.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 434/kg)' }
          ]
        },
        {
          id: '4B-039',
          name: 'Sharjeel General Store',
          category: 'Grocery & General',
          isOpen: true,
          hours: '08:00 AM – 12:00 AM',
          peakHours: '06:00 PM – 09:30 PM',
          eta: '15–20 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Neighborhood grocery store carrying soap value packs, recipe masalas, and packed milk.',
          products: [
            { id: 'p-039-1', name: 'Lifebuoy Soap Value Pack (3-Pack)', unit: '3 Bars', price: 380, stock: 18, glyph: '🫧', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.U1DkzHaFBFu5Pv7eBQZXsAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Family 3-bar bundle pack of Lifebuoy soap.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 380)' },
            { id: 'p-039-2', name: 'National Chaat Masala (50g)', unit: '50g Pack', price: 109, stock: 30, glyph: '🌶️', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.Vsy9o_tVbhC6ZXAHgGJojAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Tangy spice blend for snacks and fruit chaat.', sourceOrNotes: 'Metro Online Pakistan reference (~PKR 109)' },
            { id: 'p-039-3', name: "Olper's Milk (1L)", unit: '1L Carton', price: 372, stock: 22, glyph: '🥛', imageUrl: 'https://tse2.mm.bing.net/th/id/OIP.ZM0tcaDJXaIjd5NVl9cO1wHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Full-cream dairy milk carton.', sourceOrNotes: 'Metro Online Pakistan reference (~PKR 372)' }
          ]
        },
        {
          id: '4B-040',
          name: 'Mazhar Milk Shop',
          category: 'Dairy & Bakery',
          isOpen: true,
          hours: '06:00 AM – 10:00 PM',
          peakHours: '06:30 AM – 09:00 AM',
          eta: '12–18 mins',
          address: 'Sector 4B, Baldia Town, Karachi',
          description: 'Early-morning dairy shop serving fresh milk, thick yogurt, and breakfast loaves.',
          products: [
            { id: 'p-040-1', name: 'Fresh Milk (1 Litre)', unit: '1 Litre', price: 250, stock: 42, glyph: '🥛', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.Z-qKi1yZ2RnN6x8mKy3N3gHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Pure fresh daily dairy milk.', sourceOrNotes: 'Commissioner Office Karachi official retail rate (PKR 250/L)' },
            { id: 'p-040-2', name: 'Fresh Yogurt / Dahi (1 kg)', unit: '1 Kg', price: 310, stock: 25, glyph: '🥣', imageUrl: 'https://tse3.mm.bing.net/th/id/OIP.AiZ5qT7Gwf70k8kL0iMwvAHaE8?w=320&h=320&c=7&rs=1&p=0', desc: 'Fresh creamy neighborhood dahi.', sourceOrNotes: 'Karachi local dairy market range (PKR 300-350/kg)' },
            { id: 'p-040-3', name: 'Dawn Bread (Large)', unit: 'Loaf', price: 220, stock: 16, glyph: '🍞', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.7ZNgMg1FmDK691SC8SqNfgHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Large sliced white breakfast loaf.', sourceOrNotes: 'Karachi retail range (PKR 150-280)' }
          ]
        },
        {
          id: '4B-041',
          name: 'Paracha General Store (B2)',
          category: 'Grocery & General',
          isOpen: true,
          hours: '06:00 AM – 03:00 AM',
          peakHours: '09:00 PM – 01:00 AM',
          eta: '15–20 mins',
          address: 'Branch 2, Sector 4B, Baldia Town, Karachi',
          description: 'Branch 2 of Paracha General Store open early morning till 3 AM for cooking oil and spice essentials.',
          products: [
            { id: 'p-041-1', name: 'Dalda Cooking Oil (1L Pouch)', unit: '1L Pouch', price: 625, stock: 20, glyph: '🫗', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.mfgLUNblNLXXVp5ga6JLygHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Refined cooking oil 1L pouch.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 625)' },
            { id: 'p-041-2', name: 'Mehran Chaat Masala (100g)', unit: '100g Pack', price: 190, stock: 26, glyph: '🌶️', imageUrl: 'https://tse1.mm.bing.net/th/id/OIP.-3B1hbtweFgz3nXPaM2tXgAAAA?w=320&h=320&c=7&rs=1&p=0', desc: 'Classic Karachi Mehran chaat masala.', sourceOrNotes: 'Naheed.pk Karachi retail reference (~PKR 190)' },
            { id: 'p-041-3', name: 'National Garam Masala Powder (50g)', unit: '50g Pack', price: 120, stock: 28, glyph: '🌿', imageUrl: 'https://tse4.mm.bing.net/th/id/OIP.hUheLPO6SN3gXolIGsSqPAHaHa?w=320&h=320&c=7&rs=1&p=0', desc: 'Aromatic mixed whole-spice powder.', sourceOrNotes: 'Naheed.pk / Metro Online range (PKR 100-130)' }
          ]
        }
      ],
      cart: {
        shopId: null,
        items: [], // [{ productId, name, unit, price, qty }]
        promoCode: null
      },
      customerProfile: {
        name: 'Bilal Ahmed',
        phone: '0300-7654321',
        address: 'House #12, Street 4, Sector 4B, Baldia Town',
        location: null
      },
      orders: [
        {
          id: 'BX-1042',
          shopId: '4B-001',
          shopName: 'Saqib General Store',
          status: 'preparing',
          createdAt: new Date(now - 14 * 60 * 1000).toISOString(),
          updatedAt: new Date(now - 5 * 60 * 1000).toISOString(),
          customerName: 'Bilal Ahmed',
          phone: '0300-7654321',
          address: 'House #12, Street 4, Sector 4B, Baldia Town',
          customerLocation: {
            lat: 24.9204,
            lng: 66.9631,
            accuracy: 18,
            label: 'Sector 4B, Baldia Town, Karachi',
            capturedAt: new Date(now - 14 * 60 * 1000).toISOString(),
            source: 'gps'
          },
          note: 'Please ring the lower doorbell.',
          paymentMethod: 'Cash on Delivery',
          items: [
            { productId: 'p-001-2', name: "Olper's Milk (1L)", unit: '1L Carton', price: 372, qty: 2 },
            { productId: 'p-001-3', name: 'White Sugar (1 kg)', unit: '1 Kg', price: 180, qty: 1 }
          ],
          subtotal: 924,
          deliveryFee: 50,
          discount: 0,
          total: 974,
          promoCode: null,
          riderName: 'Kamran (Pending Pickup)',
          rating: null
        },
        {
          id: 'BX-1038',
          shopId: '4B-006',
          shopName: 'Manzoor Bakery',
          status: 'delivered',
          createdAt: new Date(now - 26 * 60 * 60 * 1000).toISOString(),
          updatedAt: new Date(now - 25.5 * 60 * 60 * 1000).toISOString(),
          customerName: 'Bilal Ahmed',
          phone: '0300-7654321',
          address: 'House #12, Street 4, Sector 4B, Baldia Town',
          note: '',
          paymentMethod: 'Cash on Delivery',
          items: [
            { productId: 'p-006-1', name: 'Cake Rusk (350g-400g Pack)', unit: 'Pack', price: 500, qty: 1 },
            { productId: 'p-006-2', name: 'Bakery Cream Roll (1 pc)', unit: 'Piece', price: 50, qty: 2 }
          ],
          subtotal: 600,
          deliveryFee: 50,
          discount: 50,
          total: 600,
          promoCode: 'BAKALA50',
          riderName: 'Imran Rider',
          rating: 5
        }
      ],
      feedback: []
    };
    seed.shops = enrichShopsWithExcelCatalog(seed.shops);
    return seed;
  }

  /* ========================================================================
   * 2. STATE STORE & LOCALSTORAGE PERSISTENCE
   * ======================================================================== */
  let storageAvailable = true;
  let state = loadState();

  /** Ephemeral UI state (not persisted across reloads) */
  const ui = {
    route: '#/shops',
    screenLabel: 'Browse Shops',
    searchQuery: '',
    shopProductSearch: '',
    shopSubCategory: 'All',
    selectedCategory: 'All',
    bestsellerCategory: 'All',
    openOnly: false,
    orderTab: 'active', // 'active' | 'history' | 'all'
    highlightedOrderId: null,
    promoError: '',
    locating: false,
    locationError: '',
    confirmHandler: null,
    lastFocusedElement: null
  };

  function loadState() {
    try {
      const raw = window.localStorage.getItem(CONFIG.storageKey);
      if (!raw) {
        const seed = createSeedState();
        window.localStorage.setItem(CONFIG.storageKey, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.shops) || !Array.isArray(parsed.orders)) {
        throw new Error('Corrupt pilot state');
      }
      return parsed;
    } catch (err) {
      storageAvailable = false;
      console.warn('Pilot localStorage unavailable or corrupted; using in-memory seed.', err);
      return createSeedState();
    }
  }

  function saveState() {
    if (!storageAvailable) return;
    try {
      window.localStorage.setItem(CONFIG.storageKey, JSON.stringify(state));
    } catch (err) {
      storageAvailable = false;
      renderGlobalAlert(
        'Browser storage is full or restricted. Your changes will stay active for this tab, but may not persist after reload.',
        'warn'
      );
    }
  }

  function resetDemoData() {
    state = createSeedState();
    ui.searchQuery = '';
    ui.shopProductSearch = '';
    ui.shopSubCategory = 'All';
    ui.selectedCategory = 'All';
    ui.bestsellerCategory = 'All';
    ui.openOnly = false;
    ui.promoError = '';
    ui.highlightedOrderId = null;
    try {
      window.localStorage.setItem(CONFIG.storageKey, JSON.stringify(state));
      storageAvailable = true;
    } catch (err) {
      storageAvailable = false;
    }
    updateHeaderBadges();
    renderCurrentRoute(false);
    showToast('Demo data restored to defaults.', 'info');
  }

  /* ========================================================================
   * 3. UTILITIES
   * ======================================================================== */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    return `${CONFIG.currency} ${Number(amount || 0).toLocaleString('en-PK')}`;
  }

  function formatCoords(loc) {
    if (!loc || typeof loc.lat !== 'number' || typeof loc.lng !== 'number') return '';
    return `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
  }

  function getMapsPinUrl(loc) {
    if (!loc || typeof loc.lat !== 'number' || typeof loc.lng !== 'number') return '';
    return `https://www.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`;
  }

  function captureCurrentLocation({ silent = false, fillAddress = false } = {}) {
    if (!('geolocation' in navigator)) {
      if (!silent) {
        ui.locationError = 'Geolocation is not supported by this browser.';
        showToast(ui.locationError, 'warn');
        renderCurrentRoute(false);
      }
      return;
    }

    ui.locating = true;
    ui.locationError = '';
    if (!silent) renderCurrentRoute(false);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        let label = `GPS Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

        // Save coordinates immediately so Rider always gets exact GPS even if offline
        const locObj = {
          lat,
          lng,
          accuracy,
          label,
          capturedAt: new Date().toISOString(),
          source: 'gps'
        };

        if (!state.customerProfile) state.customerProfile = { name: '', phone: '', address: '', location: null };
        state.customerProfile.location = locObj;
        ui.locating = false;
        ui.locationError = '';
        saveState();
        if (!silent) showToast('Current GPS location saved for delivery!');
        renderCurrentRoute(false);

        // Best-effort reverse geocode for human-readable area/street name
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
            { headers: { Accept: 'application/json' } }
          );
          if (resp.ok) {
            const data = await resp.json();
            if (data && data.display_name) {
              const shortLabel = data.display_name.split(',').slice(0, 4).join(', ').trim();
              state.customerProfile.location.label = shortLabel || label;
              if (fillAddress && shortLabel) {
                state.customerProfile.address = shortLabel;
                const addrEl = document.getElementById('co-address');
                if (addrEl) addrEl.value = shortLabel;
              }
              saveState();
              const activeTag = document.activeElement ? document.activeElement.tagName : '';
              if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                renderCurrentRoute(false);
              }
            }
          }
        } catch {
          // Offline or blocked — keep exact GPS coordinates cleanly
        }
      },
      (err) => {
        ui.locating = false;
        if (!silent) {
          const msgMap = {
            1: 'Location permission denied. Please allow location access in your browser to share your GPS pin with the rider.',
            2: 'Could not detect your current GPS position. Please try again.',
            3: 'Location request timed out. Please try again.'
          };
          ui.locationError = msgMap[err.code] || 'Unable to detect current location.';
          showToast(ui.locationError, 'warn');
          renderCurrentRoute(false);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  function formatRelativeTime(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const diffMins = Math.round((Date.now() - date.getTime()) / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHrs = Math.round(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs} hr ago`;
    return date.toLocaleDateString('en-PK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function getShopById(shopId) {
    return state.shops.find((s) => s.id === shopId) || null;
  }

  function getProductInShop(shop, productId) {
    if (!shop) return null;
    return shop.products.find((p) => p.id === productId) || null;
  }

  function getCartCount() {
    return state.cart.items.reduce((sum, item) => sum + item.qty, 0);
  }

  function getCartQtyForProduct(shopId, productId) {
    if (state.cart.shopId !== shopId) return 0;
    const found = state.cart.items.find((i) => i.productId === productId);
    return found ? found.qty : 0;
  }

  function computeCartTotals() {
    const subtotal = state.cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const deliveryFee = subtotal > 0 ? CONFIG.deliveryFee : 0;
    let discount = 0;

    if (state.cart.promoCode && CONFIG.promoCodes[state.cart.promoCode]) {
      const promo = CONFIG.promoCodes[state.cart.promoCode];
      if (subtotal >= promo.minSubtotal) {
        discount = promo.type === 'flat' ? promo.value : Math.round((subtotal * promo.value) / 100);
      }
    }

    const total = Math.max(0, subtotal + deliveryFee - discount);
    return { subtotal, deliveryFee, discount, total };
  }

  function getActiveOrdersCount() {
    return state.orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length;
  }

  function getStatusMeta(status) {
    switch (status) {
      case 'pending':
        return { label: 'Pending Seller Confirmation', badgeClass: 'status-badge--pending' };
      case 'confirmed_by_seller':
        return { label: 'Confirmed by Seller', badgeClass: 'status-badge--active' };
      case 'preparing':
        return { label: 'Shopkeeper Packing Order', badgeClass: 'status-badge--active' };
      case 'ready_for_pickup':
        return { label: 'Ready for Rider Pickup', badgeClass: 'status-badge--active' };
      case 'picked_up':
        return { label: 'Rider on the Way', badgeClass: 'status-badge--active' };
      case 'delivered':
        return { label: 'Delivered', badgeClass: 'status-badge--delivered' };
      case 'cancelled':
        return { label: 'Cancelled', badgeClass: 'status-badge--cancelled' };
      default:
        return { label: status, badgeClass: 'status-badge--closed' };
    }
  }

  function collectDiagnostics() {
    return {
      route: window.location.hash || '#/shops',
      screen: ui.screenLabel,
      timestamp: new Date().toISOString(),
      localTime: new Date().toLocaleString(),
      browser: {
        userAgent: navigator.userAgent,
        language: navigator.language || 'en',
        platform: navigator.platform || 'unknown',
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        online: navigator.onLine
      },
      session: {
        pilotVersion: CONFIG.pilotVersion,
        cartItems: getCartCount(),
        activeOrders: getActiveOrdersCount(),
        totalOrders: state.orders.length,
        selectedCategory: ui.selectedCategory
      }
    };
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  function toCsvCell(val) {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  }

  function showToast(message, tone = 'success') {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = `toast ${tone === 'error' ? 'toast--error' : tone === 'warn' ? 'toast--warn' : ''}`;
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" class="toast__close" aria-label="Dismiss notification">&times;</button>
    `;
    const remove = () => toast.remove();
    toast.querySelector('.toast__close').addEventListener('click', remove);
    region.appendChild(toast);
    setTimeout(remove, 3800);
  }

  function renderGlobalAlert(message, tone = 'warn') {
    const container = document.getElementById('global-alert-container');
    if (!container) return;
    if (!message) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = `
      <div class="inline-alert inline-alert--${tone}" role="alert">
        <span>${escapeHtml(message)}</span>
        <button type="button" class="btn btn--ghost btn--sm" id="btn-dismiss-global-alert">Dismiss</button>
      </div>
    `;
    const btn = document.getElementById('btn-dismiss-global-alert');
    if (btn) btn.addEventListener('click', () => (container.innerHTML = ''));
  }

  /* ========================================================================
   * 4. ROUTER & HEADER SYNC
   * ======================================================================== */
  function parseRoute() {
    const rawHash = window.location.hash || '#/shops';
    const cleaned = rawHash.replace(/^#\/?/, '');
    const parts = cleaned.split('/').filter(Boolean);

    if (parts.length === 0 || parts[0] === 'shops') {
      return { view: 'shops' };
    }
    if (parts[0] === 'shop' && parts[1]) {
      return { view: 'shop', shopId: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === 'cart') {
      return { view: 'cart' };
    }
    if (parts[0] === 'orders') {
      return { view: 'orders' };
    }
    return { view: 'not-found', raw: rawHash };
  }

  function navigate(hash) {
    if (window.location.hash === hash) {
      renderCurrentRoute(false);
    } else {
      window.location.hash = hash;
    }
  }

  function updateHeaderBadges() {
    const cartCount = getCartCount();
    const activeOrders = getActiveOrdersCount();
    const feedbackCount = state.feedback.length;

    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = String(count);
      el.hidden = count === 0;
    };

    setBadge('cart-count-badge', cartCount);
    setBadge('mobile-cart-badge', cartCount);
    setBadge('active-orders-badge', activeOrders);
    setBadge('mobile-orders-badge', activeOrders);
    setBadge('feedback-count-badge', feedbackCount);

    const fbTabCount = document.getElementById('feedback-tab-count');
    if (fbTabCount) fbTabCount.textContent = String(feedbackCount);
  }

  function updateActiveNav(routeKey) {
    document.querySelectorAll('[data-route]').forEach((el) => {
      const isMatch = el.getAttribute('data-route') === routeKey;
      el.classList.toggle('is-active', isMatch);
      if (isMatch) {
        el.setAttribute('aria-current', 'page');
      } else {
        el.removeAttribute('aria-current');
      }
    });
  }

  let renderTimer = null;

  function renderCurrentRoute(withBriefSkeleton = false) {
    const main = document.getElementById('main-content');
    const parsed = parseRoute();
    ui.route = window.location.hash || '#/shops';

    const navKey = parsed.view === 'shop' ? 'shops' : parsed.view;
    updateActiveNav(navKey);
    updateHeaderBadges();

    if (renderTimer) {
      clearTimeout(renderTimer);
      renderTimer = null;
    }

    const doRender = () => {
      if (parsed.view === 'shops') {
        ui.screenLabel = 'Browse Nearby Shops';
        main.innerHTML = renderShopsView();
        bindShopsViewEvents();
      } else if (parsed.view === 'shop') {
        const shop = getShopById(parsed.shopId);
        if (!shop) {
          ui.screenLabel = 'Shop Not Found';
          main.innerHTML = renderErrorView(
            'Shop not found',
            `We couldn't find a Bakala matching "${parsed.shopId}". It may have been removed or the link is outdated.`
          );
        } else {
          ui.screenLabel = `Shop Catalog — ${shop.name}`;
          main.innerHTML = renderShopDetailView(shop);
          bindShopDetailEvents(shop);
        }
      } else if (parsed.view === 'cart') {
        ui.screenLabel = 'Cart & COD Checkout';
        main.innerHTML = renderCartView();
        bindCartViewEvents();
      } else if (parsed.view === 'orders') {
        ui.screenLabel = 'Order Tracking';
        main.innerHTML = renderOrdersView();
      } else {
        ui.screenLabel = 'Page Not Found';
        main.innerHTML = renderErrorView(
          'Screen not available in Pilot',
          `The route "${parsed.raw}" is not part of this lightweight pilot build.`
        );
      }
    };

    if (withBriefSkeleton) {
      main.innerHTML = `
        <div role="status" aria-live="polite" aria-label="Loading screen">
          <div class="skeleton-grid">
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
          </div>
        </div>
      `;
      renderTimer = setTimeout(doRender, 160);
    } else {
      doRender();
    }
  }

  /* ========================================================================
   * 5. VIEW RENDERERS
   * ======================================================================== */

  /** WORKFLOW 1A: Browse Nearby Bakalas (Fresh Karachi Grocery Template Layout) */
  function renderShopsView() {
    const categories = ['All', ...new Set(state.shops.map((s) => s.category))];
    const q = ui.searchQuery.trim().toLowerCase();

    const filteredShops = state.shops.filter((shop) => {
      if (ui.selectedCategory !== 'All' && shop.category !== ui.selectedCategory) return false;
      if (ui.openOnly && !shop.isOpen) return false;
      if (!q) return true;
      const inShop =
        shop.name.toLowerCase().includes(q) ||
        shop.category.toLowerCase().includes(q) ||
        shop.description.toLowerCase().includes(q);
      const inProducts = shop.products.some((p) => p.name.toLowerCase().includes(q));
      return inShop || inProducts;
    });

    // Top 6 featured category tiles (matching template's white top icon strip)
    const featuredTileCats = [
      'Grocery & General',
      'Prepared Foods',
      'Dairy & Bakery',
      'Fresh Produce',
      'Daily Essentials',
      'Health & Pharmacy'
    ];

    const categoryTilesHtml = featuredTileCats
      .map((cat) => {
        const photoUrl = CATEGORY_PHOTOS[cat] || '';
        const count = state.shops.filter((s) => s.category === cat).length;
        const isActive = ui.selectedCategory === cat;
        return `
          <button
            type="button"
            class="cat-tile ${isActive ? 'is-active' : ''}"
            data-action="select-and-scroll-category"
            data-category="${escapeHtml(cat)}"
          >
            <div>
              <div class="cat-tile__label">${escapeHtml(cat)}</div>
              <div class="cat-tile__count">${count} shop${count === 1 ? '' : 's'}</div>
            </div>
            <img
              class="cat-tile__img"
              src="${escapeHtml(photoUrl)}"
              alt="${escapeHtml(cat)}"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
          </button>
        `;
      })
      .join('');

    // Weekly Bestsellers shelf (interactive template product cards across categories)
    const bestsellerTabs = [
      'All',
      'Grocery & General',
      'Prepared Foods',
      'Dairy & Bakery',
      'Fresh Produce',
      'Daily Essentials',
      'Fresh Meat',
      'Health & Pharmacy'
    ];

    const bestsellerTabsHtml = bestsellerTabs
      .map(
        (cat) => `
          <button
            type="button"
            class="filter-chip ${ui.bestsellerCategory === cat ? 'is-active' : ''}"
            data-action="select-bestseller-cat"
            data-category="${escapeHtml(cat)}"
          >
            ${escapeHtml(cat === 'All' ? 'All Items' : cat)}
          </button>
        `
      )
      .join('');

    const bestsellerEntries = [];
    const sourceShops =
      ui.bestsellerCategory === 'All'
        ? state.shops
        : state.shops.filter((s) => s.category === ui.bestsellerCategory);

    // Pick 1 flagship item per shop first for variety (up to 8 cards), then fill if fewer than 8
    for (const shop of sourceShops) {
      if (shop.products.length > 0 && bestsellerEntries.length < 8) {
        bestsellerEntries.push({ shop, product: shop.products[0] });
      }
    }
    if (bestsellerEntries.length < 8) {
      for (const shop of sourceShops) {
        for (let idx = 1; idx < shop.products.length && bestsellerEntries.length < 8; idx++) {
          bestsellerEntries.push({ shop, product: shop.products[idx] });
        }
      }
    }

    const bestsellersGridHtml = bestsellerEntries
      .map(({ shop, product }) => {
        const theme = CATEGORY_THEMES[shop.category] || { bg: '#eef6f0', fg: '#1aa34a', glyph: '🏪' };
        return renderProductCard(shop, product, theme, true);
      })
      .join('');

    // 5-card colorful spotlight strip (matching template's mid-page category banner)
    const spotlightItems = [
      { cat: 'Grocery & General', title: 'Pantry & Spices', sub: 'Oil, Atta, Tea & Masala', cls: 'spotlight-card--yellow', glyph: '🛒' },
      { cat: 'Fresh Meat', title: 'Fresh Halal Meat', sub: 'Official Karachi Rates', cls: 'spotlight-card--coral', glyph: '🍗' },
      { cat: 'Prepared Foods', title: 'Karachi Street Food', sub: 'Rolls, Broast & Samosas', cls: 'spotlight-card--amber', glyph: '🌯' },
      { cat: 'Refreshments', title: 'Paan & Gola Ganda', sub: 'Chilled Treats & Drinks', cls: 'spotlight-card--mint', glyph: '🍧' },
      { cat: 'Fresh Produce', title: 'Sabzi Mandi Fresh', sub: 'Daily Fruits & Veggies', cls: 'spotlight-card--lime', glyph: '🥬' }
    ];

    const spotlightHtml = spotlightItems
      .map((item) => {
        const photoUrl = CATEGORY_PHOTOS[item.cat] || '';
        return `
          <button
            type="button"
            class="spotlight-card ${item.cls}"
            data-action="select-and-scroll-category"
            data-category="${escapeHtml(item.cat)}"
          >
            <div>
              <div class="spotlight-card__title">${escapeHtml(item.title)}</div>
              <div class="spotlight-card__sub">${escapeHtml(item.sub)}</div>
            </div>
            <div class="spotlight-card__icon">
              <img
                class="spotlight-card__img"
                src="${escapeHtml(photoUrl)}"
                alt="${escapeHtml(item.title)}"
                loading="lazy"
                referrerpolicy="no-referrer"
              />
            </div>
          </button>
        `;
      })
      .join('');

    const chipsHtml = categories
      .map(
        (cat) => `
          <button
            type="button"
            class="filter-chip ${ui.selectedCategory === cat ? 'is-active' : ''}"
            data-action="select-category"
            data-category="${escapeHtml(cat)}"
          >
            ${escapeHtml(cat)}
          </button>
        `
      )
      .join('');

    const cardsHtml =
      filteredShops.length === 0
        ? `
          <div class="empty-state">
            <div class="empty-state__icon" aria-hidden="true">🔍</div>
            <h2>No matching Bakalas found</h2>
            <p>Try clearing your search or turning off the "Open now only" filter to see all 41 Sector 4B shops.</p>
            <button type="button" class="btn btn--primary" data-action="clear-shop-filters">Clear Filters</button>
          </div>
        `
        : `<div class="grid-shops">${filteredShops.map((shop) => renderShopCard(shop, q)).join('')}</div>`;

    const savedLoc = state.customerProfile && state.customerProfile.location;
    const gpsStripHtml = savedLoc
      ? `
        <div class="gps-bar gps-bar--saved" role="region" aria-label="Saved current location">
          <div class="gps-bar__info">
            <span class="status-badge status-badge--open">📍 Live GPS Saved</span>
            <strong>${escapeHtml(savedLoc.label || 'Current Location')}</strong>
            <span class="gps-coords">${escapeHtml(formatCoords(savedLoc))}${savedLoc.accuracy ? ` (&plusmn;${savedLoc.accuracy}m)` : ''}</span>
          </div>
          <div class="gps-bar__actions">
            <a href="${escapeHtml(getMapsPinUrl(savedLoc))}" target="_blank" rel="noopener" class="btn btn--ghost btn--sm">View Map ↗</a>
            <button type="button" class="btn btn--secondary btn--sm" data-action="detect-location" ${ui.locating ? 'disabled' : ''}>
              ${ui.locating ? 'Updating GPS...' : '↻ Update Location'}
            </button>
          </div>
        </div>
      `
      : `
        <div class="gps-bar" role="region" aria-label="Detect current location">
          <div class="gps-bar__info">
            <span>📍 <strong>Share your current location</strong> so the Rider knows exactly where your order is coming from.</span>
            ${ui.locationError ? `<span class="field-error" style="margin:0;">${escapeHtml(ui.locationError)}</span>` : ''}
          </div>
          <div class="gps-bar__actions">
            <button type="button" class="btn btn--primary btn--sm" data-action="detect-location" ${ui.locating ? 'disabled' : ''}>
              ${ui.locating ? 'Detecting GPS...' : '📍 Detect Current Location'}
            </button>
          </div>
        </div>
      `;

    return `
      <!-- Centered Storefront Heading (Template Hero) -->
      <section class="store-hero" aria-label="Sector 4B storefront overview">
        <div class="store-hero__bar" aria-hidden="true"></div>
        <h1>Fresh Groceries, Foods &amp; Essentials Online in Sector 4B, Karachi</h1>
        <p class="store-hero__sub">
          ${escapeHtml(CONFIG.sectorLabel)} &middot; ${state.shops.length} Local Bakalas &middot; Flat ${formatMoney(CONFIG.deliveryFee)} Delivery &middot; Cash on Delivery
        </p>
      </section>

      <!-- Live Current Location Bar -->
      ${gpsStripHtml}

      <!-- Top White Category Icon Tiles -->
      <div class="cat-tile-strip" role="group" aria-label="Featured shop categories">
        ${categoryTilesHtml}
      </div>

      <!-- Slim Promotional Banner Strip -->
      <div class="promo-strip" role="region" aria-label="Pilot launch promo">
        <div class="promo-strip__copy">
          <strong>Sector 4B Pilot Launch Offer:</strong>
          <span>Get Rs. 50 OFF (Free Delivery) on orders Rs. 250+ with code</span>
          <span class="promo-strip__code">BAKALA50</span>
        </div>
        <button type="button" class="promo-strip__cta" data-action="scroll-to-shops">
          Explore ${state.shops.length} Shops &rarr;
        </button>
      </div>

      <!-- Weekly Bestsellers Product Shelf (Template 4-Col Centered Cards) -->
      <section class="store-section" aria-labelledby="bestsellers-heading">
        <div class="section-head">
          <h2 id="bestsellers-heading">Weekly Bestsellers</h2>
          <button type="button" class="see-more-link" data-action="scroll-to-shops">See More &rarr;</button>
        </div>
        <div class="chip-row" role="group" aria-label="Filter bestsellers by category">
          ${bestsellerTabsHtml}
        </div>
        <div class="grid-products">
          ${bestsellersGridHtml}
        </div>
      </section>

      <!-- Mid-Page Colorful 5-Card Category Spotlight Banner -->
      <section class="spotlight-strip" aria-label="Featured collections">
        ${spotlightHtml}
      </section>

      <!-- Full Sector 4B Bakalas Directory -->
      <section class="store-section" id="sector-shops-directory" aria-labelledby="all-shops-heading">
        <div class="section-head">
          <h2 id="all-shops-heading">All Sector 4B Bakalas (${filteredShops.length})</h2>
          ${
            ui.selectedCategory !== 'All' || ui.searchQuery
              ? `<button type="button" class="see-more-link" data-action="clear-shop-filters">Show All ${state.shops.length} Shops &rarr;</button>`
              : `<span class="muted" style="font-size:12.5px;">Try promo <code>BAKALA50</code> or <code>PILOT10</code> at checkout</span>`
          }
        </div>

        <div class="toolbar">
          <div class="search-box">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <label class="sr-only" for="shop-search-input">Search shops or items</label>
            <input
              type="text"
              id="shop-search-input"
              value="${escapeHtml(ui.searchQuery)}"
              placeholder="Search 41 shops or items (e.g. Dalda, Milk, Roti, Zinger, Panadol)..."
              autocomplete="off"
            />
            ${ui.searchQuery ? `<button type="button" class="search-clear" data-action="clear-search" aria-label="Clear search">&times;</button>` : ''}
          </div>
          <div class="toolbar-controls">
            <label class="toggle-label">
              <input type="checkbox" id="toggle-open-only" ${ui.openOnly ? 'checked' : ''} />
              <span>Open now only</span>
            </label>
          </div>
        </div>

        <div class="chip-row" role="group" aria-label="Filter shops by category">
          ${chipsHtml}
        </div>

        ${cardsHtml}
      </section>
    `;
  }

  function renderShopCard(shop, searchTerm) {
    const theme = CATEGORY_THEMES[shop.category] || { bg: '#eef6f0', fg: '#1aa34a', glyph: '🏪' };
    const inStockCount = shop.products.filter((p) => p.stock > 0).length;
    const matchingItems = searchTerm
      ? shop.products.filter((p) => p.name.toLowerCase().includes(searchTerm))
      : [];

    const matchBanner =
      matchingItems.length > 0
        ? `<div class="inline-alert inline-alert--info" style="margin-top:0;padding:6px 10px;font-size:11.5px;">
             <span>Matches: <strong>${escapeHtml(matchingItems.map((m) => m.name).slice(0, 2).join(', '))}</strong>${matchingItems.length > 2 ? ` +${matchingItems.length - 2} more` : ''}</span>
           </div>`
        : '';

    const previewPills = shop.products
      .slice(0, 2)
      .map((p) => `<span class="preview-pill">${escapeHtml(p.name.split('(')[0].trim())} &middot; ${formatMoney(p.price)}</span>`)
      .join('');

    const shopThumb = (shop.products[0] && shop.products[0].imageUrl) || CATEGORY_PHOTOS[shop.category] || '';
    const shopInitials = shop.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();

    return `
      <article class="shop-card ${shop.isOpen ? '' : 'shop-card--closed'}">
        <div class="shop-card__top">
          <div class="shop-avatar" style="background:${theme.bg};color:${theme.fg}">
            ${
              shopThumb && shopThumb !== 'UNVERIFIED_PLACEHOLDER'
                ? `<img class="shop-avatar__img" src="${escapeHtml(shopThumb)}" alt="${escapeHtml(shop.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span>${escapeHtml(shopInitials)}</span>'" />`
                : `<span>${escapeHtml(shopInitials)}</span>`
            }
          </div>
          <div class="shop-card__title-group">
            <h3 class="shop-card__name">${escapeHtml(shop.name)}</h3>
            <span class="shop-card__category">${escapeHtml(shop.category)} &middot; ${escapeHtml(shop.id)}</span>
          </div>
          <span class="status-badge ${shop.isOpen ? 'status-badge--open' : 'status-badge--closed'}">
            ${shop.isOpen ? 'Open' : 'Closed'}
          </span>
        </div>

        <p class="shop-card__desc">${escapeHtml(shop.description)}</p>
        ${matchBanner}
        <div class="shop-card__preview">${previewPills}</div>

        <div class="shop-meta">
          <span>⏱ ${escapeHtml(shop.eta)}</span>
          <span>📦 ${inStockCount} items</span>
          <span>🕒 ${escapeHtml(shop.hours)}</span>
        </div>

        <div class="shop-card__footer">
          <button type="button" class="chip-disabled" disabled title="Saved Favorites arrive in v1">
            ♡ Save <span class="v1-tag">v1</span>
          </button>
          <a href="#/shop/${encodeURIComponent(shop.id)}" class="see-more-link">
            ${shop.isOpen ? 'Visit Shop →' : 'View Catalog →'}
          </a>
        </div>
      </article>
    `;
  }

  /** WORKFLOW 1B: Shop Catalog View */
  function renderShopDetailView(shop) {
    const theme = CATEGORY_THEMES[shop.category] || { bg: '#e6f6ed', fg: '#008f45', glyph: '🏪' };
    const subCategories = ['All', ...new Set(shop.products.map((p) => p.subCategory || 'Shop Specials'))];
    if (!subCategories.includes(ui.shopSubCategory)) {
      ui.shopSubCategory = 'All';
    }

    const q = ui.shopProductSearch.trim().toLowerCase();
    const products = shop.products.filter((p) => {
      const catMatch = ui.shopSubCategory === 'All' || (p.subCategory || 'Shop Specials') === ui.shopSubCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.desc || '').toLowerCase().includes(q) ||
        (p.subCategory || '').toLowerCase().includes(q)
      );
    });

    const subCatChipsHtml =
      subCategories.length > 2
        ? `
          <div class="chip-row" role="group" aria-label="Filter items by subcategory" style="margin-bottom:14px;">
            ${subCategories
              .map((sc) => {
                const cnt =
                  sc === 'All'
                    ? shop.products.length
                    : shop.products.filter((p) => (p.subCategory || 'Shop Specials') === sc).length;
                return `
                  <button
                    type="button"
                    class="filter-chip ${ui.shopSubCategory === sc ? 'is-active' : ''}"
                    data-action="select-shop-subcat"
                    data-subcat="${escapeHtml(sc)}"
                  >
                    ${escapeHtml(sc)} (${cnt})
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : '';

    const cartCount = getCartCount();
    const cartTotals = computeCartTotals();
    const hasCartFromThisShop = state.cart.shopId === shop.id && cartCount > 0;

    const closedWarning = !shop.isOpen
      ? `
        <div class="inline-alert inline-alert--warn" role="status">
          <span><strong>This Bakala is currently closed.</strong> You can browse items, but ordering is disabled until opening hours (${escapeHtml(shop.hours)}).</span>
        </div>
      `
      : '';

    const productsHtml =
      products.length === 0
        ? `
          <div class="empty-state">
            <div class="empty-state__icon" aria-hidden="true">🧺</div>
            <h2>No items match "${escapeHtml(ui.shopProductSearch)}"</h2>
            <p>Try searching a different item name inside ${escapeHtml(shop.name)}.</p>
            <button type="button" class="btn btn--secondary" data-action="clear-product-search">Show All Items</button>
          </div>
        `
        : `
          <div class="grid-products">
            ${products.map((product) => renderProductCard(shop, product, theme)).join('')}
          </div>
        `;

    const shopBannerThumb = (shop.products[0] && shop.products[0].imageUrl) || CATEGORY_PHOTOS[shop.category] || '';
    const shopBannerInitials = shop.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();

    return `
      <a href="#/shops" class="breadcrumb">← Back to all Sector 4B Bakalas</a>

      <section class="shop-banner">
        <div class="shop-banner__left">
          <div class="shop-avatar" style="background:${theme.bg};color:${theme.fg}">
            ${
              shopBannerThumb && shopBannerThumb !== 'UNVERIFIED_PLACEHOLDER'
                ? `<img class="shop-avatar__img" src="${escapeHtml(shopBannerThumb)}" alt="${escapeHtml(shop.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span>${escapeHtml(shopBannerInitials)}</span>'" />`
                : `<span>${escapeHtml(shopBannerInitials)}</span>`
            }
          </div>
          <div>
            <h1>${escapeHtml(shop.name)}</h1>
            <p class="muted" style="margin:0 0 8px;">${escapeHtml(shop.address)} &middot; ${escapeHtml(shop.category)}</p>
            <div class="shop-meta">
              <span>⏱ ${escapeHtml(shop.eta)}</span>
              <span>🕒 ${escapeHtml(shop.hours)}</span>
              <span>🛵 Delivery ${formatMoney(CONFIG.deliveryFee)}</span>
            </div>
          </div>
        </div>
        <div class="shop-banner__right">
          <span class="status-badge ${shop.isOpen ? 'status-badge--open' : 'status-badge--closed'}">
            ${shop.isOpen ? 'Open for Orders' : 'Currently Closed'}
          </span>
          <button type="button" class="chip-disabled" disabled>
            Shop Reviews &amp; Ratings <span class="v1-tag">Coming in v1</span>
          </button>
        </div>
      </section>

      ${closedWarning}

      <div class="toolbar" style="margin-top:16px;">
        <div class="search-box">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <label class="sr-only" for="product-search-input">Search in this shop</label>
          <input
            type="text"
            id="product-search-input"
            value="${escapeHtml(ui.shopProductSearch)}"
            placeholder="Filter items in ${escapeHtml(shop.name)}..."
            autocomplete="off"
          />
        </div>
        <span class="muted">Showing ${products.length} of ${shop.products.length} items</span>
      </div>

      ${subCatChipsHtml}
      ${productsHtml}

      ${
        hasCartFromThisShop
          ? `
            <div class="floating-cart-bar" role="region" aria-label="Cart summary">
              <div>
                <strong>${cartCount} item${cartCount > 1 ? 's' : ''} in cart</strong>
                <div style="font-size:13px;color:#d1d5db;">Subtotal ${formatMoney(cartTotals.subtotal)} (+ ${formatMoney(CONFIG.deliveryFee)} delivery)</div>
              </div>
              <a href="#/cart" class="btn btn--primary">Proceed to Checkout →</a>
            </div>
          `
          : ''
      }
    `;
  }

  function renderProductCard(shop, product, theme, showShopLink = false) {
    const qty = getCartQtyForProduct(shop.id, product.id);
    const outOfStock = product.stock <= 0;
    const stockClass = outOfStock ? 'stock-note--out' : product.stock <= 4 ? 'stock-note--low' : '';
    const stockLabel = outOfStock
      ? 'Out of stock'
      : product.stock <= 4
      ? `Only ${product.stock} left`
      : `${product.stock} in stock`;

    let controlHtml = '';
    if (!shop.isOpen || outOfStock) {
      controlHtml = `<button type="button" class="btn-card-add" disabled>${outOfStock ? 'Sold Out' : 'Closed'}</button>`;
    } else if (qty === 0) {
      controlHtml = `
        <button
          type="button"
          class="btn-card-add"
          aria-label="Add ${escapeHtml(product.name)} to cart"
          data-action="add-to-cart"
          data-shop-id="${escapeHtml(shop.id)}"
          data-product-id="${escapeHtml(product.id)}"
        >
          +
        </button>
      `;
    } else {
      controlHtml = `
        <div class="qty-stepper qty-stepper--full" aria-label="Quantity for ${escapeHtml(product.name)}">
          <button
            type="button"
            aria-label="Decrease quantity"
            data-action="dec-cart"
            data-shop-id="${escapeHtml(shop.id)}"
            data-product-id="${escapeHtml(product.id)}"
          >&minus;</button>
          <span>${qty}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            data-action="add-to-cart"
            data-shop-id="${escapeHtml(shop.id)}"
            data-product-id="${escapeHtml(product.id)}"
            ${qty >= product.stock ? 'disabled' : ''}
          >+</button>
        </div>
      `;
    }

    const photoUrl = product.imageUrl && product.imageUrl !== 'UNVERIFIED_PLACEHOLDER' ? product.imageUrl : '';
    const visualHtml = photoUrl
      ? `<img
           class="product-card__img"
           src="${escapeHtml(photoUrl)}"
           alt="${escapeHtml(product.name)}"
           loading="lazy"
           referrerpolicy="no-referrer"
           onerror="this.outerHTML='<div class=&quot;product-card__fallback&quot;>${escapeHtml(product.unit)}</div>'"
         />`
      : `<div class="product-card__fallback">${escapeHtml(product.unit)}</div>`;

    return `
      <article class="product-card">
        <div class="product-card__visual">
          ${visualHtml}
        </div>
        <h3 class="product-card__name">${escapeHtml(product.name)}</h3>
        <span class="product-card__unit-pill">${escapeHtml(product.unit)}</span>
        <div class="product-card__stars" aria-label="Neighborhood bestseller">&#9733;&#9733;&#9733;&#9733;&#9733;</div>
        ${
          showShopLink
            ? `<a href="#/shop/${encodeURIComponent(shop.id)}" class="product-card__shop-link">${escapeHtml(shop.name)}</a>`
            : `<p class="product-card__desc">${escapeHtml(product.desc)}</p>`
        }
        <div class="product-card__bottom">
          <div class="price-block">
            <span class="price-value">${formatMoney(product.price)}</span>
            <span class="stock-note ${stockClass}">${stockLabel}</span>
          </div>
          ${controlHtml}
        </div>
      </article>
    `;
  }

  /** WORKFLOW 2: Cart & Cash-on-Delivery Checkout */
  function renderCartView() {
    if (state.cart.items.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state__icon" aria-hidden="true">🛒</div>
          <h2>Your Bakala cart is empty</h2>
          <p>Pick a neighborhood store in Sector 4B and add daily essentials to test the Cash-on-Delivery checkout flow.</p>
          <a href="#/shops" class="btn btn--primary">Browse Nearby Shops</a>
        </div>
      `;
    }

    const shop = getShopById(state.cart.shopId);
    const totals = computeCartTotals();
    const appliedPromo = state.cart.promoCode ? CONFIG.promoCodes[state.cart.promoCode] : null;

    const itemsHtml = state.cart.items
      .map((item) => {
        const product = getProductInShop(shop, item.productId);
        const maxStock = product ? product.stock : item.qty;
        return `
          <div class="cart-item">
            <div class="cart-item__info">
              <div class="cart-item__name">${escapeHtml(item.name)}</div>
              <div class="cart-item__sub">${formatMoney(item.price)} / ${escapeHtml(item.unit)}</div>
            </div>
            <div class="cart-item__controls">
              <div class="qty-stepper" aria-label="Quantity for ${escapeHtml(item.name)}">
                <button type="button" aria-label="Decrease quantity" data-action="dec-cart" data-shop-id="${escapeHtml(state.cart.shopId)}" data-product-id="${escapeHtml(item.productId)}">&minus;</button>
                <span>${item.qty}</span>
                <button type="button" aria-label="Increase quantity" data-action="add-to-cart" data-shop-id="${escapeHtml(state.cart.shopId)}" data-product-id="${escapeHtml(item.productId)}" ${item.qty >= maxStock ? 'disabled' : ''}>+</button>
              </div>
              <div class="cart-item__line-total">${formatMoney(item.price * item.qty)}</div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="section-head">
        <div>
          <span class="muted" style="font-size:13px;">Step 2 of 3 &middot; Review &amp; Confirm</span>
          <h1 style="margin:2px 0 0;font-size:24px;">Cart &amp; Checkout</h1>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" data-action="clear-cart">Clear Cart</button>
      </div>

      <div class="checkout-grid">
        <!-- Left: Items & Promo Summary -->
        <section class="panel" aria-labelledby="cart-items-heading">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px;">
            <h2 id="cart-items-heading" style="margin:0;">Order from ${escapeHtml(shop ? shop.name : 'Bakala')}</h2>
            ${shop ? `<a href="#/shop/${encodeURIComponent(shop.id)}" class="btn btn--ghost btn--sm">+ Add more</a>` : ''}
          </div>

          <div class="cart-list">${itemsHtml}</div>

          <div class="promo-box">
            <label for="promo-input" style="font-size:13px;font-weight:600;">Promo Code <span class="muted">(Try <code>BAKALA50</code> or <code>PILOT10</code>)</span></label>
            ${
              appliedPromo
                ? `
                  <div class="inline-alert inline-alert--info" style="margin-top:8px;">
                    <span><strong>${escapeHtml(state.cart.promoCode)}</strong> applied &mdash; ${escapeHtml(appliedPromo.label)}</span>
                    <button type="button" class="btn btn--ghost btn--sm" data-action="remove-promo">Remove</button>
                  </div>
                `
                : `
                  <div class="promo-row">
                    <input type="text" id="promo-input" placeholder="Enter code..." maxlength="20" />
                    <button type="button" class="btn btn--secondary" id="btn-apply-promo">Apply</button>
                  </div>
                  <span class="field-error" id="promo-error" role="alert">${escapeHtml(ui.promoError)}</span>
                `
            }
          </div>

          <div class="summary-rows">
            <div class="summary-row"><span>Items Subtotal</span><span>${formatMoney(totals.subtotal)}</span></div>
            <div class="summary-row"><span>Delivery Fee (Sector 4B)</span><span>${formatMoney(totals.deliveryFee)}</span></div>
            ${
              totals.discount > 0
                ? `<div class="summary-row summary-row--discount"><span>Promo Discount</span><span>&minus; ${formatMoney(totals.discount)}</span></div>`
                : ''
            }
            <div class="summary-row summary-row--total"><span>Total Payable</span><span>${formatMoney(totals.total)}</span></div>
          </div>
        </section>

        <!-- Right: Delivery Form -->
        <section class="panel" aria-labelledby="checkout-form-heading">
          <h2 id="checkout-form-heading">Delivery Details</h2>
          <form id="checkout-form" novalidate>
            <div class="form-group">
              <label for="co-name">Full Name <span class="req">*</span></label>
              <input type="text" id="co-name" name="name" value="${escapeHtml(state.customerProfile.name)}" required minlength="2" maxlength="60" placeholder="e.g. Bilal Ahmed" />
              <span class="field-error" id="err-co-name" role="alert"></span>
            </div>

            <div class="form-group">
              <label for="co-phone">Mobile Number (Pakistan) <span class="req">*</span></label>
              <input type="tel" id="co-phone" name="phone" value="${escapeHtml(state.customerProfile.phone)}" required placeholder="0300-1234567" />
              <span class="field-error" id="err-co-phone" role="alert"></span>
            </div>

            ${(() => {
              const loc = state.customerProfile && state.customerProfile.location;
              if (loc) {
                return `
                  <div class="gps-checkout-box">
                    <div class="gps-checkout-box__top">
                      <span class="status-badge status-badge--open">📍 Current GPS Location Attached</span>
                      <a href="${escapeHtml(getMapsPinUrl(loc))}" target="_blank" rel="noopener" class="see-more-link">Open Pin ↗</a>
                    </div>
                    <div style="font-weight:600;margin-bottom:4px;">${escapeHtml(loc.label || 'Pinned GPS Coordinates')}</div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                      <span class="gps-coords">${escapeHtml(formatCoords(loc))}${loc.accuracy ? ` (&plusmn;${loc.accuracy}m)` : ''}</span>
                      <span class="muted" style="font-size:11.5px;">Shared with Rider on order placement</span>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="btn btn--secondary btn--sm" data-action="detect-location-checkout" ${ui.locating ? 'disabled' : ''}>
                        ${ui.locating ? 'Updating GPS...' : '↻ Refresh GPS & Fill Address'}
                      </button>
                    </div>
                  </div>
                `;
              }
              return `
                <div class="gps-checkout-box gps-checkout-box--empty">
                  <div class="gps-checkout-box__top">
                    <strong>📍 Current GPS Location (Recommended)</strong>
                  </div>
                  <p class="muted" style="margin:0 0 8px;font-size:12.5px;">Capture your current GPS location so the Rider gets an exact Google Maps pin for delivery.</p>
                  ${ui.locationError ? `<span class="field-error" style="margin-bottom:6px;">${escapeHtml(ui.locationError)}</span>` : ''}
                  <button type="button" class="btn btn--primary btn--sm" data-action="detect-location-checkout" ${ui.locating ? 'disabled' : ''}>
                    ${ui.locating ? 'Detecting GPS...' : '📍 Use My Current Location'}
                  </button>
                </div>
              `;
            })()}

            <div class="form-group">
              <label for="co-address">Delivery Address (Sector 4B) <span class="req">*</span></label>
              <textarea id="co-address" name="address" rows="3" required minlength="8" maxlength="200" placeholder="House #, Street #, nearest landmark...">${escapeHtml(state.customerProfile.address)}</textarea>
              <span class="field-error" id="err-co-address" role="alert"></span>
            </div>

            <div class="form-group">
              <label for="co-note">Delivery Instructions <span class="muted">(optional)</span></label>
              <input type="text" id="co-note" name="note" maxlength="120" placeholder="e.g. Call at gate, don't ring bell" />
            </div>

            <div class="form-group">
              <label>Payment Method</label>
              <div class="payment-options">
                <label class="payment-option payment-option--selected">
                  <span class="payment-option__left">
                    <input type="radio" name="payment" value="cod" checked />
                    <span>Cash on Delivery (COD)</span>
                  </span>
                  <span class="status-badge status-badge--open">Active</span>
                </label>
                <div class="payment-option payment-option--disabled" aria-disabled="true">
                  <span class="payment-option__left">
                    <input type="radio" name="payment" value="online" disabled />
                    <span>JazzCash / EasyPaisa / Card</span>
                  </span>
                  <span class="v1-tag">Coming in v1</span>
                </div>
              </div>
            </div>

            <button type="submit" class="btn btn--primary btn--full">
              Place Order &middot; ${formatMoney(totals.total)}
            </button>
          </form>
        </section>
      </div>
    `;
  }

  /** WORKFLOW 3: Live Order Tracking & Fulfillment Simulator */
  function renderOrdersView() {
    const activeOrders = state.orders.filter((o) => !['delivered', 'cancelled'].includes(o.status));
    const historyOrders = state.orders.filter((o) => ['delivered', 'cancelled'].includes(o.status));

    const visibleOrders =
      ui.orderTab === 'active'
        ? activeOrders
        : ui.orderTab === 'history'
        ? historyOrders
        : state.orders;

    const listHtml =
      visibleOrders.length === 0
        ? `
          <div class="empty-state">
            <div class="empty-state__icon" aria-hidden="true">📦</div>
            <h2>No ${ui.orderTab === 'active' ? 'active' : ui.orderTab === 'history' ? 'past' : ''} orders yet</h2>
            <p>${
              ui.orderTab === 'active'
                ? 'Place a quick Cash-on-Delivery order from any Sector 4B shop to test live order tracking.'
                : 'Completed and cancelled orders will appear here.'
            }</p>
            <a href="#/shops" class="btn btn--primary">Browse Shops</a>
          </div>
        `
        : `<div class="order-stack">${visibleOrders.map(renderOrderCard).join('')}</div>`;

    return `
      <div class="section-head">
        <div>
          <span class="muted" style="font-size:13px;">Step 3 of 3 &middot; Live Customer Order Tracking</span>
          <h1 style="margin:2px 0 0;font-size:24px;">Your Orders</h1>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <a href="seller.html" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">Seller Panel ↗</a>
          <a href="rider.html" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">Rider App ↗</a>
          <a href="#/shops" class="btn btn--primary btn--sm">+ New Order</a>
        </div>
      </div>

      <div class="inline-alert inline-alert--info" style="margin-top:0;margin-bottom:16px;" role="status">
        <span><strong>Real-time pilot sync:</strong> The Rider manages all order status updates in the <a href="rider.html" target="_blank" rel="noopener"><strong>Rider App</strong></a>, and changes reflect automatically here and on the read-only <a href="seller.html" target="_blank" rel="noopener"><strong>Seller Monitor</strong></a>.</span>
      </div>

      <div class="tabs-bar" role="tablist" aria-label="Filter orders">
        <button type="button" role="tab" aria-selected="${ui.orderTab === 'active'}" class="filter-chip ${ui.orderTab === 'active' ? 'is-active' : ''}" data-action="order-tab" data-tab="active">
          Active (${activeOrders.length})
        </button>
        <button type="button" role="tab" aria-selected="${ui.orderTab === 'history'}" class="filter-chip ${ui.orderTab === 'history' ? 'is-active' : ''}" data-action="order-tab" data-tab="history">
          History (${historyOrders.length})
        </button>
        <button type="button" role="tab" aria-selected="${ui.orderTab === 'all'}" class="filter-chip ${ui.orderTab === 'all' ? 'is-active' : ''}" data-action="order-tab" data-tab="all">
          All (${state.orders.length})
        </button>
      </div>

      ${listHtml}
    `;
  }

  function renderOrderCard(order) {
    const statusInfo = getStatusMeta(order.status);
    const stepIndex = ORDER_STEPS.findIndex((s) => s.key === order.status);
    const isActive = !['delivered', 'cancelled'].includes(order.status);
    const canCancel = ['pending', 'confirmed_by_seller'].includes(order.status);
    const currentStep = stepIndex >= 0 ? ORDER_STEPS[stepIndex] : null;
    const isHighlighted = ui.highlightedOrderId === order.id;

    const trackerHtml =
      order.status === 'cancelled'
        ? `<div class="inline-alert inline-alert--error"><span>This order was cancelled. Reserved shop inventory has been restored.</span></div>`
        : `
          <div class="tracker" role="list" aria-label="Order progress">
            ${ORDER_STEPS.map((step, idx) => {
              const cls = idx < stepIndex ? 'is-done' : idx === stepIndex ? 'is-current' : '';
              return `
                <div class="tracker__step ${cls}" role="listitem">
                  <div class="tracker__dot" aria-hidden="true">${idx < stepIndex ? '✓' : idx + 1}</div>
                  <span>${escapeHtml(step.label)}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;

    const itemsListHtml = order.items
      .map(
        (i) =>
          `<li>${i.qty} &times; <strong>${escapeHtml(i.name)}</strong> (${escapeHtml(i.unit)}) &mdash; ${formatMoney(i.price * i.qty)}</li>`
      )
      .join('');

    const ratingHtml =
      order.status === 'delivered'
        ? `
          <div class="rating-box">
            <div>
              <strong>${order.rating ? `You rated this delivery ${order.rating}/5 ★` : 'How was your delivery?'}</strong>
              <div class="muted" style="font-size:12.5px;">Tap a star to validate the post-delivery feedback prompt.</div>
            </div>
            <div class="star-row" role="group" aria-label="Rate order ${escapeHtml(order.id)}">
              ${[1, 2, 3, 4, 5]
                .map(
                  (star) => `
                    <button
                      type="button"
                      class="star-btn ${order.rating && star <= order.rating ? 'is-filled' : ''}"
                      data-action="rate-order"
                      data-order-id="${escapeHtml(order.id)}"
                      data-rating="${star}"
                      aria-label="Rate ${star} out of 5 stars"
                    >★</button>
                  `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    return `
      <article class="order-card ${isHighlighted ? 'order-card--highlight' : ''}">
        <div class="order-card__head">
          <div>
            <span class="order-id">${escapeHtml(order.id)} &middot; Placed ${escapeHtml(formatRelativeTime(order.createdAt))}</span>
            <h2 class="order-card__shop">${escapeHtml(order.shopName)}</h2>
          </div>
          <span class="status-badge ${statusInfo.badgeClass}">${escapeHtml(statusInfo.label)}</span>
        </div>

        ${trackerHtml}

        <div class="order-meta-grid">
          <div>
            <span>Delivery Address</span>
            ${escapeHtml(order.address)}
            ${
              order.customerLocation && typeof order.customerLocation.lat === 'number'
                ? `<div style="margin-top:4px;font-size:12px;">📍 <span class="gps-coords">${escapeHtml(formatCoords(order.customerLocation))}</span> <a href="${escapeHtml(getMapsPinUrl(order.customerLocation))}" target="_blank" rel="noopener">Map ↗</a></div>`
                : ''
            }
          </div>
          <div><span>Total (${escapeHtml(order.paymentMethod)})</span><strong>${formatMoney(order.total)}</strong>${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ''}</div>
          <div><span>Assigned Rider</span>${escapeHtml(order.riderName || 'Assigning soon')}</div>
        </div>

        <div class="order-items-mini">
          <ul>${itemsListHtml}</ul>
        </div>

        ${
          isActive
            ? `
              <div class="v1-placeholder-box">
                <span>🗺️ <strong>Live GPS Rider Map</strong> &mdash; Real-time courier tracking on Sector 4B streets</span>
                <span class="v1-tag">Coming in v1</span>
              </div>
            `
            : ''
        }

        ${ratingHtml}

        <div class="pilot-sim-bar">
          <div class="pilot-sim-bar__group">
            ${
              isActive
                ? `<span class="muted" style="font-size:12.5px;">Waiting for live update from <strong>Rider App</strong>&hellip;</span>`
                : ''
            }
            ${
              canCancel
                ? `
                  <button
                    type="button"
                    class="btn btn--danger-outline btn--sm"
                    data-action="cancel-order"
                    data-order-id="${escapeHtml(order.id)}"
                  >
                    Cancel Order
                  </button>
                `
                : ''
            }
            ${
              !isActive
                ? `
                  <button
                    type="button"
                    class="btn btn--secondary btn--sm"
                    data-action="reorder"
                    data-order-id="${escapeHtml(order.id)}"
                  >
                    Reorder Items
                  </button>
                `
                : ''
            }
          </div>

          <button type="button" class="chip-disabled" disabled title="In-order chat with shopkeeper & rider arrives in v1">
            💬 Chat with Shop <span class="v1-tag">Coming in v1</span>
          </button>
        </div>
      </article>
    `;
  }

  function renderErrorView(title, message) {
    return `
      <div class="error-state" role="alert">
        <div class="error-state__icon" aria-hidden="true">!</div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(message)}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <a href="#/shops" class="btn btn--primary">Back to Shops</a>
          <button type="button" class="btn btn--secondary" data-action="open-feedback">Report Broken Link</button>
        </div>
      </div>
    `;
  }

  /* ========================================================================
   * 6. BUSINESS ACTIONS (CART, CHECKOUT, ORDERS)
   * ======================================================================== */
  function addToCart(shopId, productId) {
    const shop = getShopById(shopId);
    const product = getProductInShop(shop, productId);
    if (!shop || !product) return;

    if (!shop.isOpen) {
      showToast(`${shop.name} is currently closed.`, 'warn');
      return;
    }
    if (product.stock <= 0) {
      showToast(`${product.name} is out of stock.`, 'error');
      return;
    }

    // Enforce Bakala Express single-seller cart rule with confirmation
    if (state.cart.shopId && state.cart.shopId !== shopId && state.cart.items.length > 0) {
      const currentShop = getShopById(state.cart.shopId);
      openConfirmModal({
        title: 'Start a new cart?',
        message: `Your cart currently has items from ${currentShop ? currentShop.name : 'another shop'}. Switching to ${shop.name} will replace your current cart.`,
        confirmText: 'Switch Shop & Add',
        onConfirm: () => {
          state.cart = { shopId, items: [], promoCode: null };
          ui.promoError = '';
          commitAddItem(shop, product);
        }
      });
      return;
    }

    commitAddItem(shop, product);
  }

  function commitAddItem(shop, product) {
    state.cart.shopId = shop.id;
    const existing = state.cart.items.find((i) => i.productId === product.id);
    if (existing) {
      if (existing.qty >= product.stock) {
        showToast(`Only ${product.stock} in stock for ${product.name}.`, 'warn');
        return;
      }
      existing.qty += 1;
    } else {
      state.cart.items.push({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        price: product.price,
        qty: 1
      });
      showToast(`Added ${product.name} to cart.`);
    }
    saveState();
    renderCurrentRoute(false);
  }

  function decrementCartItem(shopId, productId) {
    if (state.cart.shopId !== shopId) return;
    const idx = state.cart.items.findIndex((i) => i.productId === productId);
    if (idx === -1) return;

    if (state.cart.items[idx].qty > 1) {
      state.cart.items[idx].qty -= 1;
    } else {
      const removedName = state.cart.items[idx].name;
      state.cart.items.splice(idx, 1);
      showToast(`Removed ${removedName} from cart.`, 'info');
    }

    if (state.cart.items.length === 0) {
      state.cart.shopId = null;
      state.cart.promoCode = null;
      ui.promoError = '';
    }
    saveState();
    renderCurrentRoute(false);
  }

  function applyPromoCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      ui.promoError = 'Please enter a promo code (try BAKALA50 or PILOT10).';
      renderCurrentRoute(false);
      return;
    }
    const promo = CONFIG.promoCodes[code];
    if (!promo) {
      ui.promoError = `Promo code "${code}" is invalid or expired.`;
      renderCurrentRoute(false);
      return;
    }
    const { subtotal } = computeCartTotals();
    if (subtotal < promo.minSubtotal) {
      ui.promoError = `${code} requires a minimum subtotal of ${formatMoney(promo.minSubtotal)}.`;
      renderCurrentRoute(false);
      return;
    }
    state.cart.promoCode = code;
    ui.promoError = '';
    saveState();
    showToast(`Promo ${code} applied!`);
    renderCurrentRoute(false);
  }

  function submitCheckout(form) {
    const nameInput = form.querySelector('#co-name');
    const phoneInput = form.querySelector('#co-phone');
    const addressInput = form.querySelector('#co-address');
    const noteInput = form.querySelector('#co-note');

    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const address = addressInput.value.trim();
    const note = noteInput.value.trim();

    let isValid = true;
    const setErr = (input, errId, msg) => {
      const errEl = document.getElementById(errId);
      input.classList.toggle('is-invalid', Boolean(msg));
      if (errEl) errEl.textContent = msg || '';
      if (msg && isValid) {
        input.focus();
        isValid = false;
      }
    };

    setErr(nameInput, 'err-co-name', name.length < 2 ? 'Please enter your name (at least 2 characters).' : '');
    const normalizedPhone = phone.replace(/[\s-]/g, '');
    const validPkPhone = /^(03\d{9}|\+923\d{9})$/.test(normalizedPhone);
    setErr(phoneInput, 'err-co-phone', !validPkPhone ? 'Enter a valid Pakistani mobile number (e.g. 0300-1234567).' : '');
    setErr(addressInput, 'err-co-address', address.length < 8 ? 'Please enter your house/street address in Sector 4B.' : '');

    if (!isValid) return;

    const shop = getShopById(state.cart.shopId);
    if (!shop || !shop.isOpen) {
      showToast('This shop is no longer accepting orders.', 'error');
      return;
    }

    // Verify & deduct stock
    for (const item of state.cart.items) {
      const prod = getProductInShop(shop, item.productId);
      if (!prod || prod.stock < item.qty) {
        showToast(`Insufficient stock for ${item.name}. Please adjust quantity.`, 'error');
        return;
      }
    }
    for (const item of state.cart.items) {
      const prod = getProductInShop(shop, item.productId);
      prod.stock -= item.qty;
    }

    const totals = computeCartTotals();
    const newOrderId = `BX-${Math.floor(1050 + Math.random() * 8900)}`;
    const nowIso = new Date().toISOString();

    const newOrder = {
      id: newOrderId,
      shopId: shop.id,
      shopName: shop.name,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
      customerName: name,
      phone,
      address,
      customerLocation:
        state.customerProfile && state.customerProfile.location
          ? { ...state.customerProfile.location }
          : null,
      note,
      paymentMethod: 'Cash on Delivery',
      items: state.cart.items.map((i) => ({ ...i })),
      subtotal: totals.subtotal,
      deliveryFee: totals.deliveryFee,
      discount: totals.discount,
      total: totals.total,
      promoCode: state.cart.promoCode,
      riderName: 'Awaiting Rider',
      rating: null
    };

    state.customerProfile = {
      ...(state.customerProfile || {}),
      name,
      phone,
      address
    };
    state.orders.unshift(newOrder);
    state.cart = { shopId: null, items: [], promoCode: null };
    ui.promoError = '';
    ui.orderTab = 'active';
    ui.highlightedOrderId = newOrderId;

    saveState();
    showToast(`Order ${newOrderId} placed! Track it below.`);
    navigate('#/orders');
  }

  function advanceOrderStatus(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    const idx = ORDER_STEPS.findIndex((s) => s.key === order.status);
    if (idx === -1 || idx >= ORDER_STEPS.length - 1) return;

    const nextStep = ORDER_STEPS[idx + 1];
    order.status = nextStep.key;
    order.updatedAt = new Date().toISOString();

    if (nextStep.key === 'ready_for_pickup') {
      order.riderName = 'Tariq Rider (Assigned)';
    } else if (nextStep.key === 'picked_up') {
      order.riderName = 'Tariq Rider (En route • ~8 mins)';
    } else if (nextStep.key === 'delivered') {
      order.riderName = 'Tariq Rider (Delivered)';
    }

    ui.highlightedOrderId = order.id;
    saveState();
    showToast(`Order ${order.id} updated to: ${nextStep.label}.`);
    renderCurrentRoute(false);
  }

  function cancelOrder(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || !['pending', 'confirmed_by_seller'].includes(order.status)) {
      showToast('Orders can only be cancelled before preparation starts.', 'warn');
      return;
    }
    openConfirmModal({
      title: `Cancel Order ${order.id}?`,
      message: 'This will cancel your Cash-on-Delivery order and restore items back to the shop inventory.',
      confirmText: 'Yes, Cancel Order',
      danger: true,
      onConfirm: () => {
        order.status = 'cancelled';
        order.updatedAt = new Date().toISOString();
        // Restore reserved stock
        const shop = getShopById(order.shopId);
        if (shop) {
          order.items.forEach((item) => {
            const prod = getProductInShop(shop, item.productId);
            if (prod) prod.stock += item.qty;
          });
        }
        saveState();
        showToast(`Order ${order.id} cancelled.`, 'warn');
        renderCurrentRoute(false);
      }
    });
  }

  function reorderFromHistory(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    const shop = order ? getShopById(order.shopId) : null;
    if (!order || !shop || !shop.isOpen) {
      showToast('This shop is currently closed or unavailable for reorder.', 'warn');
      return;
    }

    const availableItems = [];
    order.items.forEach((item) => {
      const prod = getProductInShop(shop, item.productId);
      if (prod && prod.stock > 0) {
        availableItems.push({
          productId: prod.id,
          name: prod.name,
          unit: prod.unit,
          price: prod.price,
          qty: Math.min(item.qty, prod.stock)
        });
      }
    });

    if (availableItems.length === 0) {
      showToast('Items from that order are currently out of stock.', 'error');
      return;
    }

    state.cart = { shopId: shop.id, items: availableItems, promoCode: null };
    saveState();
    showToast(`Loaded ${availableItems.length} item(s) from ${shop.name} into cart.`);
    navigate('#/cart');
  }

  function rateOrder(orderId, rating) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    order.rating = Number(rating);
    saveState();
    showToast(`Thanks! Rated ${order.shopName} ${rating}/5 stars.`);
    renderCurrentRoute(false);
  }

  /* ========================================================================
   * 7. VIEW-SPECIFIC EVENT BINDING
   * ======================================================================== */
  function bindShopsViewEvents() {
    const searchInput = document.getElementById('shop-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        ui.searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        renderCurrentRoute(false);
        const refreshed = document.getElementById('shop-search-input');
        if (refreshed) {
          refreshed.focus();
          refreshed.setSelectionRange(pos, pos);
        }
      });
    }

    const openToggle = document.getElementById('toggle-open-only');
    if (openToggle) {
      openToggle.addEventListener('change', (e) => {
        ui.openOnly = e.target.checked;
        renderCurrentRoute(false);
      });
    }
  }

  function bindShopDetailEvents() {
    const prodSearch = document.getElementById('product-search-input');
    if (prodSearch) {
      prodSearch.addEventListener('input', (e) => {
        ui.shopProductSearch = e.target.value;
        const pos = e.target.selectionStart;
        renderCurrentRoute(false);
        const refreshed = document.getElementById('product-search-input');
        if (refreshed) {
          refreshed.focus();
          refreshed.setSelectionRange(pos, pos);
        }
      });
    }
  }

  function bindCartViewEvents() {
    const promoBtn = document.getElementById('btn-apply-promo');
    const promoInput = document.getElementById('promo-input');
    if (promoBtn && promoInput) {
      promoBtn.addEventListener('click', () => applyPromoCode(promoInput.value));
      promoInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyPromoCode(promoInput.value);
        }
      });
    }

    const checkoutForm = document.getElementById('checkout-form');
    if (checkoutForm) {
      checkoutForm.addEventListener('submit', (e) => {
        e.preventDefault();
        submitCheckout(checkoutForm);
      });
    }
  }

  /* ========================================================================
   * 8. FEEDBACK DRAWER & CONFIRMATION MODAL
   * ======================================================================== */
  const feedbackModal = document.getElementById('feedback-modal');
  const confirmModal = document.getElementById('confirm-modal');

  function openFeedbackDrawer(initialTab = 'new') {
    ui.lastFocusedElement = document.activeElement;
    populateFeedbackContext();
    switchFeedbackTab(initialTab);
    feedbackModal.hidden = false;
    document.body.style.overflow = 'hidden';
    const noteInput = document.getElementById('fb-note');
    if (initialTab === 'new' && noteInput) {
      noteInput.focus();
    }
  }

  function closeFeedbackDrawer() {
    feedbackModal.hidden = true;
    document.body.style.overflow = '';
    if (ui.lastFocusedElement && typeof ui.lastFocusedElement.focus === 'function') {
      ui.lastFocusedElement.focus();
    }
  }

  function populateFeedbackContext() {
    const diag = collectDiagnostics();
    const list = document.getElementById('fb-context-preview');
    if (!list) return;
    list.innerHTML = `
      <dt>Screen</dt><dd>${escapeHtml(diag.screen)} (${escapeHtml(diag.route)})</dd>
      <dt>Timestamp</dt><dd>${escapeHtml(diag.timestamp)}</dd>
      <dt>Viewport</dt><dd>${escapeHtml(diag.browser.viewport)} &middot; ${escapeHtml(diag.browser.language)}</dd>
      <dt>Browser</dt><dd>${escapeHtml(diag.browser.userAgent.slice(0, 90))}${diag.browser.userAgent.length > 90 ? '…' : ''}</dd>
    `;
  }

  function switchFeedbackTab(tabName) {
    const isNew = tabName === 'new';
    document.getElementById('tab-new-feedback').classList.toggle('is-active', isNew);
    document.getElementById('tab-new-feedback').setAttribute('aria-selected', String(isNew));
    document.getElementById('tab-saved-feedback').classList.toggle('is-active', !isNew);
    document.getElementById('tab-saved-feedback').setAttribute('aria-selected', String(!isNew));
    document.getElementById('feedback-panel-new').hidden = !isNew;
    document.getElementById('feedback-panel-log').hidden = isNew;
    if (!isNew) renderFeedbackLog();
  }

  function renderFeedbackLog() {
    const container = document.getElementById('feedback-log-list');
    if (!container) return;

    if (state.feedback.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding:28px 16px;">
          <div class="empty-state__icon" aria-hidden="true">📝</div>
          <h2>No feedback notes yet</h2>
          <p>Submit a note on the "Submit Note" tab. Every entry automatically records the current screen, timestamp, and browser info.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = state.feedback
      .map(
        (entry) => `
          <div class="feedback-entry">
            <div class="feedback-entry__top">
              <span class="status-badge status-badge--active">${escapeHtml(entry.category.toUpperCase())}</span>
              <span class="muted">${escapeHtml(formatRelativeTime(entry.timestamp))}</span>
              <button type="button" class="btn btn--ghost btn--sm" data-action="delete-feedback" data-feedback-id="${escapeHtml(entry.id)}" aria-label="Delete note">Delete</button>
            </div>
            <p class="feedback-entry__note">${escapeHtml(entry.note)}</p>
            <div class="feedback-entry__meta">
              ${entry.tester ? `By: ${escapeHtml(entry.tester)} &middot; ` : ''}
              Route: ${escapeHtml(entry.route)} &middot; ${escapeHtml(entry.browser.viewport)}
            </div>
          </div>
        `
      )
      .join('');
  }

  function buildFeedbackEntryFromForm() {
    const form = document.getElementById('feedback-form');
    const noteEl = document.getElementById('fb-note');
    const errEl = document.getElementById('fb-note-error');
    const testerEl = document.getElementById('fb-tester');
    const categoryEl = form.querySelector('input[name="category"]:checked');

    const note = noteEl.value.trim();
    if (note.length < 5) {
      noteEl.classList.add('is-invalid');
      errEl.textContent = 'Please write at least 5 characters so we can act on your feedback.';
      noteEl.focus();
      return null;
    }
    noteEl.classList.remove('is-invalid');
    errEl.textContent = '';

    const diag = collectDiagnostics();
    return {
      id: `FB-${Date.now().toString(36).toUpperCase()}`,
      category: categoryEl ? categoryEl.value : 'bug',
      note,
      tester: testerEl.value.trim() || null,
      route: diag.route,
      screen: diag.screen,
      timestamp: diag.timestamp,
      browser: diag.browser,
      session: diag.session
    };
  }

  function exportFullSessionJson() {
    const payload = {
      app: 'Bakala Express Pilot',
      pilotVersion: CONFIG.pilotVersion,
      exportedAt: new Date().toISOString(),
      diagnostics: collectDiagnostics(),
      feedbackCount: state.feedback.length,
      feedback: state.feedback,
      orders: state.orders,
      cart: state.cart
    };
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`bakala-express-pilot-export-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('Exported pilot session & feedback as JSON.');
  }

  function exportFeedbackCsv() {
    if (state.feedback.length === 0) {
      showToast('No saved feedback notes to export yet.', 'warn');
      return;
    }
    const headers = ['id', 'timestamp', 'category', 'tester', 'screen', 'route', 'viewport', 'language', 'userAgent', 'note'];
    const rows = state.feedback.map((f) => [
      f.id,
      f.timestamp,
      f.category,
      f.tester || '',
      f.screen,
      f.route,
      f.browser.viewport,
      f.browser.language,
      f.browser.userAgent,
      f.note
    ]);
    const csv = [headers, ...rows].map((row) => row.map(toCsvCell).join(',')).join('\r\n');
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`bakala-express-feedback-${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('Downloaded feedback log as CSV.');
  }

  function openConfirmModal({ title, message, confirmText = 'Confirm', danger = false, onConfirm }) {
    ui.lastFocusedElement = document.activeElement;
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-message').textContent = message;
    const okBtn = document.getElementById('btn-confirm-ok');
    okBtn.textContent = confirmText;
    okBtn.className = `btn ${danger ? 'btn--danger' : 'btn--primary'}`;
    ui.confirmHandler = onConfirm;
    confirmModal.hidden = false;
    okBtn.focus();
  }

  function closeConfirmModal() {
    confirmModal.hidden = true;
    ui.confirmHandler = null;
    if (ui.lastFocusedElement && typeof ui.lastFocusedElement.focus === 'function') {
      ui.lastFocusedElement.focus();
    }
  }

  /* ========================================================================
   * 9. GLOBAL EVENT DELEGATION & BOOTSTRAP
   * ======================================================================== */
  function bindGlobalListeners() {
    // Delegated clicks inside main content & modals
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;

      const action = target.getAttribute('data-action');
      switch (action) {
        case 'select-category':
          ui.selectedCategory = target.getAttribute('data-category');
          if (parseRoute().view !== 'shops') {
            navigate('#/shops');
          } else {
            renderCurrentRoute(false);
          }
          break;
        case 'select-bestseller-cat':
          ui.bestsellerCategory = target.getAttribute('data-category');
          renderCurrentRoute(false);
          break;
        case 'select-and-scroll-category': {
          const cat = target.getAttribute('data-category');
          ui.selectedCategory = cat;
          renderCurrentRoute(false);
          const dir = document.getElementById('sector-shops-directory');
          if (dir) dir.scrollIntoView({ behavior: 'smooth', block: 'start' });
          break;
        }
        case 'scroll-to-shops': {
          const dir = document.getElementById('sector-shops-directory');
          if (dir) dir.scrollIntoView({ behavior: 'smooth', block: 'start' });
          break;
        }
        case 'clear-search':
          ui.searchQuery = '';
          renderCurrentRoute(false);
          break;
        case 'clear-shop-filters':
          ui.searchQuery = '';
          ui.selectedCategory = 'All';
          ui.openOnly = false;
          renderCurrentRoute(false);
          break;
        case 'clear-product-search':
          ui.shopProductSearch = '';
          ui.shopSubCategory = 'All';
          renderCurrentRoute(false);
          break;
        case 'select-shop-subcat':
          ui.shopSubCategory = target.getAttribute('data-subcat');
          renderCurrentRoute(false);
          break;
        case 'detect-location':
          captureCurrentLocation({ silent: false, fillAddress: false });
          break;
        case 'detect-location-checkout':
          captureCurrentLocation({ silent: false, fillAddress: true });
          break;
        case 'add-to-cart':
          addToCart(target.getAttribute('data-shop-id'), target.getAttribute('data-product-id'));
          break;
        case 'dec-cart':
          decrementCartItem(target.getAttribute('data-shop-id'), target.getAttribute('data-product-id'));
          break;
        case 'clear-cart':
          openConfirmModal({
            title: 'Clear your cart?',
            message: 'All items currently in your cart will be removed.',
            confirmText: 'Clear Cart',
            danger: true,
            onConfirm: () => {
              state.cart = { shopId: null, items: [], promoCode: null };
              ui.promoError = '';
              saveState();
              showToast('Cart cleared.', 'info');
              renderCurrentRoute(false);
            }
          });
          break;
        case 'remove-promo':
          state.cart.promoCode = null;
          ui.promoError = '';
          saveState();
          renderCurrentRoute(false);
          break;
        case 'order-tab':
          ui.orderTab = target.getAttribute('data-tab');
          renderCurrentRoute(false);
          break;
        case 'advance-order':
          advanceOrderStatus(target.getAttribute('data-order-id'));
          break;
        case 'cancel-order':
          cancelOrder(target.getAttribute('data-order-id'));
          break;
        case 'reorder':
          reorderFromHistory(target.getAttribute('data-order-id'));
          break;
        case 'rate-order':
          rateOrder(target.getAttribute('data-order-id'), target.getAttribute('data-rating'));
          break;
        case 'open-feedback':
          openFeedbackDrawer('new');
          break;
        case 'delete-feedback': {
          const id = target.getAttribute('data-feedback-id');
          state.feedback = state.feedback.filter((f) => f.id !== id);
          saveState();
          updateHeaderBadges();
          renderFeedbackLog();
          showToast('Feedback note removed.', 'info');
          break;
        }
        default:
          break;
      }
    });

    // Top banner, FAB, and mobile feedback triggers
    ['btn-open-feedback', 'btn-fab-feedback', 'btn-mobile-feedback'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => openFeedbackDrawer('new'));
    });

    document.getElementById('btn-close-feedback').addEventListener('click', closeFeedbackDrawer);
    document.getElementById('btn-cancel-feedback').addEventListener('click', closeFeedbackDrawer);
    feedbackModal.addEventListener('click', (e) => {
      if (e.target === feedbackModal) closeFeedbackDrawer();
    });

    // Feedback drawer tabs
    document.querySelectorAll('[data-feedback-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => switchFeedbackTab(tabBtn.getAttribute('data-feedback-tab')));
    });

    // Live character counter on feedback textarea
    const fbNote = document.getElementById('fb-note');
    const fbCharCount = document.getElementById('fb-char-count');
    fbNote.addEventListener('input', () => {
      fbCharCount.textContent = `${fbNote.value.length} / 1000`;
    });

    // Submit feedback form
    document.getElementById('feedback-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const entry = buildFeedbackEntryFromForm();
      if (!entry) return;
      state.feedback.unshift(entry);
      saveState();
      updateHeaderBadges();
      e.target.reset();
      fbCharCount.textContent = '0 / 1000';
      showToast('Feedback saved! You can view or export it from Saved Log.');
      switchFeedbackTab('log');
    });

    // Copy current feedback draft as JSON
    document.getElementById('btn-copy-current-fb').addEventListener('click', async () => {
      const entry = buildFeedbackEntryFromForm();
      if (!entry) return;
      try {
        await copyToClipboard(JSON.stringify(entry, null, 2));
        showToast('Copied feedback note JSON to clipboard.');
      } catch (err) {
        showToast('Clipboard blocked by browser. Save note and download JSON instead.', 'warn');
      }
    });

    // Feedback log export controls
    document.getElementById('btn-copy-all-fb').addEventListener('click', async () => {
      if (state.feedback.length === 0) {
        showToast('No saved feedback notes to copy yet.', 'warn');
        return;
      }
      try {
        await copyToClipboard(JSON.stringify(state.feedback, null, 2));
        showToast(`Copied ${state.feedback.length} feedback note(s) as JSON.`);
      } catch (err) {
        showToast('Clipboard copy failed. Use Download JSON instead.', 'warn');
      }
    });

    document.getElementById('btn-download-fb-json').addEventListener('click', () => {
      if (state.feedback.length === 0) {
        showToast('No saved feedback notes to download yet.', 'warn');
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(`bakala-express-feedback-${stamp}.json`, JSON.stringify(state.feedback, null, 2), 'application/json');
      showToast('Downloaded feedback log as JSON.');
    });

    document.getElementById('btn-download-fb-csv').addEventListener('click', exportFeedbackCsv);

    // Optional top bar controls (null-safe if banner is removed)
    const exportBtn = document.getElementById('btn-export-json');
    if (exportBtn) exportBtn.addEventListener('click', exportFullSessionJson);
    const resetBtn = document.getElementById('btn-reset-demo');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        openConfirmModal({
          title: 'Reset all demo data?',
          message: 'This resets shop stock, clears your cart, restores the 2 default sample orders, and clears locally saved feedback notes.',
          confirmText: 'Reset Demo Data',
          danger: true,
          onConfirm: resetDemoData
        });
      });
    }

    // Confirm modal actions
    document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirmModal);
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      const handler = ui.confirmHandler;
      closeConfirmModal();
      if (typeof handler === 'function') handler();
    });
    confirmModal.addEventListener('click', (e) => {
      if (e.target === confirmModal) closeConfirmModal();
    });

    // Escape key closes open dialogs
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!confirmModal.hidden) closeConfirmModal();
      else if (!feedbackModal.hidden) closeFeedbackDrawer();
    });

    // Hash routing
    window.addEventListener('hashchange', () => {
      ui.shopProductSearch = '';
      ui.shopSubCategory = 'All';
      renderCurrentRoute(true);
      window.scrollTo({ top: 0, behavior: 'auto' });
    });

    // Live cross-window sync when Seller Panel or Rider App updates orders/stock
    let lastKnownRaw = '';
    try {
      lastKnownRaw = window.localStorage.getItem(CONFIG.storageKey) || '';
    } catch {}

    const syncFromRaw = (raw) => {
      if (!raw || raw === lastKnownRaw) return;
      try {
        const latest = JSON.parse(raw);
        if (latest && Array.isArray(latest.shops) && Array.isArray(latest.orders)) {
          lastKnownRaw = raw;
          state = latest;
          updateHeaderBadges();
          const activeTag = document.activeElement ? document.activeElement.tagName : '';
          if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
            renderCurrentRoute(false);
          }
        }
      } catch (err) {
        // Ignore malformed external writes
      }
    };

    window.addEventListener('storage', (e) => {
      if (e.key === CONFIG.storageKey && e.newValue) {
        syncFromRaw(e.newValue);
      }
    });

    setInterval(() => {
      if (!storageAvailable) return;
      try {
        syncFromRaw(window.localStorage.getItem(CONFIG.storageKey) || '');
      } catch {}
    }, 2000);
  }

  function init() {
    bindGlobalListeners();
    if (!storageAvailable) {
      renderGlobalAlert(
        'Local storage is disabled in this browser context. Demo interactions still work, but data will reset on page reload.',
        'warn'
      );
    }
    if (!window.location.hash) {
      window.location.hash = '#/shops';
    }
    renderCurrentRoute(false);

    // Silently request user's current GPS location once on initial visit if not saved yet
    if (
      state.customerProfile &&
      !state.customerProfile.location &&
      'geolocation' in navigator
    ) {
      captureCurrentLocation({ silent: true, fillAddress: false });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
