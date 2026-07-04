import type { MemberRole } from '../../types/team.types';

const META: Record<MemberRole, { label: string; color: string; bg: string }> = {
  admin:  { label: 'Admin',  color: '#4338ca', bg: '#eef2ff' },
  editor: { label: 'Editor', color: '#0e7490', bg: '#ecfeff' },
  viewer: { label: 'Viewer', color: '#475569', bg: '#f1f5f9' },
};

interface Props {
  role: MemberRole;
  size?: 'sm' | 'md';
}

const RoleBadge = ({ role, size = 'md' }: Props) => {
  const m   = META[role] ?? META.viewer;
  const pad = size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center font-semibold rounded-md uppercase tracking-wider ${pad}`}
      style={{ color: m.color, backgroundColor: m.bg }}
    >
      {m.label}
    </span>
  );
};

export default RoleBadge;
