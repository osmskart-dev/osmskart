import { useEffect, useState, type FormEvent } from 'react';
import { Check, FileDown, Package, Search, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatDateTime, formatINR } from '../lib/format';
import { downloadInvoicePdf } from '../lib/invoice';
import { ORDER_STATUS_LABELS, ORDER_STATUS_SEQUENCE, type Order } from '../types';

export function OrderTrackingPage() {
  const { searchParams, settings } = useStore();
  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [contact, setContact] = useState(searchParams.get('contact') || '');
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchOrder = async (num: string, c: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/track?orderNumber=${encodeURIComponent(num.trim())}&contact=${encodeURIComponent(c.trim())}`
      );
      setOrder(res.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qOrder = searchParams.get('order');
    const qContact = searchParams.get('contact');
    if (qOrder && qContact) {
      setOrderNumber(qOrder);
      setContact(qContact);
      void fetchOrder(qOrder, qContact);
    }
  }, [searchParams]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void fetchOrder(orderNumber, contact);
  };

  const currentIdx = order
    ? order.status === 'CANCELLED'
      ? -1
      : ORDER_STATUS_SEQUENCE.indexOf(order.status)
    : -1;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">Track Your Order</h1>
        <p className="text-sm text-slate-500 mt-1">
          Enter your order number and the email address or 10-digit mobile number used at checkout.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-slate-50 border border-slate-200 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 mb-10"
      >
        <div className="sm:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Order Number</label>
          <input
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="e.g. OSK-2026-1001"
            className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email or Mobile</label>
          <input
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="name@example.com or 9876543210"
            className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-2 flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full h-[42px] inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {loading ? '...' : 'Track'}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700 mb-8">
          {error}
        </div>
      )}

      {order && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500 font-mono">Order {order.orderNumber}</p>
              <h2 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                {ORDER_STATUS_LABELS[order.status]}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Placed on {formatDate(order.createdAt)} · Est. delivery {formatDate(order.estimatedDelivery)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadInvoicePdf(order, settings)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer self-start"
            >
              <FileDown className="w-4 h-4" />
              Download Invoice
            </button>
          </div>

          {order.status === 'CANCELLED' ? (
            <div className="flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl">
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-rose-900">This order was cancelled</p>
                <p className="text-xs text-rose-700 mt-0.5">
                  Payment status: {order.paymentStatus}. Reserved stock has been restored.
                </p>
              </div>
            </div>
          ) : (
            <ol className="grid grid-cols-1 sm:grid-cols-7 gap-3">
              {ORDER_STATUS_SEQUENCE.map((step, idx) => {
                const done = idx <= currentIdx;
                const active = idx === currentIdx;
                return (
                  <li key={step} className="flex sm:flex-col items-center gap-3 sm:gap-2 text-left sm:text-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 text-xs font-bold shrink-0 ${
                        done
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'bg-white border-slate-300 text-slate-400'
                      } ${active ? 'ring-4 ring-blue-100' : ''}`}
                    >
                      {done ? <Check className="w-4 h-4" /> : idx + 1}
                    </div>
                    <span className={`text-xs leading-tight ${done ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
                      {ORDER_STATUS_LABELS[step]}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {(order.trackingNumber || order.carrier) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm">
              <div>
                <p className="text-xs text-slate-500">Courier Partner</p>
                <p className="font-semibold text-slate-900">{order.carrier || 'OSMSKART Express'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Tracking Number</p>
                <p className="font-mono font-semibold text-slate-900">{order.trackingNumber || 'Pending'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Estimated Delivery</p>
                <p className="font-semibold text-slate-900">{formatDate(order.estimatedDelivery)}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2 border-t border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Items ({order.items.length})</h3>
              <div className="space-y-3">
                {order.items.map((item) => (
                  <div key={`${item.productId}-${item.variantId || ''}`} className="flex justify-between text-sm">
                    <div className="pr-3">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">Qty {item.quantity} · {formatINR(item.unitPrice)} each</p>
                    </div>
                    <span className="font-semibold tabular-nums">{formatINR(item.lineTotal)}</span>
                  </div>
                ))}
                <div className="pt-3 border-t border-slate-200 flex justify-between font-bold text-slate-900">
                  <span>Total</span>
                  <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Activity Log</h3>
              <ul className="space-y-3 text-xs">
                {[...order.timeline].reverse().map((ev, i) => (
                  <li key={`${ev.timestamp}-${i}`} className="flex gap-3">
                    <Package className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-900">{ORDER_STATUS_LABELS[ev.status]}</p>
                      <p className="text-slate-600">{ev.note}</p>
                      <p className="text-slate-400 mt-0.5">{formatDateTime(ev.timestamp)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
