// Reference tables of PLASTRON v7.0, carried over unchanged from the project's model documentation.

// ANCI-COREPLA fees for plastic packaging, in €/t. The ids are the values of the packaging category control.
// Fees valid from 1 January 2026; the 2025 fees are kept for comparison.
export const coreplaFees = [
  { id: 'flusso_a', category: 'Plastic — Flow A (household single-material packaging)',
    threshold: 'Impurities ≤ 20%; tracers ≤ 20%', fee2025: 366.55, fee2026: 372.05 },
  { id: 'flusso_b', category: 'Plastic — Flow B (non-household and commercial packaging with tracers)',
    threshold: 'Impurities ≤ 20%', fee2025: 96.77, fee2026: 98.22 },
  { id: 'flusso_c', category: 'Plastic — Flow C (household liquid containers, 0.33–5 L)',
    threshold: 'Liquid containers ≥ 90%; other fractions ≤ 10%', fee2025: 476.63, fee2026: 483.78 },
  { id: 'flusso_rpet', category: 'Plastic — RPET flow (food-grade PET containers ≥ 95%)',
    threshold: 'Food-grade PET containers ≥ 95%; other fractions ≤ 5%', fee2025: 495.70, fee2026: 503.14 },
  { id: 'flusso_dl', category: 'Plastic — DL flow (light mixed-material plastic fraction)',
    threshold: 'Plastic impurities ≤ 22%, recalculated', fee2025: 356.87, fee2026: 362.22 },
  { id: 'bulk_transport', category: 'Supplement — bulk transport over 25 km',
    threshold: 'Distance above 25 km, up to 50 km', fee2025: 2.30, fee2026: 2.33 },
  { id: 'pressing', category: 'Supplement — pressing at the district centre',
    threshold: 'At least 17 t (over 25 km) or 11 t (5–25 km)', fee2025: 43.57, fee2026: 44.22 },
  { id: 'minor_islands', category: 'Supplement — sea transport from minor islands (loose or pressed)',
    threshold: 'All deliveries by ship from minor islands', fee2025: 36.73, fee2026: 37.28 },
];

const fee = id => coreplaFees.find(row => row.id === id).fee2026;

// Fee applied for each packaging category of the simulator, and the minor-islands bonus.
export const coreplaRates = {
  flusso_b: fee('flusso_b'), flusso_a: fee('flusso_a'), flusso_dl: fee('flusso_dl'), flusso_c: fee('flusso_c'),
  flusso_rpet: fee('flusso_rpet'), integre_revet: 0,
};
export const minorIslandsBonus = fee('minor_islands');

// Mechanical properties benchmark (AIAS 2025, University of Genoa, REVET).
export const mechanicalProperties = [
  { material: 'Raw marine MPO (injection moulding)', modulus: 1173, strength: 26.5, elongation: 42.9, printability: 'Poor (warping)' },
  { material: 'Raw marine MPO (3D printing)', modulus: 1200, strength: 28.5, elongation: 18.5, printability: 'Moderate' },
  { material: '3D compound: 70% plastic (65% Refillen, 35% MPO) + 30% additives and eggshell', modulus: 1245, strength: 27.8, elongation: 85.0, printability: 'Excellent (optimal)' },
  { material: 'Marine MPO + 10% eggshell (ESF B1)', modulus: 1301, strength: 29.4, elongation: 146.7, printability: 'Good' },
  { material: 'Marine MPO + 20% eggshell (ESF B1)', modulus: 1390, strength: 27.2, elongation: 65.0, printability: 'Moderate' },
  { material: 'Marine MPO + olive pit (OSF B1) + 1% Epolene', modulus: 1392, strength: 29.7, elongation: 10.9, printability: 'Fair' },
  { material: 'REVET Refillen reference (injection moulding)', modulus: 1050, strength: 22.0, elongation: 250.0, printability: 'Excellent' },
  { material: 'Virgin polypropylene benchmark', modulus: 1450, strength: 34.0, elongation: 100.0, printability: 'Good' },
];
