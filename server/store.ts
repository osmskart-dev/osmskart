import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  compareAndSwapSupabaseState,
  fetchSupabaseState,
  insertInitialSupabaseState,
  isSupabaseConfigured,
} from './supabase.js';
import type {
  Banner,
  Brand,
  CartItem,
  Category,
  ContactMessage,
  Coupon,
  InventoryTransaction,
  NewsletterSubscriber,
  NotificationRecord,
  Order,
  PaymentRecord,
  Product,
  Review,
  StoreSettings,
  StoredUser,
} from '../src/types';

export interface DatabaseState {
  adminPasswordHash: string | null;
  users: StoredUser[];
  categories: Category[];
  brands: Brand[];
  products: Product[];
  reviews: Review[];
  carts: Record<string, CartItem[]>;
  coupons: Coupon[];
  orders: Order[];
  payments: PaymentRecord[];
  inventoryTransactions: InventoryTransaction[];
  banners: Banner[];
  settings: StoreSettings;
  notifications: NotificationRecord[];
  newsletter: NewsletterSubscriber[];
  contactMessages: ContactMessage[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'osmskart-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'osmskart-db.json');

const HERO_IMG = '/src/assets/images/hero_flagship_showcase_1797693757468.jpg';
const HEADPHONES_IMG = '/src/assets/images/product_audio_headphones_1797693758555.jpg';
const WATCH_IMG = '/src/assets/images/product_smartwatch_pro_1797693757764.jpg';
const ESPRESSO_IMG = '/src/assets/images/product_espresso_maker_1797693757347.jpg';
const BACKPACK_IMG = '/src/assets/images/product_leather_backpack_1797693755505.jpg';
const LAMP_IMG = '/src/assets/images/product_desk_lamp_1797693758613.jpg';

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function createInitialSeed(): DatabaseState {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
  const daysAhead = (d: number) => new Date(now.getTime() + d * 86400000).toISOString();

  const categories: Category[] = [
    {
      id: 'cat_audio',
      name: 'Audio',
      slug: 'audio',
      description: 'Wireless headphones, studio monitors, and acoustic essentials built for daily listening.',
      image: HEADPHONES_IMG,
      subcategories: ['Over-Ear Headphones', 'Wireless Earbuds', 'Speakers'],
      active: true,
    },
    {
      id: 'cat_wearables',
      name: 'Wearables',
      slug: 'wearables',
      description: 'Precision titanium smartwatches and everyday health tracking instruments.',
      image: WATCH_IMG,
      subcategories: ['Smartwatches', 'Fitness Bands', 'Straps'],
      active: true,
    },
    {
      id: 'cat_appliances',
      name: 'Home & Kitchen',
      slug: 'home-kitchen',
      description: 'Compact countertop appliances and ceramic essentials crafted for calm mornings.',
      image: ESPRESSO_IMG,
      subcategories: ['Espresso & Coffee', 'Kitchen Appliances', 'Drinkware'],
      active: true,
    },
    {
      id: 'cat_carry',
      name: 'Everyday Carry',
      slug: 'everyday-carry',
      description: 'Weatherproof commuter backpacks, laptop sleeves, and modular travel organizers.',
      image: BACKPACK_IMG,
      subcategories: ['Backpacks', 'Laptop Sleeves', 'Travel Gear'],
      active: true,
    },
    {
      id: 'cat_lighting',
      name: 'Lighting & Desk',
      slug: 'lighting-desk',
      description: 'Architectural aluminum desk lighting and focused workspace peripherals.',
      image: LAMP_IMG,
      subcategories: ['Desk Lamps', 'Keyboards', 'Workspace'],
      active: true,
    },
  ];

  const brands: Brand[] = [
    { id: 'brd_sonics', name: 'Auralis Audio', slug: 'auralis-audio', active: true },
    { id: 'brd_veloce', name: 'Veloce Chrono', slug: 'veloce-chrono', active: true },
    { id: 'brd_aurora', name: 'Aurora Home', slug: 'aurora-home', active: true },
    { id: 'brd_wayfarer', name: 'Wayfarer Goods', slug: 'wayfarer-goods', active: true },
    { id: 'brd_nordik', name: 'Nordik Form', slug: 'nordik-form', active: true },
  ];

  const products: Product[] = [
    {
      id: 'prod_anc_headphones',
      name: 'Auralis Studio One ANC Headphones',
      slug: 'auralis-studio-one-anc-headphones',
      sku: 'OSK-AUD-001',
      barcode: '8901001000011',
      categoryId: 'cat_audio',
      subcategory: 'Over-Ear Headphones',
      brandId: 'brd_sonics',
      shortDescription: 'Adaptive noise cancellation with 42-hour battery and anodized aluminum hinges.',
      description:
        'Engineered for long flights and studio sessions alike, the Auralis Studio One combines custom 45mm dynamic drivers with hybrid six-microphone noise cancellation. Memory-foam ear cushions wrapped in breathable leatherette sit lightly all day while multipoint Bluetooth 5.4 transitions seamlessly between laptop and phone.',
      regularPrice: 18999,
      sellingPrice: 13499,
      stock: 28,
      lowStockThreshold: 6,
      images: [HEADPHONES_IMG, HERO_IMG],
      variants: [
        { id: 'var_hp_navy', name: 'Midnight Slate', color: 'Midnight Slate', sku: 'OSK-AUD-001-NVY', priceDelta: 0, stock: 18 },
        { id: 'var_hp_silver', name: 'Brushed Silver', color: 'Brushed Silver', sku: 'OSK-AUD-001-SLV', priceDelta: 500, stock: 10 },
      ],
      specs: {
        Driver: '45mm Dynamic Neodymium',
        Battery: '42 Hours (ANC On)',
        Connectivity: 'Bluetooth 5.4, USB-C, 3.5mm',
        Weight: '254 g',
        Warranty: '2 Years Official India Warranty',
      },
      featured: true,
      trending: true,
      bestSeller: true,
      newArrival: false,
      active: true,
      rating: 4.8,
      reviewCount: 2,
      salesCount: 142,
      createdAt: daysAgo(42),
      updatedAt: daysAgo(2),
    },
    {
      id: 'prod_veloce_watch',
      name: 'Veloce Chrono Titanium Smartwatch',
      slug: 'veloce-chrono-titanium-smartwatch',
      sku: 'OSK-WRB-002',
      barcode: '8901001000028',
      categoryId: 'cat_wearables',
      subcategory: 'Smartwatches',
      brandId: 'brd_veloce',
      shortDescription: 'Hybrid sapphire-glass smartwatch with dual-frequency GPS and 14-day battery.',
      description:
        'Forged in Grade 5 titanium with a scratch-resistant sapphire crystal, the Veloce Chrono delivers real analog hands over a crisp low-power e-ink telemetry display. Tracks heart rate variability, sleep cycles, steps, and GPS routes with 5 ATM water resistance.',
      regularPrice: 24999,
      sellingPrice: 17999,
      stock: 16,
      lowStockThreshold: 5,
      images: [WATCH_IMG, HERO_IMG],
      variants: [
        { id: 'var_wt_42', name: '42mm · Charcoal Strap', size: '42mm', color: 'Charcoal', sku: 'OSK-WRB-002-42', priceDelta: 0, stock: 10 },
        { id: 'var_wt_45', name: '45mm · Slate Titanium', size: '45mm', color: 'Titanium', sku: 'OSK-WRB-002-45', priceDelta: 1500, stock: 6 },
      ],
      specs: {
        Case: 'Grade 5 Titanium',
        Crystal: 'Sapphire Glass',
        Battery: '14 Days Typical Use',
        'Water Resistance': '5 ATM (50m)',
        Sensors: 'Optical HR, SpO2, Dual-Band GPS',
      },
      featured: true,
      trending: true,
      bestSeller: true,
      newArrival: true,
      active: true,
      rating: 4.9,
      reviewCount: 1,
      salesCount: 98,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(1),
    },
    {
      id: 'prod_aurora_espresso',
      name: 'Aurora Nano Countertop Espresso Maker',
      slug: 'aurora-nano-countertop-espresso-maker',
      sku: 'OSK-HOM-003',
      barcode: '8901001000035',
      categoryId: 'cat_appliances',
      subcategory: 'Espresso & Coffee',
      brandId: 'brd_aurora',
      shortDescription: '15-bar precision thermoblock espresso machine in matte charcoal steel.',
      description:
        'Compact enough for city kitchens yet powerful enough for cafe-grade crema. Aurora Nano heats up in 28 seconds with PID temperature stability, a commercial 51mm stainless portafilter, and a swivel micro-foam steam wand for silky cappuccinos and lattes.',
      regularPrice: 22500,
      sellingPrice: 16499,
      stock: 4,
      lowStockThreshold: 5,
      images: [ESPRESSO_IMG],
      variants: [
        { id: 'var_esp_char', name: 'Matte Charcoal', color: 'Matte Charcoal', sku: 'OSK-HOM-003-CHR', priceDelta: 0, stock: 4 },
      ],
      specs: {
        Pressure: '15 Bar Italian Pump',
        Power: '1450 W Thermoblock',
        'Water Tank': '1.2 Litre Removable',
        Portafilter: '51mm Brushed Stainless',
        Dimensions: '180 x 285 x 310 mm',
      },
      featured: true,
      trending: false,
      bestSeller: true,
      newArrival: false,
      active: true,
      rating: 4.7,
      reviewCount: 1,
      salesCount: 64,
      createdAt: daysAgo(55),
      updatedAt: daysAgo(3),
    },
    {
      id: 'prod_wayfarer_pack',
      name: 'Wayfarer 22L Commuter Backpack',
      slug: 'wayfarer-22l-commuter-backpack',
      sku: 'OSK-CRY-004',
      barcode: '8901001000042',
      categoryId: 'cat_carry',
      subcategory: 'Backpacks',
      brandId: 'brd_wayfarer',
      shortDescription: 'Ballistic nylon weatherproof pack with suspended 16-inch laptop vault.',
      description:
        'Designed for daily transit and overnight trips. The Wayfarer 22L features water-resistant 1680D ballistic weave, YKK AquaGuard zippers with full-grain leather pulls, quick-access sunglasses pocket, dual magnetic bottle sleeves, and luggage pass-through strap.',
      regularPrice: 6999,
      sellingPrice: 4899,
      stock: 42,
      lowStockThreshold: 8,
      images: [BACKPACK_IMG],
      variants: [
        { id: 'var_bp_slate', name: 'Charcoal Weave · 22L', color: 'Charcoal', size: '22L', sku: 'OSK-CRY-004-22', priceDelta: 0, stock: 30 },
        { id: 'var_bp_large', name: 'Charcoal Weave · 28L', color: 'Charcoal', size: '28L', sku: 'OSK-CRY-004-28', priceDelta: 900, stock: 12 },
      ],
      specs: {
        Capacity: '22 Litres',
        Fabric: '1680D Recycled Ballistic Nylon',
        'Laptop Fit': 'Up to 16-inch MacBook / PC',
        Zippers: 'YKK AquaGuard Weather-Sealed',
        Weight: '1.15 kg',
      },
      featured: true,
      trending: true,
      bestSeller: false,
      newArrival: true,
      active: true,
      rating: 4.6,
      reviewCount: 0,
      salesCount: 81,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(1),
    },
    {
      id: 'prod_nordik_lamp',
      name: 'Nordik Arc LED Architect Desk Lamp',
      slug: 'nordik-arc-led-architect-desk-lamp',
      sku: 'OSK-LGT-005',
      barcode: '8901001000059',
      categoryId: 'cat_lighting',
      subcategory: 'Desk Lamps',
      brandId: 'brd_nordik',
      shortDescription: 'Brushed aluminum linear task lamp with CRI 97+ dimming and color control.',
      description:
        'A sculpted counterweight desk lamp milled from anodized aluminum. Stepless rotary dial tunes warmth from crisp 5000K daylight focus to relaxed 2700K evening amber, keeping desk surfaces glare-free and eyes rested during late work hours.',
      regularPrice: 8499,
      sellingPrice: 5999,
      stock: 19,
      lowStockThreshold: 5,
      images: [LAMP_IMG],
      variants: [
        { id: 'var_lmp_sil', name: 'Brushed Silver', color: 'Silver', sku: 'OSK-LGT-005-SLV', priceDelta: 0, stock: 19 },
      ],
      specs: {
        Brightness: '850 Lumens Max',
        'Color Accuracy': 'CRI 97+',
        'Color Temp': '2700K - 5000K Stepless',
        Material: 'CNC Anodized Aluminum',
        'LED Lifespan': '50,000 Hours',
      },
      featured: true,
      trending: true,
      bestSeller: false,
      newArrival: true,
      active: true,
      rating: 4.8,
      reviewCount: 0,
      salesCount: 53,
      createdAt: daysAgo(9),
      updatedAt: daysAgo(1),
    },
    {
      id: 'prod_nordik_keyboard',
      name: 'Nordik 75% Wireless Mechanical Keyboard',
      slug: 'nordik-75-wireless-mechanical-keyboard',
      sku: 'OSK-LGT-006',
      barcode: '8901001000066',
      categoryId: 'cat_lighting',
      subcategory: 'Keyboards',
      brandId: 'brd_nordik',
      shortDescription: 'Gasket-mounted CNC aluminum keyboard with hot-swappable tactile switches.',
      description:
        'Compact 75% layout housed in bead-blasted slate aluminum with acoustic silicone dampening. Pairs with up to three devices over Bluetooth 5.2, 2.4GHz low-latency dongle, or braided USB-C cable. Ships with Mac and Windows PBT keycaps.',
      regularPrice: 12999,
      sellingPrice: 9299,
      stock: 14,
      lowStockThreshold: 4,
      images: [HERO_IMG],
      variants: [
        { id: 'var_kb_tac', name: 'Tactile Brown Switch', color: 'Slate', sku: 'OSK-LGT-006-BRN', priceDelta: 0, stock: 9 },
        { id: 'var_kb_lin', name: 'Linear Red Switch', color: 'Slate', sku: 'OSK-LGT-006-RED', priceDelta: 0, stock: 5 },
      ],
      specs: {
        Layout: '75% (84 Keys)',
        Frame: 'CNC Aluminum',
        Switches: 'Hot-Swappable 5-Pin',
        Battery: '4000 mAh Rechargeable',
        Keycaps: 'Double-Shot PBT',
      },
      featured: true,
      trending: true,
      bestSeller: true,
      newArrival: true,
      active: true,
      rating: 4.9,
      reviewCount: 0,
      salesCount: 77,
      createdAt: daysAgo(7),
      updatedAt: daysAgo(1),
    },
    {
      id: 'prod_aurora_tumbler',
      name: 'Aurora Ceramic Insulated Travel Tumbler',
      slug: 'aurora-ceramic-insulated-travel-tumbler',
      sku: 'OSK-HOM-007',
      barcode: '8901001000073',
      categoryId: 'cat_appliances',
      subcategory: 'Drinkware',
      brandId: 'brd_aurora',
      shortDescription: 'Speckled matte stoneware interior tumbler keeping coffee hot for 6 hours.',
      description:
        'Double-wall vacuum insulation lined with genuine glazed ceramic so coffee and tea never absorb metallic aftertastes. Leak-resistant sip lid disassembles cleanly in seconds.',
      regularPrice: 2499,
      sellingPrice: 1699,
      stock: 64,
      lowStockThreshold: 10,
      images: [HERO_IMG, ESPRESSO_IMG],
      variants: [
        { id: 'var_tm_350', name: '350ml · Speckled Stone', size: '350ml', sku: 'OSK-HOM-007-350', priceDelta: 0, stock: 40 },
        { id: 'var_tm_470', name: '470ml · Speckled Stone', size: '470ml', sku: 'OSK-HOM-007-470', priceDelta: 300, stock: 24 },
      ],
      specs: {
        Capacity: '350ml / 470ml',
        Interior: 'BPA-Free Ceramic Lining',
        Insulation: '6h Hot · 12h Cold',
        Lid: 'Leak-Resistant Snap Cap',
      },
      featured: false,
      trending: true,
      bestSeller: true,
      newArrival: false,
      active: true,
      rating: 4.5,
      reviewCount: 0,
      salesCount: 189,
      createdAt: daysAgo(33),
      updatedAt: daysAgo(4),
    },
    {
      id: 'prod_auralis_pods',
      name: 'Auralis AirLite Wireless Earbuds',
      slug: 'auralis-airlite-wireless-earbuds',
      sku: 'OSK-AUD-008',
      barcode: '8901001000080',
      categoryId: 'cat_audio',
      subcategory: 'Wireless Earbuds',
      brandId: 'brd_sonics',
      shortDescription: 'IPX5 workout-ready earbuds with spatial audio and Qi wireless case.',
      description:
        'Featherweight 4.2g earbuds tuned for punchy clarity during workouts and commutes. Up to 32 hours total playback with USB-C fast charging giving 2 hours of listening from a 10-minute charge.',
      regularPrice: 5999,
      sellingPrice: 3999,
      stock: 0,
      lowStockThreshold: 8,
      images: [HEADPHONES_IMG],
      variants: [
        { id: 'var_pod_navy', name: 'Midnight Slate', color: 'Midnight Slate', sku: 'OSK-AUD-008-NVY', priceDelta: 0, stock: 0 },
      ],
      specs: {
        'Water Resistance': 'IPX5 Sweatproof',
        Battery: '8h Buds / 32h With Case',
        Charging: 'USB-C & Qi Wireless',
        Codec: 'AAC, SBC Low-Latency',
      },
      featured: false,
      trending: false,
      bestSeller: false,
      newArrival: false,
      active: true,
      rating: 4.4,
      reviewCount: 0,
      salesCount: 62,
      createdAt: daysAgo(60),
      updatedAt: daysAgo(5),
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev_1',
      productId: 'prod_anc_headphones',
      userId: 'seed_cust_1',
      userName: 'Ananya Deshmukh',
      rating: 5,
      title: 'Airport noise completely disappears',
      comment: 'Took these on a Bengaluru to Delhi flight and barely heard the cabin engines. Battery is still over 60% after two weeks of daily calls.',
      verifiedPurchase: true,
      createdAt: daysAgo(14),
    },
    {
      id: 'rev_2',
      productId: 'prod_anc_headphones',
      userId: 'seed_cust_2',
      userName: 'Rohan Kulkarni',
      rating: 5,
      title: 'Refined build and clean soundstage',
      comment: 'Neutral bass without bloat, crisp vocals, and the brushed aluminum hinge feels genuinely solid compared to plastic rivals.',
      verifiedPurchase: true,
      createdAt: daysAgo(8),
    },
    {
      id: 'rev_3',
      productId: 'prod_veloce_watch',
      userId: 'seed_cust_3',
      userName: 'Vikram Nair',
      rating: 5,
      title: 'Finally a smartwatch that looks timeless',
      comment: 'Wears easily with formal shirts yet logs my morning 5K runs accurately. Charging only twice a month is a huge win.',
      verifiedPurchase: true,
      createdAt: daysAgo(6),
    },
    {
      id: 'rev_4',
      productId: 'prod_aurora_espresso',
      userId: 'seed_cust_1',
      userName: 'Ananya Deshmukh',
      rating: 5,
      title: 'Cafe-level crema on a small counter',
      comment: 'Heats up fast before work and the steam wand froths almond milk surprisingly well.',
      verifiedPurchase: true,
      createdAt: daysAgo(11),
    },
  ];

  const coupons: Coupon[] = [
    {
      id: 'cpn_welcome',
      code: 'WELCOME10',
      type: 'percentage',
      value: 10,
      minOrderAmount: 1999,
      maxDiscount: 2000,
      startDate: daysAgo(30),
      expiryDate: daysAhead(180),
      usageLimit: 500,
      usedCount: 18,
      active: true,
    },
    {
      id: 'cpn_save500',
      code: 'SAVE500',
      type: 'fixed',
      value: 500,
      minOrderAmount: 3499,
      maxDiscount: 500,
      startDate: daysAgo(15),
      expiryDate: daysAhead(90),
      usageLimit: 200,
      usedCount: 9,
      active: true,
    },
    {
      id: 'cpn_audio',
      code: 'AUDIO15',
      type: 'percentage',
      value: 15,
      minOrderAmount: 5000,
      maxDiscount: 2500,
      categoryId: 'cat_audio',
      startDate: daysAgo(10),
      expiryDate: daysAhead(60),
      usageLimit: 100,
      usedCount: 4,
      active: true,
    },
  ];

  const banners: Banner[] = [
    {
      id: 'bnr_hero_1',
      title: 'Everyday engineering, refined for modern living.',
      subtitle: 'Discover studio audio, titanium wearables, compact espresso gear, and commuter carry — delivered across India with GST invoicing and express shipping.',
      ctaLabel: 'Shop Collection',
      ctaLink: '/shop',
      image: HERO_IMG,
      active: true,
      placement: 'hero',
    },
    {
      id: 'bnr_promo_1',
      title: 'Upgrade your desk with Nordik Lighting & Acoustics',
      subtitle: 'Save an extra 10% on orders above ₹1,999 with code WELCOME10. Free express delivery over ₹2,999.',
      ctaLabel: 'Explore Desk Gear',
      ctaLink: '/shop?category=lighting-desk',
      image: LAMP_IMG,
      active: true,
      placement: 'promo',
    },
  ];

  const settings: StoreSettings = {
    storeName: 'OSMSKART',
    tagline: 'Curated tech, home essentials, and everyday carry.',
    supportEmail: 'osmskart@gmail.com',
    supportPhone: '+91 80 4120 9800',
    businessAddress: '42 Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038, India',
    gstNumber: '29AABCO1234F1Z5',
    currency: 'INR',
    gstRatePercent: 18,
    shippingFee: 149,
    freeShippingThreshold: 2999,
    estimatedDeliveryDays: 4,
    serviceablePincodesPrefix: ['11', '12', '20', '30', '38', '40', '41', '50', '56', '60', '68', '70', '80'],
    codEnabled: true,
    codMaxAmount: 25000,
    razorpayEnabled: true,
    emailNotificationsEnabled: true,
    smsNotificationsEnabled: false,
    whatsappNotificationsEnabled: false,
    socialLinks: {
      instagram: 'https://instagram.com/osmskart',
      twitter: 'https://x.com/osmskart',
      facebook: 'https://www.facebook.com/p/Orignal-Tiger-King-Cream-100064026133387/',
      youtube: 'https://youtube.com/@osmskart',
    },
  };

  const notifications: NotificationRecord[] = [
    {
      id: 'ntf_low_esp',
      type: 'LOW_STOCK',
      channel: 'ADMIN',
      recipient: 'osmskart@gmail.com',
      subject: 'Low stock alert: OSK-HOM-003',
      message: 'Aurora Nano Countertop Espresso Maker has only 4 units remaining (threshold: 5).',
      read: false,
      dispatched: true,
      createdAt: daysAgo(1),
    },
    {
      id: 'ntf_oos_pods',
      type: 'LOW_STOCK',
      channel: 'ADMIN',
      recipient: 'osmskart@gmail.com',
      subject: 'Out of stock alert: OSK-AUD-008',
      message: 'Auralis AirLite Wireless Earbuds is currently out of stock. Restock recommended.',
      read: false,
      dispatched: true,
      createdAt: daysAgo(2),
    },
  ];

  const inventoryTransactions: InventoryTransaction[] = [
    {
      id: 'inv_seed_1',
      productId: 'prod_anc_headphones',
      productName: 'Auralis Studio One ANC Headphones',
      sku: 'OSK-AUD-001',
      type: 'RESTOCK',
      change: 28,
      previousStock: 0,
      newStock: 28,
      reason: 'Initial catalog opening stock',
      actor: 'System Setup',
      createdAt: daysAgo(42),
    },
    {
      id: 'inv_seed_2',
      productId: 'prod_aurora_espresso',
      productName: 'Aurora Nano Countertop Espresso Maker',
      sku: 'OSK-HOM-003',
      type: 'RESTOCK',
      change: 4,
      previousStock: 0,
      newStock: 4,
      reason: 'Initial catalog opening stock',
      actor: 'System Setup',
      createdAt: daysAgo(30),
    },
  ];

  return {
    adminPasswordHash: null,
    users: [],
    categories,
    brands,
    products,
    reviews,
    carts: {},
    coupons,
    orders: [],
    payments: [],
    inventoryTransactions,
    banners,
    settings,
    notifications,
    newsletter: [],
    contactMessages: [],
  };
}

let cachedState: DatabaseState | null = null;
let cachedVersion = 0;
let writeQueue: Promise<void> = Promise.resolve();

function mergeWithDefaults(parsed: Partial<DatabaseState>): DatabaseState {
  const fallback = createInitialSeed();
  return {
    ...fallback,
    ...parsed,
    settings: { ...fallback.settings, ...(parsed.settings || {}) },
  };
}

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveDbSync(state: DatabaseState): void {
  ensureDir();
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

/**
 * Synchronizes the in-memory store with Supabase before handling an API request.
 * Instant no-op when Supabase env vars are not configured.
 */
export async function ensureDbSynced(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const remote = await fetchSupabaseState();
  if (remote) {
    cachedState = mergeWithDefaults(remote.data);
    cachedVersion = remote.version;
    return;
  }
  // Empty table: seed once with initial catalog and settings.
  const seed = createInitialSeed();
  const inserted = await insertInitialSupabaseState(seed);
  if (inserted.inserted) {
    cachedState = seed;
    cachedVersion = inserted.version;
    return;
  }
  // Another instance inserted concurrently; fetch authoritative row.
  const reloaded = await fetchSupabaseState();
  if (!reloaded) {
    throw new Error('Database initialization did not persist.');
  }
  cachedState = mergeWithDefaults(reloaded.data);
  cachedVersion = reloaded.version;
}

export function loadDb(): DatabaseState {
  if (cachedState) return cachedState;
  if (isSupabaseConfigured()) {
    // Avoid writing local JSON when Supabase is the configured store;
    // ensureDbSynced() loads authoritative data on every /api request.
    return createInitialSeed();
  }
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      cachedState = mergeWithDefaults(parsed);
      return cachedState;
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }
  cachedState = createInitialSeed();
  saveDbSync(cachedState);
  return cachedState;
}

/**
 * Serializes mutations across concurrent requests so stock validation
 * and deduction remain atomic without overselling or lost writes.
 * Uses optimistic version locking when backed by Supabase.
 */
export async function mutateDb<T>(fn: (db: DatabaseState) => T | Promise<T>): Promise<T> {
  let result!: T;
  let thrown: unknown;
  const run = async () => {
    try {
      if (isSupabaseConfigured()) {
        const MAX_ATTEMPTS = 3;
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
          await ensureDbSynced();
          const base = cachedState || createInitialSeed();
          const draft = structuredClone(base);
          const attemptResult = await fn(draft);
          const swapped = await compareAndSwapSupabaseState(draft, cachedVersion);
          if (swapped.ok && swapped.newVersion !== undefined) {
            cachedState = draft;
            cachedVersion = swapped.newVersion;
            result = attemptResult;
            return;
          }
        }
        throw new Error('Concurrent database update conflict. Please retry.');
      }

      const db = loadDb();
      const draft = structuredClone(db);
      result = await fn(draft);
      cachedState = draft;
      saveDbSync(draft);
    } catch (err) {
      thrown = err;
    }
  };
  writeQueue = writeQueue.then(run, run);
  await writeQueue;
  if (thrown !== undefined) throw thrown;
  return result;
}

export function publicUser(u: StoredUser) {
  const { passwordHash: _passwordHash, ...safe } = u;
  return safe;
}
