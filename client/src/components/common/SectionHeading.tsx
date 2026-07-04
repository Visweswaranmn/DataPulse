import type { LucideIcon } from 'lucide-react';

interface Props {
  icon?:   LucideIcon;
  title:   string;
  count?:  number;
}

/** Clean section label with optional icon + count. */
const SectionHeading = ({ icon: Icon, title, count }: Props) => (
  <div className="flex items-center gap-2 mb-4">
    {Icon && <Icon className="w-[18px] h-[18px] text-gray-400" strokeWidth={1.75} />}
    <h2 className="text-[13px] font-semibold text-gray-700 uppercase tracking-[0.06em]">{title}</h2>
    {count !== undefined && (
      <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full tabular-nums">{count}</span>
    )}
  </div>
);

export default SectionHeading;
