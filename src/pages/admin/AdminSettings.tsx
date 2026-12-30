import { useEffect, useState, type FormEvent } from 'react';
import { Mail, RefreshCw, Trash2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { formatDate, formatDateTime, formatINR } from '../../lib/format';
import type {
  Banner,
  ContactMessage,
  Coupon,
  IntegrationStatus,
  NotificationRecord,
  StoreSettings,
} from '../../types';

export function AdminCoupons() {
  const { adminToken, categories, notify } = useStore();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const [value, setValue] = useState(10);
  const [minOrderAmount, setMinOrderAmount] = useState(1000);
  const [maxDiscount, setMaxDiscount] = useState(1500);
  const [usageLimit, setUsageLimit] = useState(100);
  const [categoryId, setCategoryId] = useState('');

  const load = async () => {
    const res = await apiRequest<{ coupons: Coupon[] }>('/api/admin/coupons', { token: adminToken });
    setCoupons(res.coupons);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [adminToken]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        token: adminToken,
        body: { code, type, value, minOrderAmount, maxDiscount, usageLimit, categoryId },
      });
      setCode('');
      notify('Coupon created.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Coupon creation failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Coupons &amp; Discounts</h1>
        <p className="text-sm text-slate-500">Create percentage or fixed-value promo codes with limits and category targeting.</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-2 md:grid-cols-4 gap-3">
        <input required placeholder="CODE (e.g. FESTIVE15)" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase" />
        <select value={type} onChange={(e) => setType(e.target.value as 'percentage' | 'fixed')} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
          <option value="percentage">Percentage (%)</option>
          <option value="fixed">Fixed Amount (₹)</option>
        </select>
        <input required type="number" min={1} placeholder="Value" value={value} onChange={(e) => setValue(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
        <input type="number" min={0} placeholder="Min order (₹)" value={minOrderAmount} onChange={(e) => setMinOrderAmount(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
        <input type="number" min={0} placeholder="Max discount (₹)" value={maxDiscount} onChange={(e) => setMaxDiscount(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
        <input type="number" min={1} placeholder="Usage limit" value={usageLimit} onChange={(e) => setUsageLimit(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
          Create Coupon
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Min Order</th>
              <th className="px-4 py-3">Usage</th>
              <th className="px-4 py-3">Expires</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {coupons.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-mono font-semibold text-slate-900">{c.code}</td>
                <td className="px-4 py-3 tabular-nums">{c.type === 'percentage' ? `${c.value}%` : formatINR(c.value)}</td>
                <td className="px-4 py-3 tabular-nums">{formatINR(c.minOrderAmount)}</td>
                <td className="px-4 py-3 tabular-nums">{c.usedCount} / {c.usageLimit}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{formatDate(c.expiryDate)}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/coupons/${c.id}`, {
                        method: 'PUT',
                        token: adminToken,
                        body: { active: !c.active },
                      });
                      await load();
                    }}
                    className={`text-xs font-semibold cursor-pointer ${c.active ? 'text-emerald-700' : 'text-slate-400'}`}
                  >
                    {c.active ? 'Active' : 'Disabled'}
                  </button>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/coupons/${c.id}`, { method: 'DELETE', token: adminToken });
                      await load();
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminNotifications() {
  const { adminToken, notify } = useStore();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [newsletterCount, setNewsletterCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{
        notifications: NotificationRecord[];
        contactMessages: ContactMessage[];
        newsletterCount: number;
      }>('/api/admin/notifications', { token: adminToken });
      setNotifications(res.notifications);
      setMessages(res.contactMessages);
      setNewsletterCount(res.newsletterCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inbox.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [adminToken]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Admin Inbox &amp; Alerts</h1>
          <p className="text-sm text-slate-500">
            {messages.length} contact {messages.length === 1 ? 'inquiry' : 'inquiries'} · {unreadCount} unread alerts · {newsletterCount} newsletter subscribers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={async () => {
              await apiRequest('/api/admin/notifications/mark-read', { method: 'POST', token: adminToken });
              notify('Marked all notifications as read.', 'info');
              await load();
            }}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            Mark All Read
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl">
          {error}
        </div>
      )}

      {/* Always-visible Customer Contact Messages (Admin Inbox) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Customer Inbox ({messages.length})
          </h2>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {loading && messages.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading inbox messages...</div>
          ) : messages.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Mail className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">No customer messages yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Messages submitted through the Contact Support page will appear here immediately.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{m.subject || 'Customer Inquiry'}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {m.name} · <span className="text-slate-700 font-medium">{m.email}</span>
                      {m.phone ? <> · <span className="text-slate-700 font-medium">{m.phone}</span></> : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500">{formatDateTime(m.createdAt)}</span>
                    <a
                      href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: ${m.subject || 'Your OSMSKART inquiry'}`)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Reply
                    </a>
                  </div>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed pt-1">{m.message}</p>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Store Alerts &amp; Activity ({notifications.length})
        </h2>
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {loading && notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">Loading alerts...</div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">No alerts yet.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{n.subject}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {n.channel} · {n.recipient} · {formatDateTime(n.createdAt)}
                    {n.dispatched ? ' · Delivered' : ''}
                  </p>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${n.read ? 'text-slate-400' : 'text-blue-700'}`}>
                  {n.read ? 'Read' : 'Unread'}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export function AdminSettings() {
  const { adminToken, notify, refreshBootstrap } = useStore();
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [pinPrefixes, setPinPrefixes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ settings: StoreSettings; banners: Banner[]; integrations: IntegrationStatus }>(
      '/api/admin/settings',
      { token: adminToken }
    )
      .then((res) => {
        setSettings(res.settings);
        setBanners(res.banners);
        setIntegrations(res.integrations);
        setPinPrefixes(res.settings.serviceablePincodesPrefix.join(', '));
      })
      .catch(() => {});
  }, [adminToken]);

  if (!settings) {
    return <div className="h-64 bg-slate-100 rounded-xl animate-pulse" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: {
          ...settings,
          serviceablePincodesPrefix: pinPrefixes.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      await apiRequest('/api/admin/banners', {
        method: 'PUT',
        token: adminToken,
        body: { banners },
      });
      await refreshBootstrap();
      notify('Store settings and banners saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Store Settings &amp; Integrations</h1>
        <p className="text-sm text-slate-500">Manage branding, GST, shipping rules, banners, and gateway configuration status.</p>
      </div>

      {/* Integration Status Panel (no raw secret inputs in UI) */}
      {integrations && (
        <section className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Live Integration Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="font-semibold text-slate-900">Razorpay Gateway</p>
              <p className={`mt-1 font-medium ${integrations.razorpayConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {integrations.razorpayConfigured
                  ? `Connected (${integrations.razorpayKeyIdPreview})`
                  : 'Not configured — set RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in server environment secrets.'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="font-semibold text-slate-900">Admin Access Protection</p>
              <p className="mt-1 font-medium text-slate-700">
                Source: {integrations.adminPasscodeSource === 'env' ? 'Environment Secret (ADMIN_PASSCODE)' : integrations.adminPasscodeSource === 'claimed' ? 'Claimed Admin Password (scrypt hash)' : 'Unconfigured'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="font-semibold text-slate-900">Database Persistence</p>
              <p className={`mt-1 font-medium ${integrations.supabaseConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {integrations.supabaseConfigured
                  ? 'Connected to Supabase PostgreSQL (persistent cloud storage).'
                  : 'Local JSON store active — set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in server env to persist in Supabase.'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <p className="font-semibold text-slate-900">Admin Email &amp; Alerts</p>
              <p className={`mt-1 font-medium ${integrations.emailConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {integrations.emailProvider === 'resend'
                  ? `Connected via Resend API → ${settings.supportEmail}`
                  : integrations.emailProvider === 'smtp'
                    ? `Connected via SMTP → ${settings.supportEmail}`
                    : integrations.emailProvider === 'webhook'
                      ? 'Connected via outbound notification webhook.'
                      : 'Inbox logging only — set RESEND_API_KEY or SMTP_USER & SMTP_PASS in server env to deliver live emails.'}
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">Business &amp; Tax Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Store Name</label>
            <input value={settings.storeName} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GST Number</label>
            <input value={settings.gstNumber} onChange={(e) => setSettings({ ...settings, gstNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Support Email</label>
            <input value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Support Phone</label>
            <input value={settings.supportPhone} onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Business Address</label>
            <input value={settings.businessAddress} onChange={(e) => setSettings({ ...settings, businessAddress: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">Shipping, Tax &amp; Payment Rules</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GST Rate (%)</label>
            <input type="number" min={0} max={28} value={settings.gstRatePercent} onChange={(e) => setSettings({ ...settings, gstRatePercent: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shipping Fee (₹)</label>
            <input type="number" min={0} value={settings.shippingFee} onChange={(e) => setSettings({ ...settings, shippingFee: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Free Ship Threshold (₹)</label>
            <input type="number" min={0} value={settings.freeShippingThreshold} onChange={(e) => setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Delivery Days</label>
            <input type="number" min={1} max={30} value={settings.estimatedDeliveryDays} onChange={(e) => setSettings({ ...settings, estimatedDeliveryDays: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Serviceable PIN Prefixes (comma separated; leave empty for all India)</label>
          <input value={pinPrefixes} onChange={(e) => setPinPrefixes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
        </div>
        <div className="flex flex-wrap gap-6 pt-2 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={settings.codEnabled} onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })} />
            Enable Cash on Delivery (COD)
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={settings.razorpayEnabled} onChange={(e) => setSettings({ ...settings, razorpayEnabled: e.target.checked })} />
            Show Razorpay Option
          </label>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">Homepage Banners</h2>
        {banners.map((b, idx) => (
          <div key={b.id} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <p className="text-xs font-semibold text-slate-500 capitalize">{b.placement} Banner</p>
            <input
              value={b.title}
              onChange={(e) => setBanners((prev) => prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <input
              value={b.subtitle}
              onChange={(e) => setBanners((prev) => prev.map((x, i) => (i === idx ? { ...x, subtitle: e.target.value } : x)))}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
        ))}
      </section>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save Store Settings'}
      </button>
    </form>
  );
}
