import { useState, type FormEvent } from 'react';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';

export function Navbar() {
  const { path, navigate, settings, cartCount, setCartDrawerOpen, user } = useStore();
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    setMobileOpen(false);
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
  };

  const navLinks = [
    { label: 'Shop', to: '/shop' },
    { label: 'Categories', to: '/categories' },
    { label: 'Track Order', to: '/track' },
    { label: 'Support', to: '/contact' },
    { label: 'Admin', to: '/admin' },
  ];

  const linkClass = (to: string) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
      path === to || (to !== '/' && path.startsWith(to))
        ? 'text-blue-700 underline underline-offset-8 decoration-2'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="sticky top-0 z-40 no-print bg-white/95 backdrop-blur border-b border-slate-200">
      {!promoDismissed && (
        <div className="bg-slate-900 text-slate-100 h-9 px-4 flex items-center justify-center relative text-xs font-medium">
          <p className="truncate pr-6">
            Free express shipping on orders over {formatINR(settings.freeShippingThreshold)} · Use code WELCOME10 for 10% off
          </p>
          <button
            type="button"
            onClick={() => setPromoDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 p-1 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand logo */}
        <button
          type="button"
          onClick={() => navigate('/')}
          aria-label={settings.storeName}
          className="inline-flex items-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <img
            src="/assets/aistudio/Osmskart_Dynamic_Shopping_Logo_7a2a19a7.png"
            alt={settings.storeName}
            className="h-14 w-auto object-contain mix-blend-multiply"
          />
        </button>

        {/* Zone 2: Primary navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {navLinks.map((link) => (
            <button
              key={link.to}
              type="button"
              onClick={() => navigate(link.to)}
              className={`${linkClass(link.to)} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-label="Search products"
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/account')}
            aria-label={user ? 'My account' : 'Sign in'}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>{user ? user.name.split(' ')[0] : 'Account'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
            className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 sm:px-6 lg:px-8 py-3">
          <form onSubmit={handleSearch} className="max-w-3xl mx-auto flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search headphones, smartwatches, espresso makers, SKU..."
                autoFocus
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="p-2 text-slate-500 hover:text-slate-800"
              aria-label="Close search"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
          {navLinks.map((link) => (
            <button
              key={link.to}
              type="button"
              onClick={() => {
                setMobileOpen(false);
                navigate(link.to);
              }}
              className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
            >
              {link.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              navigate('/account');
            }}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
          >
            {user ? `Account (${user.name})` : 'Sign in / Register'}
          </button>
        </div>
      )}
    </div>
  );
}
