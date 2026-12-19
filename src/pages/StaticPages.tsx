import { useState, type FormEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function AboutPage() {
  const { settings, navigate } = useStore();
  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">About {settings.storeName}</h1>
        <p className="text-base text-slate-600 leading-relaxed mt-3">
          {settings.storeName} was built to take the noise out of online retail. Instead of endless discount popups and questionable knockoffs, we curate reliable consumer electronics, kitchen appliances, workspace lighting, and commuter carry backed by transparent GST invoicing and genuine brand warranties.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-8 border-y border-slate-200">
        <div>
          <p className="font-display text-xl font-bold text-slate-900">Direct &amp; Verified</p>
          <p className="text-sm text-slate-600 mt-1">Every order passes server-side stock and pricing validation before confirmation.</p>
        </div>
        <div>
          <p className="font-display text-xl font-bold text-slate-900">Pan-India Fulfillment</p>
          <p className="text-sm text-slate-600 mt-1">Real-time order progress across 7 clear milestones from placement to doorstep.</p>
        </div>
        <div>
          <p className="font-display text-xl font-bold text-slate-900">GST Compliant</p>
          <p className="text-sm text-slate-600 mt-1">Instant downloadable PDF tax invoices for personal and business purchases.</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => navigate('/shop')}
        className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
      >
        Explore Our Catalog
      </button>
    </main>
  );
}

export function ContactPage() {
  const { settings, notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: { name, email, subject, message },
      });
      notify(res.message);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-5">
          <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight">Contact Support</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Questions about an existing order, bulk business orders, warranty claims, or product specs? Reach out and our Bengaluru team will respond promptly.
          </p>
          <div className="text-sm text-slate-700 space-y-2 pt-3 border-t border-slate-200">
            <p><span className="font-semibold">Email:</span> {settings.supportEmail}</p>
            <p><span className="font-semibold">Phone:</span> {settings.supportPhone}</p>
            <p><span className="font-semibold">Address:</span> {settings.businessAddress}</p>
            <p className="font-mono text-xs text-slate-500 pt-1">GSTIN: {settings.gstNumber}</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Order inquiry, return request, etc." className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
            <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg" />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </main>
  );
}

const FAQS = [
  {
    q: 'How fast is shipping across India?',
    a: 'Orders placed before 2 PM IST typically dispatch the same business day. Metro cities receive deliveries in 2–4 business days via tracked express couriers.',
  },
  {
    q: 'Do you support Cash on Delivery (COD)?',
    a: 'Yes, COD is available across serviceable PIN codes up to the store limit shown at checkout. You can verify your PIN code directly on any product page.',
  },
  {
    q: 'Can I cancel my order after placing it?',
    a: 'Orders can be cancelled directly from your Account → My Orders page before they enter the Shipped stage. Any reserved inventory is restored automatically.',
  },
  {
    q: 'Do orders include a GST tax invoice?',
    a: 'Yes, every order generates an itemized GST invoice downloadable as a PDF immediately after checkout, from Order Tracking, and inside your Account.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="font-display text-3xl font-bold text-slate-900 mb-8">Frequently Asked Questions</h1>
      <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl bg-white overflow-hidden">
        {FAQS.map((item, idx) => (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 cursor-pointer"
            >
              <span className="text-sm font-semibold text-slate-900">{item.q}</span>
              <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${openIdx === idx ? 'rotate-180' : ''}`} />
            </button>
            {openIdx === idx && (
              <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">{item.a}</div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}

const POLICIES: Record<string, { title: string; body: string[] }> = {
  privacy: {
    title: 'Privacy Policy',
    body: [
      'OSMSKART collects only the contact, delivery, and order information required to fulfill purchases, issue GST invoices, and provide post-order support.',
      'Customer passwords are encrypted with salted scrypt hashing on the server and are never stored in plain text or exposed to browser code.',
      'Online payments processed through Razorpay are verified strictly on the server via HMAC signature verification; card and UPI credentials never touch OSMSKART servers.',
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    body: [
      'All listed prices are in Indian Rupees (INR) and inclusive of applicable GST unless explicitly stated otherwise.',
      'Orders are confirmed only after server-side inventory validation and payment verification (or COD confirmation).',
      'OSMSKART reserves the right to cancel duplicate, fraudulent, or unserviceable orders with full refunds for prepaid transactions.',
    ],
  },
  shipping: {
    title: 'Shipping Policy',
    body: [
      'Standard express shipping is free above the store threshold configured at checkout. Orders below that threshold carry a flat shipping fee.',
      'Estimated delivery timelines depend on your PIN code and courier availability. Tracking IDs are added as soon as orders leave our warehouse.',
    ],
  },
  returns: {
    title: 'Return & Refund Policy',
    body: [
      'Eligible products may be returned within 7 days of delivery if unused, in original packaging, and accompanied by the GST invoice.',
      'Orders cancelled prior to shipment release reserved inventory immediately. Approved prepaid refunds are credited back to the original payment method within 5–7 business days.',
    ],
  },
};

export function PolicyPage({ type }: { type: string }) {
  const doc = POLICIES[type] || POLICIES.privacy;
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-5">
      <h1 className="font-display text-3xl font-bold text-slate-900">{doc.title}</h1>
      <div className="space-y-4 text-sm text-slate-600 leading-7 bg-white border border-slate-200 rounded-2xl p-8">
        {doc.body.map((para) => (
          <p key={para}>{para}</p>
        ))}
      </div>
    </main>
  );
}

export function NotFoundPage() {
  const { navigate } = useStore();
  return (
    <main className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
      <p className="font-mono text-sm font-semibold text-blue-700">404</p>
      <h1 className="font-display text-3xl font-bold text-slate-900">Page not found</h1>
      <p className="text-sm text-slate-500">The page you are looking for doesn’t exist or may have moved.</p>
      <div className="pt-3 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Back Home
        </button>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 text-sm font-semibold text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
        >
          Browse Shop
        </button>
      </div>
    </main>
  );
}
