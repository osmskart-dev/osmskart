import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, CreditCard, Lock, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatINR } from '../lib/format';
import { downloadInvoicePdf } from '../lib/invoice';
import type { Order, PaymentMethod } from '../types';
import { SmartImage } from '../components/SmartImage';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutPage() {
  const {
    cart,
    cartSubtotal,
    settings,
    integrations,
    user,
    customerToken,
    searchParams,
    clearCart,
    navigate,
    notify,
  } = useStore();

  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [line1, setLine1] = useState(user?.addresses[0]?.line1 || '');
  const [line2, setLine2] = useState(user?.addresses[0]?.line2 || '');
  const [city, setCity] = useState(user?.addresses[0]?.city || '');
  const [district, setDistrict] = useState(user?.addresses[0]?.district || '');
  const [stateName, setStateName] = useState(user?.addresses[0]?.state || '');
  const [pincode, setPincode] = useState(user?.addresses[0]?.pincode || '');
  const [instructions, setInstructions] = useState('');

  const [couponInput, setCouponInput] = useState(searchParams.get('coupon') || '');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    settings.codEnabled ? 'COD' : 'RAZORPAY'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.name);
      if (!customerEmail) setCustomerEmail(user.email);
      if (!customerPhone) setCustomerPhone(user.phone);
      const def = user.addresses.find((a) => a.isDefault) || user.addresses[0];
      if (def && !line1) {
        setLine1(def.line1);
        setLine2(def.line2 || '');
        setCity(def.city);
        setDistrict(def.district);
        setStateName(def.state);
        setPincode(def.pincode);
      }
    }
  }, [user]);

  // Auto-validate coupon passed from CartDrawer
  useEffect(() => {
    const code = searchParams.get('coupon');
    if (code && cart.length > 0 && !appliedCoupon) {
      void validateCoupon(code);
    }
  }, [searchParams]);

  const validateCoupon = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponMessage('');
      return;
    }
    try {
      const resp = await apiRequest<{ code: string; discountAmount: number }>('/api/coupons/validate', {
        method: 'POST',
        body: {
          code,
          items: cart.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
        },
      });
      setAppliedCoupon({ code: resp.code, discount: resp.discountAmount });
      setCouponMessage(`Coupon ${resp.code} applied (-${formatINR(resp.discountAmount)}).`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMessage(err instanceof Error ? err.message : 'Coupon invalid.');
    }
  };

  const applySavedAddress = (idx: number) => {
    const a = user?.addresses[idx];
    if (!a) return;
    setCustomerName(a.fullName || customerName);
    setCustomerPhone(a.phone || customerPhone);
    setLine1(a.line1);
    setLine2(a.line2 || '');
    setCity(a.city);
    setDistrict(a.district);
    setStateName(a.state);
    setPincode(a.pincode);
  };

  if (placedOrder) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Order {placedOrder.orderNumber} Confirmed
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                We have logged your confirmation for <span className="font-medium text-slate-900">{placedOrder.customerEmail}</span>. Estimated delivery by <span className="font-medium text-slate-900">{formatDate(placedOrder.estimatedDelivery)}</span>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-slate-200 text-sm">
            <div>
              <p className="text-xs text-slate-500">Payment Method</p>
              <p className="font-semibold text-slate-900 mt-0.5">{placedOrder.paymentMethod} · {placedOrder.paymentStatus}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Amount</p>
              <p className="font-semibold text-slate-900 tabular-nums mt-0.5">{formatINR(placedOrder.totalAmount)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Delivery PIN</p>
              <p className="font-semibold text-slate-900 font-mono mt-0.5">{placedOrder.shippingAddress.pincode}</p>
            </div>
          </div>

          <div className="space-y-3">
            {placedOrder.items.map((item) => (
              <div key={`${item.productId}-${item.variantId || ''}`} className="flex items-center justify-between text-sm">
                <div className="min-w-0 pr-4">
                  <p className="font-medium text-slate-900 truncate">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.variantLabel ? `${item.variantLabel} · ` : ''}Qty {item.quantity} · SKU {item.sku}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{formatINR(item.lineTotal)}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-4">
            <button
              type="button"
              onClick={() => navigate(`/track?order=${encodeURIComponent(placedOrder.orderNumber)}&contact=${encodeURIComponent(placedOrder.customerEmail)}`)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => downloadInvoicePdf(placedOrder, settings)}
              className="px-5 py-2.5 text-sm font-semibold text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Download PDF Invoice
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (cart.length === 0) {
    return (
      <main className="max-w-2xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Your cart is empty</h1>
        <p className="text-sm text-slate-500 mt-2 mb-6">Add products to proceed to checkout.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Browse Products
        </button>
      </main>
    );
  }

  const discount = appliedCoupon ? Math.min(appliedCoupon.discount, cartSubtotal) : 0;
  const afterDiscount = Math.max(0, cartSubtotal - discount);
  const shipping = afterDiscount >= settings.freeShippingThreshold ? 0 : settings.shippingFee;
  const taxIncluded = Math.round(afterDiscount - afterDiscount / (1 + settings.gstRatePercent / 100));
  const total = afterDiscount + shipping;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { order } = await apiRequest<{ order: Order }>('/api/orders', {
        method: 'POST',
        token: customerToken,
        body: {
          customerName,
          customerEmail,
          customerPhone,
          couponCode: appliedCoupon?.code || '',
          paymentMethod,
          shippingAddress: {
            fullName: customerName,
            phone: customerPhone,
            line1,
            line2,
            city,
            district,
            state: stateName,
            pincode,
            instructions,
          },
          items: cart.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        },
      });

      if (paymentMethod === 'COD') {
        clearCart();
        setPlacedOrder(order);
        notify(`Order ${order.orderNumber} confirmed.`);
        return;
      }

      // Razorpay online flow with server-side signature verification
      const rzpOrder = await apiRequest<{
        configured: boolean;
        keyId: string;
        razorpayOrderId: string;
        amount: number;
        currency: string;
        orderNumber: string;
      }>('/api/payments/razorpay/order', {
        method: 'POST',
        body: { orderId: order.id },
      });

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout SDK. Check your internet connection or use COD.');
      }

      const checkout = new window.Razorpay({
        key: rzpOrder.keyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: settings.storeName,
        description: `Order ${order.orderNumber}`,
        order_id: rzpOrder.razorpayOrderId,
        prefill: { name: customerName, email: customerEmail, contact: customerPhone },
        theme: { color: '#1d4ed8' },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await apiRequest<{ verified: boolean; order: Order }>(
              '/api/payments/razorpay/verify',
              {
                method: 'POST',
                body: { orderId: order.id, ...resp },
              }
            );
            clearCart();
            setPlacedOrder(verified.order);
            notify('Payment verified securely and order confirmed!');
          } catch (verErr) {
            setError(verErr instanceof Error ? verErr.message : 'Payment signature verification failed.');
          }
        },
      });
      checkout.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">Checkout</h1>
        <p className="text-sm text-slate-500 mt-1">
          Prices, coupons, shipping charges, and stock levels are verified securely on the server.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-8">
          {user && user.addresses.length > 0 && (
            <section className="bg-slate-50 border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 mb-3">
                <MapPin className="w-4 h-4 text-blue-700" />
                Use a Saved Address
              </div>
              <div className="flex flex-wrap gap-2">
                {user.addresses.map((addr, idx) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(idx)}
                    className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-blue-600 rounded-lg text-left cursor-pointer"
                  >
                    <span className="font-semibold text-slate-900">{addr.label}</span>
                    <span className="text-slate-500"> · {addr.city} {addr.pincode}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Contact & Shipping Details */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Contact &amp; Delivery Address</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit Indian mobile"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
              <input
                required
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address Line 1 *</label>
              <input
                required
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="House / Flat no., Building, Street"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Landmark / Area (Optional)</label>
              <input
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">District</label>
                <input
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                <input
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Code *</label>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit PIN"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Instructions (Optional)</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Gate code, preferred delivery hours, etc."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </section>

          {/* Payment Method */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Payment Method</h2>
            <div className="space-y-3">
              {settings.codEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === 'COD' ? 'border-blue-700 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    className="mt-1 text-blue-700"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Truck className="w-4 h-4 text-slate-600" />
                      Cash on Delivery (COD)
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Pay in cash or UPI upon delivery. Eligible up to {formatINR(settings.codMaxAmount)}.
                    </p>
                  </div>
                </label>
              )}

              {settings.razorpayEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === 'RAZORPAY' ? 'border-blue-700 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'RAZORPAY'}
                    onChange={() => setPaymentMethod('RAZORPAY')}
                    className="mt-1 text-blue-700"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <CreditCard className="w-4 h-4 text-slate-600" />
                      Razorpay Online Payment (UPI, Cards, NetBanking)
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {integrations?.razorpayConfigured
                        ? 'Gateway configured. Payment signature is verified server-side before confirming your order.'
                        : 'Gateway credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured on the server yet. Choose COD or add secrets to enable online payments.'}
                    </p>
                  </div>
                </label>
              )}
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-slate-900">Order Summary</h2>
          <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div key={`${item.productId}-${item.variantId || ''}`} className="flex gap-3 py-3">
                <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0">
                  <SmartImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.variantLabel ? `${item.variantLabel} · ` : ''}Qty {item.quantity}
                  </p>
                </div>
                <span className="text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                  {formatINR(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 uppercase"
              />
              <button
                type="button"
                onClick={() => void validateCoupon(couponInput)}
                className="px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Apply
              </button>
            </div>
            {couponMessage && (
              <p className={`text-xs ${appliedCoupon ? 'text-emerald-700' : 'text-rose-600'}`}>
                {couponMessage}
              </p>
            )}
          </div>

          <div className="space-y-2 text-sm pt-2 border-t border-slate-200">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium">{formatINR(cartSubtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span className="tabular-nums font-medium">-{formatINR(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Shipping</span>
              <span className="tabular-nums font-medium">{shipping === 0 ? 'Free' : formatINR(shipping)}</span>
            </div>
            <div className="flex justify-between text-slate-500 text-xs">
              <span>GST Included ({settings.gstRatePercent}%)</span>
              <span className="tabular-nums">{formatINR(taxIncluded)}</span>
            </div>
            <div className="flex justify-between text-lg font-bold text-slate-900 pt-3 border-t border-slate-200">
              <span>Total Payable</span>
              <span className="tabular-nums font-display">{formatINR(total)}</span>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {submitting
              ? 'Processing...'
              : paymentMethod === 'RAZORPAY'
                ? `Pay ${formatINR(total)} Securely`
                : `Place Order (${formatINR(total)})`}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Server-side price &amp; stock verification enabled
          </div>
        </aside>
      </form>
    </main>
  );
}
