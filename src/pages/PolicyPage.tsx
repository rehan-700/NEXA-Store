import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import type { StorePolicies } from '../types/store';

interface PolicyPageProps {
  title: string;
  policyKey: Exclude<keyof StorePolicies, 'faqItems' | 'contactNote'>;
}

export function PolicyPage({ title, policyKey }: PolicyPageProps) {
  const { settings } = useStore();
  const content = settings.policies[policyKey];

  useEffect(() => {
    document.title = `${title} — ${settings.storeName || 'NEXA Store'}`;
  }, [title, settings.storeName]);

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="pb-6 border-b border-zinc-200">
        <p className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
          {settings.storeName || 'NEXA Store'}
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-zinc-900 tracking-tight">
          {title}
        </h1>
      </div>

      <div className="prose prose-zinc max-w-none text-sm sm:text-base text-zinc-700 leading-relaxed whitespace-pre-line">
        {content}
      </div>

      <div className="pt-8 border-t border-zinc-200 flex flex-wrap gap-4 text-xs text-zinc-500">
        <Link to="/contact" className="underline hover:text-zinc-900">
          Contact Support
        </Link>
        <Link to="/faq" className="underline hover:text-zinc-900">
          Frequently Asked Questions
        </Link>
      </div>
    </main>
  );
}
