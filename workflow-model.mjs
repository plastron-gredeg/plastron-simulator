// Port of the three base-R functions in app.R at a8b8149e31edc929723f4530b8f194890b223947.
// Input and result keys retain their R names so the two implementations can be compared.
const baseline = {
  profil_utilisateur: 'technical', mode_traitement: 'revet',
  vol_marin_total: 1.79, taux_recyclable_marin: 40, part_pet: 25,
  taux_conversion_revet: 95, part_mpo_flacons: 20,
  cout_collecte_marine: 800, cout_stockage_tri_local: 200, marine_compresse: false,
  taux_expansion_espace: 2.5, capacite_cycle_transport: 20, cout_cycle_transport: 3000,
  inclure_transport_retour: true, cout_cycle_transport_retour: 3000,
  cout_recyclage_revet: 85, cout_elimination: 135, cout_traitement_pet: 150,
  cout_energie_broyeur: 12, cout_energie_laveuse: 15, cout_energie_secheur: 18,
  cout_energie_extrudeuse: 35, cout_energie_imprimante: 50,
  capex_stockage: 6000, capex_manutention: 3000, capex_imprimante_3d: 21000,
  capex_broyeur_local: 6000, capex_laveuse_locale: 6100, capex_secheur_local: 7300,
  capex_extrudeuse_locale: 170000, duree_amortissement: 5,
  part_additifs_compound: 30, part_refillen_plastique: 65, part_mpo_plastique: 35,
  prix_refillen: 0.50, conc_antioxydant: 1, prix_antioxydant: 3.85,
  conc_nucleant: 1, prix_nucleant: 7.20, type_compatibilisant: 'tecnobond',
  conc_compatibilisant: 5, prix_compatibilisant: 2.90, conc_colorant: 5, prix_colorant: 6.75,
  type_filler: 'oeuf', conc_filler: 20, prix_filler: 0, part_impression_3d: 50,
  formulation_sep_marche: false, part_additifs_marche: 7, part_refillen_marche: 65,
  cout_additifs_marche_kg: 4.50, prix_pet: 0.22, prix_paillettes: 0.30,
  prix_granules: 0.40, prix_objets_3d: 5, type_flux_corepla: 'flusso_b',
  bonus_isole_corepla: false, contribution_epr: 98.22, co2_evite_par_tonne: 1.50,
  co2_prod_refillen: 0.47,
};

const presetOverrides = {
  baseline_revet: {},
  local_plastron: { mode_traitement: 'local', inclure_transport_retour: false },
  flakes_focus: { part_mpo_flacons: 100, part_impression_3d: 0, inclure_transport_retour: false },
  high_3d_municipal: { part_mpo_flacons: 0, part_impression_3d: 100 },
};

export function getPreset(name = 'baseline_revet') {
  return { ...baseline, ...presetOverrides[name] };
}

export function statusQuo(p) {
  const { vol_marin_total: volume, cout_collecte_marine: collectionRate, cout_elimination: disposalRate } = p;
  const collection = volume * collectionRate;
  const disposal = volume * disposalRate;
  return {
    vol_total: volume, vol_decharge: volume, vol_recycle: 0,
    cout_collecte: collection, cout_elimination: disposal, revenus: 0,
    cout_net: collection + disposal,
  };
}

function recipe(additives, refillen, maxAdditives) {
  const additiveFraction = Math.min(maxAdditives, Math.max(0, additives)) / 100;
  const refillenFraction = Math.min(99, Math.max(0, refillen)) / 100;
  return {
    additives: additiveFraction,
    refillen: (1 - additiveFraction) * refillenFraction,
    mpo: (1 - additiveFraction) * (1 - refillenFraction),
  };
}

function catalogBlend(mpo, blendRecipe, p) {
  const catalogWeights = [
    p.conc_antioxydant, p.conc_nucleant, p.conc_compatibilisant, p.conc_colorant, p.conc_filler,
  ].map(weight => Math.max(0, weight));
  const weightSum = catalogWeights.reduce((sum, weight) => sum + weight, 0);
  const targetMass = mpo / blendRecipe.mpo;
  const refillen = targetMass * blendRecipe.refillen;
  const masses = catalogWeights.map(weight => weightSum > 0
    ? targetMass * 1000 * (blendRecipe.additives * (weight / weightSum)) : 0);
  const prices = [
    p.prix_antioxydant, p.prix_nucleant, p.prix_compatibilisant, p.prix_colorant, p.prix_filler,
  ];
  return {
    refillen, masses, costs: masses.map((mass, i) => mass * prices[i]),
    additives: masses.reduce((sum, mass) => sum + mass, 0) / 1000,
  };
}

function sortMarinePlastic(p) {
  const collected = p.vol_marin_total;
  const recyclable = collected * (p.taux_recyclable_marin / 100);
  const nonRecyclable = collected - recyclable;
  const petShare = p.part_pet / 100;
  const pet = recyclable * petShare;
  const mpo = recyclable * (1 - petShare);
  return { collected, recyclable, nonRecyclable, pet, mpo };
}

function recycleMpo(p, mpo) {
  const conversion = p.taux_conversion_revet / 100;
  const recoveredMpo = mpo * conversion;
  const processLoss = mpo * (1 - conversion);
  const flakesShare = p.part_mpo_flacons / 100;
  const flakes = recoveredMpo * flakesShare;
  const compoundingMpo = recoveredMpo * (1 - flakesShare);
  return { recoveredMpo, processLoss, flakes, compoundingMpo };
}

function compoundMpo(p, compoundingMpo) {
  const printingShare = p.part_impression_3d / 100;
  const standardRecipe = recipe(p.part_additifs_compound, p.part_refillen_plastique, 95);
  const splitRecipe = p.formulation_sep_marche === true;
  const printingFeed = compoundingMpo * printingShare;
  const marketFeed = compoundingMpo * (1 - printingShare);
  const catalog = catalogBlend(splitRecipe ? printingFeed : compoundingMpo, standardRecipe, p);
  const marketRecipe = recipe(p.part_additifs_marche, p.part_refillen_marche, 90);
  const marketTarget = splitRecipe ? marketFeed / marketRecipe.mpo : 0;
  const marketRefillen = marketTarget * marketRecipe.refillen;
  const marketAdditivesKg = marketTarget * 1000 * marketRecipe.additives;
  const marketAdditivesCost = marketAdditivesKg * p.cout_additifs_marche_kg;
  const unifiedCompound = compoundingMpo + catalog.refillen + catalog.additives;
  const printed = splitRecipe
    ? printingFeed + catalog.refillen + catalog.additives : unifiedCompound * printingShare;
  const pellets = splitRecipe
    ? marketFeed + marketRefillen + marketAdditivesKg / 1000 : unifiedCompound * (1 - printingShare);
  const compound = splitRecipe ? printed + pellets : unifiedCompound;
  const refillen = catalog.refillen + marketRefillen;
  const additives = catalog.additives + marketAdditivesKg / 1000;
  const additivesCost = catalog.costs.reduce((sum, cost) => sum + cost, 0) + marketAdditivesCost;
  return {
    standardRecipe, catalog, marketAdditivesKg, marketAdditivesCost,
    printed, pellets, compound, refillen, additives, additivesCost,
  };
}

function estimateFreight(p, local, recyclable, printed) {
  const transportLoad = p.marine_compresse === true ? recyclable : recyclable * p.taux_expansion_espace;
  const outboundCycles = !local && transportLoad > 0 ? Math.ceil(transportLoad / p.capacite_cycle_transport) : 0;
  const returnCycles = !local && p.inclure_transport_retour === true && printed > 0
    ? Math.ceil(printed / p.capacite_cycle_transport) : 0;
  const outboundCost = outboundCycles * p.cout_cycle_transport;
  const returnCost = returnCycles * p.cout_cycle_transport_retour;
  const transportCost = outboundCost + returnCost;
  return { transportLoad, outboundCycles, returnCycles, outboundCost, returnCost, transportCost };
}

export function simulate(p, mode = p.mode_traitement ?? 'revet') {
  const local = mode === 'local';
  const { collected, recyclable, nonRecyclable, pet, mpo } = sortMarinePlastic(p);
  const { recoveredMpo, processLoss, flakes, compoundingMpo } = recycleMpo(p, mpo);
  const {
    standardRecipe, catalog, marketAdditivesKg, marketAdditivesCost,
    printed, pellets, compound, refillen, additives, additivesCost,
  } = compoundMpo(p, compoundingMpo);
  const { transportLoad, outboundCycles, returnCycles, outboundCost, returnCost, transportCost }
    = estimateFreight(p, local, recyclable, printed);
  const output = pet + flakes + compound;

  const shredding = mpo * p.cout_energie_broyeur;
  const washing = mpo * p.cout_energie_laveuse;
  const drying = recoveredMpo * p.cout_energie_secheur;
  const extrusion = compound * p.cout_energie_extrudeuse;
  const printing = printed * p.cout_energie_imprimante;
  const energy = shredding + washing + drying + extrusion + printing;
  const localEquipment = local ? p.capex_broyeur_local + p.capex_laveuse_locale + p.capex_secheur_local
    + (compound > 0 ? p.capex_extrudeuse_locale : 0) : 0;
  const investment = p.capex_stockage + p.capex_manutention
    + (printed > 0 ? p.capex_imprimante_3d : 0) + localEquipment;
  const annualCapex = investment / p.duree_amortissement;
  const collectionCost = collected * p.cout_collecte_marine;
  const sortingCost = collected * p.cout_stockage_tri_local;
  const recyclingFee = local ? 0 : mpo * p.cout_recyclage_revet;
  const disposalCost = (nonRecyclable + processLoss) * p.cout_elimination;
  const petHandling = pet * p.cout_traitement_pet;
  const refillenCost = refillen * 1000 * p.prix_refillen;
  const grossCost = collectionCost + sortingCost + transportCost + recyclingFee + energy
    + refillenCost + additivesCost + petHandling + disposalCost + annualCapex;

  const petRevenue = pet * p.prix_pet * 1000;
  const flakeRevenue = flakes * p.prix_paillettes * 1000;
  const pelletRevenue = pellets * p.prix_granules * 1000;
  const printedValue = printed * p.prix_objets_3d * 1000;
  const epr = recyclable * p.contribution_epr;
  const revenue = petRevenue + flakeRevenue + pelletRevenue + printedValue + epr;

  const grossAvoided = recyclable * p.co2_evite_par_tonne;
  const refillenEmissions = refillen * p.co2_prod_refillen;
  const [antioxidant, nucleating, compatibilizer, colorant, filler] = catalog.masses;
  const [antioxidantCost, nucleatingCost, compatibilizerCost, colorantCost, fillerCost] = catalog.costs;

  return {
    mode_traitement: mode, vol_marin: collected, vol_recyclable: recyclable,
    vol_non_recyclable: nonRecyclable, vol_pet_brut: pet, vol_mpo_brut: mpo,
    vol_vers_revet: recyclable, vol_transport_effectif: transportLoad,
    vol_pet_granules_base: pet, vol_mpo_granules_base: recoveredMpo,
    vol_pertes_process: processLoss, vol_pet_vers_vente: pet, vol_pet_final_3d: 0,
    vol_mpo_flacons: flakes, vol_mpo_compounding: compoundingMpo,
    part_mpo_blend_pct: standardRecipe.mpo * 100, part_refillen_blend_pct: standardRecipe.refillen * 100,
    part_add_blend_pct: standardRecipe.additives * 100,
    vol_refillen: refillen, cout_refillen: refillenCost, vol_refilen: refillen, cout_refilen: refillenCost,
    masse_antioxydant_kg: antioxidant, cout_antioxydant: antioxidantCost,
    masse_nucleant_kg: nucleating, cout_nucleant: nucleatingCost,
    masse_compat_kg: compatibilizer, cout_compat: compatibilizerCost,
    masse_colorant_kg: colorant, cout_colorant: colorantCost,
    masse_filler_kg: filler, cout_filler: fillerCost,
    masse_additifs_marche_kg: marketAdditivesKg, cout_additifs_marche: marketAdditivesCost,
    masse_additifs_totale: additives, cout_additifs_total: additivesCost, vol_compound_total: compound,
    vol_3d_compound: printed, vol_granules_vente: pellets, vol_produits_total: output,
    cout_collecte: collectionCost, cout_stockage_tri: sortingCost, nb_cycles_aller: outboundCycles,
    cout_transport_aller: outboundCost, nb_cycles_retour: returnCycles, cout_transport_retour: returnCost,
    nb_cycles_transport_total: outboundCycles + returnCycles, cout_transport: transportCost,
    cout_energie_broyeur: shredding, cout_energie_laveuse: washing, cout_energie_secheur: drying,
    cout_energie_extrudeuse: extrusion, cout_energie_imprimante: printing, cout_energie_machines: energy,
    cout_recyclage: recyclingFee, cout_traitement_granules_pet_marche: petHandling,
    cout_elimination_residu: disposalCost, capex_ligne_locale: localEquipment,
    capex_total_investi: investment, capex_annuel: annualCapex, cout_total: grossCost,
    revenu_pet: petRevenue, revenu_paillettes_vente: flakeRevenue, revenu_granules_vente: pelletRevenue,
    revenu_3d: printedValue, revenu_epr: epr, revenus_total: revenue, cout_net: grossCost - revenue,
    cout_unitaire_granule: output > 0
      ? (transportCost + recyclingFee + energy + refillenCost + additivesCost + petHandling + annualCapex)
        / (output * 1000) : null,
    co2_brut_evite: grossAvoided, co2_refillen_emis: refillenEmissions,
    co2_net_evite: grossAvoided - refillenEmissions,
  };
}
