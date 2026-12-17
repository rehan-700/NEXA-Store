import { useEffect, useState } from 'react';
import { Mail, Phone, Send } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { submitContactMessage } from '../lib/storeService';
import { getSafeErrorMessage } from '../utils/security';
import { contactFormSchema } from '../utils/validation';

export function ContactPage() {
  const { settings, notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    document.title = `Contact Us — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const parsed = contactFormSchema.safeParse({ name, email, subject, message });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check your form fields.');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactMessage(parsed.data);
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      notify('success', 'Your inquiry has been received.');
    } catch (err) {
      setErrorMsg(getSafeErrorMessage(err, 'Unable to send message right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-5">
          <h1 className="font-display text-3xl font-semibold text-zinc-900 tracking-tight">
            Contact Us
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {settings.policies.contactNote}
          </p>

          {(settings.supportEmail || settings.supportPhone) && (
            <div className="pt-4 space-y-3 border-t border-zinc-200 text-sm text-zinc-700">
              {settings.supportEmail && (
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-zinc-500" />
                  <span>{settings.supportEmail}</span>
                </div>
              )}
              {settings.supportPhone && (
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-zinc-500" />
                  <span>{settings.supportPhone}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
          {sent ? (
            <div className="py-8 text-center space-y-3">
              <h2 className="font-display text-xl font-semibold text-zinc-900">Message sent</h2>
              <p className="text-sm text-zinc-600">
                Thank you for contacting {settings.storeName || 'NEXA Store'}. Our store team can review your inquiry in the admin inbox.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-zinc-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-zinc-700 mb-1">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="block text-xs font-medium text-zinc-700 mb-1">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-zinc-700 mb-1">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Sending...' : 'Send Message'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
