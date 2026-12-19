import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import type { Product } from '../types';
import { SmartImage } from '../components/SmartImage';

export function CategoriesPage() {
  const { categories, navigate } = useStore();
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    apiRequest<{ products: Product[] }>('/api/products')
      .then((res) => setProducts(res.products))
      .catch(() => {});
  }, []);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-2xl mb-10">
        <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
          Product Categories
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Browse every department at OSMSKART with live product counts and direct subcategory links.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {categories.map((cat) => {
          const count = products.filter((p) => p.categoryId === cat.id).length;
          return (
            <section
              key={cat.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                <SmartImage src={cat.image} alt={cat.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-6 flex flex-col flex-1">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <h2 className="font-display text-xl font-bold text-slate-900">{cat.name}</h2>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">{count} products</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed mb-5">{cat.description}</p>
                {cat.subcategories.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 mb-6">
                    {cat.subcategories.map((sub, i) => (
                      <span key={sub} className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.slug)}&search=${encodeURIComponent(sub)}`)}
                          className="hover:text-blue-700 hover:underline cursor-pointer"
                        >
                          {sub}
                        </button>
                        {i < cat.subcategories.length - 1 && <span aria-hidden="true">·</span>}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-auto">
                  <button
                    type="button"
                    onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.slug)}`)}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    Shop {cat.name}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
