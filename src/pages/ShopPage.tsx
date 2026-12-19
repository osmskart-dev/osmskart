import { useEffect, useState } from 'react';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import type { Product } from '../types';
import { ProductCard } from '../components/ProductCard';

export function ShopPage() {
  const { searchParams, categories, brands, navigate } = useStore();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [brand, setBrand] = useState(searchParams.get('brand') || '');
  const [maxPrice, setMaxPrice] = useState<string>(searchParams.get('maxPrice') || '');
  const [minRating, setMinRating] = useState<string>('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [bestSellerOnly, setBestSellerOnly] = useState(false);
  const [newArrivalOnly, setNewArrivalOnly] = useState(false);
  const [sort, setSort] = useState('popularity');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileFilters, setMobileFilters] = useState(false);

  // Sync URL query params into local filters when navigation changes
  useEffect(() => {
    setSearch(searchParams.get('search') || '');
    setCategory(searchParams.get('category') || '');
    setBrand(searchParams.get('brand') || '');
  }, [searchParams]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (category) params.set('category', category);
    if (brand) params.set('brand', brand);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (minRating) params.set('minRating', minRating);
    if (inStockOnly) params.set('inStock', 'true');
    if (bestSellerOnly) params.set('bestSeller', 'true');
    if (newArrivalOnly) params.set('newArrival', 'true');
    params.set('sort', sort);

    apiRequest<{ products: Product[] }>(`/api/products?${params.toString()}`)
      .then((res) => {
        if (alive) setProducts(res.products);
      })
      .catch(() => {
        if (alive) setProducts([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [search, category, brand, maxPrice, minRating, inStockOnly, bestSellerOnly, newArrivalOnly, sort]);

  const clearFilters = () => {
    setSearch('');
    setCategory('');
    setBrand('');
    setMaxPrice('');
    setMinRating('');
    setInStockOnly(false);
    setBestSellerOnly(false);
    setNewArrivalOnly(false);
    setSort('popularity');
    navigate('/shop');
  };

  const hasFilters = Boolean(
    search || category || brand || maxPrice || minRating || inStockOnly || bestSellerOnly || newArrivalOnly
  );

  const filterPanel = (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-semibold text-slate-900 mb-3">Search</h3>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, SKU, brand..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-900 mb-2.5">Category</h3>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`block w-full text-left px-2.5 py-1.5 text-sm rounded-lg cursor-pointer ${
              category === '' ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={`block w-full text-left px-2.5 py-1.5 text-sm rounded-lg cursor-pointer ${
                category === cat.slug ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-900 mb-2.5">Brand</h3>
        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>{b.name}</option>
          ))}
        </select>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-900 mb-2.5">Maximum Price (₹)</h3>
        <select
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Any price</option>
          <option value="2500">Under ₹2,500</option>
          <option value="5000">Under ₹5,000</option>
          <option value="10000">Under ₹10,000</option>
          <option value="20000">Under ₹20,000</option>
        </select>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-900 mb-2.5">Minimum Rating</h3>
        <select
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">All ratings</option>
          <option value="4.5">4.5 stars &amp; up</option>
          <option value="4">4.0 stars &amp; up</option>
          <option value="3">3.0 stars &amp; up</option>
        </select>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-slate-200">
        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          In stock only
        </label>
        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={bestSellerOnly}
            onChange={(e) => setBestSellerOnly(e.target.checked)}
            className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          Best sellers
        </label>
        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={newArrivalOnly}
            onChange={(e) => setNewArrivalOnly(e.target.checked)}
            className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          New arrivals
        </label>
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={clearFilters}
          className="w-full py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
        >
          Clear All Filters
        </button>
      )}
    </div>
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
            All Products
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {loading ? 'Loading catalog...' : `${products.length} product${products.length === 1 ? '' : 's'} available`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFilters(true)}
            className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
          >
            <Filter className="w-4 h-4" />
            Filters
          </button>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-400 hidden sm:block" />
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="popularity">Sort: Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest First</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-24 bg-slate-50/70 border border-slate-200 rounded-xl p-5">
            {filterPanel}
          </div>
        </aside>

        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-96 bg-slate-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-12 text-center">
              <h2 className="font-display text-lg font-semibold text-slate-900">No matching products</h2>
              <p className="text-sm text-slate-500 mt-1 mb-5">Try adjusting your filters or clearing your search query.</p>
              <button
                type="button"
                onClick={clearFilters}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>

      {mobileFilters && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileFilters(false)} />
          <div className="relative z-10 w-80 max-w-[85vw] bg-white h-full p-6 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-6 pb-3 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">Filter Products</h2>
              <button type="button" onClick={() => setMobileFilters(false)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </main>
  );
}
