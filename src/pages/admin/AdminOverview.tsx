import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { formatINR } from '../../lib/format';
import type { DashboardStats } from '../../types';

const CHART_COLORS = ['#1d4ed8', '#0284c7', '#ea580c', '#16a34a', '#64748b'];

export function AdminOverview() {
  const { adminToken } = useStore();
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiRequest<{ stats: DashboardStats }>(`/api/admin/overview?days=${days}`, {
      token: adminToken,
    })
      .then((res) => {
        if (alive) setStats(res.stats);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [adminToken, days]);

  if (loading || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-slate-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  const kpis = [
    { label: 'Total Revenue', value: formatINR(stats.totalRevenue), accent: 'text-slate-900' },
    { label: 'Total Orders', value: stats.totalOrders, accent: 'text-slate-900' },
    { label: 'Total Products', value: stats.totalProducts, accent: 'text-slate-900' },
    { label: 'Customers', value: stats.totalCustomers, accent: 'text-slate-900' },
    { label: 'Low Stock SKUs', value: stats.lowStockProducts + stats.outOfStockProducts, accent: 'text-amber-700' },
    { label: 'Pending Orders', value: stats.pendingOrders, accent: 'text-blue-700' },
    { label: 'Processing / Packed', value: stats.processingOrders, accent: 'text-slate-900' },
    { label: 'Shipped / Out', value: stats.shippedOrders, accent: 'text-slate-900' },
    { label: 'Delivered Orders', value: stats.deliveredOrders, accent: 'text-emerald-700' },
    { label: 'Cancelled Orders', value: stats.cancelledOrders, accent: 'text-rose-700' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Dashboard Overview</h1>
          <p className="text-sm text-slate-500">Live store metrics, fulfillment status, and sales performance.</p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {[7, 30, 90, 365].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                days === d ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d === 365 ? '1Y' : `${d}D`}
            </button>
          ))}
        </div>
      </div>

      {/* 10 Live KPI Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className={`font-display text-2xl font-bold tabular-nums mt-1.5 ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Daily Sales & Monthly Revenue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-sm font-bold text-slate-900 mb-1">Daily Sales (Last 14 Days)</h2>
          <p className="text-xs text-slate-500 mb-4">Confirmed order revenue in INR</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.dailySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val) || 0)} />
                <Area type="monotone" dataKey="revenue" stroke="#1d4ed8" fill="#dbeafe" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-sm font-bold text-slate-900 mb-1">Monthly Revenue (Last 6 Months)</h2>
          <p className="text-xs text-slate-500 mb-4">Aggregated store revenue excluding cancellations</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val) || 0)} />
                <Bar dataKey="revenue" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Best Sellers, Category Sales, Order Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 lg:col-span-2">
          <h2 className="font-display text-sm font-bold text-slate-900 mb-1">Best-Selling Products (Units Sold)</h2>
          <p className="text-xs text-slate-500 mb-4">All-time cumulative product unit volume</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.bestSellingProducts} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="units" fill="#0f172a" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-sm font-bold text-slate-900 mb-1">Category Revenue Share</h2>
          <p className="text-xs text-slate-500 mb-4">Cumulative catalog sales by department</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats.categorySales} dataKey="revenue" nameKey="category" innerRadius={48} outerRadius={78}>
                  {stats.categorySales.map((entry, idx) => (
                    <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: unknown) => formatINR(Number(val) || 0)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="space-y-1.5 text-xs mt-2">
            {stats.categorySales.map((c, idx) => (
              <li key={c.category} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                  {c.category}
                </span>
                <span className="font-medium text-slate-900 tabular-nums">{formatINR(c.revenue)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Order Statistics */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="font-display text-sm font-bold text-slate-900 mb-3">Order Status Breakdown ({days === 365 ? 'Last 1 Year' : `Last ${days} Days`})</h2>
        {stats.orderBreakdown.length === 0 ? (
          <p className="text-sm text-slate-500">No orders placed in this date range yet. Orders placed via checkout will populate live statistics immediately.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {stats.orderBreakdown.map((row) => (
              <div key={row.status} className="p-3 bg-slate-50 rounded-lg border border-slate-200/70">
                <p className="text-xs text-slate-500">{row.status}</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{row.count}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
