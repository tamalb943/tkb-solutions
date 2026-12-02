export const NEW_COMMISSION_EFFECTIVE_AT = "2026-11-23T05:44:29.745Z";

export function isLalIchaFishType(fishName: string): boolean {
  const normalized = fishName.toLowerCase().replace(/[^a-z]/g, "");

  return (
    normalized.includes("lalicha") ||
    fishName.includes("লাল ইচা") ||
    fishName.includes("লাল চিংড়ি")
  );
}

// Previous regular-fish chart.
// Used only for sales created before the new chart became effective.
function getLegacyRegularCommission(rate: number): number {
  const tiers: [number, number][] = [
    [35, 6], [100, 9], [200, 12], [300, 15],
    [400, 18], [500, 20], [600, 22], [700, 23],
    [800, 24], [900, 25], [1000, 27], [1100, 29],
    [1200, 31], [1300, 35], [1400, 37], [1500, 40],
    [1600, 43], [1700, 46], [1800, 49], [1900, 52],
    [2000, 55], [2100, 58], [2200, 61], [2300, 64],
    [2400, 67], [2500, 70], [2600, 73], [2700, 76],
  ];

  const tier = tiers.find(([maximum]) => rate <= maximum);

  if (tier) return tier[1];

  return 76 + Math.ceil((rate - 2700) / 100) * 3;
}

// New regular-fish chart.
function getNewRegularCommission(rate: number): number {
  const tiers: [number, number][] = [
    [50, 6],
    [99, 9],
    [199, 13],
    [299, 16],
    [399, 19],
    [499, 21],
    [599, 23],
    [699, 25],
    [799, 26],
    [899, 28],
    [999, 30],
    [1099, 33],
    [1199, 36],
    [1299, 39],
  ];

  const tier = tiers.find(([maximum]) => rate <= maximum);

  if (tier) return tier[1];

  return 39 + Math.ceil((rate - 1299) / 100) * 3;
}

export function getCommissionFallback(
  fishName: string,
  rate: number,
  saleCreatedAt?: Date | string
): number {
  if (!Number.isFinite(rate) || rate <= 0) return 0;

  // Lal Icha commission remains unchanged.
  if (isLalIchaFishType(fishName)) {
    if (rate <= 1200) return 25;
    if (rate <= 2000) return 27;
    return 30 + Math.floor((rate - 2001) / 100) * 3;
  }

  // No creation date means a newly created sale.
  if (saleCreatedAt === undefined) {
    return getNewRegularCommission(rate);
  }

  const createdAt =
    saleCreatedAt instanceof Date
      ? saleCreatedAt.getTime()
      : Date.parse(saleCreatedAt);

  const effectiveAt = Date.parse(NEW_COMMISSION_EFFECTIVE_AT);

  if (!Number.isFinite(createdAt)) {
    throw new Error("Invalid sale creation date for commission calculation.");
  }

  return createdAt < effectiveAt
    ? getLegacyRegularCommission(rate)
    : getNewRegularCommission(rate);
}