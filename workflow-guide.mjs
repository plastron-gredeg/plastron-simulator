// Each scene illustrates a modeled transformation. Source links are attached
// only to documented project examples, which are separate from model results.
const collectionSource = 'https://interreg-marittimo.eu/fr/web/plastron/notizie-dettaglio/-/asset_publisher/nb7SXCYbvcuI/?p_r_p_assetEntryId=26997077';
const scenes = {
  collection: {
    icons: ['🏖️', '🧤'],
    en: ['Plastic on the shore', 'Collected plastic', 'Collect the plastic and weigh it. The model starts with the mass collected over a year.',
      'Stintino and L’Île-Rousse (L’Isula) are the pilot towns. During a beach workshop in L’Île-Rousse, students collected and identified litter with Associu Mare Vivu.'],
    fr: ['Plastique sur le littoral', 'Plastique collecté', 'On ramasse le plastique et on le pèse. Le modèle part de la masse collectée sur un an.',
      'Stintino et L’Île-Rousse (L’Isula) sont les communes pilotes. Lors d’un atelier sur la plage de L’Île-Rousse, des élèves ont collecté et identifié des déchets avec l’Associu Mare Vivu.'],
    it: ['Plastica sulla costa', 'Plastica raccolta', 'Si raccoglie la plastica e si pesa. Il modello parte dalla massa raccolta in un anno.',
      'Stintino e L’Île-Rousse (L’Isula) sono i comuni pilota. Durante un laboratorio sulla spiaggia di L’Île-Rousse, gli alunni hanno raccolto e identificato i rifiuti con Associu Mare Vivu.'],
    source: collectionSource,
  },
  sorting: {
    icons: ['🧺', '♻️'],
    en: ['Mixed collection', 'PET, MPO and rejects', 'Sorting separates what can be recovered from what needs disposal. PET and mixed polyolefins (MPO) then take different routes.'],
    fr: ['Collecte mélangée', 'PET, MPO et refus', 'Le tri sépare ce qui peut être valorisé de ce qui doit être éliminé. Le PET et les polyoléfines mélangées (MPO) suivent ensuite deux filières différentes.'],
    it: ['Materiale raccolto', 'PET, MPO e scarti', 'La selezione separa ciò che si può recuperare da ciò che va smaltito. Il PET e le poliolefine miste (MPO) seguono percorsi diversi.'],
  },
  disposal: {
    icons: ['🧺', '🗑️'],
    en: ['Material for disposal', 'Landfill or incineration', 'In the status quo, all collected plastic goes to disposal. In a recycling pathway, this branch takes the material rejected during sorting.'],
    fr: ['Matières à éliminer', 'Décharge ou incinération', 'Dans le statu quo, tout le plastique collecté part à l’élimination. Dans une filière de recyclage, cette branche reçoit les refus du tri.'],
    it: ['Materiale da smaltire', 'Discarica o incenerimento', 'Nello status quo si smaltisce tutta la plastica raccolta. Nelle filiere di riciclo questo ramo riceve gli scarti della selezione.'],
  },
  routing: {
    icons: ['📦', '🚛'],
    en: ['Sorted recyclables', 'REVET in Tuscany', 'In the centralized scenario, the sorted plastic travels to REVET. The estimate charges a whole trip even when the load only fills part of the vehicle.'],
    fr: ['Matières recyclables triées', 'REVET en Toscane', 'Dans le scénario centralisé, le plastique trié est expédié chez REVET. Le modèle facture un trajet entier même si le véhicule est partiellement chargé.'],
    it: ['Riciclabili selezionati', 'REVET in Toscana', 'Nello scenario centralizzato la plastica selezionata va a REVET. La stima addebita un viaggio intero anche se il veicolo è carico solo in parte.'],
  },
  pet: {
    icons: ['🧴', '📦'],
    en: ['Sorted PET', 'Bulk PET sales', 'Sorted PET has its own outlet. The model applies a handling cost and values the PET at its bulk selling price.'],
    fr: ['PET trié', 'Vente de PET en vrac', 'Le PET trié a son propre débouché. Le modèle lui applique un coût de manutention et un prix de vente en vrac.'],
    it: ['PET selezionato', 'Vendita di PET sfuso', 'Il PET selezionato ha uno sbocco proprio. Il modello gli attribuisce un costo di movimentazione e un prezzo di vendita allo sfuso.'],
  },
  recovery: {
    icons: ['🧺', '⚙️'],
    en: ['Sorted MPO', 'Recovered MPO', 'Operators shred, wash and dry the mixed polyolefins. The recovery rate determines how much remains usable and how much becomes process rejects.'],
    fr: ['MPO triées', 'MPO récupérées', 'Les opérateurs broient, lavent et sèchent les polyoléfines mélangées. Le rendement détermine la part utilisable et les pertes du procédé.'],
    it: ['MPO selezionate', 'MPO recuperate', 'Gli operatori triturano, lavano ed essiccano le poliolefine miste. Il rendimento determina quanta plastica resta utilizzabile e quanta diventa scarto.'],
  },
  rejects: {
    icons: ['⚙️', '🗑️'],
    en: ['Recycling losses', 'Disposal', 'Some of the MPO is lost in mechanical processing. The model charges disposal for this fraction and counts only the remainder as recovered.'],
    fr: ['Pertes du recyclage', 'Élimination', 'Une partie des MPO est perdue lors du traitement mécanique. Le modèle comptabilise son élimination et considère le reste comme récupéré.'],
    it: ['Perdite del riciclo', 'Smaltimento', 'Una parte delle MPO si perde nella lavorazione meccanica. Il modello addebita lo smaltimento di questa quota e conta il resto come recuperato.'],
  },
  flakes: {
    icons: ['♻️', '📦'],
    en: ['Recovered MPO', 'Washed flakes', 'Part of the recovered plastic can be sold as flakes after washing and drying. This route uses neither the blend ingredients nor a 3D printer.'],
    fr: ['MPO récupérées', 'Paillettes lavées', 'Une part du plastique récupéré peut être vendue en paillettes après lavage et séchage. Cette filière fonctionne sans ingrédients de mélange ni imprimante 3D.'],
    it: ['MPO recuperate', 'Scaglie lavate', 'Una parte della plastica recuperata può essere venduta come scaglie dopo il lavaggio e l’essiccazione. Questo ramo non richiede ingredienti per la miscela né una stampante 3D.'],
  },
  blend: {
    icons: ['🧪', '⚙️'],
    en: ['Refillen and additives', 'Ingredients for mixing', 'Refillen and additives enter the process here. They add mass and cost, so the finished blend can weigh more than the marine plastic used.'],
    fr: ['Refillen et additifs', 'Intrants du mélange', 'Le Refillen et les additifs entrent ici dans le procédé. Ils ajoutent de la masse et un coût. Le mélange final peut peser plus que le plastique marin utilisé.'],
    it: ['Refillen e additivi', 'Componenti della miscela', 'Qui entrano Refillen e additivi. Aumentano la massa e il costo, quindi la miscela può pesare più della plastica marina utilizzata.'],
  },
  compounding: {
    icons: ['🧪', '◈'],
    en: ['MPO and ingredients', 'Finished blend', 'An extruder mixes marine MPO with Refillen and additives. The resulting material can be sold as pellets or used for 3D printing.'],
    fr: ['MPO et intrants', 'Mélange final', 'Une extrudeuse mélange les MPO marines, le Refillen et les additifs. La matière obtenue peut être vendue en granulés ou utilisée pour l’impression 3D.'],
    it: ['MPO e ingredienti', 'Miscela finale', 'Un estrusore miscela le MPO marine con Refillen e additivi. Il materiale ottenuto può essere venduto in granuli o usato per la stampa 3D.'],
  },
  pellets: {
    icons: ['◈', '📦'],
    en: ['Finished blend', 'Pellets for sale', 'The sales share goes to market as pellets. Its estimated revenue depends on the mass sold and the price per kilogram.'],
    fr: ['Mélange final', 'Granulés pour la vente', 'La part destinée au marché est vendue en granulés. Les recettes estimées dépendent de la masse vendue et du prix au kilo.'],
    it: ['Miscela finale', 'Granuli per la vendita', 'La quota destinata al mercato viene venduta come granuli. Il ricavo stimato dipende dalla massa venduta e dal prezzo al chilo.'],
  },
  shipment: {
    icons: ['◈', '🚛'],
    en: ['Pellets at REVET', 'Pellets at the pilot site', 'The centralized route can send pellets back for local 3D printing. The estimate counts return trips only when the return freight option is on.'],
    fr: ['Granulés chez REVET', 'Granulés sur le site pilote', 'La filière centralisée peut renvoyer les granulés pour l’impression 3D locale. Le modèle compte les trajets retour lorsque l’option est activée.'],
    it: ['Granuli presso REVET', 'Granuli nel sito pilota', 'Nella filiera centralizzata i granuli possono tornare al sito pilota per la stampa 3D. La stima conta i viaggi di ritorno quando l’opzione è attiva.'],
  },
  printing: {
    icons: ['◈', '🖨️'],
    en: ['Pellets for printing', 'Objects being printed', 'A large-format printer builds the objects layer by layer from the pellets.'],
    fr: ['Granulés à imprimer', 'Objets en cours d’impression', 'Une imprimante grand format construit les objets couche par couche à partir des granulés.'],
    it: ['Granuli da stampare', 'Oggetti in stampa', 'Una stampante di grande formato costruisce gli oggetti strato per strato a partire dai granuli.'],
  },
  objects: {
    icons: ['🖨️', '🚲'],
    en: ['Printed objects', 'Objects in use in the town', 'The printed objects serve the town. The model applies a value per kilogram: sales, or purchases the town avoids.',
      'PLASTRON trials produced bicycle supports and scooter parking fixtures in Stintino.'],
    fr: ['Objets imprimés', 'Objets utilisés dans la commune', 'Les objets imprimés servent la commune. Le modèle leur applique une valeur par kilo : ventes, ou achats que la commune évite.',
      'Les essais PLASTRON ont produit des supports pour vélos et des dispositifs de stationnement pour trottinettes à Stintino.'],
    it: ['Oggetti stampati', 'Oggetti in uso nel Comune', 'Gli oggetti stampati servono il Comune. Il modello applica loro un valore al chilo: vendite, o acquisti che il Comune evita.',
      'Le prove PLASTRON hanno prodotto a Stintino supporti per biciclette e strutture per parcheggiare i monopattini.'],
    source: collectionSource,
  },
};

export function getStageScene(stage, language) {
  const { icons, source, ...scene } = scenes[stage];
  const [input, output, explanation, example] = scene[language];
  return { icons, input, output, explanation, example, source };
}
