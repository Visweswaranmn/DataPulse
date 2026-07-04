// ── Shared, consistent formatting helpers (currency / number / date) ──

/** Compact number: 1_250_000 → "1.3M". */
export const formatCompact = (v: number): string => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000)     return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)         return `${(v / 1_000).toFixed(1)}K`;
  return v % 1 === 0 ? String(v) : v.toFixed(2);
};

/** Thousands-separated number: 1250000 → "1,250,000". */
export const formatNumber = (v: number): string =>
  new Intl.NumberFormat('en-US').format(v);

/** Currency with thousands separators. Defaults to USD to match existing app copy. */
export const formatCurrency = (v: number, currency = 'USD', compact = false): string => {
  if (compact) {
    const symbol = currency === 'USD' ? '$' : currency === 'INR' ? '₹' : '';
    return `${symbol}${formatCompact(v)}`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency, maximumFractionDigits: 0,
  }).format(v);
};

/** Short date: "Jan 5, 2026". */
export const formatDate = (d: string | number | Date): string => {
  const date = new Date(d);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

/** Relative-ish date with time: "Jan 5, 2026, 3:40 PM". */
export const formatDateTime = (d: string | number | Date): string => {
  const date = new Date(d);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
};
