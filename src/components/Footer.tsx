import { useState, type FormEvent } from 'react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function Footer() {
  const { settings, categories, navigate, notify } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const resp = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: { email },
      });
      notify(resp.message, 'success');
      setEmail('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to subscribe.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-slate-800">
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label={settings.storeName}
              className="inline-flex items-center bg-white rounded-xl px-3 py-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <img
                src="/assets/aistudio/Osmskart_Dynamic_Shopping_Logo_7a2a19a7.png"
                alt={settings.storeName}
                className="h-12 w-auto object-contain"
              />
            </button>
            <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
              {settings.tagline}
            </p>
            <div className="text-xs text-slate-400 space-y-1.5 pt-1">
              <p>{settings.businessAddress}</p>
              <p>{settings.supportEmail} · {settings.supportPhone}</p>
              <p className="font-mono text-slate-500">GSTIN: {settings.gstNumber}</p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Categories</h3>
            <ul className="space-y-2.5 text-sm">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.slug)}`)}
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Customer Care</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => navigate('/track')} className="text-slate-400 hover:text-white cursor-pointer">
                  Track Your Order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/account')} className="text-slate-400 hover:text-white cursor-pointer">
                  My Account &amp; Orders
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/about')} className="text-slate-400 hover:text-white cursor-pointer">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/contact')} className="text-slate-400 hover:text-white cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/faq')} className="text-slate-400 hover:text-white cursor-pointer">
                  FAQ
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Stay in the loop</h3>
            <p className="text-sm text-slate-400 mb-4">
              Product launches, seasonal offers, and restock notices sent occasionally.
            </p>
            <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-slate-900 border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Subscribe'}
              </button>
            </form>
            <div className="flex flex-wrap gap-4 pt-5 text-xs text-slate-400">
              {settings.socialLinks.instagram && (
                <a href={settings.socialLinks.instagram} target="_blank" rel="noreferrer" className="hover:text-white">
                  Instagram
                </a>
              )}
              {settings.socialLinks.twitter && (
                <a href={settings.socialLinks.twitter} target="_blank" rel="noreferrer" className="hover:text-white">
                  X
                </a>
              )}
              {settings.socialLinks.facebook && (
                <a href={settings.socialLinks.facebook} target="_blank" rel="noreferrer" className="hover:text-white">
                  Facebook
                </a>
              )}
              {settings.socialLinks.youtube && (
                <a href={settings.socialLinks.youtube} target="_blank" rel="noreferrer" className="hover:text-white">
                  YouTube
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()}{' '}
            <a
              href="/admin"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                navigate('/admin');
              }}
              className="hover:text-slate-300 underline decoration-slate-700 hover:decoration-slate-400 underline-offset-2 transition-colors"
            >
              {settings.storeName}
            </a>
            . All rights reserved.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <button type="button" onClick={() => navigate('/policies/privacy')} className="hover:text-slate-300 cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate('/policies/terms')} className="hover:text-slate-300 cursor-pointer">
              Terms &amp; Conditions
            </button>
            <button type="button" onClick={() => navigate('/policies/shipping')} className="hover:text-slate-300 cursor-pointer">
              Shipping Policy
            </button>
            <button type="button" onClick={() => navigate('/policies/returns')} className="hover:text-slate-300 cursor-pointer">
              Returns &amp; Refunds
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
