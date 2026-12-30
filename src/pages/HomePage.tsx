import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatINR } from '../lib/format';
import type { Product } from '../types';
import { ProductCard } from '../components/ProductCard';
import { SmartImage } from '../components/SmartImage';
import { ContactUsForm } from '../components/ContactUsForm';

type ShowcaseTab = 'featured' | 'trending' | 'bestSeller' | 'newArrival';

const TESTIMONIALS = [
  {
    name: 'Ananya Deshmukh',
    role: 'Product Designer, Bengaluru',
    quote: 'Ordered the Auralis Studio One headphones on Tuesday morning and had them on my desk by Thursday afternoon with a clean GST invoice.',
  },
  {
    name: 'Rohan Kulkarni',
    role: 'Architect, Pune',
    quote: 'The Nordik desk lamp transformed late-night drawing sessions. Zero glare, solid milled aluminum, and honest pricing without fake flash timers.',
  },
  {
    name: 'Meera Iyer',
    role: 'Operations Lead, Chennai',
    quote: 'Order tracking kept our whole office updated at every stage from packed to out for delivery. Packaging felt genuinely considered.',
  },
];

export function HomePage() {
  const { banners, categories, settings, navigate } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('featured');

  useEffect(() => {
    let alive = true;
    apiRequest<{ products: Product[] }>('/api/products?sort=popularity')
      .then((res) => {
        if (alive) setProducts(res.products);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const heroBanner = banners.find((b) => b.placement === 'hero') || banners[0];
  const promoBanner = banners.find((b) => b.placement === 'promo');

  const showcased = useMemo(() => {
    const filtered = products.filter((p) => p[activeTab]);
    return (filtered.length > 0 ? filtered : products).slice(0, 6);
  }, [products, activeTab]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      map.set(p.categoryId, (map.get(p.categoryId) || 0) + 1);
    }
    return map;
  }, [products]);

  const tabs: { id: ShowcaseTab; label: string }[] = [
    { id: 'featured', label: 'Featured' },
    { id: 'trending', label: 'Trending' },
    { id: 'bestSeller', label: 'Best Sellers' },
    { id: 'newArrival', label: 'New Arrivals' },
  ];

  return (
    <main className="bg-white">
      {/* Hero Section: balanced 2-column split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-4 lg:py-8">
            <p className="text-xs font-semibold text-blue-700 tracking-wide mb-4">
              Direct Retail · Pan-India Express Delivery
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-950 leading-[1.08] mb-5"
              style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.5rem)', textWrap: 'balance' }}
            >
              {heroBanner?.title || 'Everyday engineering, refined for modern living.'}
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-lg mb-8">
              {heroBanner?.subtitle ||
                'Discover studio audio, titanium wearables, compact espresso gear, and commuter carry with verified GST invoicing and easy order tracking.'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(heroBanner?.ctaLink || '/shop')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {heroBanner?.ctaLabel || 'Shop Collection'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/categories')}
                className="px-5 py-3 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Browse Categories
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-slate-100 min-h-[300px] lg:min-h-[440px]">
            <SmartImage
              src={heroBanner?.image || '/src/assets/images/hero_flagship_showcase_1797693757468.jpg'}
              alt="OSMSKART flagship product collection"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Service Guarantee Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-10 pt-8 border-t border-slate-200">
          <div className="flex items-start gap-3">
            <Truck className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Free Shipping Over {formatINR(settings.freeShippingThreshold)}</h2>
              <p className="text-xs text-slate-500 mt-0.5">Tracked dispatch across serviceable Indian PIN codes in ~{settings.estimatedDeliveryDays} days.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Verified Payments &amp; GST Invoices</h2>
              <p className="text-xs text-slate-500 mt-0.5">Server-verified Razorpay checkout plus Cash on Delivery up to {formatINR(settings.codMaxAmount)}.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <RotateCcw className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">7-Day Hassle-Free Returns</h2>
              <p className="text-xs text-slate-500 mt-0.5">Official brand warranties with simple cancellation before shipment.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Showcase Tabs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-100">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Curated Store Picks
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Real inventory prices and live stock availability across every department.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start overflow-x-auto max-w-full">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-96 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {showcased.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            View Complete Catalog
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Categories Grid */}
      <section className="bg-slate-50 border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Shop by Department
              </h2>
              <p className="text-sm text-slate-500 mt-1">Explore focused essentials engineered for everyday performance.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/categories')}
              className="text-sm font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
            >
              All categories
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.slug)}`)}
                className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-md transition-all cursor-pointer"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  <SmartImage
                    src={cat.image}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-display text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {categoryCounts.get(cat.id) || 0} products
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Promotional Split Banner */}
      {promoBanner && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-slate-950 text-white">
            <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center">
              <p className="text-xs font-semibold text-orange-400 mb-3">Limited Seasonal Offer</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug mb-4" style={{ textWrap: 'balance' }}>
                {promoBanner.title}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed mb-7 max-w-md">
                {promoBanner.subtitle}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => navigate(promoBanner.ctaLink)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  {promoBanner.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="lg:col-span-6 min-h-[260px] lg:min-h-[340px]">
              <SmartImage
                src={promoBanner.image}
                alt={promoBanner.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 pt-2">
        <div className="border-t border-slate-200 pt-14">
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight mb-8">
            What Customers Say
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <figure key={t.name} className="bg-slate-50 border border-slate-200/80 rounded-xl p-6 flex flex-col justify-between">
                <blockquote className="text-sm text-slate-700 leading-relaxed mb-5">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption>
                  <p className="text-sm font-semibold text-slate-900">{t.name}</p>
                  <p className="text-xs text-slate-500">{t.role}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Us Query Form */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="border-t border-slate-200 pt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Need Help? Send Us a Query
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Have a question about any product, delivery timeline, or order? Fill out the Contact Us form and your message goes straight to our team at{' '}
              <span className="font-semibold text-slate-900">osmskart@gmail.com</span>.
            </p>
            <div className="pt-2 space-y-1.5 text-sm text-slate-600">
              <p><span className="font-semibold text-slate-900">Direct Email:</span> osmskart@gmail.com</p>
              <p><span className="font-semibold text-slate-900">Fast Reply:</span> We respond promptly to every customer query.</p>
            </div>
          </div>
          <div className="lg:col-span-7">
            <ContactUsForm title="Contact Us" compact />
          </div>
        </div>
      </section>
    </main>
  );
}
