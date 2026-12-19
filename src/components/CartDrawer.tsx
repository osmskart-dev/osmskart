import { useState, type FormEvent } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatINR } from '../lib/format';
import { SmartImage } from './SmartImage';

export function CartDrawer() {
  const {
    cart,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQty,
    removeFromCart,
    settings,
    navigate,
    notify,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [checking, setChecking] = useState(false);

  if (!cartDrawerOpen) return null;

  const discount = appliedCoupon ? Math.min(appliedCoupon.discount, cartSubtotal) : 0;
  const afterDiscount = Math.max(0, cartSubtotal - discount);
  const shipping = cart.length === 0 ? 0 : afterDiscount >= settings.freeShippingThreshold ? 0 : settings.shippingFee;
  const total = afterDiscount + shipping;
  const freeShipRemaining = Math.max(0, settings.freeShippingThreshold - afterDiscount);

  const handleApplyCoupon = async (e: FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setChecking(true);
    setCouponError('');
    try {
      const resp = await apiRequest<{ valid: boolean; code: string; discountAmount: number }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: {
            code: couponInput.trim(),
            items: cart.map((i) => ({
              productId: i.productId,
              variantId: i.variantId,
              quantity: i.quantity,
            })),
          },
        }
      );
      setAppliedCoupon({ code: resp.code, discount: resp.discountAmount });
      notify(`Coupon ${resp.code} applied.`, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Coupon invalid.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={() => setCartDrawerOpen(false)} />
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Your Shopping Bag</h2>
            <p className="text-xs text-slate-500 tabular-nums">{cart.reduce((a, b) => a + b.quantity, 0)} item(s)</p>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close cart"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cart.length > 0 && freeShipRemaining > 0 && (
          <div className="px-6 py-2.5 bg-blue-50 text-blue-800 text-xs font-medium border-b border-blue-100">
            Add {formatINR(freeShipRemaining)} more to unlock free express shipping.
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-slate-300 mb-3" />
              <p className="font-display text-base font-semibold text-slate-900">Your bag is empty</p>
              <p className="text-sm text-slate-500 mt-1 mb-6 max-w-xs">
                Browse curated audio, wearables, kitchen appliances, and everyday carry.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/shop');
                }}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Explore Products
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div key={`${item.productId}-${item.variantId || 'default'}`} className="flex gap-4 pb-4 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setCartDrawerOpen(false);
                    navigate(`/product/${item.slug}`);
                  }}
                  className="w-20 h-20 rounded-lg overflow-hidden bg-slate-100 shrink-0 cursor-pointer"
                >
                  <SmartImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCartDrawerOpen(false);
                        navigate(`/product/${item.slug}`);
                      }}
                      className="text-left text-sm font-semibold text-slate-900 line-clamp-2 hover:text-blue-700 cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId, item.variantId)}
                      aria-label={`Remove ${item.name}`}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {item.variantLabel && (
                    <p className="text-xs text-slate-500 mt-0.5">{item.variantLabel}</p>
                  )}
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.variantId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-l-lg cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.variantId, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-r-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatINR(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-slate-200 px-6 py-5 bg-slate-50 space-y-4">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon code (e.g. WELCOME10)"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 uppercase"
              />
              <button
                type="submit"
                disabled={checking}
                className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap cursor-pointer"
              >
                {checking ? 'Checking' : 'Apply'}
              </button>
            </form>
            {couponError && <p className="text-xs text-rose-600">{couponError}</p>}
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
                <span>Applied: {appliedCoupon.code}</span>
                <button
                  type="button"
                  onClick={() => setAppliedCoupon(null)}
                  className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium">{formatINR(cartSubtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="tabular-nums font-medium">-{formatINR(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Shipping</span>
                <span className="tabular-nums font-medium">{shipping === 0 ? 'Free' : formatINR(shipping)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Estimated Total</span>
                <span className="tabular-nums font-display">{formatINR(total)}</span>
              </div>
              <p className="text-[11px] text-slate-500">Inclusive of {settings.gstRatePercent}% GST. Final total verified at checkout.</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setCartDrawerOpen(false);
                navigate(appliedCoupon ? `/checkout?coupon=${encodeURIComponent(appliedCoupon.code)}` : '/checkout');
              }}
              className="w-full py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
