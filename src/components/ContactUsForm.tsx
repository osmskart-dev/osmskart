import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

interface ContactResponse {
  success: boolean;
  emailDelivered?: boolean;
  message: string;
}

interface SubmittedQuerySnapshot {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  emailDelivered: boolean;
  responseMessage: string;
}

export function ContactUsForm({ title = 'Contact Us', compact = false }: { title?: string; compact?: boolean }) {
  const { settings, notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedQuerySnapshot | null>(null);

  const supportEmail = settings.supportEmail || 'osmskart@gmail.com';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiRequest<ContactResponse>('/api/contact', {
        method: 'POST',
        body: { name, email, phone, subject, message },
      });
      notify(res.message, 'success');
      setSubmitted({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        subject: subject.trim() || 'Customer Query',
        message: message.trim(),
        emailDelivered: Boolean(res.emailDelivered),
        responseMessage: res.message,
      });
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to send your query.', 'error');
    } finally {
      setSending(false);
    }
  };

  const buildMailtoHref = (snap: SubmittedQuerySnapshot) => {
    const bodyLines = [
      `Name: ${snap.name}`,
      `Email: ${snap.email}`,
      snap.phone ? `Phone: ${snap.phone}` : '',
      '',
      snap.message,
    ].filter(Boolean);
    return `mailto:${encodeURIComponent(supportEmail)}?subject=${encodeURIComponent(
      `[OSMSKART] ${snap.subject}`
    )}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`bg-white border border-slate-200 rounded-2xl ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'} space-y-4 shadow-sm`}
    >
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
        <p className="text-xs text-slate-500">
          Have a question? Send your query below and our team at <span className="font-medium text-slate-700">{supportEmail}</span> will get back to you.
        </p>
      </div>

      {submitted && (
        <div
          className={`rounded-xl border p-4 space-y-2.5 text-sm ${
            submitted.emailDelivered
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${submitted.emailDelivered ? 'text-emerald-600' : 'text-blue-600'}`} />
            <div className="space-y-1">
              <p className="font-semibold">
                {submitted.emailDelivered
                  ? `Query delivered to ${supportEmail}`
                  : 'Query saved to our support inbox'}
              </p>
              <p className="text-xs opacity-90">{submitted.responseMessage}</p>
            </div>
          </div>
          {!submitted.emailDelivered && (
            <div className="flex flex-wrap items-center gap-2 pt-1 pl-6">
              <a
                href={buildMailtoHref(submitted)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                Also send via email app to {supportEmail}
              </a>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / WhatsApp</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210 (optional)"
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Order inquiry, product question, etc."
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Your Query / Message *</label>
        <textarea
          required
          rows={compact ? 3 : 4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us how we can help you..."
          className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
        />
      </div>

      <button
        type="submit"
        disabled={sending}
        className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
      >
        <Send className="w-4 h-4" />
        {sending ? 'Sending...' : 'Send'}
      </button>
    </form>
  );
}
