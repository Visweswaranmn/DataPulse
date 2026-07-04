interface Props {
  label?:    string;
  fullPage?: boolean;
}

const Spinner = ({ label }: { label?: string }) => (
  <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
    <span className="w-8 h-8 rounded-full border-[3px] border-gray-200 border-t-indigo-600 animate-spin" />
    {label && <p className="text-sm text-gray-500">{label}</p>}
  </div>
);

const Loader = ({ label = 'Loading…', fullPage = false }: Props) => {
  if (fullPage) {
    return <div className="min-h-[60vh] flex items-center justify-center"><Spinner label={label} /></div>;
  }
  return <div className="flex items-center justify-center py-16"><Spinner label={label} /></div>;
};

/** Shimmering skeleton block (light). */
export const Skeleton = ({ className = '', style }: { className?: string; style?: React.CSSProperties }) => (
  <div className={`skeleton ${className}`} style={style} />
);

/** A grid of skeleton cards for dashboard/list loading states. */
export const SkeletonCards = ({ count = 4, className = '' }: { count?: number; className?: string }) => (
  <div className={className}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="card shadow-soft p-5">
        <Skeleton className="h-3.5 w-24 mb-4" />
        <Skeleton className="h-7 w-16 mb-3" />
        <Skeleton className="h-3 w-32" />
      </div>
    ))}
  </div>
);

export default Loader;
