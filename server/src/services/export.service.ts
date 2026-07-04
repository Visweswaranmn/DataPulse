import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import type { IReportDocument } from '../models/Report.model';

// ── Shared helpers ───────────────────────────────────────────────

const severityColor = (s: string) =>
  s === 'high' ? '#DC2626' : s === 'medium' ? '#F59E0B' : '#0891B2';

type ReportLike = Pick<IReportDocument, 'title' | 'summary' | 'insights' | 'anomalies' | 'charts' | 'kpis' | 'createdAt' | 'tokensUsed'>;

// ── CSV export (server-side) ─────────────────────────────────────

const csvEsc = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const buildReportCsv = (report: ReportLike): string => {
  const rows: string[][] = [['Section', 'Label', 'Value']];
  rows.push(['Report', 'Title', report.title]);
  rows.push(['Report', 'Summary', report.summary ?? '']);
  (report.kpis ?? []).forEach(k => rows.push(['KPI', k.label, k.value]));
  (report.insights ?? []).forEach(i => rows.push(['Insight', i.title, i.description]));
  (report.anomalies ?? []).forEach(a => rows.push(['Anomaly', a.column, `${a.description} (value ${a.value}, expected ${a.expected})`]));
  return rows.map(r => r.map(csvEsc).join(',')).join('\n');
};

// ── PDF export ───────────────────────────────────────────────────
// Streams a PDFKit document — caller pipes the returned doc to res directly.

export const buildReportPdf = (report: ReportLike): PDFKit.PDFDocument => {
  const doc = new PDFDocument({ margin: 50, size: 'A4' });

  // Header
  doc.fontSize(20).fillColor('#111827').font('Helvetica-Bold').text(report.title);
  doc.moveDown(0.2);
  doc.fontSize(9).fillColor('#6B7280').font('Helvetica')
    .text(`Generated ${new Date(report.createdAt).toLocaleString()} · ${report.tokensUsed ? `${report.tokensUsed} AI tokens` : 'Local analysis'}`);
  doc.moveDown(1);

  // Summary
  doc.fontSize(12).fillColor('#334155').font('Helvetica-Bold').text('Executive Summary');
  doc.moveDown(0.3);
  doc.fontSize(10).fillColor('#475569').font('Helvetica').text(report.summary || 'No summary available.', { lineGap: 3 });
  doc.moveDown(1);

  // Insights
  if (report.insights?.length) {
    doc.fontSize(12).fillColor('#334155').font('Helvetica-Bold').text(`AI Insights (${report.insights.length})`);
    doc.moveDown(0.3);
    report.insights.forEach((ins) => {
      doc.fontSize(10).fillColor('#111827').font('Helvetica-Bold').text(`${ins.title}  [${ins.category}]`);
      doc.fontSize(9).fillColor('#475569').font('Helvetica').text(ins.description, { lineGap: 2 });
      doc.fontSize(8).fillColor('#9CA3AF').text(`Confidence: ${Math.round(ins.confidence * 100)}%`);
      doc.moveDown(0.6);
    });
    doc.moveDown(0.4);
  }

  // Anomalies
  doc.fontSize(12).fillColor('#334155').font('Helvetica-Bold').text(`Anomalies (${report.anomalies?.length ?? 0})`);
  doc.moveDown(0.3);
  if (report.anomalies?.length) {
    report.anomalies.forEach((a) => {
      doc.fontSize(10).fillColor(severityColor(a.severity)).font('Helvetica-Bold').text(`${a.column}  [${a.severity.toUpperCase()}]`);
      doc.fontSize(9).fillColor('#475569').font('Helvetica').text(a.description, { lineGap: 2 });
      doc.fontSize(8).fillColor('#9CA3AF').text(`Value: ${a.value}  ·  Expected: ${a.expected}`);
      doc.moveDown(0.6);
    });
  } else {
    doc.fontSize(9).fillColor('#16A34A').text('No anomalies detected in this dataset.');
  }

  doc.moveDown(1.5);
  doc.fontSize(8).fillColor('#9CA3AF').text('DataPulse · AI Analytics Report', { align: 'center' });

  doc.end();
  return doc;
};

/** Buffered variant for attachments (email delivery / scheduling). PDFKit's
 *  stream buffers its chunks until consumed, so collecting after `.end()` is safe. */
export const buildReportPdfBuffer = (report: ReportLike): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const doc = buildReportPdf(report);
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

// ── Excel export ─────────────────────────────────────────────────

export const buildReportExcel = async (report: ReportLike): Promise<ExcelJS.Buffer> => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DataPulse';
  wb.created = new Date();

  // KPIs sheet (first — most prominent)
  if (report.kpis?.length) {
    const kpiSheet = wb.addWorksheet('KPIs');
    kpiSheet.columns = [
      { header: 'Metric',    key: 'label',     width: 24 },
      { header: 'Value',     key: 'value',     width: 18 },
      { header: 'Direction', key: 'changeDir', width: 12 },
    ];
    kpiSheet.getRow(1).font = { bold: true };
    kpiSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } };
    (report.kpis ?? []).forEach((k) => kpiSheet.addRow({ label: k.label, value: k.value, changeDir: k.changeDir ?? '' }));
  }

  // Summary sheet
  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [{ width: 24 }, { width: 90 }];
  summarySheet.addRow(['Report Title', report.title]);
  summarySheet.addRow(['Generated', new Date(report.createdAt).toLocaleString()]);
  summarySheet.addRow(['AI Tokens Used', report.tokensUsed ?? 'N/A (local analysis)']);
  summarySheet.addRow([]);
  summarySheet.addRow(['Executive Summary']);
  summarySheet.getRow(5).font = { bold: true, size: 12 };
  summarySheet.addRow([report.summary || 'No summary available.']);
  summarySheet.getRow(6).alignment = { wrapText: true, vertical: 'top' };
  summarySheet.getRow(1).font = { bold: true };
  summarySheet.getRow(2).font = { bold: true };
  summarySheet.getRow(3).font = { bold: true };

  // Insights sheet
  const insightsSheet = wb.addWorksheet('Insights');
  insightsSheet.columns = [
    { header: 'Title',       key: 'title',       width: 30 },
    { header: 'Category',    key: 'category',    width: 16 },
    { header: 'Description', key: 'description', width: 70 },
    { header: 'Confidence',  key: 'confidence',   width: 14 },
  ];
  insightsSheet.getRow(1).font = { bold: true };
  insightsSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF1FF' } };
  (report.insights ?? []).forEach((ins) => {
    insightsSheet.addRow({
      title: ins.title, category: ins.category, description: ins.description,
      confidence: `${Math.round(ins.confidence * 100)}%`,
    });
  });

  // Anomalies sheet
  const anomaliesSheet = wb.addWorksheet('Anomalies');
  anomaliesSheet.columns = [
    { header: 'Column',      key: 'column',      width: 22 },
    { header: 'Severity',    key: 'severity',    width: 12 },
    { header: 'Value',       key: 'value',       width: 20 },
    { header: 'Expected',    key: 'expected',    width: 20 },
    { header: 'Description', key: 'description', width: 60 },
  ];
  anomaliesSheet.getRow(1).font = { bold: true };
  anomaliesSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1E0' } };
  (report.anomalies ?? []).forEach((a) => {
    anomaliesSheet.addRow({
      column: a.column, severity: a.severity, value: a.value, expected: a.expected, description: a.description,
    });
  });

  // One sheet per chart's raw data, so the underlying numbers are exportable too
  (report.charts ?? []).forEach((chart, i) => {
    const rows = chart.data ?? [];
    if (!rows.length) return;
    const sheet = wb.addWorksheet(`Chart ${i + 1} — ${chart.title}`.slice(0, 31));
    const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
    sheet.columns = keys.map((k) => ({ header: k, key: k, width: 18 }));
    sheet.getRow(1).font = { bold: true };
    rows.forEach((r) => sheet.addRow(r));
  });

  return wb.xlsx.writeBuffer();
};
