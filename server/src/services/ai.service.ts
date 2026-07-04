import { getGemini, GEMINI_MODEL, GEMINI_MAX_OUTPUT_TOKENS } from '../config/gemini';
import logger from '../utils/logger';
import type { DataProfile } from './csv.service';
import type { IInsight, IAnomaly, IChartData } from '../models/Report.model';

// ── Types ─────────────────────────────────────────────────────────

export interface AiAnalysisResult {
  summary:    string;
  insights:   IInsight[];
  anomalies:  IAnomaly[];
  charts:     IChartData[];
  tokensUsed: number;
  prompt:     string;
  source:     'gemini' | 'local-fallback';
}

interface AnalyzeInput {
  fileName:   string;
  profile:    DataProfile;
  columns:    { name: string; dataType: string }[];
  sampleRows: Record<string, string>[];
}

// ── Detect whether a real Gemini key is configured ────────────────

const hasGeminiKey = (): boolean => {
  const key = process.env.GEMINI_API_KEY;
  return !!key && key !== 'your_gemini_api_key' && key.length > 10;
};

// ── Prompt builder ────────────────────────────────────────────────

const SYSTEM_INSTRUCTION = 'You are a precise data analyst that responds only in valid JSON.';

const buildPrompt = (input: AnalyzeInput): string => {
  const { fileName, profile, columns, sampleRows } = input;

  const kpiSection = profile.kpis?.length
    ? profile.kpis.map(k => `- ${k.label}: ${k.value}${k.unit ? ` ${k.unit}` : ''}`).join('\n')
    : '- none computed';

  const rolesSection = profile.columnRoles
    ? Object.entries(profile.columnRoles).map(([col, role]) => `${col}→${role}`).join(', ')
    : 'not detected';

  return `You are a senior ${profile.industry ?? 'business'} analyst. Analyze this ${profile.industry ?? 'business'} dataset and respond ONLY with valid JSON.

DATASET: "${fileName}"
INDUSTRY: ${profile.industry ?? 'general'}
ROWS: ${profile.rowCount}
COLUMNS: ${columns.map(c => `${c.name} (${c.dataType})`).join(', ')}
COLUMN ROLES: ${rolesSection}

PRE-COMPUTED KPIs:
${kpiSection}

NUMERIC SUMMARY:
${profile.numericStats.map(s =>
  `- ${s.column}: min=${s.min}, max=${s.max}, mean=${s.mean}, sum=${s.sum}, stdDev=${s.stdDev}`
).join('\n') || '- none'}

CATEGORICAL SUMMARY:
${profile.categoricalStats.map(s =>
  `- ${s.column}: ${s.distinct} distinct; top: ${s.topValues.slice(0, 5).map(t => `${t.value}(${t.count})`).join(', ')}`
).join('\n') || '- none'}

DATE RANGES:
${profile.dateStats.map(s => `- ${s.column}: ${s.min} to ${s.max}`).join('\n') || '- none'}

ANOMALIES DETECTED:
${profile.anomalies.slice(0, 8).map(a => `- [${a.severity}] ${a.description}`).join('\n') || '- none'}

SAMPLE ROWS (first 5):
${JSON.stringify(sampleRows, null, 2)}

Return a JSON object with EXACTLY this shape — no extra keys, no markdown:
{
  "summary": "2-3 sentence executive summary. Include the most important KPI numbers and a forward-looking observation.",
  "insights": [
    { "title": "short actionable title", "description": "1-2 sentences with specific numbers from the KPIs above", "category": "trend|performance|outlier|summary|recommendation", "confidence": 0.0-1.0 }
  ],
  "anomalies": [
    { "column": "col", "value": "anomalous value", "expected": "expected range or value", "severity": "low|medium|high", "description": "business impact of this anomaly" }
  ]
}

Instructions:
- Provide 5-7 diverse insights covering: revenue trends, growth opportunities, top performers, risks, and at least one actionable recommendation
- Reference specific numbers from the KPIs (Total Revenue, AOV, Top Product, Growth Rate, etc.)
- Flag business anomalies beyond statistical ones (e.g. negative margins, discount abuse, stagnant segments)
- Be specific to the ${profile.industry ?? 'business'} domain`;
};

// ── Strip markdown code fences Gemini sometimes wraps JSON in ──────

const extractJson = (raw: string): string => {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return (fenced ? fenced[1] : raw).trim();
};

// ── Gemini call ───────────────────────────────────────────────────

const callGemini = async (input: AnalyzeInput): Promise<Omit<AiAnalysisResult, 'charts' | 'source'>> => {
  const prompt = buildPrompt(input);
  const client = getGemini();

  const response = await client.models.generateContent({
    model:    GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      temperature:        0.4,
      maxOutputTokens:     GEMINI_MAX_OUTPUT_TOKENS,
      responseMimeType:    'application/json',
    },
  });

  const raw    = response.text ?? '{}';
  const parsed = JSON.parse(extractJson(raw)) as { summary?: string; insights?: IInsight[]; anomalies?: IAnomaly[] };

  return {
    summary:    parsed.summary   ?? 'Analysis complete.',
    insights:   (parsed.insights  ?? []).slice(0, 8),
    anomalies:  (parsed.anomalies ?? []).slice(0, 20),
    tokensUsed: response.usageMetadata?.totalTokenCount ?? 0,
    prompt,
  };
};

// ── Local fallback — deterministic insights from the data profile ─

const localAnalysis = (input: AnalyzeInput): Omit<AiAnalysisResult, 'charts' | 'source'> => {
  const { fileName, profile } = input;
  const insights: IInsight[] = [];

  // Build summary — lead with KPIs when available
  const kpiHighlights = profile.kpis?.slice(0, 3).map(k => `${k.label}: ${k.value}`).join(', ') ?? '';
  const summary =
    `The ${profile.industry ?? 'business'} dataset "${fileName}" contains ${profile.rowCount} records` +
    (kpiHighlights ? ` — key metrics: ${kpiHighlights}.` : '.') + ' ' +
    (profile.anomalies.length
      ? `${profile.anomalies.length} anomal${profile.anomalies.length === 1 ? 'y' : 'ies'} detected requiring attention.`
      : 'Data quality looks clean with no major anomalies detected.');

  // KPI insights
  if (profile.kpis?.length) {
    const revenueKpi = profile.kpis.find(k => k.label === 'Total Revenue');
    const growthKpi  = profile.kpis.find(k => k.label === 'Revenue Growth');
    const topProd    = profile.kpis.find(k => k.label === 'Top Product' || k.label === 'Top Category');
    const margin     = profile.kpis.find(k => k.label === 'Profit Margin');

    if (revenueKpi) {
      insights.push({
        title: 'Revenue Overview',
        description: `Total revenue stands at ${revenueKpi.value}${growthKpi ? `, with a period-over-period growth rate of ${growthKpi.value}` : ''}.`,
        category: 'performance', confidence: 1,
      });
    }
    if (topProd) {
      insights.push({
        title: `Top Performer: ${topProd.value}`,
        description: `"${topProd.value}" leads as the highest revenue-generating ${topProd.label.replace('Top ', '').toLowerCase()}, contributing significantly to overall performance.`,
        category: 'performance', confidence: 0.95,
      });
    }
    if (margin) {
      const m = parseFloat(margin.raw.toString());
      insights.push({
        title: 'Profit Margin Analysis',
        description: `Overall profit margin is ${margin.value}. ${m >= 20 ? 'This is a healthy margin — consider scaling top-performing segments.' : m >= 10 ? 'Margin is moderate — look for cost reduction opportunities.' : 'Margin is thin — prioritize high-margin products and review cost structure.'}`,
        category: m >= 20 ? 'performance' : 'recommendation', confidence: 0.9,
      });
    }
    if (growthKpi) {
      const g = parseFloat(growthKpi.raw.toString());
      insights.push({
        title: g >= 0 ? 'Positive Growth Trajectory' : 'Declining Revenue Trend',
        description: `Revenue changed by ${growthKpi.value} vs the prior period. ${g >= 0 ? 'Momentum is positive — identify the top-growing segments to double down.' : 'Investigate the root cause of the decline and consider corrective actions.'}`,
        category: 'trend', confidence: 0.88,
      });
    }
  }

  // Numeric column insights
  for (const s of profile.numericStats.slice(0, 2)) {
    if (insights.some(i => i.title.toLowerCase().includes(s.column.toLowerCase()))) continue;
    insights.push({
      title: `${s.column} Distribution`,
      description: `${s.column} ranges from ${s.min} to ${s.max} with a mean of ${s.mean} and a median of ${s.median} (total: ${s.sum}). The spread suggests ${s.stdDev > s.mean * 0.5 ? 'high variability — segment-level analysis recommended' : 'relatively consistent values across records'}.`,
      category: 'summary', confidence: 1,
    });
  }

  // Categorical insights
  for (const c of profile.categoricalStats.slice(0, 2)) {
    if (!c.topValues.length) continue;
    const top = c.topValues[0];
    const share = Math.round((top.count / profile.rowCount) * 100);
    insights.push({
      title: `${c.column} Concentration`,
      description: `"${top.value}" dominates the ${c.column} dimension with ${top.count} records (${share}% of total) across ${c.distinct} distinct values.`,
      category: 'performance', confidence: 0.9,
    });
  }

  // Date span
  for (const d of profile.dateStats.slice(0, 1)) {
    insights.push({
      title: 'Time Coverage',
      description: `Dataset spans from ${d.min} to ${d.max}. Ensure recent periods are fully populated before drawing trend conclusions.`,
      category: 'trend', confidence: 0.95,
    });
  }

  // Anomaly recommendation
  if (profile.anomalies.length) {
    const high = profile.anomalies.filter(a => a.severity === 'high').length;
    insights.push({
      title: high > 0 ? 'Critical Anomalies Detected' : 'Review Flagged Anomalies',
      description: `${profile.anomalies.length} anomal${profile.anomalies.length === 1 ? 'y was' : 'ies were'} detected${high > 0 ? ` (${high} high-severity)` : ''}. Review these before using this data in financial reports or dashboards.`,
      category: 'recommendation', confidence: 0.85,
    });
  }

  const anomalies: IAnomaly[] = profile.anomalies.map(a => ({
    column:      a.column,
    rowIndex:    a.rowIndex,
    value:       a.value,
    expected:    a.expected,
    severity:    a.severity,
    description: a.description,
  }));

  return { summary, insights: insights.slice(0, 7), anomalies, tokensUsed: 0, prompt: '[local-fallback] no prompt sent' };
};

// ── Public entry point ────────────────────────────────────────────

export const analyzeDataset = async (input: AnalyzeInput): Promise<AiAnalysisResult> => {
  // Charts are always built locally from real data — accurate in both modes
  const charts: IChartData[] = input.profile.charts.map(c => ({
    type:   c.type,
    title:  c.title,
    xLabel: c.xLabel,
    yLabel: c.yLabel,
    data:   c.data,
  }));

  if (!hasGeminiKey()) {
    logger.warn('AI: no GEMINI_API_KEY configured — using local statistical analysis');
    return { ...localAnalysis(input), charts, source: 'local-fallback' };
  }

  try {
    const result = await callGemini(input);
    logger.info(`AI: Gemini analysis complete (${result.tokensUsed} tokens)`);
    return { ...result, charts, source: 'gemini' };
  } catch (err) {
    logger.error('AI: Gemini call failed, falling back to local analysis', { err });
    return { ...localAnalysis(input), charts, source: 'local-fallback' };
  }
};
