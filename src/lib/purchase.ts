export type PurchaseCosts = {
  expectedSale: number;
  transport: number;
  parts: number;
  labor: number;
  external: number;
  prep: number;
  other: number;
  reserve: number;
  targetMargin: number;
};

/** max. Einkauf = Erlös − alle Kosten − Reserve − Zielmarge */
export function maxBuyPrice(c: PurchaseCosts): number {
  return (
    Math.round(
      (c.expectedSale -
        c.transport -
        c.parts -
        c.labor -
        c.external -
        c.prep -
        c.other -
        c.reserve -
        c.targetMargin) *
        100,
    ) / 100
  );
}

export function computePurchaseLimits(input: {
  saleLow: number;
  saleMid: number;
  saleHigh: number;
  transport: number;
  parts: number;
  labor: number;
  external: number;
  prep: number;
  other: number;
  reserve: number;
  targetMargin: number;
}) {
  const base = {
    transport: input.transport,
    parts: input.parts,
    labor: input.labor,
    external: input.external,
    prep: input.prep,
    other: input.other,
    reserve: input.reserve,
    targetMargin: input.targetMargin,
  };
  return {
    conservative: maxBuyPrice({ ...base, expectedSale: input.saleLow }),
    mid: maxBuyPrice({ ...base, expectedSale: input.saleMid }),
    optimistic: maxBuyPrice({ ...base, expectedSale: input.saleHigh }),
  };
}

export function strongestFactors(input: {
  transport: number;
  parts: number;
  labor: number;
  external: number;
  prep: number;
  other: number;
  reserve: number;
  targetMargin: number;
}) {
  return Object.entries(input)
    .map(([k, v]) => ({ key: k, value: Number(v) || 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
}
