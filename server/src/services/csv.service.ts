import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import type { IUploadColumn } from '../models/Upload.model';

// ── Types ─────────────────────────────────────────────────────────

export interface CsvParseResult {
  rowCount:    number;
  columnCount: number;
  columns:     IUploadColumn[];
  preview:     Record<string, string>[];
}

// ── Column type inference ─────────────────────────────────────────

const DATE_RE   = /^\d{4}-\d{2}-\d{2}(T|\s|$)/;
const NUMBER_RE = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;   // handles JS scientific notation
const BOOL_RE   = /^(true|false|yes|no|1|0)$/i;

const inferType = (values: string[]): IUploadColumn['dataType'] => {
  const nonEmpty = values.filter(v => v.trim() !== '');
  if (nonEmpty.length === 0) return 'unknown';
  if (nonEmpty.every(v => NUMBER_RE.test(v.trim()))) return 'number';
  if (nonEmpty.every(v => DATE_RE.test(v.trim())))   return 'date';
  if (nonEmpty.every(v => BOOL_RE.test(v.trim())))   return 'boolean';
  return 'string';
};

// ── File type detection ───────────────────────────────────────────

const detectFileType = (fileName?: string): 'xlsx' | 'csv' => {
  if (!fileName) return 'csv';
  const ext = fileName.split('.').pop()?.toLowerCase();
  return (ext === 'xlsx' || ext === 'xls') ? 'xlsx' : 'csv';
};

// ── ExcelJS cell → string ─────────────────────────────────────────

const cellToString = (cell: ExcelJS.Cell): string => {
  if (cell.value === null || cell.value === undefined) return '';
  if (cell.type === ExcelJS.ValueType.Date) {
    const d = cell.value as Date;
    if (d instanceof Date && !Number.isNaN(d.getTime())) {
      return d.toISOString().split('T')[0];
    }
  }
  if (cell.type === ExcelJS.ValueType.Formula) {
    const f = cell.value as ExcelJS.CellFormulaValue;
    if (f.result instanceof Date) return f.result.toISOString().split('T')[0];
    return String(f.result ?? '');
  }
  if (typeof cell.value === 'object' && cell.value !== null && 'richText' in cell.value) {
    return (cell.value as ExcelJS.CellRichTextValue).richText.map(rt => rt.text).join('');
  }
  return String(cell.value);
};

// ── Core Excel parser ─────────────────────────────────────────────

interface RawParsed {
  rows:    Record<string, string>[];
  headers: string[];
}

const parseExcelBuffer = async (buffer: Buffer): Promise<RawParsed> => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error('Excel file has no sheets — cannot analyze an empty workbook');

  const headers: string[] = [];
  const rows: Record<string, string>[] = [];
  let headerRowIndex = -1;

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (headerRowIndex === -1) {
      headerRowIndex = rowNumber;
      row.eachCell({ includeEmpty: true }, (cell, colIdx) => {
        headers[colIdx - 1] = cellToString(cell).trim() || `Column${colIdx}`;
      });
      return;
    }
    const record: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      record[headers[i]] = cellToString(row.getCell(i + 1));
    }
    if (Object.values(record).some(v => v.trim() !== '')) rows.push(record);
  });

  if (headers.length === 0) throw new Error('Excel sheet appears to be empty — no headers found');
  return { rows, headers };
};

// ── CSV core parser ───────────────────────────────────────────────

const parseCsvRaw = (buffer: Buffer): RawParsed => {
  const csv = buffer.toString('utf-8');
  type Row = Record<string, string>;
  const result = Papa.parse<Row>(csv, {
    header:          true,
    skipEmptyLines:  true,
    dynamicTyping:   false,
    transformHeader: (h: string) => h.trim(),
  });
  const fatal = (result.errors ?? []).find(
    (e: { type: string }) => e.type === 'Delimiter' || e.type === 'Quotes'
  );
  if (fatal) throw new Error(`CSV parse error: ${(fatal as { message: string }).message}`);
  return {
    rows:    (result.data ?? []) as Row[],
    headers: (result.meta?.fields ?? []) as string[],
  };
};

// ── Public: parse for upload metadata ────────────────────────────

export const parseCsvBuffer = async (buffer: Buffer, fileName?: string): Promise<CsvParseResult> => {
  const { rows, headers } = detectFileType(fileName) === 'xlsx'
    ? await parseExcelBuffer(buffer)
    : parseCsvRaw(buffer);

  const sampleRows = rows.slice(0, 100);
  const columns: IUploadColumn[] = headers.map((name) => {
    const values = sampleRows.map(r => String(r[name] ?? ''));
    return { name, dataType: inferType(values), sample: values.slice(0, 5).filter(v => v.trim() !== '') };
  });

  return { rowCount: rows.length, columnCount: headers.length, columns, preview: rows.slice(0, 5) };
};

// ── Full row parse (used by the analytics engine) ────────────────

export interface ParsedDataset {
  rows:    Record<string, string>[];
  headers: string[];
  columns: IUploadColumn[];
}

export const parseDataset = async (buffer: Buffer, fileName?: string): Promise<ParsedDataset> => {
  const { rows, headers } = detectFileType(fileName) === 'xlsx'
    ? await parseExcelBuffer(buffer)
    : parseCsvRaw(buffer);

  const columns: IUploadColumn[] = headers.map((name) => {
    const values = rows.slice(0, 100).map(r => String(r[name] ?? ''));
    return { name, dataType: inferType(values), sample: values.slice(0, 5).filter(v => v.trim() !== '') };
  });

  return { rows, headers, columns };
};

// ════════════════════════════════════════════════════════════════════
// ── Column Role System ───────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════

export type ColumnRole =
  | 'date' | 'revenue' | 'profit' | 'cost' | 'quantity'
  | 'discount' | 'price' | 'category' | 'region'
  | 'product' | 'customer' | 'salesperson' | 'status' | 'id' | 'numeric' | 'text';

export type Industry =
  | 'retail' | 'finance' | 'healthcare' | 'hr'
  | 'marketing' | 'education' | 'manufacturing' | 'general';

// Patterns ordered most-specific first to avoid shadowing
const ROLE_PATTERNS: [ColumnRole, RegExp][] = [
  ['date',     /\b(date|time|month|year|week|day|period|created|timestamp|order_date|sale_date|transaction)\b/i],
  ['profit',   /\b(profit|margin|net_income|net_profit|gross_profit|profit_margin|ebitda|contribution)\b/i],
  ['revenue',  /\b(revenue|sales|income|turnover|amount|gross|net_sales|sale_amount|order_value|total_sales|total_revenue|total_amount|value|earnings)\b/i],
  ['cost',     /\b(cost|expense|expenditure|cogs|spend|budget|overhead|operating)\b/i],
  ['quantity', /\b(quantity|qty|units|count|volume|pieces|items|sold|stock|inventory)\b/i],
  ['discount', /\b(discount|promo|rebate|reduction|offer|markdown)\b/i],
  ['price',    /\b(price|rate|fee|tariff|unit_price|selling_price|mrp)\b/i],
  ['category', /\b(category|type|segment|class|group|department|division|sector)\b/i],
  ['region',   /\b(region|territory|area|zone|country|state|city|location|branch|market)\b/i],
  ['product',  /\b(product|item|sku|article|goods|merchandise|model|brand)\b/i],
  ['salesperson', /\b(salesperson|sales_rep|sales_person|salesrep|rep|agent|seller|cashier|associate)\b/i],
  ['customer', /\b(customer|client|buyer|account|consumer|user|member)\b/i],
  ['status',   /\b(status|state|stage|phase|condition|flag)\b/i],
  ['id',       /^(id|_id|identifier|key|ref|no|code)$|_id$|_key$/i],
];

export const detectColumnRole = (colName: string, dataType: IUploadColumn['dataType']): ColumnRole => {
  const n = colName.toLowerCase().replace(/[\s_-]+/g, '_');
  for (const [role, pattern] of ROLE_PATTERNS) {
    if (pattern.test(n)) return role;
  }
  if (dataType === 'date')   return 'date';
  if (dataType === 'number') return 'numeric';
  return 'text';
};

export const detectIndustry = (columnNames: string[]): Industry => {
  const text = columnNames.join(' ').toLowerCase();
  if (/patient|diagnosis|treatment|hospital|doctor|medical|prescription|icd/.test(text)) return 'healthcare';
  if (/employee|salary|hire|payroll|attendance|leave|headcount|appraisal/.test(text))    return 'hr';
  if (/campaign|impressions|clicks|ctr|cpc|conversions|leads|acquisition/.test(text))    return 'marketing';
  if (/student|grade|score|course|enrollment|gpa|module|faculty/.test(text))             return 'education';
  if (/production|defect|downtime|machine|shift|batch|yield|assembly/.test(text))        return 'manufacturing';
  if (/portfolio|ticker|stock|bond|fund|asset|liability|equity|nav/.test(text))          return 'finance';
  if (/product|sku|category|inventory|order|supplier|pos/.test(text))                   return 'retail';
  return 'general';
};

// ════════════════════════════════════════════════════════════════════
// ── KPI Computation ──────────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════

export interface KpiEntry {
  label:      string;
  value:      string;   // pre-formatted display string
  raw:        number;
  unit?:      string;
  changeDir?: 'up' | 'down' | 'neutral';
  color?:     string;
}

const fmtNum = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000)     return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000)         return `${(n / 1_000).toFixed(1)}K`;
  return n % 1 === 0 ? n.toString() : n.toFixed(2);
};

const sumCol = (rows: Record<string, string>[], col: string): number =>
  rows.reduce((s, r) => s + (parseFloat(r[col]) || 0), 0);

const topEntry = (
  rows: Record<string, string>[], groupCol: string, valueCol: string
): { key: string; total: number } | null => {
  const agg = new Map<string, number>();
  for (const r of rows) {
    const k = String(r[groupCol] ?? '').trim();
    const v = parseFloat(r[valueCol]);
    if (k && !isNaN(v)) agg.set(k, (agg.get(k) || 0) + v);
  }
  if (!agg.size) return null;
  const [key, total] = [...agg.entries()].sort((a, b) => b[1] - a[1])[0];
  return { key, total };
};

const computeGrowth = (
  rows: Record<string, string>[], valueCol: string, dateCol?: string
): number | null => {
  const ordered = dateCol
    ? [...rows].filter(r => r[dateCol]).sort((a, b) => a[dateCol!].localeCompare(b[dateCol!]))
    : rows;
  if (ordered.length < 4) return null;
  const mid    = Math.floor(ordered.length / 2);
  const first  = sumCol(ordered.slice(0, mid),  valueCol);
  const second = sumCol(ordered.slice(mid),      valueCol);
  if (first <= 0) return null;
  return ((second - first) / first) * 100;
};

export const computeKpis = (
  dataset: ParsedDataset,
  roles:   Record<string, ColumnRole>
): KpiEntry[] => {
  const { rows } = dataset;
  const kpis: KpiEntry[] = [];

  const col = (role: ColumnRole) =>
    Object.entries(roles).find(([, r]) => r === role)?.[0];

  const revenueCol  = col('revenue');
  const profitCol   = col('profit');
  const quantityCol = col('quantity');
  const categoryCol = col('category');
  const regionCol   = col('region');
  const productCol  = col('product');
  const customerCol = col('customer');
  const dateCol     = col('date');

  kpis.push({
    label: 'Total Records',
    value: rows.length.toLocaleString(),
    raw: rows.length,
    color: '#6366F1',
  });

  if (revenueCol) {
    const total = sumCol(rows, revenueCol);
    kpis.push({ label: 'Total Revenue',    value: fmtNum(total),            raw: total, color: '#16A34A' });
    kpis.push({ label: 'Avg Order Value',  value: fmtNum(total / rows.length), raw: total / rows.length, color: '#0891B2' });

    const growth = computeGrowth(rows, revenueCol, dateCol);
    if (growth !== null) {
      kpis.push({
        label: 'Revenue Growth',
        value: `${growth >= 0 ? '+' : ''}${growth.toFixed(1)}%`,
        raw: growth, unit: '%',
        changeDir: growth > 0 ? 'up' : growth < 0 ? 'down' : 'neutral',
        color: growth >= 0 ? '#16A34A' : '#DC2626',
      });
    }

    if (categoryCol) {
      const t = topEntry(rows, categoryCol, revenueCol);
      if (t) kpis.push({ label: 'Top Category', value: t.key, raw: t.total, color: '#7C3AED' });
    }
    if (regionCol) {
      const t = topEntry(rows, regionCol, revenueCol);
      if (t) kpis.push({ label: 'Top Region', value: t.key, raw: t.total, color: '#0891B2' });
    }
    if (productCol) {
      const t = topEntry(rows, productCol, revenueCol);
      if (t) kpis.push({ label: 'Top Product', value: t.key, raw: t.total, color: '#D97706' });
    }
    if (customerCol) {
      const t = topEntry(rows, customerCol, revenueCol);
      if (t) kpis.push({ label: 'Top Customer', value: t.key, raw: t.total, color: '#DB2777' });
    }
  }

  if (profitCol) {
    const tp = sumCol(rows, profitCol);
    kpis.push({
      label: 'Total Profit', value: fmtNum(tp), raw: tp,
      changeDir: tp >= 0 ? 'up' : 'down',
      color: tp >= 0 ? '#16A34A' : '#DC2626',
    });
    if (revenueCol) {
      const tr = sumCol(rows, revenueCol);
      if (tr > 0) {
        const m = (tp / tr) * 100;
        kpis.push({
          label: 'Profit Margin', value: `${m.toFixed(1)}%`, raw: m, unit: '%',
          color: m >= 20 ? '#16A34A' : m >= 10 ? '#F59E0B' : '#DC2626',
        });
      }
    }
  }

  if (quantityCol) {
    const tq = sumCol(rows, quantityCol);
    kpis.push({ label: 'Total Units', value: fmtNum(tq), raw: tq, color: '#0891B2' });
  }

  return kpis.slice(0, 9);
};

// ════════════════════════════════════════════════════════════════════
// ── Advanced business metrics (Phase 8) ──────────────────────────
// ════════════════════════════════════════════════════════════════════

/** Least-squares linear projection of the next point in a numeric series. */
const linearForecast = (values: number[]): number | null => {
  const n = values.length;
  if (n < 3) return null;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  values.forEach((y, x) => { sx += x; sy += y; sxy += x * y; sxx += x * x; });
  const denom = n * sxx - sx * sx;
  if (denom === 0) return null;
  const slope     = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return slope * n + intercept; // value at the next index
};

/**
 * Advanced, opportunistic metrics computed only when the dataset carries the
 * required roles — CLV, basket size, repeat/retention/churn, revenue forecast,
 * customer segmentation, and top salespeople. Returns extra KPIs + charts that
 * buildDataProfile merges into the base profile.
 */
export const computeAdvancedMetrics = (
  dataset: ParsedDataset,
  roles:   Record<string, ColumnRole>
): { kpis: KpiEntry[]; charts: SuggestedChart[] } => {
  const { rows } = dataset;
  const kpis: KpiEntry[] = [];
  const charts: SuggestedChart[] = [];

  const col = (role: ColumnRole) => Object.entries(roles).find(([, r]) => r === role)?.[0];
  const revenueCol     = col('revenue');
  const customerCol    = col('customer');
  const quantityCol    = col('quantity');
  const dateCol        = col('date');
  const salespersonCol = col('salesperson');

  // ── Customer-based metrics ──
  if (customerCol) {
    const orders = new Map<string, { count: number; revenue: number }>();
    for (const r of rows) {
      const k = String(r[customerCol] ?? '').trim();
      if (!k) continue;
      const rev = revenueCol ? (parseFloat(r[revenueCol]) || 0) : 0;
      const e = orders.get(k) ?? { count: 0, revenue: 0 };
      e.count += 1; e.revenue += rev;
      orders.set(k, e);
    }

    const distinct = orders.size;
    if (distinct > 0) {
      const repeat    = [...orders.values()].filter(o => o.count > 1).length;
      const repeatPct = (repeat / distinct) * 100;
      const churn     = 100 - repeatPct;

      kpis.push({ label: 'Repeat Customer %', value: `${repeatPct.toFixed(1)}%`, raw: repeatPct, unit: '%',
        changeDir: repeatPct >= 30 ? 'up' : 'down', color: repeatPct >= 30 ? '#16A34A' : '#F59E0B' });
      kpis.push({ label: 'Retention Rate', value: `${repeatPct.toFixed(1)}%`, raw: repeatPct, unit: '%', color: '#0891B2' });
      kpis.push({ label: 'Churn Rate', value: `${churn.toFixed(1)}%`, raw: churn, unit: '%',
        changeDir: churn <= 50 ? 'up' : 'down', color: churn <= 50 ? '#16A34A' : '#DC2626' });

      if (revenueCol) {
        const totalRev = [...orders.values()].reduce((s, o) => s + o.revenue, 0);
        const clv = totalRev / distinct;
        kpis.push({ label: 'Customer Lifetime Value', value: fmtNum(clv), raw: clv, color: '#7C3AED' });

        // Segment customers into value tiers (top 20% / next 30% / rest).
        const vals   = [...orders.values()].map(o => o.revenue);
        const sorted = [...vals].sort((a, b) => b - a);
        const p20 = sorted[Math.floor(sorted.length * 0.2)] ?? 0;
        const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
        let high = 0, mid = 0, low = 0;
        for (const v of vals) { if (v >= p20) high++; else if (v >= p50) mid++; else low++; }
        charts.push({
          type: 'pie', title: 'Customer Segmentation', xLabel: 'Segment', yLabel: 'Customers',
          data: [
            { name: 'High value', value: high },
            { name: 'Mid value',  value: mid },
            { name: 'Low value',  value: low },
          ].filter(d => d.value > 0),
        });
      }
    }
  }

  // ── Average basket size (items per transaction) ──
  if (quantityCol && rows.length > 0) {
    const basket = sumCol(rows, quantityCol) / rows.length;
    kpis.push({ label: 'Avg Basket Size', value: basket.toFixed(1), raw: basket, unit: 'items', color: '#0891B2' });
  }

  // ── Revenue forecast (linear projection of monthly revenue) ──
  if (dateCol && revenueCol) {
    const monthly = aggByMonth(rows, dateCol, revenueCol);
    if (monthly.length >= 3) {
      const projected = linearForecast(monthly.map(m => m.value));
      if (projected !== null && projected > 0) {
        const last = monthly[monthly.length - 1].value;
        kpis.push({ label: 'Revenue Forecast', value: fmtNum(projected), raw: projected, unit: 'next period',
          changeDir: projected >= last ? 'up' : 'down', color: '#6366F1' });
        charts.push({
          type: 'line', title: 'Revenue Forecast', xLabel: 'Month', yLabel: 'Revenue',
          data: [...monthly, { name: 'Forecast', value: Math.round(projected * 100) / 100 }],
        });
      }
    }
  }

  // ── Top salespeople ──
  if (salespersonCol && revenueCol) {
    charts.push({
      type: 'hbar', title: 'Top Salespeople by Revenue', xLabel: 'Revenue', yLabel: salespersonCol,
      data: aggSum(rows, salespersonCol, revenueCol, 10),
    });
  }

  return { kpis, charts };
};

// ════════════════════════════════════════════════════════════════════
// ── Statistical Profiling Types ──────────────────────────────────
// ════════════════════════════════════════════════════════════════════

export interface NumericStat {
  column: string;
  count:  number;
  min:    number;
  max:    number;
  mean:   number;
  median: number;
  stdDev: number;
  sum:    number;
}

export interface CategoricalStat {
  column:    string;
  distinct:  number;
  topValues: { value: string; count: number }[];
}

export interface DateStat {
  column: string;
  min:    string;
  max:    string;
}

export interface StatAnomaly {
  column:      string;
  rowIndex:    number;
  value:       string;
  expected:    string;
  severity:    'low' | 'medium' | 'high';
  description: string;
}

export interface SuggestedChart {
  type:   'bar' | 'line' | 'pie' | 'area' | 'hbar';
  title:  string;
  xLabel: string;
  yLabel: string;
  data:   Record<string, unknown>[];
}

export interface DataProfile {
  rowCount:         number;
  numericStats:     NumericStat[];
  categoricalStats: CategoricalStat[];
  dateStats:        DateStat[];
  anomalies:        StatAnomaly[];
  charts:           SuggestedChart[];
  kpis:             KpiEntry[];
  industry:         Industry;
  columnRoles:      Record<string, ColumnRole>;
}

// ── Numeric stat helper ───────────────────────────────────────────

const toNum = (v: string): number => parseFloat(v);

const computeNumericStat = (column: string, values: number[]): NumericStat => {
  const sorted  = [...values].sort((a, b) => a - b);
  const count   = values.length;
  const sum     = values.reduce((a, b) => a + b, 0);
  const mean    = sum / count;
  const median  = count % 2 === 0
    ? (sorted[count / 2 - 1] + sorted[count / 2]) / 2
    : sorted[Math.floor(count / 2)];
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / count;
  const stdDev   = Math.sqrt(variance);
  const round    = (n: number) => Math.round(n * 100) / 100;
  return { column, count, min: round(sorted[0]), max: round(sorted[count - 1]), mean: round(mean), median: round(median), stdDev: round(stdDev), sum: round(sum) };
};

// ── Aggregate helpers ─────────────────────────────────────────────

const aggSum = (
  rows: Record<string, string>[], groupCol: string, valueCol: string, topN = 12
): Array<{ name: string; value: number }> => {
  const agg = new Map<string, number>();
  for (const r of rows) {
    const k = String(r[groupCol] ?? '').trim();
    const v = parseFloat(r[valueCol]);
    if (k && !isNaN(v)) agg.set(k, (agg.get(k) || 0) + v);
  }
  return [...agg.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
};

const aggAvg = (
  rows: Record<string, string>[], groupCol: string, valueCol: string, topN = 10
): Array<{ name: string; value: number }> => {
  const sums   = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = String(r[groupCol] ?? '').trim();
    const v = parseFloat(r[valueCol]);
    if (k && !isNaN(v)) {
      sums.set(k,   (sums.get(k)   || 0) + v);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  return [...sums.entries()]
    .map(([name, sum]) => ({ name, value: Math.round((sum / (counts.get(name) || 1)) * 100) / 100 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, topN);
};

const aggByMonth = (
  rows: Record<string, string>[], dateCol: string, valueCol: string
): Array<{ name: string; value: number }> => {
  const map = new Map<string, number>();
  for (const r of rows) {
    const ds = r[dateCol];
    if (!ds || ds.length < 7) continue;
    const month = ds.substring(0, 7);   // YYYY-MM
    const val   = parseFloat(r[valueCol]);
    if (!isNaN(val)) map.set(month, (map.get(month) || 0) + val);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
};

// ════════════════════════════════════════════════════════════════════
// ── buildDataProfile — the intelligence engine ───────────────────
// ════════════════════════════════════════════════════════════════════

export const buildDataProfile = (dataset: ParsedDataset): DataProfile => {
  const { rows, columns } = dataset;

  // 1. Detect roles for every column
  const columnRoles: Record<string, ColumnRole> = {};
  for (const col of columns) {
    columnRoles[col.name] = detectColumnRole(col.name, col.dataType);
  }

  const colByRole = (role: ColumnRole): string | undefined =>
    columns.find(c => columnRoles[c.name] === role)?.name;

  const numericCols = columns.filter(c => c.dataType === 'number').map(c => c.name);
  const stringCols  = columns.filter(c => c.dataType === 'string').map(c => c.name);
  const dateCols    = columns.filter(c => c.dataType === 'date').map(c => c.name);

  // 2. Statistical summaries
  const numericStats: NumericStat[] = numericCols
    .map(col => {
      const values = rows.map(r => toNum(r[col])).filter(n => !Number.isNaN(n));
      return values.length ? computeNumericStat(col, values) : null;
    })
    .filter((s): s is NumericStat => s !== null);

  const categoricalStats: CategoricalStat[] = stringCols.map(col => {
    const counts = new Map<string, number>();
    for (const r of rows) {
      const v = String(r[col] ?? '').trim();
      if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return {
      column: col,
      distinct: counts.size,
      topValues: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([value, count]) => ({ value, count })),
    };
  });

  const dateStats: DateStat[] = dateCols.map(col => {
    const dates = rows.map(r => r[col]).filter(Boolean).sort();
    return { column: col, min: dates[0] ?? '', max: dates[dates.length - 1] ?? '' };
  });

  // 3. Anomaly detection
  const anomalies: StatAnomaly[] = [];

  // Z-score outliers on numeric columns
  for (const stat of numericStats) {
    if (stat.stdDev === 0) continue;
    rows.forEach((r, idx) => {
      const val = toNum(r[stat.column]);
      if (Number.isNaN(val)) return;
      const z = Math.abs((val - stat.mean) / stat.stdDev);
      if (z >= 3) {
        anomalies.push({
          column: stat.column, rowIndex: idx, value: String(val),
          expected: `~${stat.mean} (±${stat.stdDev})`,
          severity: z >= 4 ? 'high' : 'medium',
          description: `${stat.column} value ${val} is ${z.toFixed(1)}σ from the mean`,
        });
      }
    });

    // Business-logic anomalies by role
    const role = columnRoles[stat.column];
    if (role === 'revenue' || role === 'profit' || role === 'cost') {
      const negs = rows.filter(r => toNum(r[stat.column]) < 0).length;
      if (negs > 0) {
        anomalies.push({
          column: stat.column, rowIndex: -1,
          value: `${negs} negative value(s)`, expected: 'Non-negative',
          severity: role === 'revenue' ? 'high' : 'medium',
          description: `${negs} row(s) have negative ${stat.column} — may indicate returns, refunds, or data errors`,
        });
      }
    }
    if (role === 'discount') {
      const high = rows.filter(r => toNum(r[stat.column]) > 50).length;
      if (high > 0) {
        anomalies.push({
          column: stat.column, rowIndex: -1,
          value: `${high} rows with >50% discount`, expected: '≤50%',
          severity: 'medium',
          description: `${high} row(s) have unusually high discounts (>50%) which may erode profitability`,
        });
      }
    }
  }

  // Duplicate row detection
  const seen = new Set<string>();
  let dupCount = 0;
  for (const r of rows) {
    const key = JSON.stringify(r);
    if (seen.has(key)) dupCount++; else seen.add(key);
  }
  if (dupCount > 0) {
    anomalies.push({
      column: 'ALL', rowIndex: -1,
      value: `${dupCount} duplicate row(s)`, expected: 'Unique rows',
      severity: 'low',
      description: `${dupCount} exact duplicate row(s) detected — consider deduplication before drawing conclusions`,
    });
  }

  // 4. Compute KPIs
  const baseKpis = computeKpis(dataset, columnRoles);
  const advanced = computeAdvancedMetrics(dataset, columnRoles);

  // Merge base + advanced KPIs, de-duping by label, capped for the dashboard grid.
  const seenKpi = new Set<string>();
  const kpis = [...baseKpis, ...advanced.kpis]
    .filter(k => (seenKpi.has(k.label) ? false : (seenKpi.add(k.label), true)))
    .slice(0, 15);

  // 5. Industry detection
  const industry = detectIndustry(columns.map(c => c.name));

  // 6. Smart semantic chart generation
  const charts: SuggestedChart[] = [];
  const titlesAdded = new Set<string>();

  const push = (c: SuggestedChart) => {
    if (!titlesAdded.has(c.title) && c.data.length >= 2) {
      charts.push(c);
      titlesAdded.add(c.title);
    }
  };

  const dateCol     = dateCols[0];          // first date column
  const revenueCol  = colByRole('revenue');
  const profitCol   = colByRole('profit');
  const quantityCol = colByRole('quantity');
  const categoryCol = colByRole('category');
  const regionCol   = colByRole('region');
  const productCol  = colByRole('product');
  const customerCol = colByRole('customer');
  const discountCol = colByRole('discount');
  const priceCol    = colByRole('price');

  const primary = revenueCol ?? profitCol ?? numericStats[0]?.column;

  // Priority 1 — time-series (area) of the primary metric
  if (dateCol && primary) {
    push({ type: 'area', title: `${primary} Over Time`, xLabel: 'Month', yLabel: primary, data: aggByMonth(rows, dateCol, primary) });
  }

  // Priority 2 — primary metric by each key categorical dimension
  if (categoryCol && primary) {
    push({ type: 'bar',  title: `${primary} by ${categoryCol}`, xLabel: categoryCol, yLabel: primary, data: aggSum(rows, categoryCol, primary, 12) });
  }
  if (regionCol && primary) {
    push({ type: 'pie',  title: `${primary} by ${regionCol}`,   xLabel: regionCol,   yLabel: primary, data: aggSum(rows, regionCol,   primary, 8) });
  }

  // Priority 3 — top entities (horizontal bar for long names)
  if (productCol && primary && productCol !== categoryCol) {
    push({ type: 'hbar', title: `Top Products by ${primary}`,  xLabel: primary, yLabel: productCol, data: aggSum(rows, productCol, primary, 10) });
  }
  if (customerCol && primary) {
    push({ type: 'hbar', title: `Top Customers by ${primary}`, xLabel: primary, yLabel: customerCol, data: aggSum(rows, customerCol, primary, 10) });
  }

  // Priority 4 — secondary metrics
  if (dateCol && profitCol && profitCol !== primary) {
    push({ type: 'line', title: `${profitCol} Trend`, xLabel: 'Month', yLabel: profitCol, data: aggByMonth(rows, dateCol, profitCol) });
  }
  if (quantityCol && categoryCol) {
    push({ type: 'bar', title: `${quantityCol} by ${categoryCol}`, xLabel: categoryCol, yLabel: quantityCol, data: aggSum(rows, categoryCol, quantityCol, 10) });
  }
  if (discountCol && categoryCol) {
    push({ type: 'bar', title: `Avg ${discountCol} by ${categoryCol}`, xLabel: categoryCol, yLabel: discountCol, data: aggAvg(rows, categoryCol, discountCol, 10) });
  }
  if (priceCol && categoryCol) {
    push({ type: 'bar', title: `Avg ${priceCol} by ${categoryCol}`, xLabel: categoryCol, yLabel: priceCol, data: aggAvg(rows, categoryCol, priceCol, 10) });
  }

  // Priority 5 — distribution pie when no region
  if (!regionCol && categoryCol) {
    const cs = categoricalStats.find(s => s.column === categoryCol);
    if (cs?.topValues.length) {
      push({ type: 'pie', title: `${categoryCol} Distribution`, xLabel: categoryCol, yLabel: 'Count', data: cs.topValues.slice(0, 8).map(t => ({ name: t.value, value: t.count })) });
    }
  }

  // Priority 6 — advanced analytics (revenue forecast, customer segmentation, top salespeople)
  for (const c of advanced.charts) push(c);

  // Fallback: if still no charts, use generic aggregation
  if (charts.length === 0) {
    if (stringCols.length && numericStats.length) {
      const data = aggSum(rows, stringCols[0], numericStats[0].column, 10);
      push({ type: 'bar', title: `${numericStats[0].column} by ${stringCols[0]}`, xLabel: stringCols[0], yLabel: numericStats[0].column, data });
    }
    if (dateCol && numericStats.length) {
      const data = aggByMonth(rows, dateCol, numericStats[0].column);
      if (data.length >= 2) push({ type: 'area', title: `${numericStats[0].column} Over Time`, xLabel: 'Month', yLabel: numericStats[0].column, data });
    }
    if (categoricalStats.length) {
      const cs = categoricalStats[0];
      push({ type: 'pie', title: `${cs.column} Distribution`, xLabel: cs.column, yLabel: 'Count', data: cs.topValues.slice(0, 8).map(t => ({ name: t.value, value: t.count })) });
    }
  }

  return { rowCount: rows.length, numericStats, categoricalStats, dateStats, anomalies: anomalies.slice(0, 50), charts, kpis, industry, columnRoles };
};
