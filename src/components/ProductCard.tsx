import { Heart, ShoppingBag, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, getDiscountPercent } from '../lib/format';
import type { Product } from '../types';
import { SmartImage } from './SmartImage';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { navigate, addToCart, wishlist, toggleWishlist, brands } = useStore();
  const discount = getDiscountPercent(product.regularPrice, product.sellingPrice);
  const inWishlist = wishlist.includes(product.id);
  const brandName = brands.find((b) => b.id === product.brandId)?.name || 'OSMSKART';
  const outOfStock = product.stock <= 0;

  const handleBuyNow = () => {
    if (outOfStock) return;
    addToCart(product, { openDrawer: false });
    navigate('/checkout');
  };

  return (
    <article className="group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="w-full h-full block cursor-pointer focus-visible:outline-none"
          aria-label={`View ${product.name}`}
        >
          <SmartImage
            src={product.images[0]}
            alt={product.name}
            fallbackLabel={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={inWishlist ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-3 right-3 p-2 rounded-full border transition-colors cursor-pointer ${
            inWishlist
              ? 'bg-orange-50 border-orange-200 text-orange-600'
              : 'bg-white/90 border-slate-200 text-slate-500 hover:text-slate-900'
          }`}
        >
          <Heart className={`w-4 h-4 ${inWishlist ? 'fill-orange-600' : ''}`} />
        </button>
      </div>

      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
          <span className="truncate font-medium">{brandName}</span>
          <span className="inline-flex items-center gap-1 tabular-nums shrink-0 text-slate-600">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            {product.rating > 0 ? product.rating.toFixed(1) : 'New'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="text-left font-display text-base font-semibold text-slate-900 leading-snug line-clamp-2 hover:text-blue-700 transition-colors cursor-pointer mb-2"
        >
          {product.name}
        </button>

        <div className="flex items-center gap-2 text-xs mb-4">
          <span className={outOfStock ? 'text-rose-700 font-medium' : product.stock <= product.lowStockThreshold ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
            {outOfStock ? 'Out of stock' : product.stock <= product.lowStockThreshold ? `Only ${product.stock} left` : 'In stock'}
          </span>
          {discount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-orange-600 font-semibold tabular-nums">{discount}% off</span>
            </>
          )}
        </div>

        <div className="mt-auto space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-slate-900 tabular-nums font-display">
              {formatINR(product.sellingPrice)}
            </span>
            {product.regularPrice > product.sellingPrice && (
              <span className="text-xs text-slate-400 line-through tabular-nums">
                {formatINR(product.regularPrice)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => addToCart(product)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Add to Cart
            </button>
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleBuyNow}
              className="px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
