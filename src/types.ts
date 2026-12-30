export type UserRole = 'customer' | 'admin';

export interface Address {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  blocked: boolean;
  addresses: Address[];
  wishlist: string[];
  createdAt: string;
}

export interface StoredUser extends User {
  passwordHash: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  subcategories: string[];
  active: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  active: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  color?: string;
  size?: string;
  sku: string;
  priceDelta: number;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  barcode: string;
  categoryId: string;
  subcategory: string;
  brandId: string;
  shortDescription: string;
  description: string;
  regularPrice: number;
  sellingPrice: number;
  stock: number;
  lowStockThreshold: number;
  images: string[];
  variants: ProductVariant[];
  specs: Record<string, string>;
  featured: boolean;
  trending: boolean;
  bestSeller: boolean;
  newArrival: boolean;
  active: boolean;
  rating: number;
  reviewCount: number;
  salesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  variantId?: string;
  variantLabel?: string;
  quantity: number;
  name: string;
  slug: string;
  image: string;
  sku: string;
  unitPrice: number;
  regularPrice: number;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderAmount: number;
  maxDiscount: number;
  categoryId?: string;
  startDate: string;
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  active: boolean;
}

export type OrderStatus =
  | 'PLACED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'PACKED'
  | 'SHIPPED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentMethod = 'RAZORPAY' | 'COD';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface OrderItem {
  productId: string;
  variantId?: string;
  variantLabel?: string;
  sku: string;
  name: string;
  image: string;
  quantity: number;
  unitPrice: number;
  regularPrice: number;
  lineTotal: number;
}

export interface OrderTimelineEvent {
  status: OrderStatus;
  note: string;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: Omit<Address, 'id' | 'isDefault'> & { instructions?: string };
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  shippingCharge: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: OrderStatus;
  trackingNumber?: string;
  carrier?: string;
  estimatedDelivery: string;
  stockDeducted: boolean;
  timeline: OrderTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface InventoryTransaction {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: 'ORDER_DEDUCTION' | 'ORDER_RESTORE' | 'RESTOCK' | 'ADJUSTMENT' | 'RETURN';
  change: number;
  previousStock: number;
  newStock: number;
  reason: string;
  actor: string;
  orderId?: string;
  createdAt: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaLink: string;
  image: string;
  active: boolean;
  placement: 'hero' | 'promo';
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  businessAddress: string;
  gstNumber: string;
  currency: 'INR';
  gstRatePercent: number;
  shippingFee: number;
  freeShippingThreshold: number;
  estimatedDeliveryDays: number;
  serviceablePincodesPrefix: string[];
  codEnabled: boolean;
  codMaxAmount: number;
  razorpayEnabled: boolean;
  emailNotificationsEnabled: boolean;
  smsNotificationsEnabled: boolean;
  whatsappNotificationsEnabled: boolean;
  socialLinks: {
    instagram: string;
    twitter: string;
    facebook: string;
    youtube: string;
  };
}

export interface NotificationRecord {
  id: string;
  type:
    | 'ORDER_CONFIRMED'
    | 'PAYMENT_CONFIRMED'
    | 'ORDER_STATUS'
    | 'ORDER_CANCELLED'
    | 'LOW_STOCK'
    | 'CONTACT_MESSAGE'
    | 'PASSWORD_RESET';
  channel: 'EMAIL' | 'SMS' | 'WHATSAPP' | 'ADMIN';
  recipient: string;
  subject: string;
  message: string;
  orderId?: string;
  read: boolean;
  dispatched: boolean;
  createdAt: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface IntegrationStatus {
  razorpayConfigured: boolean;
  razorpayKeyIdPreview: string;
  adminPasscodeSource: 'env' | 'claimed' | 'unconfigured';
  notificationWebhookConfigured: boolean;
  emailConfigured: boolean;
  emailProvider: 'resend' | 'smtp' | 'webhook' | 'none';
  supabaseConfigured: boolean;
  persistenceMode: 'supabase' | 'express-json-store';
}

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  totalCustomers: number;
  pendingOrders: number;
  processingOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  dailySales: { date: string; revenue: number; orders: number }[];
  monthlyRevenue: { month: string; revenue: number; orders: number }[];
  orderBreakdown: { status: string; count: number }[];
  bestSellingProducts: { name: string; sku: string; units: number; revenue: number }[];
  categorySales: { category: string; revenue: number; units: number }[];
}

export interface PublicStorefrontBootstrap {
  settings: StoreSettings;
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  integrations: IntegrationStatus;
}

export const ORDER_STATUS_SEQUENCE: OrderStatus[] = [
  'PLACED',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Order Placed',
  CONFIRMED: 'Order Confirmed',
  PROCESSING: 'Processing',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};
