import { useEffect, useState, type FormEvent } from 'react';
import { Download, FileDown, Printer, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { downloadCsv, formatDateTime, formatINR } from '../../lib/format';
import { downloadInvoicePdf } from '../../lib/invoice';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_SEQUENCE,
  type InventoryTransaction,
  type Order,
  type OrderStatus,
  type Product,
  type User,
} from '../../types';

export function AdminInventory() {
  const { adminToken, notify } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [filter, setFilter] = useState<'all' | 'low' | 'oos'>('all');
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [changeQty, setChangeQty] = useState(10);
  const [adjustType, setAdjustType] = useState<'RESTOCK' | 'ADJUSTMENT' | 'RETURN'>('RESTOCK');
  const [reason, setReason] = useState('');

  const load = async () => {
    const res = await apiRequest<{ products: Product[]; transactions: InventoryTransaction[] }>(
      '/api/admin/inventory',
      { token: adminToken }
    );
    setProducts(res.products);
    setTransactions(res.transactions);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [adminToken]);

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    try {
      await apiRequest('/api/admin/inventory/adjust', {
        method: 'POST',
        token: adminToken,
        body: { productId: adjusting.id, change: changeQty, type: adjustType, reason },
      });
      notify(`Updated stock for ${adjusting.sku}.`);
      setAdjusting(null);
      setReason('');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Stock adjustment failed.', 'error');
    }
  };

  const visible = products.filter((p) => {
    if (filter === 'oos') return p.stock === 0;
    if (filter === 'low') return p.stock > 0 && p.stock <= p.lowStockThreshold;
    return true;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Inventory Management</h1>
          <p className="text-sm text-slate-500">SKU-wise stock tracking, low-stock alerts, and movement audit log.</p>
        </div>
        <div className="inline-flex gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['all', 'All SKUs'],
              ['low', 'Low Stock'],
              ['oos', 'Out of Stock'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                filter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3 text-right">Available</th>
              <th className="px-4 py-3 text-right">Alert At</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sku}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{p.stock}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-500">{p.lowStockThreshold}</td>
                <td className="px-4 py-3 text-xs font-semibold">
                  <span className={p.stock === 0 ? 'text-rose-700' : p.stock <= p.lowStockThreshold ? 'text-amber-700' : 'text-emerald-700'}>
                    {p.stock === 0 ? 'Out of stock' : p.stock <= p.lowStockThreshold ? 'Low stock' : 'Healthy'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjusting(p);
                      setChangeQty(10);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    Adjust Stock
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">Inventory Movement History</h2>
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 text-left">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">SKU</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Change</th>
                <th className="px-4 py-2.5 text-right">Balance</th>
                <th className="px-4 py-2.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(tx.createdAt)}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-700">{tx.sku}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-700">{tx.type.replace('_', ' ')}</td>
                  <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${tx.change >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {tx.change >= 0 ? `+${tx.change}` : tx.change}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-900">{tx.newStock}</td>
                  <td className="px-4 py-2.5 text-slate-600">{tx.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {adjusting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form onSubmit={handleAdjust} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">Adjust Stock · {adjusting.sku}</h2>
              <button type="button" onClick={() => setAdjusting(null)} className="text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-slate-600">{adjusting.name} (Current: {adjusting.stock})</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Movement Type</label>
              <select value={adjustType} onChange={(e) => setAdjustType(e.target.value as 'RESTOCK' | 'ADJUSTMENT' | 'RETURN')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                <option value="RESTOCK">Restock (+)</option>
                <option value="RETURN">Customer Return (+)</option>
                <option value="ADJUSTMENT">Manual Adjustment (+/-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity Change (use negative to deduct)</label>
              <input required type="number" value={changeQty} onChange={(e) => setChangeQty(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason</label>
              <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Supplier batch received, audit count, etc." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjusting(null)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">Save Adjustment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AdminOrders() {
  const { adminToken, settings, notify } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('CONFIRMED');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [carrier, setCarrier] = useState('');
  const [note, setNote] = useState('');

  const load = async () => {
    const res = await apiRequest<{ orders: Order[] }>('/api/admin/orders', { token: adminToken });
    setOrders(res.orders);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [adminToken]);

  const openOrder = (o: Order) => {
    setSelected(o);
    setNextStatus(o.status);
    setTrackingNumber(o.trackingNumber || '');
    setCarrier(o.carrier || '');
    setNote('');
  };

  const handleUpdateOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${selected.id}/status`, {
        method: 'PUT',
        token: adminToken,
        body: { status: nextStatus, trackingNumber, carrier, note },
      });
      setSelected(res.order);
      notify(`Order ${res.order.orderNumber} updated to ${ORDER_STATUS_LABELS[nextStatus]}.`);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleExport = () => {
    downloadCsv(
      'osmskart-orders.csv',
      ['orderNumber', 'date', 'customerName', 'email', 'phone', 'city', 'state', 'pincode', 'paymentMethod', 'paymentStatus', 'status', 'totalAmount'],
      orders.map((o) => [
        o.orderNumber,
        o.createdAt,
        o.customerName,
        o.customerEmail,
        o.customerPhone,
        o.shippingAddress.city,
        o.shippingAddress.state,
        o.shippingAddress.pincode,
        o.paymentMethod,
        o.paymentStatus,
        o.status,
        o.totalAmount,
      ])
    );
    notify('Orders exported to CSV.');
  };

  const visible = orders.filter((o) => {
    if (statusFilter && o.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerEmail.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Order Management</h1>
          <p className="text-sm text-slate-500">Update fulfillment stages, manage tracking IDs, and print or download GST invoices.</p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer self-start"
        >
          <Download className="w-3.5 h-3.5" />
          Export Orders CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, customer, email..."
          className="w-full max-w-xs px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          <option value="">All Statuses</option>
          {[...ORDER_STATUS_SEQUENCE, 'CANCELLED' as OrderStatus].map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {visible.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">No orders match the current filter.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 text-left">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{o.orderNumber}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{o.customerName}</p>
                    <p className="text-xs text-slate-500">{o.customerEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{o.paymentMethod} · {o.paymentStatus}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-blue-700">{ORDER_STATUS_LABELS[o.status]}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatINR(o.totalAmount)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openOrder(o)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">Order {selected.orderNumber}</h2>
                <p className="text-xs text-slate-500">{formatDateTime(selected.createdAt)} · {selected.paymentMethod} ({selected.paymentStatus})</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <p className="font-semibold text-slate-900 mb-1">Customer</p>
                <p>{selected.customerName}</p>
                <p>{selected.customerEmail}</p>
                <p>{selected.customerPhone}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 mb-1">Shipping Address</p>
                <p>{selected.shippingAddress.line1}</p>
                <p>{selected.shippingAddress.city}, {selected.shippingAddress.state} - {selected.shippingAddress.pincode}</p>
              </div>
            </div>

            <div className="space-y-1.5 text-sm">
              {selected.items.map((item) => (
                <div key={`${item.productId}-${item.variantId || ''}`} className="flex justify-between">
                  <span>{item.name} × {item.quantity}</span>
                  <span className="tabular-nums font-medium">{formatINR(item.lineTotal)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold pt-2 border-t border-slate-200">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(selected.totalAmount)}</span>
              </div>
            </div>

            <form onSubmit={handleUpdateOrder} className="space-y-3 pt-3 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as OrderStatus)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  {[...ORDER_STATUS_SEQUENCE, 'CANCELLED' as OrderStatus].map((s) => (
                    <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
                  ))}
                </select>
                <input placeholder="Courier partner" value={carrier} onChange={(e) => setCarrier(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input placeholder="Tracking number" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <input placeholder="Status note sent to customer (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => downloadInvoicePdf(selected, settings)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    PDF Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </button>
                </div>
                <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                  Update Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface AdminCustomerRow extends User {
  orderCount: number;
  totalSpent: number;
}

export function AdminCustomers() {
  const { adminToken, notify } = useStore();
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [search, setSearch] = useState('');

  const load = async () => {
    const res = await apiRequest<{ customers: AdminCustomerRow[] }>('/api/admin/customers', { token: adminToken });
    setCustomers(res.customers);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [adminToken]);

  const toggleBlock = async (c: AdminCustomerRow) => {
    await apiRequest(`/api/admin/customers/${c.id}/block`, {
      method: 'PUT',
      token: adminToken,
      body: { blocked: !c.blocked },
    });
    notify(`${c.name} ${c.blocked ? 'activated' : 'blocked'}.`, 'info');
    await load();
  };

  const visible = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Customer Management</h1>
        <p className="text-sm text-slate-500">Registered customer accounts, spending totals, and access controls.</p>
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search customers by name or email..."
        className="w-full max-w-sm px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
      />
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {visible.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">No registered customers yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 text-left">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Total Spent</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.email}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.phone || '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.orderCount}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(c.totalSpent)}</td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span className={c.blocked ? 'text-rose-700' : 'text-emerald-700'}>
                      {c.blocked ? 'Blocked' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void toggleBlock(c)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      {c.blocked ? 'Activate' : 'Block'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
