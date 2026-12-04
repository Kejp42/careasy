export type AccidentWorkRow = {
  parts_cost: string | number | null;
  material_cost: string | number | null;
  labor_hours: string | number | null;
  labor_rate: string | number | null;
  external_invoice: string | number | null;
  estimated: boolean;
};

export function workLineTotal(w: AccidentWorkRow): number {
  const parts = Number(w.parts_cost || 0);
  const material = Number(w.material_cost || 0);
  const labor = Number(w.labor_hours || 0) * Number(w.labor_rate || 0);
  const external = Number(w.external_invoice || 0);
  return Math.round((parts + material + labor + external) * 100) / 100;
}

export function summarizeWorks(works: AccidentWorkRow[]) {
  let actual = 0;
  let estimated = 0;
  for (const w of works) {
    const t = workLineTotal(w);
    if (w.estimated) estimated += t;
    else actual += t;
  }
  return {
    actual: Math.round(actual * 100) / 100,
    estimated: Math.round(estimated * 100) / 100,
    totalWithEstimate: Math.round((actual + estimated) * 100) / 100,
  };
}

/** Kostendeckung = Einkauf + Ist-Kosten (ohne reine Schätzungen für «gedeckt») */
export function dossierEconomics(opts: {
  purchasePrice: number;
  actualCosts: number;
  askingPrice: number;
  purchaseCalcMaxMid: number | null;
}) {
  const costCoverage = Math.round((opts.purchasePrice + opts.actualCosts) * 100) / 100;
  const expectedMargin =
    Math.round((opts.askingPrice - opts.purchasePrice - opts.actualCosts) * 100) / 100;
  const vsCalc =
    opts.purchaseCalcMaxMid != null
      ? Math.round((opts.purchaseCalcMaxMid - opts.purchasePrice) * 100) / 100
      : null;
  return { costCoverage, expectedMargin, vsCalc };
}
