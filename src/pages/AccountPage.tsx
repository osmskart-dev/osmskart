import { useEffect, useState, type FormEvent } from 'react';
import { FileDown, LogOut, MapPin, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatINR } from '../lib/format';
import { downloadInvoicePdf } from '../lib/invoice';
import { ORDER_STATUS_LABELS, type Address, type CartItem, type Order, type Product, type User } from '../types';
import { ProductCard } from '../components/ProductCard';

type AccountTab = 'orders' | 'profile' | 'addresses' | 'wishlist' | 'security';

export function AccountPage() {
  const {
    user,
    customerToken,
    setCustomerSession,
    updateUserLocal,
    logoutCustomer,
    wishlist,
    recentlyViewed,
    settings,
    navigate,
    notify,
  } = useStore();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);

  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [newAddr, setNewAddr] = useState<Omit<Address, 'id'>>({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    district: '',
    state: '',
    pincode: '',
  });
  const [addingAddr, setAddingAddr] = useState(false);

  useEffect(() => {
    apiRequest<{ products: Product[] }>('/api/products')
      .then((res) => setAllProducts(res.products))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || !customerToken) return;
    setProfileName(user.name);
    setProfilePhone(user.phone || '');
    setNewAddr((prev) => ({ ...prev, fullName: user.name, phone: user.phone || '' }));
    apiRequest<{ orders: Order[] }>('/api/account/orders', { token: customerToken })
      .then((res) => setOrders(res.orders))
      .catch(() => {});
  }, [user, customerToken]);

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setBusy(true);
    try {
      if (authMode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: { email },
        });
        setAuthSuccess(res.message);
      } else if (authMode === 'register') {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
          method: 'POST',
          body: { name, email, phone, password },
        });
        setCustomerSession(res.token, res.user);
        notify('Account created! Welcome to OSMSKART.');
      } else {
        const res = await apiRequest<{ token: string; user: User; cart?: CartItem[] }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setCustomerSession(res.token, res.user, res.cart);
        notify(`Welcome back, ${res.user.name}.`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!user || !customerToken) {
    return (
      <main className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {authMode === 'login'
                ? 'Customer Sign In'
                : authMode === 'register'
                  ? 'Create Your Account'
                  : 'Reset Password'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {authMode === 'forgot'
                ? 'Enter your account email to request a password reset.'
                : 'Manage orders, saved addresses, invoices, and wishlists securely.'}
            </p>
          </div>

          {authMode !== 'forgot' && (
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  authMode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Register
              </button>
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {authMode !== 'forgot' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  required
                  type="password"
                  minLength={authMode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {authError && <p className="text-xs text-rose-600 font-medium">{authError}</p>}
            {authSuccess && <p className="text-xs text-emerald-700 font-medium">{authSuccess}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : authMode === 'login'
                  ? 'Sign In'
                  : authMode === 'register'
                    ? 'Create Account'
                    : 'Request Reset'}
            </button>
          </form>

          <div className="text-center text-xs">
            {authMode === 'login' ? (
              <button
                type="button"
                onClick={() => setAuthMode('forgot')}
                className="text-blue-700 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className="text-blue-700 hover:underline cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: User }>('/api/account/profile', {
        method: 'PUT',
        token: customerToken,
        body: { name: profileName, phone: profilePhone },
      });
      updateUserLocal(res.user);
      notify('Profile updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/account/password', {
        method: 'PUT',
        token: customerToken,
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      notify(res.message);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    const updated = [...user.addresses, { ...newAddr, id: `adr_${Date.now()}` }];
    try {
      const res = await apiRequest<{ user: User }>('/api/account/addresses', {
        method: 'PUT',
        token: customerToken,
        body: { addresses: updated },
      });
      updateUserLocal(res.user);
      setAddingAddr(false);
      notify('Address saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save address.', 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const updated = user.addresses.filter((a) => a.id !== id);
    try {
      const res = await apiRequest<{ user: User }>('/api/account/addresses', {
        method: 'PUT',
        token: customerToken,
        body: { addresses: updated },
      });
      updateUserLocal(res.user);
      notify('Address removed.', 'info');
    } catch {
      notify('Could not remove address.', 'error');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!window.confirm('Cancel this order? Eligible payments will be refunded and reserved stock restored.')) return;
    try {
      const res = await apiRequest<{ order: Order }>(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
        token: customerToken,
        body: { reason: 'Cancelled by customer from account dashboard' },
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      notify(`Order ${res.order.orderNumber} cancelled.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot cancel order.', 'error');
    }
  };

  const wishlistProducts = allProducts.filter((p) => wishlist.includes(p.id));
  const viewedProducts = recentlyViewed
    .map((id) => allProducts.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const tabs: { id: AccountTab; label: string }[] = [
    { id: 'orders', label: `My Orders (${orders.length})` },
    { id: 'profile', label: 'Profile' },
    { id: 'addresses', label: `Addresses (${user.addresses.length})` },
    { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})` },
    { id: 'security', label: 'Password' },
  ];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">{user.name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{user.email}{user.phone ? ` · ${user.phone}` : ''}</p>
        </div>
        <button
          type="button"
          onClick={logoutCustomer}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer self-start"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg mb-8 w-fit max-w-full overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-12 text-center">
              <p className="font-display text-base font-semibold text-slate-900">No orders yet</p>
              <p className="text-sm text-slate-500 mt-1 mb-5">When you place an order, tracking and invoices appear here.</p>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Start Shopping
              </button>
            </div>
          ) : (
            orders.map((order) => {
              const canCancel = ['PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED'].includes(order.status);
              return (
                <article key={order.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-900">{order.orderNumber}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatDate(order.createdAt)} · {ORDER_STATUS_LABELS[order.status]} · {order.paymentMethod} ({order.paymentStatus})
                      </p>
                    </div>
                    <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                      {formatINR(order.totalAmount)}
                    </span>
                  </div>
                  <div className="space-y-2 text-sm">
                    {order.items.map((item) => (
                      <div key={`${item.productId}-${item.variantId || ''}`} className="flex justify-between text-slate-700">
                        <span>{item.name} × {item.quantity}</span>
                        <span className="tabular-nums font-medium">{formatINR(item.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/track?order=${encodeURIComponent(order.orderNumber)}&contact=${encodeURIComponent(order.customerEmail)}`)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      Track Order
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadInvoicePdf(order, settings)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Invoice PDF
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => void handleCancelOrder(order.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">Personal Details</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
            <input
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Save Changes
          </button>
        </form>
      )}

      {tab === 'addresses' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {user.addresses.map((addr) => (
              <div key={addr.id} className="bg-white border border-slate-200 rounded-xl p-5 flex justify-between gap-4">
                <div className="text-sm text-slate-600 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <MapPin className="w-4 h-4 text-blue-700" />
                    {addr.label} · {addr.fullName}
                  </div>
                  <p>{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</p>
                  <p>{addr.city}{addr.district ? `, ${addr.district}` : ''}, {addr.state} - {addr.pincode}</p>
                  <p className="text-xs text-slate-500">{addr.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteAddress(addr.id)}
                  className="p-2 text-slate-400 hover:text-rose-600 self-start cursor-pointer"
                  aria-label="Delete address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {!addingAddr ? (
            <button
              type="button"
              onClick={() => setAddingAddr(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add New Address
            </button>
          ) : (
            <form onSubmit={handleAddAddress} className="max-w-2xl bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900">New Delivery Address</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Label (Home / Office)" value={newAddr.label} onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
                <input required placeholder="Recipient Full Name" value={newAddr.fullName} onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
                <input required placeholder="Mobile Number" value={newAddr.phone} onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
                <input required placeholder="PIN Code" maxLength={6} value={newAddr.pincode} onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value.replace(/\D/g, '') })} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono" />
                <input required placeholder="Address Line 1" value={newAddr.line1} onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
                <input required placeholder="City" value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
                <input required placeholder="State" value={newAddr.state} onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                  Save Address
                </button>
                <button type="button" onClick={() => setAddingAddr(false)} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'wishlist' && (
        <div className="space-y-10">
          {wishlistProducts.length === 0 ? (
            <p className="text-sm text-slate-500">Your wishlist is currently empty.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {viewedProducts.length > 0 && (
            <section className="pt-8 border-t border-slate-200">
              <h2 className="font-display text-xl font-bold text-slate-900 mb-5">Recently Viewed</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {viewedProducts.slice(0, 4).map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'security' && (
        <form onSubmit={handleChangePassword} className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">Change Password</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
            <input
              required
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 8 characters)</label>
            <input
              required
              minLength={8}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Update Password
          </button>
        </form>
      )}
    </main>
  );
}
