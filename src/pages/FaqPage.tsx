import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function FaqPage() {
  const { settings } = useStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const items = settings.policies.faqItems || [];

  useEffect(() => {
    document.title = `FAQ — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="pb-6 border-b border-zinc-200">
        <p className="text-xs font-medium text-zinc-500 uppercase tracking-wider">Support</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-zinc-900 tracking-tight">
          Frequently Asked Questions
        </h1>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-zinc-600">No FAQ entries configured yet.</p>
      ) : (
        <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl bg-white">
          {items.map((item, idx) => {
            const expanded = openIdx === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenIdx(expanded ? null : idx)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 transition-colors"
                >
                  <span className="font-display text-sm sm:text-base font-medium text-zinc-900">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="px-6 pb-5 text-sm text-zinc-600 leading-relaxed">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
