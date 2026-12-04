export const collectionRange = { minimumTonnes: 0.01, maximumTonnes: 50 };

export function populationExposure({ residents, visitorMode, nights, summerVisitors, summerDays }) {
  if (!Number.isFinite(residents) || residents < 0) return null;
  let visitorDays = 0;
  let summerPopulation = null;
  if (visitorMode === 'nights') {
    if (!(Number.isFinite(nights) && nights >= 0)) return null;
    visitorDays = nights;
  } else if (visitorMode === 'summer') {
    if (!(Number.isFinite(summerVisitors) && summerVisitors >= 0 && summerDays > 0 && summerDays <= 365)) return null;
    visitorDays = summerVisitors * summerDays;
    summerPopulation = residents + summerVisitors;
  } else if (visitorMode !== 'residents') {
    return null;
  }
  return { visitorDays, equivalentPopulation: residents + visitorDays / 365, summerPopulation };
}

export function estimateMarineCollection(input, referenceTonnes) {
  const exposure = populationExposure(input);
  let tonnes = null;
  if (input.method === 'demo') tonnes = referenceTonnes;
  if (input.method === 'measured' && Number.isFinite(input.measuredKg)) tonnes = input.measuredKg / 1000;
  if (input.method === 'yield' && exposure && Number.isFinite(input.yieldKg) && input.yieldKg >= 0) {
    tonnes = exposure.equivalentPopulation * input.yieldKg / 1000;
  }
  if (input.method === 'plastic' && exposure && Number.isFinite(input.plasticKg) &&
      input.plasticKg >= 0 && Number.isFinite(input.capturePercent) &&
      input.capturePercent >= 0 && input.capturePercent <= 100) {
    tonnes = exposure.equivalentPopulation * input.plasticKg * input.capturePercent / 100 / 1000;
  }
  const inRange = Number.isFinite(tonnes) && tonnes >= collectionRange.minimumTonnes &&
    tonnes <= collectionRange.maximumTonnes;
  return { tonnes, inRange, exposure };
}
