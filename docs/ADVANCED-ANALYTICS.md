# Advanced Analytics (v2.0 — Phase 8)

Extends the profiling engine (`csv.service`) with advanced, **opportunistic** business metrics —
computed only when the dataset carries the roles they need, then merged into the existing KPI +
chart pipeline so they render automatically on the report page. No schema changes.

## New metrics (KPIs)

| Metric | Requires | Formula |
|---|---|---|
| Customer Lifetime Value | customer + revenue | total revenue ÷ distinct customers |
| Avg Basket Size | quantity | total quantity ÷ transactions |
| Repeat Customer % | customer | customers with >1 order ÷ distinct customers |
| Retention Rate | customer | = repeat customer % |
| Churn Rate | customer | 100 − retention |
| Revenue Forecast | date + revenue | least-squares projection of next month |

(These join the existing base KPIs — Total Revenue, AOV, Growth, Profit Margin, Top
Category/Region/Product/Customer, Total Units. Merged list is de-duped and capped at 15.)

## New charts

- **Customer Segmentation** (pie) — customers bucketed into High / Mid / Low value tiers (top 20% /
  next 30% / rest by revenue).
- **Revenue Forecast** (line) — monthly actuals plus a projected "Forecast" point.
- **Top Salespeople by Revenue** (hbar) — requires the new `salesperson` column role
  (`salesperson`, `rep`, `agent`, `seller`, `cashier`, …).

Existing charts (time series, category/region breakdowns, top products/customers, profit trend,
discount/price averages) are unchanged.

## Implementation

- `csv.service.ts`: new `salesperson` role; `linearForecast()` (least-squares); `computeAdvancedMetrics(dataset, roles)`
  returns `{ kpis, charts }`; `buildDataProfile` merges base + advanced KPIs (de-duped, capped)
  and pushes the advanced charts through the same dedup/min-points guard.
- The AI layer (`ai.service`) already iterates `profile.kpis` generically, so advanced metrics flow
  into the Gemini prompt, the executive summary, and the local-fallback insights automatically.
- Frontend: `KpiCard` gained icon + description mappings for CLV, basket size, repeat/retention/churn,
  and forecast. Charts render through the existing `ChartRenderer` (line / pie / hbar already supported).

Verified via a synthetic 60-row dataset: CLV, repeat/retention/churn, basket size, and forecast KPIs
plus segmentation / forecast / top-salespeople charts all produced correctly.
