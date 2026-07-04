import { Skeleton } from './Loader';

/** Row of 4 KPI/stat card skeletons — matches the dashboard StatCard grid. */
export const StatCardsSkeleton = ({ count = 4 }: { count?: number }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="card shadow-soft p-5">
        <div className="flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3 w-20 mb-3" />
            <Skeleton className="h-7 w-14 mb-3" />
            <Skeleton className="h-2.5 w-24" />
          </div>
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        </div>
      </div>
    ))}
  </div>
);

/** A single chart-card placeholder with a faux plot area. */
export const ChartSkeleton = ({ height = 300 }: { height?: number }) => (
  <div className="card shadow-soft p-5">
    <div className="flex items-center gap-2.5 mb-5">
      <Skeleton className="w-8 h-8 rounded-lg" />
      <Skeleton className="h-3.5 w-40" />
    </div>
    <div className="flex items-end gap-2" style={{ height }}>
      {[0.55, 0.8, 0.4, 0.95, 0.65, 0.75, 0.5, 0.85].map((h, i) => (
        <Skeleton key={i} className="flex-1 rounded-t-md" style={{ height: `${h * 100}%` }} />
      ))}
    </div>
  </div>
);

/** Grid of report-card skeletons — matches the Analytics list layout. */
export const ReportGridSkeleton = ({ count = 6 }: { count?: number }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="card shadow-soft p-5">
        <div className="flex items-center justify-between mb-3">
          <Skeleton className="h-6 w-20 rounded-lg" />
        </div>
        <Skeleton className="h-4 w-4/5 mb-2" />
        <Skeleton className="h-3 w-1/3 mb-4" />
        <Skeleton className="h-3 w-full mb-1.5" />
        <Skeleton className="h-3 w-2/3 mb-4" />
        <Skeleton className="h-3 w-24" />
      </div>
    ))}
  </div>
);

/** Full dashboard content skeleton (2-column: main + side). */
export const DashboardContentSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
    <div className="lg:col-span-2 space-y-8">
      <div className="card shadow-soft p-6">
        <Skeleton className="h-3 w-28 mb-3" />
        <Skeleton className="h-5 w-2/3 mb-3" />
        <Skeleton className="h-3 w-full mb-1.5" />
        <Skeleton className="h-3 w-4/5" />
      </div>
      <ChartSkeleton height={220} />
    </div>
    <div className="space-y-8">
      <div className="card shadow-soft p-4 space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
            <div className="flex-1">
              <Skeleton className="h-3 w-3/4 mb-1.5" />
              <Skeleton className="h-2.5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/** Generic stacked-rows skeleton — for tables / lists. */
export const RowsSkeleton = ({ rows = 6 }: { rows?: number }) => (
  <div className="card shadow-soft divide-y divide-gray-100 overflow-hidden">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="px-4 py-3.5 flex items-center gap-4">
        <Skeleton className="w-9 h-9 rounded-lg shrink-0" />
        <div className="flex-1">
          <Skeleton className="h-3.5 w-2/5 mb-2" />
          <Skeleton className="h-2.5 w-1/4" />
        </div>
        <Skeleton className="h-7 w-20 rounded-lg shrink-0" />
      </div>
    ))}
  </div>
);

/** Column-aware table skeleton — matches a header + data rows layout. */
export const TableSkeleton = ({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) => (
  <div className="card shadow-soft overflow-hidden">
    <div className="border-b border-gray-100 px-5 py-3 flex gap-4">
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton key={i} className="h-3 flex-1" style={{ maxWidth: i === 0 ? '28%' : undefined }} />
      ))}
    </div>
    <div className="divide-y divide-gray-100">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="px-5 py-4 flex gap-4 items-center">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-3.5 flex-1" style={{ maxWidth: c === 0 ? '28%' : undefined }} />
          ))}
        </div>
      ))}
    </div>
  </div>
);

/** Billing page skeleton — current-plan card + 3-plan grid. */
export const BillingSkeleton = () => (
  <div className="max-w-5xl mx-auto space-y-8">
    <div className="card shadow-soft p-6">
      <Skeleton className="h-3 w-28 mb-3" />
      <Skeleton className="h-8 w-40 mb-6" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div><Skeleton className="h-3 w-32 mb-2" /><Skeleton className="h-2.5 w-full rounded-full" /></div>
        <div><Skeleton className="h-3 w-32 mb-2" /><Skeleton className="h-2.5 w-full rounded-full" /></div>
      </div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="card shadow-soft p-6">
          <Skeleton className="h-4 w-20 mb-3" />
          <Skeleton className="h-8 w-28 mb-5" />
          {Array.from({ length: 4 }).map((_, j) => <Skeleton key={j} className="h-3 w-full mb-2.5" />)}
          <Skeleton className="h-10 w-full rounded-xl mt-4" />
        </div>
      ))}
    </div>
  </div>
);
