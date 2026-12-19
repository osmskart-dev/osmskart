import { useEffect, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  Heart,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatINR, getDiscountPercent } from '../lib/format';
import type { Product, Review } from '../types';
import { ProductCard } from '../components/ProductCard';
import { SmartImage } from '../components/SmartImage';

interface ProductDetailPayload {
  product: Product;
  reviews: Review[];
  related: Product[];
  frequentlyBought: Product[];
}

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    navigate,
    addToCart,
    wishlist,
    toggleWishlist,
    categories,
    brands,
    settings,
    user,
    customerToken,
    notify,
    recordViewed,
  } = useStore();

  const [data, setData] = useState<ProductDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [qty, setQty] = useState(1);

  const [pincode, setPincode] = useState('');
  const [pinResult, setPinResult] = useState<{ serviceable: boolean; message: string } | null>(null);

  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setActiveImage(0);
    setQty(1);
    apiRequest<ProductDetailPayload>(`/api/products/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        setSelectedVariantId(res.product.variants[0]?.id);
        recordViewed(res.product.id);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug, recordViewed]);

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 h-96 bg-slate-100 rounded-2xl animate-pulse" />
          <div className="lg:col-span-6 h-96 bg-slate-100 rounded-2xl animate-pulse" />
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Product not found</h1>
        <p className="text-sm text-slate-500 mt-2 mb-6">This product may have been removed or renamed.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Back to Catalog
        </button>
      </main>
    );
  }

  const { product, reviews, related, frequentlyBought } = data;
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const price = product.sellingPrice + (variant?.priceDelta || 0);
  const mrp = product.regularPrice + (variant?.priceDelta || 0);
  const discount = getDiscountPercent(mrp, price);
  const availableStock = variant ? variant.stock : product.stock;
  const outOfStock = availableStock <= 0;
  const categoryName = categories.find((c) => c.id === product.categoryId)?.name || 'Catalog';
  const brandName = brands.find((b) => b.id === product.brandId)?.name || 'OSMSKART';
  const inWishlist = wishlist.includes(product.id);

  const handleCheckPincode = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ serviceable: boolean; message: string }>(
        `/api/shipping/check-pincode/${encodeURIComponent(pincode.trim())}`
      );
      setPinResult(res);
    } catch (err) {
      setPinResult({ serviceable: false, message: err instanceof Error ? err.message : 'Invalid PIN code.' });
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerToken) {
      notify('Please sign in to write a product review.', 'info');
      navigate('/account');
      return;
    }
    setSubmittingRev(true);
    try {
      const res = await apiRequest<{ review: Review; rating: number; reviewCount: number }>(
        `/api/products/${product.id}/reviews`,
        {
          method: 'POST',
          token: customerToken,
          body: { rating: revRating, title: revTitle, comment: revComment },
        }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              product: { ...prev.product, rating: res.rating, reviewCount: res.reviewCount },
              reviews: [res.review, ...prev.reviews],
            }
          : prev
      );
      setRevTitle('');
      setRevComment('');
      setRevRating(5);
      notify('Thank you! Your review has been posted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post review.', 'error');
    } finally {
      setSubmittingRev(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <button
        type="button"
        onClick={() => navigate('/shop')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 mb-6 cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
        Back to Shop
      </button>

      {/* Main Split: Sticky Gallery Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="aspect-[4/3] bg-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            <SmartImage
              src={product.images[activeImage] || product.images[0]}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                    activeImage === i ? 'border-blue-700' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <SmartImage src={img} alt={`${product.name} angle ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
              <span>{brandName}</span>
              <span aria-hidden="true">·</span>
              <span>{categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">SKU {variant?.sku || product.sku}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
              {product.name}
            </h1>
            <div className="flex items-center gap-3 mt-3 text-sm">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-900 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                {product.rating > 0 ? product.rating.toFixed(1) : 'New'}
              </span>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <span className="text-slate-600 tabular-nums">{product.reviewCount} review(s)</span>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <span className={outOfStock ? 'text-rose-700 font-semibold' : availableStock <= product.lowStockThreshold ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                {outOfStock ? 'Out of stock' : availableStock <= product.lowStockThreshold ? `Only ${availableStock} left` : `${availableStock} in stock`}
              </span>
            </div>
          </div>

          <div className="py-4 border-y border-slate-200 flex items-baseline gap-3">
            <span className="font-display text-3xl font-bold text-slate-900 tabular-nums">
              {formatINR(price)}
            </span>
            {mrp > price && (
              <>
                <span className="text-base text-slate-400 line-through tabular-nums">{formatINR(mrp)}</span>
                <span className="text-sm font-semibold text-orange-600 tabular-nums">Save {discount}%</span>
              </>
            )}
            <span className="text-xs text-slate-500 ml-auto">Incl. {settings.gstRatePercent}% GST</span>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">{product.shortDescription}</p>

          {/* Variants */}
          {product.variants.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold text-slate-900 mb-2.5">
                Select Option: <span className="font-normal text-slate-600">{variant?.name}</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setQty(1);
                    }}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      selectedVariantId === v.id
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {v.name} {v.stock === 0 ? '(Sold out)' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center border border-slate-300 rounded-lg h-11">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="px-3 h-full text-slate-600 hover:bg-slate-100 rounded-l-lg cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-semibold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), Math.min(25, q + 1)))}
                aria-label="Increase quantity"
                className="px-3 h-full text-slate-600 hover:bg-slate-100 rounded-r-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => addToCart(product, { variantId: variant?.id, quantity: qty })}
              className="flex-1 min-w-[140px] h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Cart
            </button>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => {
                addToCart(product, { variantId: variant?.id, quantity: qty, openDrawer: false });
                navigate('/checkout');
              }}
              className="flex-1 min-w-[140px] h-11 px-5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              Buy Now
            </button>
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label="Toggle wishlist"
              className={`h-11 w-11 inline-flex items-center justify-center border rounded-lg cursor-pointer ${
                inWishlist ? 'border-orange-300 bg-orange-50 text-orange-600' : 'border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Heart className={`w-4 h-4 ${inWishlist ? 'fill-orange-600' : ''}`} />
            </button>
          </div>

          {/* Pincode Checker */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <MapPin className="w-4 h-4 text-blue-700" />
              Check Delivery Availability
            </div>
            <form onSubmit={handleCheckPincode} className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit PIN code (e.g. 560038)"
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Check
              </button>
            </form>
            {pinResult && (
              <p className={`text-xs font-medium ${pinResult.serviceable ? 'text-emerald-700' : 'text-rose-700'}`}>
                {pinResult.message}
              </p>
            )}
          </div>

          {/* Shipping & Warranty */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <Truck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>Free delivery over {formatINR(settings.freeShippingThreshold)}</span>
            </div>
            <div className="flex items-start gap-2">
              <RotateCcw className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>7-day return &amp; refund window</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>Official GST tax invoice included</span>
            </div>
          </div>
        </div>
      </div>

      {/* Description & Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-14 pt-10 border-t border-slate-200">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">Product Overview</h2>
          <p className="text-sm text-slate-600 leading-7 whitespace-pre-line">{product.description}</p>
        </div>
        <div className="lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-4">Specifications</h2>
          <dl className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden text-sm">
            {Object.entries(product.specs).map(([k, v]) => (
              <div key={k} className="grid grid-cols-2 px-4 py-3 bg-white">
                <dt className="text-slate-500 font-medium">{k}</dt>
                <dd className="text-slate-900 font-medium text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Frequently Bought Together */}
      {frequentlyBought.length > 0 && (
        <section className="mt-14 pt-10 border-t border-slate-200">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-6">Frequently Bought Together</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {frequentlyBought.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Reviews */}
      <section className="mt-14 pt-10 border-t border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Customer Reviews ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500">No reviews yet. Be the first to share your experience.</p>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <article key={rev.id} className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900">{rev.userName}</span>
                        {rev.verifiedPurchase && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 font-medium">Verified purchase</span>
                          </>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">{formatDate(rev.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-0.5 mb-2">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-1">{rev.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{rev.comment}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-bold text-slate-900 mb-1">Write a Review</h3>
              <p className="text-xs text-slate-500 mb-4">
                {user ? `Posting as ${user.name}` : 'Sign in to submit a verified customer review.'}
              </p>
              <form onSubmit={handleSubmitReview} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Rating</label>
                  <select
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value={5}>5 — Excellent</option>
                    <option value={4}>4 — Good</option>
                    <option value={3}>3 — Average</option>
                    <option value={2}>2 — Below Average</option>
                    <option value={1}>1 — Poor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Title</label>
                  <input
                    type="text"
                    required
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Summary of your experience"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Comment</label>
                  <textarea
                    required
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share build quality, sound, battery, or delivery impressions..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingRev}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {submittingRev ? 'Posting...' : 'Submit Review'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-14 pt-10 border-t border-slate-200">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-6">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
