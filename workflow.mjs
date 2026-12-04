import { getPreset, simulate, statusQuo } from './workflow-model.mjs';
import { locales, translate } from './workflow-i18n.mjs';
import { stageEstimates } from './workflow-stage-estimates.mjs';
import { getStageScene } from './workflow-guide.mjs';
import { connectMunicipalPanel } from './workflow-municipal.mjs';
import { coreplaRates, minorIslandsBonus } from './workflow-reference.mjs';
import { connectAnalysis } from './workflow-analysis-view.mjs';
import { readScenarioFile, scenarioFile, scenarioFileName } from './workflow-scenario-file.mjs';
import { parameterHelp } from './workflow-parameter-help.mjs';

const preferenceKey = 'plastron-workflow-language';
let language = 'en';
try {
  const savedLanguage = localStorage.getItem(preferenceKey);
  if (Object.hasOwn(locales, savedLanguage)) language = savedLanguage;
} catch {
  // The selector also works when the browser blocks storage.
}
let currency;
let preciseCurrency;
let decimal;
let estimateNumber;
let estimatePrice;
const t = (source, values) => translate(language, source, values);
const kg = tonnes => decimal.format(tonnes * 1000) + ' kg';
const euros = annual => preciseCurrency.format(annual);
const $ = id => document.getElementById(id);
const originalTitle = document.title;

const pageText = Array.from(document.querySelectorAll('[data-translate]'), node => [node, node.textContent]);
const pageLabels = Array.from(document.querySelectorAll('[data-translate-label]'), node => [node, node.getAttribute('aria-label')]);
const pageAlts = Array.from(document.querySelectorAll('[data-translate-alt]'), node => [node, node.getAttribute('alt')]);
const pageTitles = Array.from(document.querySelectorAll('[data-translate-title]'), node => [node, node.getAttribute('title')]);
// After the texts to translate are stored: the word PLASTRON in the page's text is shown with the project's logo (alt text PLASTRON for screen readers and
// copying), except in the footer and in the explanation lines under the block titles, where it stays a word. Text that changes later (translations, results) is watched, so it is replaced there too. Menu options,
// which cannot hold an image, keep the word.
const plastronLogo = () => Object.assign(document.createElement('img'), {
  className: 'plastron-word', src: './www/plastron-logo.svg', alt: 'PLASTRON',
});
function brandText(root) {
  if (!root || !root.isConnected) return;   // a text already removed from the page
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: node => node.nodeValue.includes('PLASTRON')
      && !node.parentElement?.closest('option, select, title, script, style, textarea, .wordmark, footer, .pane-heading p')
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = node.nodeValue.split('PLASTRON');
    const fragment = document.createDocumentFragment();
    parts.forEach((part, index) => {
      if (index) fragment.append(plastronLogo());
      if (part) fragment.append(part);
    });
    node.replaceWith(fragment);
  }
}
new MutationObserver(records => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType === Node.TEXT_NODE ? node.nodeValue.includes('PLASTRON') : node.nodeType === Node.ELEMENT_NODE) {
        brandText(node.nodeType === Node.TEXT_NODE ? node.parentNode : node);
      }
    }
    if (record.type === 'characterData' && record.target.nodeValue.includes('PLASTRON')) brandText(record.target.parentNode);
  }
}).observe(document.body, { childList: true, subtree: true, characterData: true });
brandText(document.body);

function localizePage() {
  const locale = locales[language];
  currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  preciseCurrency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
  decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  // Two decimals at most; a value below 0.01 keeps two significant digits, so it does not show as 0.
  const twoDecimals = (options = {}) => {
    const plain = new Intl.NumberFormat(locale, { ...options, maximumFractionDigits: 2 });
    const small = new Intl.NumberFormat(locale, { ...options, maximumSignificantDigits: 2 });
    return { format: value => (value !== 0 && Math.abs(value) < 0.01 ? small : plain).format(value) };
  };
  estimateNumber = twoDecimals();
  estimatePrice = twoDecimals({ style: 'currency', currency: 'EUR' });
  document.documentElement.lang = language;
  document.title = t(originalTitle);
  for (const button of $('language').querySelectorAll('button[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === language));
  }
  for (const [node, source] of pageText) node.textContent = t(source);
  for (const [node, source] of pageLabels) node.setAttribute('aria-label', t(source));
  for (const [node, source] of pageAlts) node.setAttribute('alt', t(source));
  for (const [node, source] of pageTitles) node.setAttribute('title', t(source));
}
const numberField = (key, label, min = 0, max = 1e9) => ({ key, label, min, max });
const toggleField = (key, label) => ({ key, label, checkbox: true });
const choiceField = (key, label, options) => ({ key, label, options });

const pathways = {
  status: ['Status quo', 'Collection and disposal'],
  revet: ['Centralized REVET', 'Recycling in Tuscany'],
  local: ['Local plant', 'Processing at the pilot site'],
};

// Stage positions are [column, row]. Columns say when (the phase); rows say where the material ends up:
// 1 disposal, 2 main line, 3 inputs, 4 products, 5 back to the town (labels in workflow.html).
const stages = {
  collection: {
    title: 'Marine collection', kind: 'source', position: [1, 2],
    amount: ({ p }) => p.vol_marin_total,
    detail: 'The same annual intake and collection rate apply to all three pathways.',
    metrics: ({ selected }) => [['Collection cost per year', euros(selected.cout_collecte)]],
    fields: [
      numberField('vol_marin_total', 'Collected marine plastic (t/year)', .01, 50),
      numberField('cout_collecte_marine', 'Collection cost (€/t)', 200, 2000),
    ],
  },
  sorting: {
    title: 'Local pre-sorting', kind: 'process', position: [2, 2],
    amount: ({ r }) => r.vol_marin,
    detail: 'Pre-sorting separates recyclable plastic from material sent to disposal. The model splits recyclables into PET and mixed polyolefins (MPO).',
    metrics: ({ r }) => [
      ['Sorted recyclables', kg(r.vol_recyclable)], ['Non-recyclable material', kg(r.vol_non_recyclable)],
      ['Pre-sorting and storage', euros(r.cout_stockage_tri)],
    ],
    fields: [
      numberField('taux_recyclable_marin', 'Recyclable share (%)', 10, 80),
      numberField('part_pet', 'PET share of recyclables (%)', 10, 80),
      numberField('cout_stockage_tri_local', 'Pre-sorting and storage (€/t)', 50, 500),
    ],
  },
  disposal: {
    title: 'Disposal', kind: 'waste', position: [3, 1],
    amount: ({ r, sq, mode }) => mode === 'status' ? sq.vol_decharge : r.vol_non_recyclable,
    detail: ({ mode }) => mode === 'status'
      ? 'All collected plastic goes to landfill or incineration.'
      : 'Non-recyclable material is rejected at pre-sorting. Mechanical recycling creates a separate stream of MPO rejects.',
    metrics: ({ r, sq, p, mode }) => mode === 'status'
      ? [['Total sent to disposal', kg(sq.vol_decharge)], ['Disposal cost per year', euros(sq.cout_elimination)]]
      : [['Rejected at sorting', kg(r.vol_non_recyclable)],
         ['Disposal cost for sorting rejects', euros(r.vol_non_recyclable * p.cout_elimination)],
         ['Total disposal, including MPO losses', kg(r.vol_non_recyclable + r.vol_pertes_process)]],
    fields: [numberField('cout_elimination', 'Landfill or incineration (€/t)', 50, 300)],
  },
  routing: {
    title: 'Outbound freight',
    kind: 'source', position: [3, 2], amount: ({ r }) => r.vol_recyclable,
    detail: 'The model ships the full sorted recyclable mass to REVET. The space factor increases the effective shipment load for uncompressed material. Freight is charged in whole cycles.',
    metrics: ({ r }) => [
      ['Recyclable mass routed', kg(r.vol_recyclable)],
      ['Effective load for freight', kg(r.vol_transport_effectif)],
      ['Outbound cycles', r.nb_cycles_aller], ['Outbound cost per year', euros(r.cout_transport_aller)],
    ],
    fields: [
      toggleField('marine_compresse', 'Pre-compressed before shipping'),
      numberField('taux_expansion_espace', 'Space factor if uncompressed', 1, 5),
      numberField('capacite_cycle_transport', 'Capacity per cycle (t)', 1, 100),
      numberField('cout_cycle_transport', 'Outbound cost per cycle (€)', 200, 20000),
    ],
  },
  pet: {
    title: 'Bulk PET sales', kind: 'output', position: [4, 4], amount: ({ r }) => r.vol_pet_vers_vente,
    detail: 'All sorted PET is sold in bulk. The model applies a handling cost and sales price directly to that stream.',
    metrics: ({ r }) => [
      ['Bulk PET sold', kg(r.vol_pet_vers_vente)], ['Handling cost per year', euros(r.cout_traitement_granules_pet_marche)],
      ['Revenue per year', euros(r.revenu_pet)],
    ],
    fields: [
      numberField('cout_traitement_pet', 'PET handling (€/t)', 0, 500),
      numberField('prix_pet', 'Bulk PET price (€/kg)', .05, 2),
    ],
  },
  recovery: {
    title: 'MPO recycling', kind: 'process', position: [4, 2], amount: ({ r }) => r.vol_mpo_granules_base,
    detail: 'The conversion rate applies only to mixed polyolefins. Recovered MPO is split between washed flakes and compounding.',
    metrics: ({ r }) => [
      ['MPO entering recycling', kg(r.vol_mpo_brut)], ['Recovered MPO', kg(r.vol_mpo_granules_base)],
      ['REVET gate fee per year', euros(r.cout_recyclage)],
      ['Shredding, washing and drying energy', euros(r.cout_energie_broyeur + r.cout_energie_laveuse + r.cout_energie_secheur)],
    ],
    fields: [
      numberField('taux_conversion_revet', 'MPO conversion (%)', 70, 99),
      numberField('part_mpo_flacons', 'Recovered MPO sold as flakes (%)', 0, 100),
      numberField('cout_recyclage_revet', 'REVET gate fee (€/t of MPO)', 0, 300),
      numberField('cout_energie_broyeur', 'Shredding energy (€/t)', 0, 200),
      numberField('cout_energie_laveuse', 'Washing energy (€/t)', 0, 200),
      numberField('cout_energie_secheur', 'Drying energy (€/t)', 0, 200),
    ],
  },
  rejects: {
    title: 'MPO process rejects', kind: 'waste', position: [4, 1], amount: ({ r }) => r.vol_pertes_process,
    detail: 'The difference between sorted MPO and recovered MPO is sent to landfill or incineration at the same disposal rate.',
    metrics: ({ r, p }) => [
      ['MPO process losses', kg(r.vol_pertes_process)],
      ['Disposal cost per year', euros(r.vol_pertes_process * p.cout_elimination)],
    ],
  },
  flakes: {
    title: 'Washed flakes', kind: 'output', position: [5, 4], amount: ({ r }) => r.vol_mpo_flacons,
    detail: 'This share of recovered MPO is sold after washing and drying, bypassing compounding.',
    metrics: ({ r }) => [['Washed flakes sold', kg(r.vol_mpo_flacons)], ['Revenue per year', euros(r.revenu_paillettes_vente)]],
    fields: [numberField('prix_paillettes', 'Washed flakes price (€/kg)', .05, 1.5)],
  },
  blend: {
    title: 'Refillen & additives', kind: 'input', position: [5, 3],
    amount: ({ r }) => r.vol_refillen + r.masse_additifs_totale,
    detail: 'Refillen and additives increase the final mass above the marine MPO input. The catalog weights are scaled to the target additive share when their sum is positive.',
    metrics: ({ r }) => [
      ['Refillen incorporated', kg(r.vol_refillen)], ['Additives incorporated', kg(r.masse_additifs_totale)],
      ['Refillen cost per year', euros(r.cout_refillen)], ['Additive cost per year', euros(r.cout_additifs_total)],
    ],
    fields: [
      numberField('prix_refillen', 'Refillen price (€/kg)', .1, 2),
      numberField('conc_antioxydant', 'Antioxidant catalog weight (%)', 0, 5),
      numberField('prix_antioxydant', 'Antioxidant price (€/kg)', 1, 50),
      numberField('conc_nucleant', 'Nucleating agent catalog weight (%)', 0, 5),
      numberField('prix_nucleant', 'Nucleating agent price (€/kg)', 1, 30),
      numberField('conc_compatibilisant', 'Compatibilizer catalog weight (%)', 0, 15),
      numberField('prix_compatibilisant', 'Compatibilizer price (€/kg)', 1, 50),
      numberField('conc_colorant', 'Colorant catalog weight (%)', 0, 15),
      numberField('prix_colorant', 'Colorant price (€/kg)', 1, 30),
      numberField('conc_filler', 'Filler catalog weight (%)', 0, 40),
      numberField('prix_filler', 'Filler price (€/kg)', -5, 10),
    ],
  },
  compounding: {
    title: 'Compounding', kind: 'process', position: [5, 2], amount: ({ r }) => r.vol_compound_total,
    detail: ({ p }) => p.formulation_sep_marche
      ? 'The 3D allocation applies to the incoming MPO. The two streams are blended separately, so their finished masses can differ even at a 50% allocation.'
      : 'The extruder blends marine MPO with Refillen and additives. The 3D allocation divides the blended output between 3D printing and market pellets.',
    metrics: ({ r }) => [
      ['Marine MPO input', kg(r.vol_mpo_compounding)], ['Finished compound', kg(r.vol_compound_total)],
      ['Extrusion energy per year', euros(r.cout_energie_extrudeuse)],
    ],
    fields: [
      numberField('part_additifs_compound', 'Target share of additives in blend (%)', 0, 60),
      numberField('part_refillen_plastique', 'Refillen share of plastic portion (%)', 0, 95),
      numberField('part_impression_3d', 'Allocation to 3D printing (%)', 0, 100),
      toggleField('formulation_sep_marche', 'Use a separate market pellet recipe'),
      numberField('part_additifs_marche', 'Additives in separate market recipe (%)', 0, 40),
      numberField('part_refillen_marche', 'Refillen share of market plastic portion (%)', 0, 95),
      numberField('cout_additifs_marche_kg', 'Market recipe additive price (€/kg)', 0, 30),
      numberField('cout_energie_extrudeuse', 'Extruder energy (€/t)', 0, 300),
    ],
  },
  pellets: {
    title: 'Market pellets', kind: 'output', position: [6, 4], amount: ({ r }) => r.vol_granules_vente,
    detail: 'Compounded pellets allocated to the market are sold for further processing.',
    metrics: ({ r }) => [['Compounded pellets sold', kg(r.vol_granules_vente)], ['Revenue per year', euros(r.revenu_granules_vente)]],
    fields: [numberField('prix_granules', 'Compounded pellet price (€/kg)', .1, 2)],
  },
  shipment: {
    title: 'Return freight',
    kind: 'source', position: [6, 5], amount: ({ r }) => r.vol_3d_compound,
    detail: 'Pellets allocated to municipal printing incur return freight in whole cycles.',
    metrics: ({ r }) => [
      ['Pellets for 3D printing', kg(r.vol_3d_compound)],
      ['Return cycles', r.nb_cycles_retour], ['Return cost per year', euros(r.cout_transport_retour)],
    ],
    fields: [
      toggleField('inclure_transport_retour', 'Include return freight'),
      numberField('cout_cycle_transport_retour', 'Return cost per cycle (€)', 100, 20000),
    ],
  },
  printing: {
    title: 'Municipal 3D printing', kind: 'process', position: [7, 5], amount: ({ r }) => r.vol_3d_compound,
    detail: ({ p, mode }) => {
      if (mode === 'local') return 'The model routes the 3D compound to the local printer without a freight charge.';
      if (!p.inclure_transport_retour) return 'The return freight charge is turned off. The model still allocates material to municipal printing.';
      return 'The model values the printed objects at the selected rate. This can represent sales or the estimated value of replacing municipal purchases.';
    },
    metrics: ({ r }) => [
      ['Pellets printed', kg(r.vol_3d_compound)], ['Printer energy per year', euros(r.cout_energie_imprimante)],
    ],
    fields: [
      numberField('cout_energie_imprimante', 'Printer energy (€/t)', 0, 500),
      numberField('capex_imprimante_3d', '3D printer investment (€)', 0, 60000),
      { ...toggleField('inclure_transport_retour', 'Include return freight'),
        visible: ({ mode }) => mode === 'revet' },
    ],
  },
  // The last stage: the objects printed for the town, shown only when there is 3D printing.
  objects: {
    title: 'Printed objects', kind: 'output', position: [7, 4], amount: ({ r }) => r.vol_3d_compound,
    detail: 'The objects printed for the town, such as benches, bins or signs. The model values them per kilogram: sales, or purchases the town avoids.',
    metrics: ({ r }) => [['Printed objects produced', kg(r.vol_3d_compound)], ['Modeled value per year', euros(r.revenu_3d)]],
    fields: [numberField('prix_objets_3d', '3D object value (€/kg)', 1, 30)],
  },
};

const extraFields = [
  numberField('capex_stockage', 'Storage setup (€)', 0, 50000),
  numberField('capex_manutention', 'Handling equipment and setup (€)', 0, 20000),
  numberField('duree_amortissement', 'Depreciation period (years)', 1, 15),
  numberField('capex_broyeur_local', 'Local shredder (€)', 0, 50000),
  numberField('capex_laveuse_locale', 'Local washer (€)', 0, 80000),
  numberField('capex_secheur_local', 'Local dryer (€)', 0, 50000),
  numberField('capex_extrudeuse_locale', 'Local extrusion line (€)', 0, 300000),
  numberField('part_mpo_plastique', 'Marine MPO share of plastic portion (%)', 5, 100),
  choiceField('type_compatibilisant', 'Compatibilizer type', { tecnobond: 'Tecnobond', epolene: 'Epolene E43' }),
  choiceField('type_filler', 'Filler type', {
    oeuf: 'Eggshell carbonate', olive: 'Olive pit powder', figue: 'Prickly pear powder',
    bois: 'Wood powder', caco3: 'Industrial calcium carbonate',
  }),
  choiceField('type_flux_corepla', 'COREPLA packaging category', {
    flusso_b: 'Flusso B', flusso_a: 'Flusso A', flusso_dl: 'Flusso DL', flusso_c: 'Flusso C',
    flusso_rpet: 'Flusso RPET', integre_revet: 'Already included by REVET', custom: 'Custom rate',
  }),
  toggleField('bonus_isole_corepla', 'Include minor islands bonus'),
  numberField('contribution_epr', 'Effective EPR contribution (€/t)', 0, 600),
  numberField('co2_evite_par_tonne', 'Gross avoided emissions (t CO₂e/t)', .5, 5),
  numberField('co2_prod_refillen', 'Refillen footprint (kg CO₂e/kg)', 0, 3),
];
const fieldsByKey = new Map([
  ...Object.values(stages).flatMap(({ fields }) => fields ?? []), ...extraFields,
].map(field => [field.key, field]));
const parameterGroups = [
  ['Collection and sorting', ['vol_marin_total', 'taux_recyclable_marin', 'part_pet',
    'taux_conversion_revet', 'part_mpo_flacons']],
  ['Operating costs and transport', ['cout_collecte_marine', 'cout_stockage_tri_local', 'marine_compresse',
    'taux_expansion_espace', 'capacite_cycle_transport', 'cout_cycle_transport', 'inclure_transport_retour',
    'cout_cycle_transport_retour', 'cout_recyclage_revet', 'cout_elimination', 'cout_traitement_pet']],
  ['Machine energy costs', ['cout_energie_broyeur', 'cout_energie_laveuse', 'cout_energie_secheur',
    'cout_energie_extrudeuse', 'cout_energie_imprimante']],
  ['Investment and depreciation', ['capex_stockage', 'capex_manutention', 'capex_imprimante_3d',
    'duree_amortissement', 'capex_broyeur_local', 'capex_laveuse_locale', 'capex_secheur_local', 'capex_extrudeuse_locale']],
  ['Recipes and additives', ['part_additifs_compound', 'part_refillen_plastique', 'part_mpo_plastique', 'prix_refillen',
    'conc_antioxydant', 'prix_antioxydant', 'conc_nucleant', 'prix_nucleant', 'type_compatibilisant',
    'conc_compatibilisant', 'prix_compatibilisant', 'conc_colorant', 'prix_colorant', 'type_filler', 'conc_filler',
    'prix_filler', 'part_impression_3d', 'formulation_sep_marche', 'part_additifs_marche',
    'part_refillen_marche', 'cout_additifs_marche_kg']],
  ['Revenues, EPR and carbon', ['prix_pet', 'prix_paillettes', 'prix_granules', 'prix_objets_3d',
    'type_flux_corepla', 'bonus_isole_corepla', 'contribution_epr', 'co2_evite_par_tonne', 'co2_prod_refillen']],
];

const sharedRecyclingEdges = [
  ['collection', 'sorting', ({ r }) => r.vol_marin],
  ['sorting', 'disposal', ({ r }) => r.vol_non_recyclable],
  ['recovery', 'rejects', ({ r }) => r.vol_pertes_process],
  ['recovery', 'flakes', ({ r }) => r.vol_mpo_flacons],
  ['recovery', 'compounding', ({ r }) => r.vol_mpo_compounding],
  ['blend', 'compounding', ({ r }) => r.vol_refillen + r.masse_additifs_totale],
  ['printing', 'objects', ({ r }) => r.vol_3d_compound],
  ['compounding', 'pellets', ({ r }) => r.vol_granules_vente],
];
const outboundFreightEdges = [
  ['sorting', 'routing', ({ r }) => r.vol_recyclable],
  ['routing', 'pet', ({ r }) => r.vol_pet_vers_vente],
  ['routing', 'recovery', ({ r }) => r.vol_mpo_brut],
];
const localProcessingEdges = [
  ['sorting', 'pet', ({ r }) => r.vol_pet_vers_vente, 'routing'],
  ['sorting', 'recovery', ({ r }) => r.vol_mpo_brut, 'routing'],
];
const returnFreightEdges = [
  ['compounding', 'shipment', ({ r }) => r.vol_3d_compound],
  ['shipment', 'printing', ({ r }) => r.vol_3d_compound],
];
const directPrintingEdges = [['compounding', 'printing', ({ r }) => r.vol_3d_compound, 'shipment']];
const disposalEdges = [['collection', 'disposal', ({ sq }) => sq.vol_decharge, 'sorting']];

const typeNames = {
  source: 'Collection & logistics', process: 'Processing', input: 'Blend inputs',
  output: 'Products', waste: 'Disposal',
};
const plainStageTitles = {
  sorting: 'Sort the collected plastic', pet: 'Sell plastic in bulk',
  recovery: 'Recycle mixed plastics', rejects: 'Recycling waste',
  blend: 'Ingredients for the blend', compounding: 'Make the blend',
  pellets: 'Pellets for sale', printing: 'Print objects in 3D', objects: 'Objects for the town',
};
const plainMetrics = {
  'Bulk PET sold': 'Plastic sold in bulk',
  'MPO entering recycling': 'Mixed plastics sent for recycling',
  'Recovered MPO': 'Mixed plastics recovered',
  'MPO process losses': 'Plastic lost during recycling',
  'Marine MPO input': 'Marine plastic in the blend',
  'Extrusion energy per year': 'Energy to make the blend per year',
  'EPR contribution': 'Contribution from producers',
};

let params = getPreset();
let mode = 'revet';
// One entry point for now (owner decision of 4 December 2026): the town view. The company view stays in the code;
// set COMPANY_VIEW to true and remove `hidden` from the .audience switch in workflow.html to offer it again.
const COMPANY_VIEW = false;
let audience = COMPANY_VIEW && new URLSearchParams(location.search).get('view') === 'enterprise' ? 'enterprise' : 'municipality';
let stage = 'collection';
let playback = null;
let playbackTimer = null;
let edgeFrame = null;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const narrowGuide = window.matchMedia('(max-width: 1150px)');
const guideOrder = ['collection', 'sorting', 'routing', 'recovery', 'compounding', 'shipment',
  'printing', 'objects', 'pet', 'pellets', 'flakes', 'blend', 'disposal', 'rejects'];
let guideSceneKey = '';
const context = () => {
  const sq = statusQuo(params);
  const revet = simulate(params, 'revet');
  const local = simulate(params, 'local');
  const r = mode === 'local' ? local : revet;
  const selected = mode === 'status' ? sq : r;
  const outboundFreight = mode === 'revet';
  const returnFreight = outboundFreight && params.inclure_transport_retour;
  const edges = mode === 'status' ? disposalEdges : [
    ...sharedRecyclingEdges,
    ...(outboundFreight ? outboundFreightEdges : localProcessingEdges),
    ...(returnFreight ? returnFreightEdges : directPrintingEdges),
  ];
  const skipped = new Map();
  if (mode === 'local') skipped.set('routing', 'sorting');
  if (mode !== 'status' && !returnFreight) skipped.set('shipment', 'printing');
  return { p: params, sq, revet, local, r, selected, mode, edges, skipped };
};
const title = (id, ctx) => {
  const label = typeof stages[id].title === 'function' ? stages[id].title(ctx) : stages[id].title;
  return t(audience === 'municipality' ? plainStageTitles[id] ?? label : label);
};
const metrics = (data, technical = false) => data.map(([label, value]) => {
  const display = audience === 'municipality' && !technical ? plainMetrics[label] ?? label : label;
  return `<div><dt>${t(display)}</dt><dd>${value}</dd></div>`;
}).join('');

// Results as slides (step 3): one message, one icon and one large figure per slide, for presenting the simulation.
// Only figures the model computes; the last slide keeps every figure and the accounting notes.
let slideIndex = 0;
const slides = () => [...document.querySelectorAll('#deck .slide')];
const bar = (label, value, max, kind, shown) => `<div class="deck-bar ${kind}"><span class="deck-bar-label">${label}</span>`
  + `<span class="deck-bar-track"><span class="deck-bar-fill" style="width:${max > 0 ? Math.max(1.5, 100 * Math.abs(value) / max) : 0}%"></span></span>`
  + `<span class="deck-bar-value">${shown}</span></div>`;
const bigFigure = (icon, value, unit, sentence) => `<div class="deck-hero"><span class="deck-icon" aria-hidden="true">${icon}</span>`
  + `<div><p class="deck-figure">${value}${unit ? ` <span>${unit}</span>` : ''}</p><p class="deck-sentence">${sentence}</p></div></div>`;
const plastronO = '<img src="./www/plastron-o.svg" alt="">';

function renderDeck(ctx) {
  const whole = new Intl.NumberFormat(locales[language], { maximumFractionDigits: 0 });
  const s = ctx.mode === 'status' ? null : ctx.r;
  const collected = ctx.p.vol_marin_total * 1000;
  const recovered = s ? (s.vol_marin - s.vol_non_recyclable - s.vol_pertes_process) * 1000 : 0;
  const products = s ? s.vol_produits_total * 1000 : 0;
  const share = collected > 0 ? 100 * recovered / collected : 0;
  const net = ctx.selected.cout_net, statusQuo = ctx.sq.cout_net, difference = net - statusQuo;
  const co2 = s ? s.co2_net_evite * 1000 : 0;
  const pathway = t(pathways[ctx.mode][0]);
  const differenceLine = Math.abs(difference) < 0.5 ? t('The same as the status quo.')
    : difference > 0 ? t('{amount} more per year than the status quo ({status}).', { amount: currency.format(difference), status: currency.format(statusQuo) })
      : t('{amount} less per year than the status quo ({status}).', { amount: currency.format(-difference), status: currency.format(statusQuo) });

  $('slide-glance').innerHTML = `<p class="deck-lead">${t('Simulation: {quantity} of marine plastic per year, scenario {scenario}, pathway {pathway}.', {
    quantity: `<strong>${whole.format(collected)} kg</strong>`, scenario: `<strong>${presetLabel()}</strong>`, pathway: `<strong>${pathway}</strong>` })}</p>`
    + '<div class="deck-tiles">'
    + [[plastronO, `${whole.format(recovered)} kg`, t('marine plastic recovered')],
      ['💶', currency.format(net), t('net cost per year')],
      ['🌍', `${whole.format(co2)} kg CO₂e`, t('avoided per year')]]
      .map(([icon, value, label], i) => `<button type="button" class="deck-tile" data-go="${i + 1}"><span class="deck-icon" aria-hidden="true">${icon}</span>`
        + `<strong>${value}</strong><span>${label}</span></button>`).join('')
    + '</div>';

  $('slide-plastic').innerHTML = s
    ? bigFigure(plastronO, whole.format(recovered), 'kg', t('of marine plastic kept out of disposal each year: {share}% of what is collected.', { share: whole.format(share) }))
      + `<div class="deck-bars">${[
        [t('Collected'), collected, 'collected'], [t('Recovered'), recovered, 'recovered'], [t('Finished products'), products, 'products'],
      ].map(([label, value, kind]) => bar(label, value, Math.max(collected, products), kind, `${whole.format(value)} kg`)).join('')}</div>`
      + `<p class="deck-note">${t('Finished products weigh more than the plastic recovered: the blend adds other materials.')}</p>`
    : bigFigure(plastronO, '0', 'kg', t('In the status quo the plastic is collected and disposed of: none is recovered. Choose a recycling pathway in step 1 to compare.'));

  const costMax = Math.max(Math.abs(net), Math.abs(statusQuo));
  $('slide-cost').innerHTML = bigFigure('💶', currency.format(net), '', `${t('net cost per year with the pathway {pathway}.', { pathway })} ${differenceLine}`)
    + `<div class="deck-bars">${bar(pathway, net, costMax, 'selected', currency.format(net))}${ctx.mode === 'status' ? '' : bar(t('Status quo'), statusQuo, costMax, 'status', currency.format(statusQuo))}</div>`
    + (s ? `<p class="deck-note">${t('Gross cost {gross}, of which annualized investment {capex}, minus revenue and modeled value {revenue}.', {
      gross: currency.format(s.cout_total), capex: currency.format(s.capex_annuel), revenue: currency.format(s.revenus_total) })}</p>` : '');

  $('slide-climate').innerHTML = bigFigure('🌍', whole.format(co2), 'kg CO₂e', s
    ? t('of greenhouse gas emissions avoided each year, net of the footprint of the added materials.')
    : t('In the status quo nothing is recycled, so no emissions are avoided.'))
    + `<p class="deck-note">${t('The carbon indicator applies an avoided-emissions factor to sorted recyclables and deducts the footprint of Refillen. The model calculates no separate freight or machine emissions.')}</p>`;

  $('slide-unit').innerHTML = s
    ? '<div class="deck-tiles">'
      + [['⚖️', s.cout_unitaire_granule == null ? '—' : `${euros(s.cout_unitaire_granule)}/kg`, t('production cost per kilo of material')],
        ['🤝', currency.format(s.revenu_epr ?? 0), t('contribution from producers (EPR) per year')],
        ['🪑', `${whole.format(products)} kg`, t('finished products per year')]]
        .map(([icon, value, label]) => `<div class="deck-tile"><span class="deck-icon" aria-hidden="true">${icon}</span><strong>${value}</strong><span>${label}</span></div>`).join('')
      + `</div><p class="deck-note">${t('The production cost per kilogram covers downstream processing and logistics. It excludes collection, pre-sorting and disposal.')}</p>`
    : bigFigure('⚖️', '—', '', t('In the status quo nothing is produced.'));
  showSlide(slideIndex);
}

function showSlide(index) {
  const all = slides();
  slideIndex = Math.max(0, Math.min(all.length - 1, index));
  all.forEach((slide, i) => { slide.hidden = i !== slideIndex; });
  $('deck-dots').innerHTML = all.map((slide, i) => `<button type="button" data-go="${i}" aria-label="${t('Slide {n}: {title}', { n: i + 1, title: slide.querySelector('h3').textContent })}"`
    + `${i === slideIndex ? ' aria-current="step"' : ''}></button>`).join('');
  $('deck-count').textContent = `${slideIndex + 1} / ${all.length}`;
  $('deck-prev').disabled = slideIndex === 0;
  $('deck-next').disabled = slideIndex === all.length - 1;
}

$('deck-prev').addEventListener('click', () => showSlide(slideIndex - 1));
$('deck-next').addEventListener('click', () => showSlide(slideIndex + 1));
$('deck').addEventListener('click', event => {
  const target = event.target.closest('[data-go]');
  if (target) showSlide(Number(target.dataset.go));
});
$('deck').addEventListener('keydown', event => {
  if (event.target.closest('input, textarea, select, summary')) return;
  if (event.key === 'ArrowRight') { showSlide(slideIndex + 1); event.preventDefault(); }
  if (event.key === 'ArrowLeft') { showSlide(slideIndex - 1); event.preventDefault(); }
});
$('deck-present').addEventListener('click', () => {
  const deck = $('deck');
  if (document.fullscreenElement) document.exitFullscreen();
  else deck.requestFullscreen?.().then(() => deck.focus()).catch(() => {});
});

// The page is a sequence of steps: set up the scenario, follow the material, results, detailed analysis.
// The address keeps the step (#flow, #results, #analysis), so the browser's back button also moves between them.
// Outside the setup step, the setup collapses into a one-line summary that can be reopened in place.
const steps = ['setup', 'flow', 'results', 'analysis'];
const stepFromHash = () => steps.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'setup';
let step = stepFromHash();
let setupExpanded = false;

function renderSteps() {
  const onSetup = step === 'setup';
  for (const id of steps.slice(1)) $('step-' + id).hidden = id !== step;
  $('setup-toggle').hidden = onSetup;
  $('setup-body').hidden = !onSetup && !setupExpanded;
  $('step-setup').classList.toggle('collapsed', !onSetup);
  $('setup-toggle-action').textContent = t('Change');
  document.body.dataset.step = step;
  for (const button of document.querySelectorAll('.steps button[data-step]')) {
    if (button.dataset.step === step) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  if (step === 'analysis') $('analysis-panel').open = true;
}

function renderSetupSummary() {
  if (!currency) return;
  const town = audience === 'municipality' && municipalDashboard.appliedVolume() !== null;
  // In steps 2 to 4: the four parts of the simulation in their boxes, as in the bar of step 1.
  const changed = changedSettings();
  // Each box is a button that returns to its block in step 1, as the values of the settings frame do.
  const chip = (part, icon, text) => `<button type="button" class="part-chip part-link" data-part="${part}" title="${t('Change this setting')}">${icon} <span>${text}</span></button>`;
  $('setup-summary').innerHTML = [
    chip('quantity', '<img class="q-icon" src="./www/plastron-o.svg" alt="">', (town ? `${$('municipality').selectedOptions[0]?.textContent} · ` : '') + kg(params.vol_marin_total) + ' / ' + t('year')),
    chip('scenario', '<span aria-hidden="true">🧭</span>', presetLabel()),
    chip('pathway', '<span aria-hidden="true">🚛</span>', t(pathways[mode][0])),
    settingsFrame(),
  ].join('');
  $('comparison-note').textContent = t('All three pathways treat the same {quantity} a year. Both recycling pathways follow the PLASTRON scenario {strategy}; the status quo sends everything to disposal. Choose one to follow its material.', {
    quantity: kg(params.vol_marin_total), strategy: presetLabel(),
  });
}

function goToStep(next, { push = true, focus = true } = {}) {
  if (!steps.includes(next)) return;
  const changed = next !== step;
  step = next;
  setupExpanded = false;
  if (push && changed) {
    const url = new URL(location.href);
    url.hash = next === 'setup' ? '' : next;
    history.pushState(null, '', url);
  }
  renderSteps();
  window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  if (focus) {
    const heading = $({ setup: 'setup-title', flow: 'flow-title', results: 'balance-title', analysis: 'analysis-title' }[next]);
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

// The strategy (a preset of the technical settings) is chosen with four cards, one radio button each.
const presetValue = () => document.querySelector('input[name="preset"]:checked')?.value ?? 'baseline_revet';
const presetLabel = () => document.querySelector('input[name="preset"]:checked')?.closest('label')
  .querySelector('.strategy-title').textContent;
// The bar pinned at the bottom of step 1: the quantity (the town's estimate, or the company's quantity), the
// scenario, and the main buttons.
let townEstimate = null;
function renderBar() {
  if (!decimal) return;
  const tonnes = audience === 'municipality' ? townEstimate : params.vol_marin_total;
  $('bar-quantity').textContent = tonnes === null ? t('Estimate incomplete') : kg(tonnes) + ' / ' + t('year');
  $('bar-scenario').textContent = presetLabel();
  $('bar-pathway').textContent = t(pathways[mode][0]);
  const changed = changedSettings();
  $('bar-settings').textContent = changed === 0 ? t('scenario values')
    : changed === 1 ? t('1 changed') : t('{count} changed', { count: changed });
  renderBlockSummaries();
  queueParts();
}

// How many technical settings the reader changed from the scenario's values (the quantity and the pathway do not count).
function changedSettings() {
  const base = getPreset(presetValue());
  return Object.keys(base).filter(key => !['vol_marin_total', 'mode_traitement'].includes(key) && params[key] !== base[key]).length;
}
function setPresetValue(value) {
  const input = document.querySelector(`input[name="preset"][value="${value}"]`);
  if (input) input.checked = true;
}

function renderAudience() {
  const municipal = audience === 'municipality';
  document.body.dataset.audience = audience;
  $('municipal-dashboard').hidden = !municipal;
  $('tab-town').hidden = !municipal;   // the town planner tab of step 4 exists only in the town view
  // The bar at the bottom of step 1 shows the town's buttons or the company's (CSS, by body[data-audience]).
  $('company-quantity').hidden = municipal;
  for (const button of document.querySelectorAll('button[data-audience]')) {
    button.setAttribute('aria-pressed', String(button.dataset.audience === audience));
  }
}

// The two recycling pathways first, the status quo on the right: the yardstick they are measured against.
for (const id of ['revet', 'local', 'status']) {
  const button = document.createElement('button');
  button.className = 'scenario';
  button.dataset.mode = id;
  // The same icons as the pathway cards of step 1.
  const icon = { revet: '🚛', local: '🏭', status: '🗑️' }[id];
  button.innerHTML = `<span class="scenario-icon" aria-hidden="true">${icon}</span><span class="scenario-title"></span><span class="scenario-cost"></span><span class="scenario-hint"></span>`;
  $('comparison').append(button);
}
for (const [id, { kind, position }] of Object.entries(stages)) {
  const button = document.createElement('button');
  button.className = 'node ' + kind;
  button.dataset.stage = id;
  button.style.gridArea = `${position[1]} / ${position[0]}`;
  button.innerHTML = '<span class="node-name"></span><span class="node-value"></span>';
  $('nodes').append(button);
}

function drawEdges(ctx) {
  const canvas = $('edges');
  const rect = $('diagram').getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);
  const pen = canvas.getContext('2d');
  if (!pen) return;
  pen.scale(scale, scale);
  for (const edge of ctx.edges) {
    const [source, target, amount, bypass] = edge;
    if (amount(ctx) <= 0) continue;
    const arrival = playback?.edgeSteps.get(edge);
    if (playback && arrival > playback.step) continue;
    const sourceBox = $('nodes').querySelector(`[data-stage="${source}"]`).getBoundingClientRect();
    const targetBox = $('nodes').querySelector(`[data-stage="${target}"]`).getBoundingClientRect();
    const sameColumn = sourceBox.left === targetBox.left;
    const down = sourceBox.top < targetBox.top;
    const x1 = (sameColumn ? sourceBox.left + sourceBox.width / 2 : sourceBox.right) - rect.left;
    const x2 = (sameColumn ? targetBox.left + targetBox.width / 2 : targetBox.left) - rect.left;
    const y1 = (sameColumn ? (down ? sourceBox.bottom : sourceBox.top) : sourceBox.top + sourceBox.height / 2) - rect.top;
    const y2 = (sameColumn ? (down ? targetBox.top : targetBox.bottom) : targetBox.top + targetBox.height / 2) - rect.top;
    const active = [source, target].includes(stage);
    // Use the nearest gutter for connections that skip over a block.
    const bypassBox = bypass && $('nodes').querySelector(`[data-stage="${bypass}"]`).getBoundingClientRect();
    const gutterEnd = bypassBox ? bypassBox.left - rect.left : x2;
    const middle = (x1 + gutterEnd) / 2;
    const currentEdge = playback && arrival === playback.step;
    const progress = currentEdge ? playback.progress : 1;
    if (progress === 0) continue;
    pen.strokeStyle = active || currentEdge ? '#243284' : '#8a93b8';
    pen.lineWidth = active || currentEdge ? 2 : 1.25;
    if (progress < 1) {
      const length = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      pen.setLineDash([length * progress, length]);
    }
    pen.beginPath();
    pen.moveTo(x1, y1);
    if (!sameColumn && y1 !== y2) {
      pen.lineTo(middle, y1);
      pen.lineTo(middle, y2);
    }
    pen.lineTo(x2, y2);
    if (progress === 1) {
      const angle = sameColumn ? (down ? Math.PI / 2 : -Math.PI / 2) : 0;
      for (const direction of [-1, 1]) {
        pen.moveTo(x2, y2);
        pen.lineTo(x2 - 5 * Math.cos(angle + direction * .55), y2 - 5 * Math.sin(angle + direction * .55));
      }
    }
    pen.stroke();
    pen.setLineDash([]);
  }
}

function startFromCollection() {
  const ctx = context();
  const flowing = ctx.edges.filter(([, , amount]) => amount(ctx) > 0);
  const incoming = new Map();
  for (const [source, target] of flowing) {
    if (!incoming.has(target)) incoming.set(target, []);
    incoming.get(target).push(source);
  }
  const depth = new Map();
  function arrival(id) {
    if (!depth.has(id)) {
      const upstream = incoming.get(id) ?? [];
      depth.set(id, upstream.length ? 1 + Math.max(...upstream.map(arrival)) : 0);
    }
    return depth.get(id);
  }
  const edgeSteps = new Map(flowing.map(edge => [edge, arrival(edge[1])]));
  const stageSteps = new Map([['collection', 0]]);
  for (const [edge, step] of edgeSteps) {
    const [source, target] = edge;
    stageSteps.set(target, step);
    // Reveal external inputs such as Refillen when they join the main flow.
    if (!incoming.has(source) && !stageSteps.has(source)) stageSteps.set(source, step);
  }
  playback = { ctx, edgeSteps, stageSteps, step: 0, last: Math.max(0, ...edgeSteps.values()), progress: 1 };
}

function stopPlayback() {
  clearTimeout(playbackTimer);
  cancelAnimationFrame(edgeFrame);
  playbackTimer = null;
  edgeFrame = null;
  if (playback) playback.progress = 1;
}

function showAllFlows() {
  stopPlayback();
  playback = null;
}

function renderPlayer(ctx) {
  const playing = playbackTimer !== null;
  const finished = playback && playback.step === playback.last;
  const icon = playing ? 'Ⅱ' : '▶';
  // The three labels sit on top of each other and only one shows, so the button keeps the width of the longest
  // and the buttons after it never move between clicks.
  const shown = playing ? 'Pause' : finished ? 'Replay' : 'Play';
  $('flow-play').innerHTML = ['Play', 'Pause', 'Replay'].map(label => `<span${label === shown ? '' : ' class="off" aria-hidden="true"'}>`
    + `${label === 'Pause' ? 'Ⅱ' : '▶'} ${t(label)}</span>`).join('');
  $('flow-play').setAttribute('aria-label', t(playing ? 'Pause' : finished ? 'Replay' : 'Play'));
  $('inspector-play').textContent = playing ? 'Ⅱ' : '▶';
  $('inspector-play').setAttribute('aria-label', t(playing ? 'Pause' : finished ? 'Replay' : 'Play'));
  $('inspector-play').title = t(playing ? 'Pause' : finished ? 'Replay' : 'Play');
  $('inspector-play').classList.toggle('playing', playing);
  $('flow-prev').disabled = !playback || playback.step === 0;
  $('flow-next').disabled = Boolean(finished);
  $('flow-all').disabled = !playback;
  if (!playback) {
    $('flow-progress').textContent = t('All flows shown');
    return;
  }
  const reached = [...playback.stageSteps].filter(([, step]) => step === playback.step);
  const names = new Intl.ListFormat(locales[language]).format(reached.map(([id]) => title(id, ctx)));
  $('flow-progress').textContent = t('Step {current} of {total} · {stages}', {
    current: playback.step + 1, total: playback.last + 1, stages: names,
  });
}

function stagesAtStep() {
  if (!playback) return [];
  return guideOrder.filter(id => playback.stageSteps.get(id) === playback.step);
}

function positionGuide() {
  $(narrowGuide.matches ? 'guide-mobile' : 'guide-desktop').append($('stage-guide'));
}

function renderGuide(ctx) {
  const sceneKey = [stage, mode, language, audience, playback?.step ?? 'all'].join('|');
  if (sceneKey !== guideSceneKey) {
    guideSceneKey = sceneKey;
    const { icons, input, output, explanation, example, source } = getStageScene(stage, language);
    $('guide-scene').innerHTML = `
      <p class="guide-stage-name">${title(stage, ctx)}</p>
      <div class="guide-route">
        <div class="guide-stop"><span aria-hidden="true">${icons[0]}</span><span>${input}</span></div>
        <div class="guide-track" aria-hidden="true"><span class="guide-token"></span></div>
        <div class="guide-stop"><span aria-hidden="true">${icons[1]}</span><span>${output}</span></div>
      </div>
      <p>${explanation}</p>`
      + (example ? `<div class="guide-example"><p><strong>${t('Project example')}</strong> · ${example}</p>
        <a href="${source}" target="_blank" rel="noopener noreferrer">${t('Project source')}</a></div>` : '');
  }
  const branches = stagesAtStep();
  $('guide-branches').innerHTML = branches.length > 1 ? branches.map(id =>
    `<button type="button" class="guide-choice" data-guide-stage="${id}" aria-pressed="${stage === id}">${title(id, ctx)}</button>`).join('') : '';
}

function followStep() {
  const viewport = $('diagram').parentElement;
  if (viewport.scrollWidth <= viewport.clientWidth) return;
  const latest = [...$('nodes').children].filter(node => node.classList.contains('current-step'));
  if (!latest.length) return;
  const right = Math.max(...latest.map(node => node.offsetLeft + node.offsetWidth));
  viewport.scrollTo({ left: Math.max(0, right + 28 - viewport.clientWidth),
    behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function showStep(step, animate = false) {
  cancelAnimationFrame(edgeFrame);
  edgeFrame = null;
  playback.step = step;
  const nextStage = stagesAtStep()[0] ?? 'collection';
  const stageChanged = stage !== nextStage;
  stage = nextStage;
  const drawInMotion = animate && step > 0 && !reducedMotion.matches;
  playback.progress = drawInMotion ? 0 : 1;
  render({ inputs: stageChanged });
  followStep();
  if (!drawInMotion) return;
  const started = performance.now();
  const frame = time => {
    playback.progress = Math.max(0, Math.min(1, (time - started) / 550));
    drawEdges(playback.ctx);
    edgeFrame = playback.progress < 1 ? requestAnimationFrame(frame) : null;
  };
  edgeFrame = requestAnimationFrame(frame);
}

function queueNextStep() {
  playbackTimer = setTimeout(() => {
    const next = playback.step + 1;
    if (next < playback.last) queueNextStep();
    else playbackTimer = null;
    showStep(next, true);
  }, 6500);   // seconds per playback step: a little slower, at the owner's request
}

// Fields show at most two decimals; the calculations keep the full value until the reader types a new one.
const shownValue = value => typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value * 100) / 100) : String(value);

function renderField({ key, label, min, max, checkbox, options }, prefix = '') {
  const control = prefix + key;
  const title = t(label);
  // In the technical settings, each value has a ? button that opens its explanation in the guide beside them.
  const help = prefix === 'all-' && parameterHelp[key]
    ? `<button type="button" class="field-help" data-help="${key}" aria-controls="parameter-guide" aria-label="${t('What does this mean? {label}', { label: title })}">?</button>` : '';
  if (checkbox) {
    const toggle = `<label class="field toggle"><input id="${control}" type="checkbox" data-field="${key}" ${params[key] ? 'checked' : ''}>${title}</label>`;
    return help ? `<div class="field-row">${toggle}${help}</div>` : toggle;
  }
  const input = options
    ? `<select id="${control}" data-field="${key}">${Object.entries(options).map(([value, name]) =>
      `<option value="${value}" ${params[key] === value ? 'selected' : ''}>${t(name)}</option>`).join('')}</select>`
    : `<input id="${control}" data-field="${key}" type="number" step="any" min="${min}" max="${max}" value="${shownValue(params[key])}">`;
  if (help) return `<div class="field"><div class="field-label"><label for="${control}">${title}</label>${help}</div>${input}</div>`;
  return `<div class="field"><label for="${control}">${title}</label>${input}</div>`;
}

// The guide beside the technical settings: what the selected value means, its baseline value, its accepted range
// and the stages that use it.
const baselineParams = getPreset('baseline_revet');
let helpKey = null;

function renderParameterHelp() {
  for (const node of $('all-parameters').querySelectorAll('.help-active')) node.classList.remove('help-active');
  const field = fieldsByKey.get(helpKey);
  if (!field || !parameterHelp[helpKey]) {
    $('parameter-guide-body').innerHTML = `<p>${t('Select a value, or its ? button, to see what it means, its baseline value and where the model uses it.')}</p>`;
    return;
  }
  const baseline = baselineParams[helpKey];
  const shown = field.checkbox ? t(baseline ? 'Yes' : 'No')
    : field.options ? t(field.options[baseline] ?? String(baseline))
      : new Intl.NumberFormat(locales[language], { maximumFractionDigits: 2 }).format(baseline);
  const facts = [[t('Baseline value'), shown]];
  if (!field.checkbox && !field.options) {
    const number = new Intl.NumberFormat(locales[language], { maximumFractionDigits: 2 });
    facts.push([t('Accepted range'), `${number.format(field.min)} – ${number.format(field.max)}`]);
  }
  const usedAt = Object.entries(stages).filter(([, stage]) => stage.fields?.some(item => item.key === helpKey))
    .map(([id]) => title(id, context()));
  if (usedAt.length) facts.push([t('Stage in the workflow'), usedAt.join(', ')]);
  $('parameter-guide-body').innerHTML = `<p class="parameter-guide-name">${t(field.label)}</p>`
    + parameterHelp[helpKey].map(text => `<p>${t(text)}</p>`).join('')
    + `<dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  $('all-' + helpKey)?.closest('.field, .field-row')?.classList.add('help-active');
}

function showParameterHelp(key) {
  if (key === helpKey || !parameterHelp[key]) return;
  helpKey = key;
  renderParameterHelp();
}

function renderParameters() {
  const openGroups = new Set([...$('all-parameters').querySelectorAll('details[open]')].map(group => group.dataset.group));
  $('all-parameters').innerHTML = parameterGroups.map(([label, keys], index) =>
    `<details class="parameter-group" data-group="${index}" ${openGroups.has(String(index)) ? 'open' : ''}>
      <summary>${t(label)}</summary>
      <div class="parameter-grid">${keys.map(key => renderField(fieldsByKey.get(key), 'all-')).join('')}</div>
    </details>`).join('');
  // The company view asks the quantity on its own, before the scenarios; it is the same assumption as in the settings.
  $('company-quantity-fields').innerHTML = renderField(fieldsByKey.get('vol_marin_total'), 'company-');
  renderParameterHelp();
}

function syncInputs(source) {
  for (const control of document.querySelectorAll('[data-field]')) {
    if (control === source) continue;
    const value = params[control.dataset.field];
    if (control.type === 'checkbox') control.checked = value;
    else if (control.value !== shownValue(value)) control.value = shownValue(value);
  }
}

function renderInputs(ctx) {
  $('stage-inputs').scrollTop = 0;
  const current = stages[stage];
  const fields = (current.fields ?? []).filter(field => !field.visible || field.visible(ctx));
  if (!fields.length) {
    $('stage-inputs').replaceChildren();
    return;
  }
  $('stage-inputs').innerHTML = `<details open><summary>${t('Adjust assumptions')}</summary>`
    + fields.map(field => renderField(field)).join('')
    + '</details>';
}

function render({ inputs = false } = {}) {
  const ctx = context();
  if (ctx.skipped.has(stage)) {
    stage = ctx.skipped.get(stage);
    inputs = true;
  }
  const costs = { status: ctx.sq.cout_net, revet: ctx.revet.cout_net, local: ctx.local.cout_net };
  for (const button of $('comparison').children) {
    const id = button.dataset.mode;
    const [label, hint] = pathways[id];
    button.setAttribute('aria-pressed', String(mode === id));
    button.querySelector('.scenario-title').textContent = t(label);
    button.querySelector('.scenario-hint').textContent = t(hint);
    button.querySelector('.scenario-cost').textContent = currency.format(costs[id]);
  }
  for (const button of $('nodes').children) {
    const id = button.dataset.stage;
    const applies = mode !== 'status' || ['collection', 'disposal'].includes(id);
    const skipped = ctx.skipped.has(id);
    const amount = applies && !skipped ? stages[id].amount(ctx) : 0;
    const arrival = playback?.stageSteps.get(id);
    const upcoming = arrival !== undefined && arrival > playback.step;
    button.classList.toggle('inactive', applies && !skipped && amount <= 0);
    button.classList.toggle('outside', !applies);
    button.classList.toggle('skipped', skipped);
    button.classList.toggle('upcoming', upcoming);
    button.classList.toggle('current-step', arrival !== undefined && arrival === playback.step);
    button.disabled = !applies || skipped || upcoming;
    button.setAttribute('aria-pressed', String(id === stage));
    button.querySelector('.node-name').textContent = title(id, ctx);
    const label = skipped ? 'Skipped' : applies ? 'No flow' : 'Outside this pathway';
    // A stage the playback has not reached yet shows a dash: it still has to fill up.
    button.querySelector('.node-value').textContent = upcoming ? '—' : amount > 0 ? kg(amount) : t(label);
  }
  // The pictures above the columns: the column of the current step (or of the selected stage) lights up, and the
  // columns the playback has reached keep their colour.
  const column = id => stages[id].position[0];
  const activeColumns = new Set(playback
    ? [...playback.stageSteps].filter(([, step]) => step === playback.step).map(([id]) => column(id))
    : [column(stage)]);
  const reachedColumns = new Set(playback
    ? [...playback.stageSteps].filter(([, step]) => step <= playback.step).map(([id]) => column(id))
    : Object.keys(stages).map(column));
  for (const picture of $('phase-strip').children) {
    const col = Number(picture.dataset.col);
    picture.classList.toggle('active', activeColumns.has(col));
    picture.classList.toggle('reached', reachedColumns.has(col));
  }
  const current = stages[stage];
  $('stage-type').className = 'stage-type ' + current.kind;
  $('stage-type').textContent = t(typeNames[current.kind]);
  $('stage-title').textContent = title(stage, ctx);
  const detail = typeof current.detail === 'function' ? current.detail(ctx) : current.detail;
  const estimates = stageEstimates(stage, ctx, {
    number: value => estimateNumber.format(value), price: value => estimatePrice.format(value),
    kg: tonnes => estimateNumber.format(tonnes * 1000) + ' kg', euros,
  });
  const estimateOpen = $('stage-estimate')?.open ? ' open' : '';
  const connections = ctx.edges.flatMap(edge => {
    const [source, target, amount] = edge;
    if (source !== stage && target !== stage) return [];
    if (playback && playback.edgeSteps.get(edge) > playback.step) return [];
    const other = source === stage ? target : source;
    const mass = amount(ctx);
    if (mass <= 0) return [];
    const label = t(source === stage ? 'To {stage}' : 'From {stage}', { stage: title(other, ctx) });
    return [`<button type="button" data-follow="${other}">${label} · ${kg(mass)}</button>`];
  }).join('');
  const technicalNote = `<p>${t(detail)}</p>`;
  $('stage-detail').innerHTML = (audience === 'enterprise' ? technicalNote : '')
    + `<dl class="metrics">${metrics(current.metrics(ctx))}</dl>`
    + `<details class="estimate" id="stage-estimate"${estimateOpen}><summary>${t('How this estimate is calculated')}</summary>`
    + (audience === 'municipality' ? technicalNote : '')
    + `<dl class="metrics">${metrics(estimates, true)}</dl></details>`
    + (connections ? `<div class="connections" aria-label="${t('Connected stages')}">${connections}</div>` : '');
  if (inputs) renderInputs(ctx);
  const s = mode === 'status' ? null : ctx.r;
  $('balance').innerHTML = metrics([
    ['Gross cost', currency.format(s?.cout_total ?? ctx.sq.cout_net)],
    ['Revenue and modeled value', currency.format(s?.revenus_total ?? 0)],
    ['Annualized investment', currency.format(s?.capex_annuel ?? 0)],
    ['Net annual cost', currency.format(ctx.selected.cout_net)],
    // A positive figure reads as a saving, a negative one as an extra cost, never as a negative saving.
    ctx.sq.cout_net >= ctx.selected.cout_net
      ? ['Saving vs. status quo', currency.format(ctx.sq.cout_net - ctx.selected.cout_net)]
      : ['Extra cost vs. status quo', currency.format(ctx.selected.cout_net - ctx.sq.cout_net)],
    ['Production unit cost', s?.cout_unitaire_granule == null ? '—' : euros(s.cout_unitaire_granule) + '/kg'],
    ['Finished output', kg(s?.vol_produits_total ?? 0)],
    ['Marine plastic diverted', kg(s ? s.vol_marin - s.vol_non_recyclable - s.vol_pertes_process : 0)],
    ['EPR contribution', currency.format(s?.revenu_epr ?? 0)],
    ['Net CO₂ avoided', decimal.format((s?.co2_net_evite ?? 0) * 1000) + ' kg CO₂e'],
  ]);
  renderDeck(ctx);
  renderPlayer(ctx);
  renderGuide(ctx);
  municipalDashboard.update({
    tonnes: params.vol_marin_total, netCost: ctx.selected.cout_net, pathway: t(pathways[mode][0]), params,
  });
  analysis.update(ctx);
  renderSetupSummary();
  renderBar();
  $('reset').hidden = changedSettings() === 0;
  const pathwayInput = document.querySelector(`input[name="pathway"][value="${mode}"]`);
  if (pathwayInput) pathwayInput.checked = true;
  drawEdges(ctx);
}

$('flow-play').addEventListener('click', () => {
  if (playbackTimer !== null) {
    stopPlayback();
    render();
    return;
  }
  if (!playback || playback.step === playback.last) {
    stopPlayback();
    startFromCollection();
    if (playback.last > 0) queueNextStep();
    showStep(0);
  } else {
    // Resuming after a pause: move to the next step at once, then keep the usual pace.
    const next = playback.step + 1;
    if (next < playback.last) queueNextStep();
    else playbackTimer = null;
    showStep(next, true);
  }
});
$('inspector-play').addEventListener('click', () => $('flow-play').click());
$('flow-prev').addEventListener('click', () => {
  stopPlayback();
  showStep(playback.step - 1);
});
$('flow-next').addEventListener('click', () => {
  stopPlayback();
  const next = playback ? playback.step + 1 : 0;
  if (!playback) startFromCollection();
  showStep(next, true);
});
$('flow-all').addEventListener('click', () => {
  showAllFlows();
  render();
});

// The pathway: chosen in step 1 or in the comparison of step 2; both show the same choice.
function setMode(next) {
  if (!pathways[next] || mode === next) return;
  showAllFlows();
  mode = next;
  if (mode === 'status' && !['collection', 'disposal'].includes(stage)) stage = 'collection';
  render({ inputs: true });
}
$('comparison').addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (button) setMode(button.dataset.mode);
});
$('pathway-choice').addEventListener('change', event => setMode(event.target.value));

function selectStage(id, moveFocus = false) {
  stage = id;
  render({ inputs: true });
  if (moveFocus || window.matchMedia('(max-width: 1150px)').matches) {
    $('stage-title').setAttribute('tabindex', '-1');
    $('stage-title').focus();
  }
}
$('nodes').addEventListener('click', event => {
  const button = event.target.closest('[data-stage]');
  if (button) selectStage(button.dataset.stage);
});
$('stage-detail').addEventListener('click', event => {
  const button = event.target.closest('[data-follow]');
  if (button) selectStage(button.dataset.follow, true);
});
$('guide-branches').addEventListener('click', event => {
  const button = event.target.closest('[data-guide-stage]');
  if (!button) return;
  stopPlayback();
  stage = button.dataset.guideStage;
  render({ inputs: true });
  $('guide-branches').querySelector(`[data-guide-stage="${stage}"]`).focus({ preventScroll: true });
});
$('guide-calculation').addEventListener('click', () => {
  const calculation = $('stage-estimate');
  calculation.open = true;
  calculation.querySelector('summary').focus();
});

function updateAssumption(event) {
  const input = event.target;
  const key = input.dataset.field;
  if (!key || !input.validity.valid || (input.type === 'number' && !Number.isFinite(input.valueAsNumber))) return;
  showFieldNote(input, null);
  showAllFlows();
  if (input.type === 'checkbox') params[key] = input.checked;
  else if (input.type === 'number') params[key] = input.valueAsNumber;
  else params[key] = input.value;
  if (key === 'part_refillen_plastique') params.part_mpo_plastique = 100 - params[key];
  if (key === 'part_mpo_plastique') params.part_refillen_plastique = 100 - params[key];
  if (key === 'type_compatibilisant') params.prix_compatibilisant = params.type_compatibilisant === 'tecnobond' ? 2.90 : 6;
  if (['type_flux_corepla', 'bonus_isole_corepla'].includes(key) && params.type_flux_corepla !== 'custom') {
    const bonus = params.bonus_isole_corepla && params.type_flux_corepla !== 'integre_revet' ? minorIslandsBonus : 0;
    params.contribution_epr = Math.round((coreplaRates[params.type_flux_corepla] + bonus) * 100) / 100;
  }
  syncInputs(input);
  render();
}

// Notes shown where this page deliberately behaves differently from the Shiny app in app.R. They appear only
// with ?compare=shiny in the address, used while app.R is kept for comparison; visitors see plain range notes.
// Shiny number boxes accept values outside their range and fall back to the baseline when empty;
// its sliders, listed here, cannot leave their range or be emptied.
const compareWithShiny = new URLSearchParams(location.search).get('compare') === 'shiny';
const shinyBaseline = getPreset('baseline_revet');
const shinySliders = new Set([
  'taux_recyclable_marin', 'part_pet', 'taux_conversion_revet', 'part_mpo_flacons', 'part_additifs_compound',
  'part_refillen_plastique', 'part_mpo_plastique', 'conc_antioxydant', 'conc_nucleant', 'conc_compatibilisant',
  'conc_colorant', 'conc_filler', 'part_additifs_marche', 'part_refillen_marche', 'part_impression_3d', 'prix_paillettes',
]);
const figure = value => new Intl.NumberFormat(locales[language], { maximumFractionDigits: 3 }).format(value);
let presetNote = null;

function showFieldNote(input, message) {
  const field = input.closest('.field');
  if (!field) return;
  let note = field.querySelector('.shiny-note');
  if (!message) {
    note?.remove();
    return;
  }
  if (!note) {
    note = document.createElement('p');
    note.className = 'shiny-note';
    note.setAttribute('role', 'status');
    field.append(note);
  }
  note.textContent = message;
}

function renderPresetNote() {
  const note = $('preset-note');
  note.hidden = !presetNote;
  note.textContent = presetNote
    ? t('This preset keeps your town’s intake of {volume} t/year. The Shiny app would reset it to {preset} t/year.', {
      volume: figure(presetNote.volume), preset: figure(presetNote.preset),
    })
    : '';
}

function resetInvalidInput(event) {
  const input = event.target;
  const key = input.dataset.field;
  if (!key || input.type !== 'number' || (input.validity.valid && Number.isFinite(input.valueAsNumber))) return;
  const kept = figure(params[key]);
  const slider = shinySliders.has(key);
  let message;
  if (input.validity.rangeUnderflow || input.validity.rangeOverflow) {
    message = t(!compareWithShiny ? 'Outside the accepted range of {min}–{max}: this page keeps {kept}.' : slider
      ? 'Outside the accepted range of {min}–{max}: this page keeps {kept}. The Shiny slider stops at the same limits.'
      : 'Outside the accepted range of {min}–{max}: this page keeps {kept}. The Shiny app would calculate with the typed value.', {
      min: figure(Number(input.min)), max: figure(Number(input.max)), kept,
    });
  } else {
    message = t(!compareWithShiny || slider || params[key] === shinyBaseline[key]
      ? 'Empty or not a number: this page keeps {kept}.'
      : 'Empty or not a number: this page keeps {kept}. The Shiny app would use the baseline value {baseline}.', {
      kept, baseline: figure(shinyBaseline[key]),
    });
  }
  input.value = params[key];
  showFieldNote(input, message);
}

// The windows that explain the PLASTRON scenarios and the pathways, with the reader's own numbers.
let infoKind = null;
function renderInfo() {
  const percent = value => new Intl.NumberFormat(locales[language], { maximumFractionDigits: 0 }).format(value) + ' %';
  if (infoKind === 'scenarios') {
    $('info-explain-title').textContent = t('How the PLASTRON scenarios work');
    const rows = [['baseline_revet', '⚖️', 'Mixed products'], ['flakes_focus', '♻️', 'Flakes only'], ['high_3d_municipal', '🖨️', 'Municipal 3D printing']]
      .map(([id, icon, name]) => {
        const preset = getPreset(id);
        const flakes = preset.part_mpo_flacons;
        const printed = (100 - flakes) * preset.part_impression_3d / 100;
        const pellets = 100 - flakes - printed;
        const segment = (cls, share) => share > 0 ? `<span class="split-${cls}" style="flex-basis:${share}%">${percent(share)}</span>` : '';
        return `<div class="split-row"><span class="split-name"><span aria-hidden="true">${icon}</span> ${t(name)}</span>`
          + `<span class="split-bar" role="img" aria-label="${t('Washed flakes')} ${percent(flakes)}, ${t('3D printing')} ${percent(printed)}, ${t('Pellets for sale')} ${percent(pellets)}">`
          + segment('flakes', flakes) + segment('printed', printed) + segment('pellets', pellets) + '</span></div>';
      }).join('');
    $('info-explain-body').innerHTML = `<p>${t('Every scenario starts from the same sorted plastic. PET is always sold in bulk. The mixed polyolefins are washed, then split between three products: the scenario sets that split.')}</p>`
      + `<div class="split-chart">${rows}<div class="split-legend" aria-hidden="true"><span><i class="split-flakes"></i>${t('Washed flakes')}</span>`
      + `<span><i class="split-printed"></i>${t('3D printing')}</span><span><i class="split-pellets"></i>${t('Pellets for sale')}</span></div></div>`
      + `<p class="explain-current">🗑️ <strong>${t('Status quo')}</strong>: ${t('nothing is recycled; everything collected goes to landfill or incineration. Each scenario is measured against it.')}</p>`
      + `<p>${t('Choosing a scenario fills in three technical settings: the share sold as flakes, the share of the blend printed in 3D, and the return trips for the 3D pellets. You can still change them, and the bar at the bottom counts your changes.')}</p>`;
  } else {
    $('info-explain-title').textContent = t('How the pathways work');
    const ctx = context();
    const p = params;
    const machines = p.capex_broyeur_local + p.capex_laveuse_locale + p.capex_secheur_local + p.capex_extrudeuse_locale;
    const item = (icon, name, text, net) => `<div class="pathway-explain"><span class="strategy-icon" aria-hidden="true">${icon}</span>`
      + `<div><strong>${t(name)}</strong> · <span class="pathway-net">${t('net cost {cost}/year', { cost: currency.format(net) })}</span><p>${text}</p></div></div>`;
    $('info-explain-body').innerHTML = `<p>${t('The pathway decides where the plastic is processed. With your simulation:')}</p>`
      + item('🚛', 'Centralized REVET', t(ctx.revet.nb_cycles_aller === 1
        ? 'Sorted plastic travels by truck to REVET in Tuscany: one trip a year at {cost}. REVET charges {fee} per tonne to wash it. Pellets for 3D printing come back by truck.'
        : 'Sorted plastic travels by truck to REVET in Tuscany: {trips} trips a year at {cost} each. REVET charges {fee} per tonne to wash it. Pellets for 3D printing come back by truck.', {
        trips: ctx.revet.nb_cycles_aller, cost: currency.format(p.cout_cycle_transport), fee: currency.format(p.cout_recyclage_revet) }), ctx.revet.cout_net)
      + item('🏭', 'Local plant', t('The town buys its own machines (shredder, washer, dryer and extrusion line): {capex}, spread over {years} years. No trips to Tuscany.', {
        capex: currency.format(machines), years: p.duree_amortissement }), ctx.local.cout_net)
      + item('🗑️', 'Status quo', t('Everything collected goes to landfill or incineration, at {fee} per tonne. It is the baseline.', {
        fee: currency.format(p.cout_elimination) }), ctx.sq.cout_net)
      + `<p class="explain-note">${t('Net cost = all costs, including equipment spread over the years, minus sales, the estimated value of 3D objects and the compensation from packaging producers. Step 2 shows the three side by side.')}</p>`;
  }
}
document.querySelector('main').addEventListener('click', event => {
  const link = event.target.closest('[data-info]');
  if (!link) return;
  infoKind = link.dataset.info;
  renderInfo();
  $('info-explain').showModal();
});
$('info-explain-close').addEventListener('click', () => $('info-explain').close());
$('info-explain').addEventListener('click', event => {
  if (event.target === $('info-explain')) $('info-explain').close();
});

// Blocks of step 1 that can be closed with their arrow; a closed block shows its choice on the right.
const collapsible = [$('municipal-dashboard'), $('company-quantity'), document.querySelector('.strategy-panel'), document.querySelector('.pathway-panel')];
for (const block of collapsible) {
  const heading = block.querySelector(':scope > .pane-heading');
  const summary = document.createElement('span');
  summary.className = 'block-summary';
  // The block's label becomes the button that opens and closes it, with the arrow inside it at its right end.
  const label = heading.querySelector(':scope > .part-chip');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'part-chip collapse-chip';
  toggle.setAttribute('aria-expanded', 'true');
  while (label.firstChild) toggle.append(label.firstChild);   // keeps the translated nodes
  const arrow = document.createElement('span');
  arrow.className = 'collapse-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  toggle.append(arrow);
  label.replaceWith(toggle);
  toggle.addEventListener('click', () => {
    const closed = block.classList.toggle('collapsed');
    toggle.setAttribute('aria-expanded', String(!closed));
    renderBlockLabels();
  });
  heading.append(summary);
  // A click anywhere else on the title row does the same (links and buttons keep their own action).
  heading.addEventListener('click', event => {
    if (event.target.closest('button, a, input, select, label, dialog')) return;
    toggle.click();
  });
}
renderBlockLabels();
function renderBlockLabels() {
  for (const block of collapsible) {
    const toggle = block.querySelector('.collapse-chip');
    toggle.title = t(block.classList.contains('collapsed') ? 'Open this block' : 'Close this block');
  }
}
function settingsFrame() {
  const pct = value => `${decimal.format(value)} %`;
  const changed = changedSettings();
  // Each value opens its setting in step 1 (see openSetting).
  const items = [
    ['taux_recyclable_marin', t('Recyclable'), pct(params.taux_recyclable_marin)],
    ['cout_collecte_marine', t('Collection'), `${currency.format(params.cout_collecte_marine)}/t`],
    ['part_additifs_compound', t('Additives'), pct(params.part_additifs_compound)],
    ['part_refillen_plastique', 'Refillen', pct(params.part_refillen_plastique)],
    ['part_impression_3d', '3D', pct(params.part_impression_3d)],
    ['duree_amortissement', t('Depreciation'), t('{years} years', { years: params.duree_amortissement })],
  ].map(([key, name, value]) => `<span class="sf-item" role="button" tabindex="0" data-setting="${key}" title="${t('Change this setting')}" aria-label="${name} ${value}: ${t('Change this setting')}"><span class="sf-name">${name}</span> <strong>${value}</strong></span>`).join('');
  const mark = changed ? `<span class="sf-changed">${changed === 1 ? t('1 changed') : t('{count} changed', { count: changed })}</span>` : '';
  return `<span class="settings-frame"><span class="sf-icon" aria-hidden="true">⚙️</span>${items}${mark}</span>`;
}

function renderBlockSummaries() {   // may run before the summaries exist (while the page starts): then it does nothing
  const set = (selector, text) => { const node = document.querySelector(selector); if (node) node.textContent = text; };
  set('#municipal-dashboard .block-summary', `${$('municipality').selectedOptions[0]?.textContent} · ${$('bar-quantity').textContent}`);
  set('#company-quantity .block-summary', $('bar-quantity').textContent);
  set('.strategy-panel .block-summary', presetLabel());
  set('.pathway-panel .block-summary', t(pathways[mode][0]));
  // Closed technical settings: the six key values in one green frame.
  const box = $('settings-summary');
  if (box && decimal) box.innerHTML = settingsFrame();
}

// The four boxes of the pinned band stand for the blocks of step 1 and always keep their words. When a block has
// scrolled up out of view its box is tinted green; a click brings the block back. The page itself does not move.
const partBlocks = {
  quantity: () => audience === 'municipality' ? $('municipal-dashboard') : $('company-quantity'),
  scenario: () => document.querySelector('.strategy-panel'),
  pathway: () => document.querySelector('.pathway-panel'),
  settings: () => document.querySelector('.parameter-panel'),
};
let partFrame = null;
function renderParts() {
  partFrame = null;
  const bandBottom = document.querySelector('.pinned-top').getBoundingClientRect().bottom;
  for (const chip of document.querySelectorAll('.simulation-definition [data-part]')) {
    const block = partBlocks[chip.dataset.part]();
    const passed = step === 'setup' && block?.offsetParent !== null && block.getBoundingClientRect().bottom < bandBottom + 8;
    chip.classList.toggle('passed', passed);
  }
}
const queueParts = () => { if (partFrame === null) partFrame = requestAnimationFrame(renderParts); };
window.addEventListener('scroll', queueParts, { passive: true });
window.addEventListener('resize', queueParts);
// A part of the simulation, from the band of step 1 or the summary of steps 2 to 4: back to its block in step 1,
// opened if it was closed.
function openPart(part) {
  if (step !== 'setup') goToStep('setup', { focus: false });
  const block = partBlocks[part]();
  if (!block) return;
  if (block.classList.contains('collapsed')) block.querySelector('.collapse-chip')?.click();
  if (block.tagName === 'DETAILS') block.open = true;
  requestAnimationFrame(() => {
    const top = block.getBoundingClientRect().top + scrollY - document.querySelector('.pinned-top').offsetHeight - 8;
    window.scrollTo({ top, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });
}
for (const area of [document.querySelector('.simulation-definition'), $('setup-summary')]) {
  area.addEventListener('click', event => {
    const chip = event.target.closest('[data-part]');
    if (chip) openPart(chip.dataset.part);
  });
}

$('company-play').addEventListener('click', () => {
  goToStep('flow', { focus: false });
  $('flow-play').click();
  $('flow-play').focus();
});
$('parameters-open-all').addEventListener('click', () => {
  for (const group of $('all-parameters').querySelectorAll('details')) group.open = true;
});
$('parameters-close-all').addEventListener('click', () => {
  for (const group of $('all-parameters').querySelectorAll('details')) group.open = false;
});
for (const form of [$('stage-inputs'), $('all-parameters'), $('company-quantity-fields')]) {
  form.addEventListener('input', updateAssumption);
  form.addEventListener('change', resetInvalidInput);
}

function applyPreset() {
  showAllFlows();
  const municipalVolume = municipalDashboard.appliedVolume();
  // A strategy sets what the plastic becomes; where it is processed stays the pathway chosen in step 2.
  params = { ...getPreset(presetValue()), mode_traitement: mode };
  const presetVolume = params.vol_marin_total;
  if (municipalVolume !== null) params.vol_marin_total = municipalVolume;
  presetNote = compareWithShiny && municipalVolume !== null && municipalVolume !== presetVolume
    ? { volume: municipalVolume, preset: presetVolume } : null;
  renderPresetNote();
  syncInputs();
  render({ inputs: true });
}
document.querySelector('.steps').addEventListener('click', event => {
  const button = event.target.closest('button[data-step]');
  if (button) goToStep(button.dataset.step);
});
document.querySelector('main').addEventListener('click', event => {
  const button = event.target.closest('button[data-goto]');
  if (button) goToStep(button.dataset.goto);
});
$('all-parameters').addEventListener('focusin', event => {
  const key = event.target.closest('[data-field]')?.dataset.field;
  if (key) showParameterHelp(key);
});
$('all-parameters').addEventListener('click', event => {
  const button = event.target.closest('[data-help]');
  if (button) showParameterHelp(button.dataset.help);
});
$('setup-toggle-action').addEventListener('click', () => goToStep('setup'));
// A key technical value (in the green frame) opens its setting: step 1, technical settings and its group open, the
// field in view with its explanation beside it. Captured first, so the line or the summary around it does nothing else.
function openSetting(key) {
  goToStep('setup', { focus: false });
  document.querySelector('.parameter-panel').open = true;
  const input = $('all-' + key);
  const group = input?.closest('details.parameter-group');
  if (group) group.open = true;
  showParameterHelp(key);
  requestAnimationFrame(() => {
    const top = input.getBoundingClientRect().top + scrollY - document.querySelector('.pinned-top').offsetHeight - 60;
    window.scrollTo({ top, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    input.focus({ preventScroll: true });
  });
}
for (const type of ['click', 'keydown']) {
  document.addEventListener(type, event => {
    const item = event.target.closest?.('[data-setting]');
    if (!item || (type === 'keydown' && !['Enter', ' '].includes(event.key))) return;
    event.preventDefault();
    event.stopPropagation();
    openSetting(item.dataset.setting);
  }, true);
}
window.addEventListener('popstate', () => goToStep(stepFromHash(), { push: false, focus: false }));
$('preset-choice').addEventListener('change', applyPreset);
$('reset').addEventListener('click', applyPreset);
document.querySelector('.audience').addEventListener('click', event => {
  const button = event.target.closest('button[data-audience]');
  if (!button || audience === button.dataset.audience) return;
  audience = button.dataset.audience;
  const url = new URL(location.href);
  if (audience === 'enterprise') url.searchParams.set('view', 'enterprise');
  else url.searchParams.delete('view');
  history.replaceState(null, '', url);
  document.querySelector('.parameter-panel').open = audience === 'enterprise';
  renderAudience();
  render({ inputs: true });
});
$('language').addEventListener('click', event => {
  const button = event.target.closest('button[data-lang]');
  if (!button || button.dataset.lang === language) return;
  language = button.dataset.lang;
  try {
    localStorage.setItem(preferenceKey, language);
  } catch {
    // Keep using the selected language for this visit.
  }
  localizePage();
  renderSteps();
  renderBlockLabels();
  if ($('info-explain').open) renderInfo();
  renderParameters();
  renderPresetNote();
  $('scenario-file-status').textContent = '';
  municipalDashboard.localize();
  analysis.localize();
  render({ inputs: true });
});
localizePage();
renderParameters();
positionGuide();
narrowGuide.addEventListener('change', positionGuide);
// The same for the funding logos, which the owner's personal website does not copy.
$('funding-logos').addEventListener('error', () => { $('funding-logos').hidden = true; });

const analysis = connectAnalysis({
  t, language: () => language,
  formatters: {
    euros, kg,
    wholeEuros: value => currency.format(value),
    number: (value, digits = 2) => new Intl.NumberFormat(locales[language], {
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(value),
    percent: value => new Intl.NumberFormat(locales[language], { maximumFractionDigits: 1 }).format(value) + ' %',
    price: value => preciseCurrency.format(value) + '/kg',
  },
});

// Scenario files: the complete assumptions, the selected pathway and the preset, as JSON.
$('scenario-save').addEventListener('click', () => {
  const savedAt = new Date();
  const file = scenarioFile({ params, mode, preset: presetValue(), savedAt });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
  link.download = scenarioFileName(savedAt);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  $('scenario-file-status').textContent = t('Simulation saved as {file}.', { file: link.download });
});
$('scenario-load').addEventListener('click', () => $('scenario-file').click());
$('scenario-file').addEventListener('change', async () => {
  const [file] = $('scenario-file').files;
  $('scenario-file').value = '';
  if (!file) return;
  try {
    const loaded = readScenarioFile(await file.text(), { fields: fieldsByKey, defaults: getPreset() });
    showAllFlows();
    params = loaded.params;
    mode = loaded.mode;
    // The local-plant preset of older files is the reference strategy processed locally (its pathway is in the file).
    if (loaded.preset) setPresetValue(loaded.preset === 'local_plastron' ? 'baseline_revet' : loaded.preset);
    presetNote = null;
    renderPresetNote();
    syncInputs();
    renderParameters();
    render({ inputs: true });
    const adjusted = [...loaded.missing, ...loaded.rejected];
    $('scenario-file-status').textContent = adjusted.length
      ? t('Simulation {file} opened. {count} assumptions were missing or outside their range and use the baseline value: {names}.', {
        file: file.name, count: adjusted.length, names: adjusted.map(key => t(fieldsByKey.get(key).label)).join(', '),
      })
      : t('Simulation {file} opened.', { file: file.name });
  } catch (error) {
    $('scenario-file-status').textContent = t('{file} could not be opened: {reason}', { file: file.name, reason: t(error.message) });
  }
});

const municipalDashboard = connectMunicipalPanel({
  t, euros,
  number: (value, digits = 3) => new Intl.NumberFormat(locales[language], { maximumFractionDigits: digits }).format(value),
  referenceTonnes: getPreset().vol_marin_total,
  onEstimate(tonnes) {
    townEstimate = tonnes;
    renderBar();
  },
  onApply(tonnes, play) {
    showAllFlows();
    params.vol_marin_total = tonnes;
    presetNote = null;
    renderPresetNote();
    syncInputs();
    stage = 'collection';
    render({ inputs: true });
    goToStep('flow', { focus: false });
    if (play) {
      $('flow-play').click();
      $('flow-play').focus();
    } else {
      $('comparison-title').setAttribute('tabindex', '-1');
      $('comparison-title').focus({ preventScroll: true });
    }
  },
});
renderAudience();
renderSteps();
if (audience === 'enterprise') {
  document.querySelector('.parameter-panel').open = true;
  $('analysis-panel').open = true;
}
new ResizeObserver(() => drawEdges(context())).observe($('diagram'));
// The step buttons stay at the top; other pinned boxes sit just below them.
new ResizeObserver(([entry]) => document.documentElement.style.setProperty('--steps-height', `${entry.target.offsetHeight}px`))
  .observe(document.querySelector('.pinned-top'));
render({ inputs: true });
