import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, LayoutGrid, Plus, Star, Trash2, Check } from 'lucide-react';
import type { DashboardConfig } from '../../types/dashboardConfig.types';

interface Props {
  dashboards:   DashboardConfig[];
  activeId:     string | null;
  onSelect:     (id: string) => void;
  onCreate:     (name: string) => Promise<void> | void;
  onDelete:     (id: string) => void;
  onSetDefault: (id: string) => void;
}

const DashboardSwitcher = ({ dashboards, activeId, onSelect, onCreate, onDelete, onSetDefault }: Props) => {
  const [open, setOpen]         = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName]         = useState('');

  const active = dashboards.find((d) => d._id === activeId) ?? dashboards[0];

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreate(name.trim());
    setName('');
    setCreating(false);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-sm text-gray-700 font-medium shadow-soft transition-colors"
      >
        <LayoutGrid className="w-4 h-4 text-indigo-500" />
        {active?.name ?? 'Dashboard'}
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => { setOpen(false); setCreating(false); }} />
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 top-full mt-2 z-40 w-72 bg-white border border-gray-200 rounded-2xl shadow-lift overflow-hidden"
            >
              <div className="max-h-72 overflow-y-auto py-1.5">
                {dashboards.map((d) => (
                  <div
                    key={d._id}
                    className={`group flex items-center gap-2 px-3 py-2.5 hover:bg-gray-50 transition-colors ${d._id === activeId ? 'bg-indigo-50/60' : ''}`}
                  >
                    <button onClick={() => { onSelect(d._id); setOpen(false); }} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                      {d._id === activeId ? <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> : <span className="w-3.5 shrink-0" />}
                      <span className="text-sm text-gray-800 truncate">{d.name}</span>
                      {d.isDefault && <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />}
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      {!d.isDefault && (
                        <button onClick={() => onSetDefault(d._id)} title="Set as default" aria-label="Set as default"
                          className="p-1 rounded text-gray-400 hover:text-amber-500 transition-colors">
                          <Star className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {dashboards.length > 1 && (
                        <button onClick={() => onDelete(d._id)} title="Delete dashboard" aria-label="Delete dashboard"
                          className="p-1 rounded text-gray-400 hover:text-red-600 transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-gray-100 p-2">
                {creating ? (
                  <form onSubmit={submitCreate} className="flex items-center gap-1.5">
                    <input
                      autoFocus value={name} onChange={(e) => setName(e.target.value)}
                      placeholder="Dashboard name" maxLength={60}
                      className="flex-1 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                    <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors">Add</button>
                  </form>
                ) : (
                  <button
                    onClick={() => setCreating(true)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-indigo-600 hover:bg-indigo-50 font-medium transition-colors"
                  >
                    <Plus className="w-4 h-4" /> New dashboard
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DashboardSwitcher;
