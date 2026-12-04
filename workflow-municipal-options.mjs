import { simulate, statusQuo } from './workflow-model.mjs';

export const equipment = [
  { id: 'storage', label: 'Storage and handling', keys: ['capex_stockage', 'capex_manutention'] },
  { id: 'shredder', label: 'Plastic shredder', keys: ['capex_broyeur_local'], line: true },
  { id: 'washer', label: 'Plastic washer', keys: ['capex_laveuse_locale'], line: true },
  { id: 'dryer', label: 'Plastic dryer', keys: ['capex_secheur_local'], line: true },
  { id: 'extruder', label: 'Machine for making the blend', keys: ['capex_extrudeuse_locale'], line: true },
  { id: 'printer', label: '3D printer', keys: ['capex_imprimante_3d'] },
];

function equipmentAlreadyAvailable(params, available) {
  const assumptions = { ...params };
  for (const asset of equipment) {
    if (available.has(asset.id)) {
      for (const key of asset.keys) assumptions[key] = 0;
    }
  }
  return assumptions;
}

export function assessMunicipalOptions(params, { available, budget, target }) {
  const disposal = statusQuo(params);
  const current = equipmentAlreadyAvailable(params, available);
  const withLine = new Set([...available, ...equipment.filter(asset => asset.line).map(asset => asset.id)]);
  const revet = simulate(current, 'revet');
  const local = simulate(current, 'local');
  const equipped = simulate(equipmentAlreadyAvailable(params, withLine), 'local');
  const collected = local.vol_marin;
  const recovered = collected - local.vol_non_recyclable - local.vol_pertes_process;
  const recoveredPercent = collected > 0 ? recovered / collected * 100 : 0;
  const recoveryGapKg = Math.max(0, collected * (target / 100) - recovered) * 1000;
  const petShare = params.part_pet / 100;
  const recoveredAfterSorting = petShare + (1 - petShare) * params.taux_conversion_revet / 100;
  const sortingNeeded = recoveredAfterSorting > 0 ? target / recoveredAfterSorting : null;
  const budgetGoal = budget ?? disposal.cout_net;

  const missing = (result, assets, localPath) => equipment.filter(asset => {
    if (assets.has(asset.id) || (asset.line && !localPath)) return false;
    if (asset.id === 'extruder') return result.vol_compound_total > 0;
    if (asset.id === 'printer') return result.vol_3d_compound > 0;
    return true;
  });
  const describe = (result, assets, localPath) => ({
    annualCost: result.cout_net,
    investment: result.capex_total_investi,
    budgetDifference: result.cout_net - budgetGoal,
    missing: missing(result, assets, localPath),
  });
  return {
    recoveredPercent, recoveryGapKg, sortingNeeded, budgetGoal,
    revet: describe(revet, available, false),
    local: describe(local, available, true),
    equipped: describe(equipped, withLine, true),
    annualSavingWithLine: local.cout_net - equipped.cout_net,
  };
}
