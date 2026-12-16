import { Link } from 'react-router-dom';

interface BrandLogoProps {
  storeName?: string;
  to?: string;
  compact?: boolean;
}

export function BrandLogo({ storeName = 'NEXA Store', to = '/', compact = false }: BrandLogoProps) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2.5 text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
      aria-label={storeName}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="6" fill="#111827" />
        <path
          d="M8.25 20.5V7.5H10.6L17.4 16.95V7.5H19.75V20.5H17.4L10.6 11.05V20.5H8.25Z"
          fill="#FFFFFF"
        />
        <rect x="17.4" y="7.5" width="2.35" height="2.35" fill="#2563EB" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-semibold tracking-tight text-zinc-900">
          {storeName}
        </span>
      )}
    </Link>
  );
}
