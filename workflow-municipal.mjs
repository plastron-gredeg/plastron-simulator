import profiles from './workflow-municipal-data.json' with { type: 'json' };
import { collectionRange, estimateMarineCollection } from './workflow-municipal-model.mjs';
import { assessMunicipalOptions, equipment } from './workflow-municipal-options.mjs';

const $ = id => document.getElementById(id);
const fieldLabels = {
  townName: 'Name of your town',
  residents: 'Permanent residents',
  visitorMode: 'How to include visitors',
  nights: 'Overnight stays per year',
  summerVisitors: 'Summer visitors per day',
  summerDays: 'Summer days',
  method: 'Estimation method',
  measuredKg: 'Quantity per year (kg)',
  yieldKg: 'Collected per person (kg/yr)',
  plasticKg: 'Plastic per person (kg/yr)',
  capturePercent: 'Share collected on the coast (%)',
};
const visitorModes = {
  nights: 'Overnight stays',
  summer: 'Summer estimate',
  residents: 'Residents only',
};
const methods = {
  measured: 'Enter the quantity',
  yield: 'Per person',
  plastic: 'Plastic use × share',
  demo: 'PLASTRON reference',
};
const example = {
  residents: 30000, visitorMode: 'summer', summerVisitors: 12000, summerDays: 90,
  method: 'yield', yieldKg: 0.1, plasticKg: 20, capturePercent: 0.5,
};
const inputRanges = {
  residents: [0, Infinity, '1'], nights: [0, Infinity, '1'], summerVisitors: [0, Infinity, '1'],
  summerDays: [1, 365, '1'], measuredKg: [0, Infinity, 'any'], yieldKg: [0, Infinity, 'any'],
  plasticKg: [0, Infinity, 'any'], capturePercent: [0, 100, 'any'],
};
// A published figure that fills in a field is shown under that field, with its source; the field stays editable.
const fieldSources = { residents: 'residentPopulation', nights: 'touristNights' };
const sourceNotes = { touristNights: 'This release excludes tourist rentals.' };
// Published figures that fill in no field are shown as context.
const contextSources = { separatelyCollectedPlasticTonnes: 'Separately collected municipal plastic' };

export function connectMunicipalPanel({ t, number, euros, referenceTonnes, onApply, onEstimate }) {
  const townSelect = $('municipality');
  const drafts = new Map();
  const townDecisions = new Map();
  let active = null;
  let currentResult = { tonnes: referenceTonnes, netCost: null };

  function draft() {
    const key = townSelect.value;
    if (!drafts.has(key)) {
      const profile = profiles[key];
      drafts.set(key, key === 'example' ? { ...example } : {
        residents: profile?.residentPopulation?.value ?? null,
        visitorMode: profile?.touristNights ? 'nights' : 'residents',
        nights: profile?.touristNights?.value ?? null,
        method: 'measured',
      });
    }
    return drafts.get(key);
  }

  function field(key, options) {
    const id = 'municipal-' + key;
    const value = draft()[key];
    let input;
    if (options) {
      input = `<select id="${id}" data-municipal="${key}">${Object.entries(options).map(([v, label]) =>
        `<option value="${v}" ${v === value ? 'selected' : ''}>${t(label)}</option>`).join('')}</select>`;
    } else if (key === 'townName') {
      input = `<input type="text" maxlength="80" id="${id}" data-municipal="${key}">`;
    } else {
      const [min, max, step] = inputRanges[key];
      const upperBound = Number.isFinite(max) ? ` max="${max}"` : '';
      const source = publishedSource(key);
      const described = source ? ` aria-describedby="${id}-source"` : '';
      input = `<input type="number" id="${id}" data-municipal="${key}" min="${min}"${upperBound} step="${step}" value="${value ?? ''}"${described}>`;
      if (source) input += `<p class="field-source" id="${id}-source" data-source-for="${key}"></p>`;
    }
    return `<div class="field"><label for="${id}">${t(fieldLabels[key])}</label>${input}</div>`;
  }

  function publishedSource(key) {
    const profile = profiles[townSelect.value];
    return fieldSources[key] && profile?.[fieldSources[key]] ? profile[fieldSources[key]] : null;
  }

  // Under a field filled in from a published figure: the figure and its source, or, once the value is changed,
  // the published figure next to the user's own value and a button to restore it.
  function renderFieldSources() {
    for (const note of $('municipal-form').querySelectorAll('[data-source-for]')) {
      const key = note.dataset.sourceFor;
      const { publisher, value, year, url } = publishedSource(key);
      const link = `<a href="${url}" target="_blank" rel="noopener noreferrer">${publisher} · ${year}</a>`;
      const extra = sourceNotes[fieldSources[key]] ? ` ${t(sourceNotes[fieldSources[key]])}` : '';
      note.classList.toggle('changed', draft()[key] !== value);
      note.innerHTML = draft()[key] === value
        ? t('Taken from the published figure: {link}.', { link }) + extra
        : t('Your own value. Published figure: {value} ({link}).', { value: number(value), link }) + extra
          + ` <button type="button" class="field-restore" data-restore="${key}">${t('Use the published figure')}</button>`;
    }
  }

  // Three groups, each with an icon and one line of help: the town (in the page), its people, its marine plastic.
  function group(icon, title, hint, fields) {
    return `<fieldset class="town-group"><legend><span class="town-icon" aria-hidden="true">${icon}</span>`
      + `<span>${t(title)}</span></legend><p class="town-hint">${t(hint)} `
      + `<button type="button" class="explain-link" data-explain>${t('How is this used?')}</button></p>`
      + `<div class="town-fields">${fields.join('')}</div></fieldset>`;
  }

  // The window "How the town estimate works": the chain from people to plastic, with the reader's own numbers.
  function renderExplain() {
    const settings = draft();
    const { tonnes, exposure } = estimateMarineCollection(settings, referenceTonnes);
    const show = value => Number.isFinite(value) ? number(value, 1) : '—';
    const box = (icon, label, value) => `<div class="chain-box"><span class="chain-icon" aria-hidden="true">${icon}</span>`
      + `<span class="chain-label">${t(label)}</span><strong>${value}</strong></div>`;
    const op = sign => `<span class="chain-op" aria-hidden="true">${sign}</span>`;
    const visitors = exposure ? exposure.visitorDays / 365 : null;
    const people = [box('👤', 'Residents', show(settings.residents)), op('+'),
      box('🧳', 'Visitors, as year-round residents', show(visitors)), op('='),
      box('👥', 'Year-round equivalent population', show(exposure?.equivalentPopulation))];
    const result = box('<img class="q-icon" src="./www/plastron-o.svg" alt="">', 'Marine plastic per year', tonnes === null ? '—' : `${number(tonnes * 1000, 0)} kg`);
    const used = box('▶', 'Used in the material flow', t('all three pathways'));
    let chain;
    if (settings.method === 'yield') {
      chain = [...people, op('×'), box('🧹', 'Collected per person per year', `${show(settings.yieldKg)} kg`), op('='), result];
    } else if (settings.method === 'plastic') {
      chain = [...people, op('×'), box('🛍️', 'Plastic used per person per year', `${show(settings.plasticKg)} kg`), op('×'),
        box('🏖️', 'Share reaching marine collection', `${show(settings.capturePercent)} %`), op('='), result];
    } else {
      chain = [box('📏', settings.method === 'demo' ? 'PLASTRON reference volume' : 'Quantity you entered',
        tonnes === null ? '—' : `${number(tonnes * 1000, 0)} kg`)];
    }
    chain.push(op('→'), used);
    const visitorText = {
      nights: t('Registered overnight stays: {nights} nights ÷ 365 = {people} people, as if they lived here all year.', {
        nights: show(settings.nights), people: show(visitors) }),
      summer: t('Summer assumption: {extra} extra people a day × {days} days = {visitorDays} visitor-days; ÷ 365 = {people} people, as if they lived here all year.', {
        extra: show(settings.summerVisitors), days: show(settings.summerDays), visitorDays: show(exposure?.visitorDays), people: show(visitors) }),
      residents: t('Residents only: visitors are left out of the estimate.'),
    }[settings.visitorMode];
    const peopleUsed = ['yield', 'plastic'].includes(settings.method);
    $('estimate-explain-body').innerHTML = `<p>${t('The simulator needs one number from your town: how much marine plastic its coast collects in a year. When nobody has measured it, the town’s people help estimate it.')}</p>`
      + `<div class="chain" role="group" aria-label="${t('From people to plastic')}">${chain.join('')}</div>`
      + (peopleUsed ? '' : `<p class="explain-note">${t('With this method, residents and visitors do not change the quantity; they are used only for the cost per resident.')}</p>`)
      + `<h3>${t('Why visitors count')}</h3><p>${t('Litter on the coast grows with the people who use it, and a seaside town can host several times its residents in summer. Spreading visitor-days over the year makes them comparable with residents: 365 visitor-days count as one resident.')}</p>`
      + `<p class="explain-current">${visitorText}</p>`
      + `<h3>${t('How to choose')}</h3><ul>`
      + `<li>${t('If your town weighs what it collects, enter that quantity: it is always the best choice.')}</li>`
      + `<li>${t('Otherwise, a quantity per person gives an order of magnitude, from residents and visitors.')}</li>`
      + `<li>${t('Currents bring litter from elsewhere, and collection effort varies: treat any estimate from population as a rough guide.')}</li></ul>`
      + `<h3>${t('The fields, in short')}</h3><dl class="explain-glossary">${[
        ['Permanent residents', 'People who live in the town all year.'],
        ['How to include visitors', 'Overnight stays: the nights spent in hotels and campsites in a year, from official statistics. Summer estimate: summer visitors per day × summer days. Residents only: visitors are left out.'],
        ['Summer visitors per day', 'People present on an average summer day, on top of the residents.'],
        ['Summer days', 'How many days that summer level lasts.'],
        ['Estimation method', 'Enter the quantity: what your town collects in a year, if it weighs it. Per person: kg collected per person per year × equivalent population. Plastic use × share: plastic used per person × the share that ends up collected on the coast. PLASTRON reference: the project’s default quantity.'],
        ['Per person', '“Per person” always means per equivalent resident: residents plus visitors spread over the year.'],
      ].map(([term, text]) => `<div><dt>${t(term)}</dt><dd>${t(text)}</dd></div>`).join('')}</dl>`;
  }

  function renderFields() {
    const settings = draft();
    $('municipal-town-name').innerHTML = townSelect.value === 'custom' ? field('townName') : '';
    $('municipal-fields').innerHTML = group('👥', 'People',
      'Residents all year, visitors above all in summer.', [
        field('residents'), field('visitorMode', visitorModes),
        ...(settings.visitorMode === 'nights' ? [field('nights')] : []),
        ...(settings.visitorMode === 'summer' ? [field('summerVisitors'), field('summerDays')] : []),
      ]) + group('<img class="q-icon" src="./www/plastron-o.svg" alt="">', 'Marine plastic',
      'Collected on your coast in a year: enter it, or estimate it.', [
        field('method', methods),
        ...(settings.method === 'measured' ? [field('measuredKg')] : []),
        ...(settings.method === 'yield' ? [field('yieldKg')] : []),
        ...(settings.method === 'plastic' ? [field('plasticKg'), field('capturePercent')] : []),
      ]);
    if ($('municipal-townName')) $('municipal-townName').value = settings.townName ?? '';
    renderFieldSources();
  }

  function renderSources() {
    const key = townSelect.value;
    const profile = profiles[key];
    $('municipal-profile-note').textContent = t(key === 'example'
      ? 'Illustrative assumptions for a fictional town.'
      : profile ? 'Published figures fill in the fields below, with their source; you can change them. No published source gives the quantity of marine plastic collected, so enter it or estimate it.'
        : 'Enter your town’s values, or imagine a hypothetical town.');
    $('municipal-sources').innerHTML = profile ? Object.entries(contextSources)
      .filter(([id]) => profile[id]).map(([id, label]) => {
        const { publisher, value, year, url } = profile[id];
        const unit = id === 'separatelyCollectedPlasticTonnes' ? ' t' : '';
        return `<div class="municipal-source"><span>${t(label)}</span><strong>${number(value)}${unit}</strong>
          <a href="${url}" target="_blank" rel="noopener noreferrer">${publisher} · ${year}</a>
          ${id === 'touristNights' ? `<span>${t('This release excludes tourist rentals.')}</span>` : ''}
          ${id === 'separatelyCollectedPlasticTonnes' ? `<span>${t('Urban collection data for context only.')}</span>` : ''}
        </div>`;
      }).join('') : '';
  }

  function renderProjection() {
    const result = estimateMarineCollection(draft(), referenceTonnes);
    const { tonnes, inRange } = result;
    const settings = draft();
    const estimateMessage = tonnes === null
      ? t('Enter the missing inputs to calculate a marine collection volume.')
      : !inRange ? t('Enter a case within the simulator’s {min}–{max} t/year range.', {
        min: number(collectionRange.minimumTonnes), max: number(collectionRange.maximumTonnes),
      })
        : t('Estimated annual intake for the simulation: {volume} t/year', { volume: number(tonnes) });
    // One line: the result. The equivalent population is in the window that explains the estimate.
    // Once the estimate is used, the line also gives the net cost per permanent resident of the chosen pathway;
    // the formula is in the window that explains the estimate.
    const applied = active && result.tonnes === active.tonnes;
    const perResident = applied && active.residents > 0 && Number.isFinite(currentResult.netCost)
      ? ` · ${t('Net cost per permanent resident ({pathway}): {cost}/year', {
        pathway: currentResult.pathway, cost: euros(currentResult.netCost / active.residents) })}` : '';
    $('municipal-projection').innerHTML = `<p><strong>${estimateMessage}</strong>${perResident} · `
      + `<button type="button" class="explain-link" data-explain>${t('How is this estimated?')}</button></p>`;
    for (const button of document.querySelectorAll('button[type="submit"][form="municipal-form"]')) button.disabled = !inRange;
    onEstimate?.(inRange ? tonnes : null);
    return result;
  }


  function decisionSettings() {
    if (!townDecisions.has(active.profile)) {
      townDecisions.set(active.profile, { available: new Set(), budget: null, target: 40 });
    }
    return townDecisions.get(active.profile);
  }

  function renderDecisionControls() {
    if (!active) return;
    const settings = decisionSettings();
    $('decision-target').value = settings.target;
    $('decision-budget').value = settings.budget ?? '';
    $('decision-equipment-fields').innerHTML = equipment.map(asset =>
      `<label class="field toggle"><input type="checkbox" data-equipment="${asset.id}" ${settings.available.has(asset.id) ? 'checked' : ''}>${t(asset.label)}</label>`).join('');
  }

  function renderDecisions() {
    const ready = Boolean(active && currentResult.params);
    $('decision-ready').hidden = !ready;
    $('decision-prompt').hidden = ready;
    if (!ready) return;
    const settings = decisionSettings();
    const result = assessMunicipalOptions(currentResult.params, settings);
    const aboveTarget = result.recoveryGapKg < 1e-8;
    const current = t('Both recycling routes recover {share}% of the collected plastic in this simulation.', {
      share: number(result.recoveredPercent, 1),
    });
    const progress = aboveTarget
      ? t('This meets your {target}% recovery goal.', { target: number(settings.target) })
      : t('To reach {target}%, you would need to recover {mass} kg more per year.', {
        target: number(settings.target), mass: number(result.recoveryGapKg, 1),
      });
    let lever = '';
    if (!aboveTarget) {
      lever = result.sortingNeeded !== null && result.sortingNeeded <= 80
        ? t('At the current processing yield, about {share}% of the collected plastic would need to pass sorting.', {
          share: number(result.sortingNeeded, 1),
        })
        : t('Sorting alone cannot reach this goal within the current model settings. Try a higher recovery rate or a lower target.');
    }
    $('decision-recovery').innerHTML = `<p><strong>${current}</strong> ${progress}</p>${lever ? `<p>${lever}</p>` : ''}`;
    const list = new Intl.ListFormat(document.documentElement.lang);
    const cards = [
      ['Send material to REVET', result.revet],
      ['Build the missing local capacity', result.local],
      ['If the town already had a processing line', result.equipped],
    ];
    $('decision-options').innerHTML = cards.map(([title, option]) => {
      const gap = option.budgetDifference > .005
        ? t('{amount} over the annual budget limit', { amount: euros(option.budgetDifference) })
        : t('Within the annual budget limit');
      const missing = option.missing.length
        ? t('Equipment still needed: {items}', { items: list.format(option.missing.map(asset => t(asset.label))) })
        : t('All modeled equipment is marked as available.');
      return `<article class="decision-card"><h3>${t(title)}</h3>
        <p class="decision-cost">${t('{amount} net cost per year', { amount: euros(option.annualCost) })}</p>
        <p>${gap}</p><p>${t('Equipment to buy: {amount}', { amount: euros(option.investment) })}</p>
        <p>${missing}</p></article>`;
    }).join('');
    $('decision-saving').textContent = t('Annual budget limit: {budget}. With the processing line already available, the local route costs {saving} less per year.', {
      budget: euros(result.budgetGoal), saving: euros(result.annualSavingWithLine),
    });
  }

  function localize() {
    renderFields();
    renderSources();
    renderProjection();
    renderDecisionControls();
    renderDecisions();
  }

  $('decision-ready').addEventListener('input', ({ target }) => {
    if (!active || !target.validity.valid) return;
    const settings = decisionSettings();
    if (target.id === 'decision-target' && Number.isFinite(target.valueAsNumber)) settings.target = target.valueAsNumber;
    if (target.id === 'decision-budget') settings.budget = Number.isFinite(target.valueAsNumber) ? target.valueAsNumber : null;
    if (target.dataset.equipment && target.checked) settings.available.add(target.dataset.equipment);
    if (target.dataset.equipment && !target.checked) settings.available.delete(target.dataset.equipment);
    renderDecisions();
  });

  townSelect.addEventListener('change', localize);
  $('estimate-explain-close').addEventListener('click', () => $('estimate-explain').close());
  $('estimate-explain').addEventListener('click', event => {   // a click on the backdrop closes it
    if (event.target === $('estimate-explain')) $('estimate-explain').close();
  });
  $('municipal-form').addEventListener('input', ({ target }) => {
    const key = target.dataset.municipal;
    if (!key) return;
    draft()[key] = target.type === 'number' ? (target.validity.valid ? target.valueAsNumber : null) : target.value;
    if (key === 'visitorMode' || key === 'method') {
      renderFields();
      $(target.id).focus({ preventScroll: true });
    }
    renderFieldSources();
    renderProjection();
  });
  $('municipal-dashboard').addEventListener('click', ({ target }) => {
    if (target.closest('[data-explain]')) {
      renderExplain();
      $('estimate-explain').showModal();
      return;
    }
    const key = target.closest('[data-restore]')?.dataset.restore;
    if (!key) return;
    draft()[key] = publishedSource(key).value;
    $('municipal-' + key).value = draft()[key];
    renderFieldSources();
    renderProjection();
    $('municipal-' + key).focus();
  });
  $('municipal-form').addEventListener('submit', event => {
    event.preventDefault();
    const result = renderProjection();
    if (!result.inRange) return;
    const settings = draft();
    const key = townSelect.value;
    active = {
      profile: key,
      name: key === 'example' ? '' : profiles[key]?.name ?? settings.townName?.trim(),
      example: key === 'example', residents: settings.residents, method: settings.method, tonnes: result.tonnes,
    };
    renderDecisionControls();
    onApply(result.tonnes, true);   // one button: run the simulation and watch the material flow
  });
  localize();
  return {
    localize,
    appliedVolume: () => active?.tonnes ?? null,
    update(result) {
      if (active && result.tonnes !== active.tonnes) active = null;
      currentResult = result;
      renderProjection();
      renderDecisions();
    },
  };
}
