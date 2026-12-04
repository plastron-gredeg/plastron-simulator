// Display the operands for each stage. The result always comes from the model.
export function stageEstimates(id, { p, mode, r, sq, selected }, { number, price, kg, euros }) {
  const tonne = value => number(value) + ' t';
  const percent = value => number(value) + '%';
  const rate = (value, unit) => price(value) + '/' + unit;
  const times = (left, right, result) => `${left} × ${right} → ${result}`;
  switch (id) {
    case 'collection':
      return [['Collection cost per year', times(tonne(p.vol_marin_total), rate(p.cout_collecte_marine, 't'), euros(selected.cout_collecte))]];
    case 'sorting':
      return [
        ['Sorted recyclables', times(kg(p.vol_marin_total), percent(p.taux_recyclable_marin), kg(r.vol_recyclable))],
        ['Pre-sorting and storage', times(tonne(p.vol_marin_total), rate(p.cout_stockage_tri_local, 't'), euros(r.cout_stockage_tri))],
      ];
    case 'disposal': {
      const disposed = mode === 'status' ? sq.vol_decharge : r.vol_non_recyclable;
      const cost = mode === 'status' ? sq.cout_elimination : disposed * p.cout_elimination;
      return [['Disposal cost per year', times(tonne(disposed), rate(p.cout_elimination, 't'), euros(cost))]];
    }
    case 'routing':
      return [
        ['Outbound cycles', `⌈${tonne(r.vol_transport_effectif)} ÷ ${tonne(p.capacite_cycle_transport)}⌉ → ${number(r.nb_cycles_aller)}`],
        ['Outbound cost per year', times(number(r.nb_cycles_aller), euros(p.cout_cycle_transport), euros(r.cout_transport_aller))],
      ];
    case 'pet':
      return [
        ['Bulk PET sold', times(kg(r.vol_recyclable), percent(p.part_pet), kg(r.vol_pet_vers_vente))],
        ['Revenue per year', times(kg(r.vol_pet_vers_vente), rate(p.prix_pet, 'kg'), euros(r.revenu_pet))],
      ];
    case 'recovery':
      return [['Recovered MPO', times(kg(r.vol_mpo_brut), percent(p.taux_conversion_revet), kg(r.vol_mpo_granules_base))]];
    case 'rejects':
      return [['Disposal cost per year', times(tonne(r.vol_pertes_process), rate(p.cout_elimination, 't'), euros(r.vol_pertes_process * p.cout_elimination))]];
    case 'flakes':
      return [
        ['Washed flakes sold', times(kg(r.vol_mpo_granules_base), percent(p.part_mpo_flacons), kg(r.vol_mpo_flacons))],
        ['Revenue per year', times(kg(r.vol_mpo_flacons), rate(p.prix_paillettes, 'kg'), euros(r.revenu_paillettes_vente))],
      ];
    case 'blend':
      return [['Refillen cost per year', times(kg(r.vol_refillen), rate(p.prix_refillen, 'kg'), euros(r.cout_refillen))]];
    case 'compounding':
      return [
        ['Finished compound', `${kg(r.vol_mpo_compounding)} + ${kg(r.vol_refillen)} + ${kg(r.masse_additifs_totale)} → ${kg(r.vol_compound_total)}`],
        ['Extrusion energy per year', times(tonne(r.vol_compound_total), rate(p.cout_energie_extrudeuse, 't'), euros(r.cout_energie_extrudeuse))],
      ];
    case 'pellets':
      return [['Revenue per year', times(kg(r.vol_granules_vente), rate(p.prix_granules, 'kg'), euros(r.revenu_granules_vente))]];
    case 'shipment':
      return [
        ['Return cycles', `⌈${tonne(r.vol_3d_compound)} ÷ ${tonne(p.capacite_cycle_transport)}⌉ → ${number(r.nb_cycles_retour)}`],
        ['Return cost per year', times(number(r.nb_cycles_retour), euros(p.cout_cycle_transport_retour), euros(r.cout_transport_retour))],
      ];
    case 'printing':
      return [['Printer energy per year', times(tonne(r.vol_3d_compound), rate(p.cout_energie_imprimante, 't'), euros(r.cout_energie_imprimante))]];
    case 'objects':
      return [['Modeled value per year', times(kg(r.vol_3d_compound), rate(p.prix_objets_3d, 'kg'), euros(r.revenu_3d))]];
    default:
      throw new Error('Unknown workflow stage: ' + id);
  }
}
