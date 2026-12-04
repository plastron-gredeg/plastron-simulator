// Data behind the detailed analysis: pathway comparison, cost breakdown, summary table,
// blend recipe, additives and sensitivity. Every figure comes from the model in workflow-model.mjs.
// Labels are English source text, translated by the page.
import { simulate } from './workflow-model.mjs';

// Gross cost, revenue (negative) and net cost of the three pathways.
export function pathwayComparison({ sq, revet, local }) {
  return [
    { pathway: 'Status quo', gross: sq.cout_net, revenue: 0, net: sq.cout_net },
    { pathway: 'Centralized REVET', gross: revet.cout_total, revenue: -revet.revenus_total, net: revet.cout_net },
    { pathway: 'Local plant', gross: local.cout_total, revenue: -local.revenus_total, net: local.cout_net },
  ];
}

// Costs (positive) and revenues (negative) of one recycling pathway; items of 0.01 € or less are left out.
export function costBreakdown(r) {
  return [
    ['Marine collection', r.cout_collecte, 'cost'],
    ['Pre-sorting and storage', r.cout_stockage_tri, 'cost'],
    ['Outbound freight', r.cout_transport_aller, 'cost'],
    ['Return freight for printing', r.cout_transport_retour, 'cost'],
    ['REVET MPO recycling fee', r.cout_recyclage, 'cost'],
    ['Machine energy', r.cout_energie_machines, 'cost'],
    ['Refillen', r.cout_refillen, 'cost'],
    ['Additives and fillers', r.cout_additifs_total, 'cost'],
    ['Bulk PET handling', r.cout_traitement_granules_pet_marche, 'cost'],
    ['Disposal of residues', r.cout_elimination_residu, 'cost'],
    ['Annualized investment', r.capex_annuel, 'cost'],
    ['Bulk PET sales', -r.revenu_pet, 'revenue'],
    ['Washed flake sales', -r.revenu_paillettes_vente, 'revenue'],
    ['Pellet sales', -r.revenu_granules_vente, 'revenue'],
    ['Value of 3D objects', -r.revenu_3d, 'revenue'],
    ['EPR contribution', -r.revenu_epr, 'revenue'],
  ].filter(([, value]) => Math.abs(value) > 0.01).map(([item, value, kind]) => ({ item, value, kind }));
}

const kgPerYear = value => ({ unit: 'kg', value: value * 1000 });
const eurosPerYear = value => ({ unit: 'euro', value });

// Rows of the summary table: one value per pathway, unrounded; the page formats them.
export function summaryRows({ sq, revet, local }) {
  const row = (label, statusValue, pick) => ({
    label, values: [statusValue, ...[revet, local].map(r => pick(r))],
  });
  const diverted = r => r.vol_marin - r.vol_non_recyclable - r.vol_pertes_process;
  const zero = kgPerYear(0);
  const none = { unit: 'text', value: '—' };
  return [
    row('Collected marine plastic (kg/year)', kgPerYear(sq.vol_total), r => kgPerYear(r.vol_marin)),
    row('Plastic and process rejects sent to disposal (kg/year)', kgPerYear(sq.vol_decharge),
      r => kgPerYear(r.vol_non_recyclable + r.vol_pertes_process)),
    row('Marine plastic diverted from disposal (kg/year)', zero, r => kgPerYear(diverted(r))),
    row('Bulk PET sold (kg/year)', zero, r => kgPerYear(r.vol_pet_vers_vente)),
    row('MPO sold as washed flakes (kg/year)', zero, r => kgPerYear(r.vol_mpo_flacons)),
    row('MPO sent to compounding (kg/year)', zero, r => kgPerYear(r.vol_mpo_compounding)),
    row('Refillen in the blend (kg/year)', zero, r => kgPerYear(r.vol_refillen)),
    row('Additives and fillers in the blend (kg/year)', zero, r => kgPerYear(r.masse_additifs_totale)),
    row('Compound produced (kg/year)', zero, r => kgPerYear(r.vol_compound_total)),
    row('3D-printed objects (kg/year)', zero, r => kgPerYear(r.vol_3d_compound)),
    row('Pellets sold (kg/year)', zero, r => kgPerYear(r.vol_granules_vente)),
    row('Finished products (kg/year)', zero, r => kgPerYear(r.vol_produits_total)),
    row('Outbound freight (€/year)', eurosPerYear(0), r => eurosPerYear(r.cout_transport_aller)),
    row('Return freight (€/year)', eurosPerYear(0), r => eurosPerYear(r.cout_transport_retour)),
    row('Machine energy (€/year)', eurosPerYear(0), r => eurosPerYear(r.cout_energie_machines)),
    row('Refillen purchase (€/year)', eurosPerYear(0), r => eurosPerYear(r.cout_refillen)),
    row('Additives and fillers (€/year)', eurosPerYear(0), r => eurosPerYear(r.cout_additifs_total)),
    row('Annualized investment (€/year)', eurosPerYear(0), r => eurosPerYear(r.capex_annuel)),
    row('Gross cost (€/year)', eurosPerYear(sq.cout_net), r => eurosPerYear(r.cout_total)),
    row('Revenue, including EPR (€/year)', eurosPerYear(0), r => eurosPerYear(r.revenus_total)),
    row('Net annual cost (€/year)', eurosPerYear(sq.cout_net), r => eurosPerYear(r.cout_net)),
    row('Production unit cost (€/kg)', none,
      r => r.cout_unitaire_granule === null ? none : { unit: 'price', value: r.cout_unitaire_granule }),
    row('Freight trips per year (outbound + return)', none,
      r => ({ unit: 'trips', value: [r.nb_cycles_aller, r.nb_cycles_retour] })),
    row('Gross CO₂ avoided (kg CO₂e/year)', kgPerYear(0), r => kgPerYear(r.co2_brut_evite)),
    row('Refillen production footprint (kg CO₂e/year)', kgPerYear(0), r => kgPerYear(r.co2_refillen_emis)),
    row('Net CO₂ avoided (kg CO₂e/year)', kgPerYear(0), r => kgPerYear(r.co2_net_evite)),
  ];
}

// Mass of each blend component, in kg per year, or null when nothing is compounded.
export function blendRecipe(r) {
  if (r.vol_compound_total <= 0) return null;
  return [
    { item: 'Marine MPO', mass: r.vol_mpo_compounding * 1000, share: r.part_mpo_blend_pct },
    { item: 'Refillen', mass: r.vol_refillen * 1000, share: r.part_refillen_blend_pct },
    { item: 'Additives and fillers', mass: r.masse_additifs_totale * 1000, share: r.part_add_blend_pct },
  ];
}

// Mass (kg/year) and cost (€/year) of Refillen and of each additive, or an empty list without compounding.
export function blendInputs(r) {
  if (r.vol_compound_total <= 0) return [];
  const rows = [
    { item: 'Refillen', mass: r.vol_refillen * 1000, cost: r.cout_refillen },
    { item: 'Organic filler', mass: r.masse_filler_kg, cost: r.cout_filler },
    { item: 'Compatibilizer', mass: r.masse_compat_kg, cost: r.cout_compat },
    { item: 'Colorant', mass: r.masse_colorant_kg, cost: r.cout_colorant },
    { item: 'Antioxidant', mass: r.masse_antioxydant_kg, cost: r.cout_antioxydant },
    { item: 'Nucleating agent', mass: r.masse_nucleant_kg, cost: r.cout_nucleant },
  ];
  if (r.masse_additifs_marche_kg > 0) {
    rows.push({ item: 'Market pellet additives', mass: r.masse_additifs_marche_kg, cost: r.cout_additifs_marche });
  }
  return rows;
}

const scale = (keys, factor) => p => Object.fromEntries(keys.map(key => [key, p[key] * factor]));

// The 18 parameters of the sensitivity analysis. Each change returns the overrides for a factor
// of 0.7 or 1.3. Shares are capped at their maximum, and a zero filler price moves to ±1 €/kg.
export const sensitivityParameters = [
  ['Marine volume', factor => scale(['vol_marin_total'], factor)],
  ['Marine collection cost', factor => scale(['cout_collecte_marine'], factor)],
  ['Outbound freight cost per trip', factor => scale(['cout_cycle_transport'], factor)],
  ['Return freight cost per trip', factor => scale(['cout_cycle_transport_retour'], factor)],
  ['REVET MPO recycling fee', factor => scale(['cout_recyclage_revet'], factor)],
  ['Machine energy costs', factor => scale(['cout_energie_broyeur', 'cout_energie_laveuse',
    'cout_energie_secheur', 'cout_energie_extrudeuse', 'cout_energie_imprimante'], factor)],
  ['Bulk PET price', factor => scale(['prix_pet'], factor)],
  ['Value of 3D objects', factor => scale(['prix_objets_3d'], factor)],
  ['Washed flake price', factor => scale(['prix_paillettes'], factor)],
  ['Refillen price', factor => scale(['prix_refillen'], factor)],
  ['Share sold as flakes', factor => p => ({ part_mpo_flacons: Math.min(100, Math.max(0, p.part_mpo_flacons * factor)) })],
  ['Additive share of the blend', factor => p => ({
    part_additifs_compound: Math.min(60, Math.max(0, p.part_additifs_compound * factor)),
  })],
  ['Compatibilizer price', factor => scale(['prix_compatibilisant'], factor)],
  ['Colorant price', factor => scale(['prix_colorant'], factor)],
  ['Organic filler price', factor => p => ({
    prix_filler: p.prix_filler === 0 ? (factor > 1 ? 1 : -1) : p.prix_filler * factor,
  })],
  ['Total investment', factor => scale(['capex_stockage', 'capex_manutention', 'capex_imprimante_3d',
    'capex_broyeur_local', 'capex_laveuse_locale', 'capex_secheur_local', 'capex_extrudeuse_locale'], factor)],
  ['Recyclable share', factor => p => ({ taux_recyclable_marin: Math.min(100, p.taux_recyclable_marin * factor) })],
  ['3D printing share', factor => p => ({ part_impression_3d: Math.min(100, p.part_impression_3d * factor) })],
];

// Change in the annual net result (revenue minus gross cost) when each parameter moves by -30% and +30%,
// all others unchanged. Sorted by the size of the swing, largest first.
export function sensitivity(p, mode) {
  const result = assumptions => {
    const r = simulate(assumptions, mode);
    return r.revenus_total - r.cout_total;
  };
  const base = result(p);
  return sensitivityParameters.map(([parameter, change]) => {
    const lower = result({ ...p, ...change(0.7)(p) }) - base;
    const upper = result({ ...p, ...change(1.3)(p) }) - base;
    return { parameter, lower, upper, swing: Math.abs(upper - lower) };
  }).sort((a, b) => b.swing - a.swing);
}
