import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search, X, FileText, Database, Users, Package, UserCircle, Building2,
  Loader2, CornerDownLeft, ArrowUpDown, Compass,
  type LucideIcon,
} from 'lucide-react';
import { searchApi } from '../../api/search.api';
import { searchStaticPages } from './staticPages';
import { useAuth } from '../../hooks/useAuth';
import type { SearchResultItem, SearchCategory, GlobalSearchResult } from '../../types/search.types';

interface Props {
  open:    boolean;
  onClose: () => void;
}

const CATEGORY_META: Record<Exclude<SearchCategory, 'page'>, { label: string; icon: LucideIcon }> = {
  report:   { label: 'Reports',   icon: FileText },
  upload:   { label: 'Uploads',   icon: Database },
  user:     { label: 'Team',      icon: Users },
  product:  { label: 'Products',  icon: Package },
  customer: { label: 'Customers', icon: UserCircle },
  tenant:   { label: 'Tenants',   icon: Building2 },
};

const CATEGORY_ORDER: (keyof GlobalSearchResult)[] = ['reports', 'uploads', 'customers', 'products', 'users', 'tenants'];
const CATEGORY_KEY: Record<keyof GlobalSearchResult, Exclude<SearchCategory, 'page'>> = {
  reports: 'report', uploads: 'upload', customers: 'customer', products: 'product', users: 'user', tenants: 'tenant',
};

interface Group {
  label: string;
  icon:  LucideIcon;
  items: SearchResultItem[];
}

const MIN_QUERY_LEN = 2;
const DEBOUNCE_MS   = 300;

const CommandPalette = ({ open, onClose }: Props) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin      = user?.role === 'admin';
  const isSuperAdmin = !!user?.isSuperAdmin;

  const [query, setQuery]           = useState('');
  const [serverResults, setServer]  = useState<GlobalSearchResult | null>(null);
  const [loading, setLoading]       = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset on open, autofocus the input.
  useEffect(() => {
    if (!open) return;
    setQuery(''); setServer(null); setSelectedIndex(0); setLoading(false);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  // Debounced server search — static pages resolve instantly below, no debounce needed for those.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < MIN_QUERY_LEN) { setServer(null); setLoading(false); return; }

    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await searchApi.search(q);
        setServer(res.data.data);
      } catch {
        setServer(null);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(t);
  }, [query, open]);

  const groups: Group[] = useMemo(() => {
    const list: Group[] = [];

    const pageResults = searchStaticPages(query, { isAdmin, isSuperAdmin });
    if (pageResults.length) list.push({ label: 'Go to', icon: Compass, items: pageResults });

    if (serverResults) {
      for (const key of CATEGORY_ORDER) {
        const items = serverResults[key];
        if (items.length) {
          const catKey = CATEGORY_KEY[key];
          list.push({ label: CATEGORY_META[catKey].label, icon: CATEGORY_META[catKey].icon, items });
        }
      }
    }
    return list;
  }, [query, serverResults, isAdmin, isSuperAdmin]);

  const flatItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => { setSelectedIndex(0); }, [groups.length, query]);

  const go = (item: SearchResultItem) => {
    navigate(item.link);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex((i) => Math.min(i + 1, flatItems.length - 1)); return; }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setSelectedIndex((i) => Math.max(i - 1, 0)); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      const item = flatItems[selectedIndex];
      if (item) go(item);
    }
  };

  const hasQuery   = query.trim().length > 0;
  const tooShort   = hasQuery && query.trim().length < MIN_QUERY_LEN;
  const noResults  = hasQuery && !tooShort && !loading && flatItems.length === 0;

  let runningIndex = -1;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-gray-900/40 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-1/2 top-[12vh] -translate-x-1/2 z-[101] w-full max-w-xl px-4"
          >
            <div className="bg-white rounded-2xl shadow-lift border border-gray-200 overflow-hidden">
              {/* Input */}
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-100">
                <Search className="w-4 h-4 text-gray-400 shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Search reports, uploads, team, products, customers…"
                  aria-label="Global search"
                  className="flex-1 min-w-0 text-sm text-gray-900 placeholder-gray-400 focus:outline-none bg-transparent"
                />
                {loading && <Loader2 className="w-4 h-4 text-gray-300 animate-spin shrink-0" />}
                <button onClick={onClose} aria-label="Close search" className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Results */}
              <div className="max-h-[60vh] overflow-y-auto py-2">
                {!hasQuery && (
                  <p className="px-4 py-8 text-center text-sm text-gray-400">
                    Type to search across your workspace, or jump to a page.
                  </p>
                )}
                {tooShort && (
                  <p className="px-4 py-8 text-center text-sm text-gray-400">Keep typing…</p>
                )}
                {noResults && (
                  <p className="px-4 py-8 text-center text-sm text-gray-400">No results for &ldquo;{query}&rdquo;</p>
                )}

                {groups.map((group) => {
                  const GroupIcon = group.icon;
                  return (
                    <div key={group.label} className="mb-1 last:mb-0">
                      <p className="px-4 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{group.label}</p>
                      {group.items.map((item) => {
                        runningIndex += 1;
                        const idx = runningIndex;
                        const active = idx === selectedIndex;
                        const ItemIcon = item.icon ?? GroupIcon;
                        return (
                          <button
                            key={item.id}
                            onClick={() => go(item)}
                            onMouseEnter={() => setSelectedIndex(idx)}
                            className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${active ? 'bg-indigo-50' : 'hover:bg-gray-50'}`}
                          >
                            <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-indigo-100' : 'bg-gray-100'}`}>
                              <ItemIcon className={`w-4 h-4 ${active ? 'text-indigo-600' : 'text-gray-500'}`} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-gray-900 truncate">{item.title}</span>
                              {item.subtitle && <span className="block text-xs text-gray-400 truncate">{item.subtitle}</span>}
                            </span>
                            {active && <CornerDownLeft className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Footer hints */}
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-gray-100 bg-gray-50 text-[11px] text-gray-400">
                <span className="flex items-center gap-1.5"><ArrowUpDown className="w-3 h-3" /> Navigate</span>
                <span className="flex items-center gap-1.5"><CornerDownLeft className="w-3 h-3" /> Select</span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 rounded border border-gray-200 bg-white font-mono text-[10px]">Esc</kbd> Close
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default CommandPalette;
