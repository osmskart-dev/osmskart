import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { downloadCsv, formatINR, parseCsv } from '../../lib/format';
import type { Brand, Category, Product, ProductVariant } from '../../types';
import { SmartImage } from '../../components/SmartImage';

interface ProductFormState {
  id?: string;
  name: string;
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
  featured: boolean;
  trending: boolean;
  bestSeller: boolean;
  newArrival: boolean;
  active: boolean;
}

export function AdminProducts() {
  const { adminToken, notify, refreshBootstrap } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ProductFormState | null>(null);
  const [newImgUrl, setNewImgUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const res = await apiRequest<{ products: Product[]; categories: Category[]; brands: Brand[] }>(
      '/api/admin/products',
      { token: adminToken }
    );
    setProducts(res.products);
    setCategories(res.categories);
    setBrands(res.brands);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [adminToken]);

  const openNew = () => {
    setEditing({
      name: '',
      sku: `OSK-${Math.floor(100 + Math.random() * 899)}`,
      barcode: String(Date.now()).slice(0, 13),
      categoryId: categories[0]?.id || '',
      subcategory: '',
      brandId: brands[0]?.id || '',
      shortDescription: '',
      description: '',
      regularPrice: 2999,
      sellingPrice: 2499,
      stock: 10,
      lowStockThreshold: 5,
      images: [],
      variants: [],
      featured: false,
      trending: false,
      bestSeller: false,
      newArrival: true,
      active: true,
    });
  };

  const openEdit = (p: Product) => {
    setEditing({
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      categoryId: p.categoryId,
      subcategory: p.subcategory,
      brandId: p.brandId,
      shortDescription: p.shortDescription,
      description: p.description,
      regularPrice: p.regularPrice,
      sellingPrice: p.sellingPrice,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      images: [...p.images],
      variants: [...p.variants],
      featured: p.featured,
      trending: p.trending,
      bestSeller: p.bestSeller,
      newArrival: p.newArrival,
      active: p.active,
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        await apiRequest(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          token: adminToken,
          body: editing,
        });
        notify('Product updated.');
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          token: adminToken,
          body: editing,
        });
        notify('Product created.');
      }
      setEditing(null);
      await load();
      await refreshBootstrap();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    try {
      await apiRequest(`/api/admin/products/${p.id}`, { method: 'DELETE', token: adminToken });
      notify('Product deleted.', 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleUploadImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('Upload PNG, JPEG, or WebP images only.', 'error');
      return;
    }
    if (file.size > 800 * 1024) {
      notify('Image must be under 800 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditing((prev) => (prev ? { ...prev, images: [...prev.images, reader.result as string].slice(0, 8) } : prev));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportCsv = () => {
    downloadCsv(
      'osmskart-products.csv',
      ['name', 'sku', 'barcode', 'category', 'subcategory', 'brand', 'regularPrice', 'sellingPrice', 'stock', 'lowStockThreshold', 'active', 'featured', 'shortDescription'],
      products.map((p) => [
        p.name,
        p.sku,
        p.barcode,
        categories.find((c) => c.id === p.categoryId)?.name || '',
        p.subcategory,
        brands.find((b) => b.id === p.brandId)?.name || '',
        p.regularPrice,
        p.sellingPrice,
        p.stock,
        p.lowStockThreshold,
        p.active,
        p.featured,
        p.shortDescription,
      ])
    );
    notify('Products exported to CSV.');
  };

  const handleImportCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length === 0) throw new Error('No rows found in CSV file.');
      const res = await apiRequest<{ importedCount: number }>('/api/admin/products/import', {
        method: 'POST',
        token: adminToken,
        body: { rows },
      });
      notify(`Imported ${res.importedCount} product(s).`);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'CSV import failed.', 'error');
    }
    e.target.value = '';
  };

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Product Management</h1>
          <p className="text-sm text-slate-500">Add, edit, toggle visibility, import, and export catalog products.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleImportCsv} />
          </label>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by product name or SKU..."
        className="w-full max-w-sm px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                      <SmartImage src={p.images[0]} alt={p.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate max-w-[240px]">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.featured ? 'Featured' : 'Standard'}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sku}</td>
                <td className="px-4 py-3 text-slate-600">{categories.find((c) => c.id === p.categoryId)?.name || '—'}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  <span className="font-semibold text-slate-900">{formatINR(p.sellingPrice)}</span>
                  <span className="block text-[11px] text-slate-400 line-through">{formatINR(p.regularPrice)}</span>
                </td>
                <td className={`px-4 py-3 text-right tabular-nums font-semibold ${p.stock === 0 ? 'text-rose-700' : p.stock <= p.lowStockThreshold ? 'text-amber-700' : 'text-slate-800'}`}>
                  {p.stock}
                </td>
                <td className="px-4 py-3 text-xs font-medium">
                  <span className={p.active ? 'text-emerald-700' : 'text-slate-400'}>
                    {p.active ? 'Active' : 'Hidden'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="p-1.5 text-slate-500 hover:text-blue-700 cursor-pointer"
                    aria-label={`Edit ${p.name}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p)}
                    className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                    aria-label={`Delete ${p.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 overflow-y-auto">
          <form onSubmit={handleSave} className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editing.id ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
                <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SKU *</label>
                <input required value={editing.sku} onChange={(e) => setEditing({ ...editing, sku: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Barcode</label>
                <input value={editing.barcode} onChange={(e) => setEditing({ ...editing, barcode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select value={editing.categoryId} onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
                <select value={editing.brandId} onChange={(e) => setEditing({ ...editing, brandId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Regular Price / MRP (₹)</label>
                <input required type="number" min={1} value={editing.regularPrice} onChange={(e) => setEditing({ ...editing, regularPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Price (₹)</label>
                <input required type="number" min={1} value={editing.sellingPrice} onChange={(e) => setEditing({ ...editing, sellingPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Quantity</label>
                <input type="number" min={0} value={editing.stock} onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Low-Stock Alert Threshold</label>
                <input type="number" min={0} value={editing.lowStockThreshold} onChange={(e) => setEditing({ ...editing, lowStockThreshold: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description</label>
                <input value={editing.shortDescription} onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Description</label>
                <textarea rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
            </div>

            {/* Images */}
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <label className="block text-xs font-semibold text-slate-700">Product Images</label>
              <div className="flex flex-wrap gap-2">
                {editing.images.map((img, i) => (
                  <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200">
                    <SmartImage src={img} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, images: editing.images.filter((_, idx) => idx !== i) })}
                      className="absolute top-0.5 right-0.5 bg-slate-900/70 text-white rounded-full p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newImgUrl}
                  onChange={(e) => setNewImgUrl(e.target.value)}
                  placeholder="Paste HTTPS image URL or upload file..."
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newImgUrl.trim()) {
                      setEditing({ ...editing, images: [...editing.images, newImgUrl.trim()].slice(0, 8) });
                      setNewImgUrl('');
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Add URL
                </button>
                <label className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer">
                  Upload
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadImage} />
                </label>
              </div>
            </div>

            {/* Flags */}
            <div className="flex flex-wrap gap-4 border-t border-slate-200 pt-4 text-xs font-medium text-slate-700">
              {(
                [
                  ['active', 'Enabled / Visible'],
                  ['featured', 'Featured'],
                  ['trending', 'Trending'],
                  ['bestSeller', 'Best Seller'],
                  ['newArrival', 'New Arrival'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing[key]}
                    onChange={(e) => setEditing({ ...editing, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer">
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AdminCategories() {
  const { adminToken, notify, refreshBootstrap } = useStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSubs, setCatSubs] = useState('');
  const [catImg, setCatImg] = useState('');
  const [brandName, setBrandName] = useState('');

  const load = async () => {
    const res = await apiRequest<{ categories: Category[]; brands: Brand[] }>('/api/admin/catalog-meta', { token: adminToken });
    setCategories(res.categories);
    setBrands(res.brands);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [adminToken]);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        token: adminToken,
        body: {
          name: catName,
          description: catDesc,
          image: catImg,
          subcategories: catSubs.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      setCatName('');
      setCatDesc('');
      setCatSubs('');
      setCatImg('');
      notify('Category added.');
      await load();
      await refreshBootstrap();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add category.', 'error');
    }
  };

  const handleAddBrand = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/brands', { method: 'POST', token: adminToken, body: { name: brandName } });
      setBrandName('');
      notify('Brand added.');
      await load();
      await refreshBootstrap();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add brand.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Categories &amp; Brands</h1>
        <p className="text-sm text-slate-500">Organize departments, subcategories, banners, and brand filters.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-5">
          <form onSubmit={handleAddCategory} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900">Create Category</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder="Category name" value={catName} onChange={(e) => setCatName(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <input placeholder="Banner image URL (optional)" value={catImg} onChange={(e) => setCatImg(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <input placeholder="Short description" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <input placeholder="Subcategories (comma separated)" value={catSubs} onChange={(e) => setCatSubs(e.target.value)} className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
              Add Category
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {categories.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-sm text-slate-900">{c.name}</p>
                  <p className="text-xs text-slate-500">{c.subcategories.join(' · ') || 'No subcategories'}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/categories/${c.id}`, { method: 'DELETE', token: adminToken });
                    await load();
                    await refreshBootstrap();
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleAddBrand} className="bg-white border border-slate-200 rounded-xl p-5 flex gap-2">
            <input required placeholder="New brand name" value={brandName} onChange={(e) => setBrandName(e.target.value)} className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer">Add</button>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {brands.map((b) => (
              <div key={b.id} className="p-4 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-800">{b.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/brands/${b.id}`, { method: 'DELETE', token: adminToken });
                    await load();
                    await refreshBootstrap();
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
