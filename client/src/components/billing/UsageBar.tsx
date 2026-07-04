interface Props {
  label:   string;
  used:    number;
  limit:   number | null;     // null = unlimited
}

const UsageBar = ({ label, used, limit }: Props) => {
  const isUnlimited = limit === null;
  const pct = isUnlimited ? 0 : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  const color = pct >= 90 ? '#DC2626' : pct >= 70 ? '#F59E0B' : '#4F46E5';

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-gray-500 text-xs">{label}</span>
        <span className="text-gray-700 text-xs font-medium tabular-nums">
          {used}{isUnlimited ? '' : ` / ${limit}`}{isUnlimited && <span className="text-gray-400"> (unlimited)</span>}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: isUnlimited ? '8%' : `${pct}%`, backgroundColor: isUnlimited ? '#16A34A' : color }}
        />
      </div>
    </div>
  );
};

export default UsageBar;
