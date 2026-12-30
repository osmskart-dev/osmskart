import { useEffect, useState, type FormEvent } from 'react';
import {
  Boxes,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  Settings,
  ShoppingCart,
  Store,
  Tag,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { AdminOverview } from './admin/AdminOverview';
import { AdminCategories, AdminProducts } from './admin/AdminCatalog';
import { AdminCustomers, AdminInventory, AdminOrders } from './admin/AdminOperations';
import { AdminCoupons, AdminNotifications, AdminSettings } from './admin/AdminSettings';

type AdminSection =
  | 'overview'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'coupons'
  | 'notifications'
  | 'settings';

export function AdminDashboard() {
  const { adminToken, adminEmail, setAdminSession, logoutAdmin, navigate, notify } = useStore();
  const [section, setSection] = useState<AdminSection>('overview');

  const [bootstrapChecked, setBootstrapChecked] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [email, setEmail] = useState('osmskart@gmail.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (adminToken) return;
    apiRequest<{ setupRequired: boolean; source: string }>('/api/admin/bootstrap-status')
      .then((res) => {
        setSetupRequired(res.setupRequired);
      })
      .catch(() => {})
      .finally(() => setBootstrapChecked(true));
  }, [adminToken]);

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (setupRequired && password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const endpoint = setupRequired ? '/api/admin/claim' : '/api/admin/login';
      const res = await apiRequest<{ token: string; admin: { email: string } }>(endpoint, {
        method: 'POST',
        body: { email, password },
      });
      setAdminSession(res.token, res.admin.email);
      setPassword('');
      setConfirmPassword('');
      notify(setupRequired ? 'Admin password claimed and locked.' : 'Signed in to Admin Console.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!adminToken) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-6 shadow-sm">
          <div className="space-y-4">
            <img
              src="/assets/aistudio/Osmskart_Dynamic_Shopping_Logo_7a2a19a7.png"
              alt="OSMSKART"
              className="h-14 w-auto object-contain mix-blend-multiply"
            />
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-700 rounded-xl shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  {setupRequired ? 'First-Run Admin Setup' : 'Admin Sign In'}
                </h1>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {setupRequired
                    ? 'No ADMIN_PASSCODE environment secret is set yet. Claim your administrator password once — it will be hashed with scrypt on the server and locked immediately.'
                    : 'Enter your administrator password to manage catalog, inventory, orders, and settings.'}
                </p>
              </div>
            </div>
          </div>

          {!bootstrapChecked ? (
            <div className="h-32 bg-slate-100 rounded-lg animate-pulse" />
          ) : (
            <form onSubmit={handleAuth} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {setupRequired ? 'Create Strong Password (min 8 chars)' : 'Admin Password'}
                </label>
                <input
                  required
                  type="password"
                  minLength={setupRequired ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {setupRequired && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              {authError && <p className="text-xs text-rose-600 font-medium">{authError}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {busy ? 'Verifying...' : setupRequired ? 'Claim Admin Access' : 'Sign In to Dashboard'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'notifications', label: 'Inbox & Alerts', icon: Inbox },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 lg:min-h-screen bg-slate-950 text-slate-300 flex flex-col shrink-0 no-print">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="OSMSKART Home"
              className="inline-flex items-center bg-white rounded-lg px-2.5 py-1 cursor-pointer"
            >
              <img
                src="/assets/aistudio/Osmskart_Dynamic_Shopping_Logo_7a2a19a7.png"
                alt="OSMSKART"
                className="h-9 w-auto object-contain"
              />
            </button>
            <p className="text-[11px] text-slate-400">Admin Console</p>
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Store className="w-3.5 h-3.5" />
              Store
            </button>
            <button
              type="button"
              onClick={logoutAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-600/20 hover:bg-rose-600 text-rose-200 hover:text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 p-3 overflow-x-auto lg:overflow-x-visible flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 hidden lg:block space-y-2.5">
          <p className="text-xs text-slate-400 truncate">{adminEmail}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <Store className="w-3.5 h-3.5" />
            View Storefront
          </button>
          <button
            type="button"
            onClick={logoutAdmin}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-rose-600/20 hover:bg-rose-600 text-rose-200 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="hidden lg:flex items-center justify-between px-10 py-3.5 bg-white border-b border-slate-200 no-print">
          <p className="text-xs text-slate-500">
            Signed in as <span className="font-semibold text-slate-900">{adminEmail}</span>
          </p>
          <button
            type="button"
            onClick={logoutAdmin}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
        <div className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10">
          {section === 'overview' && <AdminOverview />}
          {section === 'products' && <AdminProducts />}
          {section === 'categories' && <AdminCategories />}
          {section === 'inventory' && <AdminInventory />}
          {section === 'orders' && <AdminOrders />}
          {section === 'customers' && <AdminCustomers />}
          {section === 'coupons' && <AdminCoupons />}
          {section === 'notifications' && <AdminNotifications />}
          {section === 'settings' && <AdminSettings />}
        </div>
      </div>
    </div>
  );
}
