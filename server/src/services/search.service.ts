import Report from '../models/Report.model';
import Upload from '../models/Upload.model';
import User from '../models/User.model';
import Tenant from '../models/Tenant.model';

// ── Types ─────────────────────────────────────────────────────────

export type SearchCategory = 'report' | 'upload' | 'user' | 'product' | 'customer' | 'tenant';

export interface SearchResultItem {
  id:        string;
  category:  SearchCategory;
  title:     string;
  subtitle?: string;
  link:      string;
}

export interface GlobalSearchResult {
  reports:   SearchResultItem[];
  uploads:   SearchResultItem[];
  users:     SearchResultItem[];
  products:  SearchResultItem[];
  customers: SearchResultItem[];
  tenants:   SearchResultItem[];
}

const MIN_QUERY_LEN = 2;
const MAX_REPORTS_SCANNED = 200; // dataset-entity search scans report chart data — bounded for cost

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Dataset entity search (Products / Customers) ───────────────────
// There's no standalone Customer/Product collection — those names only
// exist inside uploaded dataset rows. Rather than fabricate a fake entity
// store, this searches the real, already-persisted chart data on ready
// reports (charts titled "Top Products by …" / "Top Customers by …" /
// "Customer Segmentation" carry entity names in their `data[].name` field —
// see csv.service.ts's aggSum/aggAvg helpers). Each match links back to the
// report it was found in.
const searchDatasetEntities = async (
  tenantId: string, rx: RegExp, limit: number
): Promise<{ products: SearchResultItem[]; customers: SearchResultItem[] }> => {
  const reports = await Report.find({ tenantId, status: 'ready' })
    .select('title charts')
    .sort({ createdAt: -1 })
    .limit(MAX_REPORTS_SCANNED)
    .lean();

  const products:  SearchResultItem[] = [];
  const customers: SearchResultItem[] = [];
  const seenProduct  = new Set<string>();
  const seenCustomer = new Set<string>();

  outer:
  for (const r of reports) {
    for (const chart of r.charts ?? []) {
      const isProduct  = /product/i.test(chart.title);
      const isCustomer = /customer/i.test(chart.title);
      if (!isProduct && !isCustomer) continue;

      for (const row of (chart.data ?? []) as Record<string, unknown>[]) {
        const name = typeof row.name === 'string' ? row.name.trim() : null;
        if (!name || !rx.test(name)) continue;
        const value = typeof row.value === 'number' ? row.value : undefined;
        const subtitle = `In "${r.title}"${value !== undefined ? ` · ${value.toLocaleString()}` : ''}`;

        if (isProduct && !seenProduct.has(name) && products.length < limit) {
          seenProduct.add(name);
          products.push({ id: `${r._id}-p-${name}`, category: 'product', title: name, subtitle, link: `/analytics/reports/${r._id}` });
        }
        if (isCustomer && !seenCustomer.has(name) && customers.length < limit) {
          seenCustomer.add(name);
          customers.push({ id: `${r._id}-c-${name}`, category: 'customer', title: name, subtitle, link: `/analytics/reports/${r._id}` });
        }
      }
      if (products.length >= limit && customers.length >= limit) break outer;
    }
  }

  return { products, customers };
};

// ── Global search ────────────────────────────────────────────────

export const globalSearch = async (
  tenantId:     string,
  isSuperAdmin: boolean,
  rawQuery:     string,
  limitPerCategory = 6
): Promise<GlobalSearchResult> => {
  const q = rawQuery.trim();
  const empty: GlobalSearchResult = { reports: [], uploads: [], users: [], products: [], customers: [], tenants: [] };
  if (q.length < MIN_QUERY_LEN) return empty;

  const rx = new RegExp(escapeRegex(q), 'i');

  const [reportDocs, uploadDocs, userDocs, entities, tenantDocs] = await Promise.all([
    Report.find({ tenantId, title: rx })
      .select('title status createdAt').sort({ createdAt: -1 }).limit(limitPerCategory).lean(),
    Upload.find({ tenantId, originalName: rx })
      .select('originalName status createdAt').sort({ createdAt: -1 }).limit(limitPerCategory).lean(),
    User.find({ tenantId, $or: [{ fullName: rx }, { email: rx }] })
      .select('fullName email role').limit(limitPerCategory).lean(),
    searchDatasetEntities(tenantId, rx, limitPerCategory),
    isSuperAdmin
      ? Tenant.find({ $or: [{ name: rx }, { slug: rx }] }).select('name slug plan').limit(limitPerCategory).lean()
      : Promise.resolve([]),
  ]);

  return {
    reports: reportDocs.map(r => ({
      id: r._id.toString(), category: 'report', title: r.title,
      subtitle: `Report · ${r.status}`, link: `/analytics/reports/${r._id}`,
    })),
    uploads: uploadDocs.map(u => ({
      id: u._id.toString(), category: 'upload', title: u.originalName,
      subtitle: `Upload · ${u.status}`, link: '/upload',
    })),
    users: userDocs.map(u => ({
      id: u._id.toString(), category: 'user', title: u.fullName,
      subtitle: `${u.email} · ${u.role}`, link: '/team',
    })),
    tenants: tenantDocs.map(t => ({
      id: t._id.toString(), category: 'tenant', title: t.name,
      subtitle: `${t.slug} · ${t.plan}`, link: '/admin/tenants',
    })),
    products:  entities.products,
    customers: entities.customers,
  };
};
