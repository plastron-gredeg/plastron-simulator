// Detailed analysis section: charts drawn with the bundled Plotly library, loaded the first time
// the section opens, and a data table under every chart.
import {
  blendInputs, blendRecipe, costBreakdown, pathwayComparison, sensitivity, summaryRows,
} from './workflow-analysis.mjs';
import { coreplaFees, mechanicalProperties } from './workflow-reference.mjs';

const colors = {
  cost: '#b42318', revenue: '#95c340', net: '#243284',
  mpo: '#243284', refillen: '#704b8f', additives: '#855112', input: '#704b8f',
};
const separators = { en: '.,', fr: ', ', it: ',.' };
let plotlyRequest = null;

function loadPlotly() {
  if (window.Plotly) return Promise.resolve(window.Plotly);
  plotlyRequest ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './vendor/plotly-basic.min.js';
    script.onload = () => (window.Plotly ? resolve(window.Plotly) : reject(new Error('Plotly missing')));
    script.onerror = () => {
      plotlyRequest = null;
      script.remove();
      reject(new Error('Plotly could not be loaded'));
    };
    document.head.append(script);
  });
  return plotlyRequest;
}

const escape = text => String(text).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

export function connectAnalysis({ t, language, formatters }) {
  const $ = id => document.getElementById(id);
  const panel = $('analysis-panel');
  const tabs = [...document.querySelectorAll('#analysis-tabs [role="tab"]')];
  let current = null;
  let activeTab = 'pathways';
  let plotly = null;
  let chartsFailed = false;

  const { euros, wholeEuros, kg, number, percent, price } = formatters;
  const signedEuros = value => (value > 0 ? '+' : value < 0 ? '−' : '') + wholeEuros(Math.abs(value));

  function table(headers, rows, numericFrom = 1) {
    return `<div class="table-scroll"><table><thead><tr>${headers.map((header, index) =>
      `<th scope="col"${index >= numericFrom ? ' class="number"' : ''}>${escape(header)}</th>`).join('')}</tr></thead>`
      + `<tbody>${rows.map(cells => `<tr>${cells.map((cell, index) => index === 0
        ? `<th scope="row">${escape(cell)}</th>`
        : `<td${index >= numericFrom ? ' class="number"' : ''}>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function chartData(id, headers, rows) {
    const target = $(id + '-data');
    const open = target.querySelector('details')?.open ? ' open' : '';
    target.innerHTML = `<details${open}><summary>${t('Chart data')}</summary>${table(headers, rows)}</details>`;
  }

  function layout(extra = {}) {
    return {
      autosize: true, separators: separators[language()],
      font: { family: getComputedStyle(document.body).fontFamily, size: 12, color: '#1c2659' },
      paper_bgcolor: 'white', plot_bgcolor: 'white', hoverlabel: { align: 'left' },
      legend: { orientation: 'h', x: 0, xanchor: 'left', y: 1.02, yanchor: 'bottom' },
      ...extra,
      margin: { t: 34, r: 12, b: 10, l: 10, ...extra.margin },
    };
  }

  function draw(id, traces, extraLayout) {
    const element = $(id);
    if (!plotly) {
      element.innerHTML = chartsFailed
        ? `<p class="chart-message">${t('The charts could not be loaded. The data tables below show the same figures.')}</p>`
        : `<p class="chart-message">${t('Loading charts…')}</p>`;
      return;
    }
    if (element.querySelector('.chart-message')) element.replaceChildren();
    plotly.react(element, traces, layout(extraLayout), {
      displaylogo: false, responsive: true, modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'],
      toImageButtonOptions: { filename: 'plastron-' + id.replace('chart-', '') },
    });
  }

  function message(id, text) {
    const element = $(id);
    if (plotly) plotly.purge(element);
    element.innerHTML = `<p class="chart-message">${escape(text)}</p>`;
  }

  function renderPathways(ctx) {
    const comparison = pathwayComparison(ctx);
    const names = comparison.map(row => t(row.pathway));
    const series = [['Gross cost', 'gross', colors.cost], ['Revenue', 'revenue', colors.revenue], ['Net cost', 'net', colors.net]];
    draw('chart-comparison', series.map(([label, key, color]) => ({
      type: 'bar', name: t(label), x: names, y: comparison.map(row => row[key]), marker: { color },
      text: comparison.map(row => `${t(label)} · ${wholeEuros(row[key])}`), textposition: 'none',
      hovertemplate: '%{x}<br>%{text}<extra></extra>',
    })), {
      barmode: 'group', margin: { t: 34, b: 40 },
      yaxis: { title: { text: t('€ per year') }, tickformat: ',d', automargin: true, zerolinecolor: '#8a9a9b', gridcolor: '#e6ece8' },
    });
    chartData('chart-comparison', [t('Pathway'), ...series.map(([label]) => t(label))],
      comparison.map(row => [t(row.pathway), ...series.map(([, key]) => wholeEuros(row[key]))]));

    const breakdown = costBreakdown(ctx.r);
    const labels = breakdown.map(row => t(row.item));
    draw('chart-breakdown', ['cost', 'revenue'].map(kind => ({
      type: 'bar', orientation: 'h', name: t(kind === 'cost' ? 'Cost' : 'Revenue'),
      y: breakdown.filter(row => row.kind === kind).map(row => t(row.item)),
      x: breakdown.filter(row => row.kind === kind).map(row => row.value),
      marker: { color: kind === 'cost' ? colors.cost : colors.revenue },
      text: breakdown.filter(row => row.kind === kind).map(row => wholeEuros(Math.abs(row.value))), textposition: 'none',
      hovertemplate: '%{y}<br>%{text}<extra></extra>',
    })), {
      barmode: 'relative', margin: { t: 34, b: 40 },
      yaxis: { automargin: true, categoryorder: 'array', categoryarray: [...labels].reverse() },
      xaxis: { title: { text: t('€ per year (revenue shown as negative)') }, tickformat: ',d', automargin: true, zerolinecolor: '#8a9a9b', gridcolor: '#e6ece8' },
    });
    chartData('chart-breakdown', [t('Item'), t('€ per year')],
      breakdown.map(row => [t(row.item), (row.kind === 'revenue' ? '−' : '') + wholeEuros(Math.abs(row.value))]));

    const format = ({ unit, value }) => {
      if (unit === 'kg') return number(value, 0);
      if (unit === 'euro') return wholeEuros(value);
      if (unit === 'price') return price(value);
      if (unit === 'trips') return t('{outbound} outbound + {return} return', { outbound: value[0], return: value[1] });
      return value;
    };
    $('summary-table').innerHTML = table([t('Indicator'), t('Status quo'), t('Centralized REVET'), t('Local plant')],
      summaryRows(ctx).map(row => [t(row.label), ...row.values.map(format)]));
  }

  function renderRecipe(ctx) {
    const recipe = blendRecipe(ctx.r);
    if (!recipe) {
      message('chart-recipe', t('Nothing is compounded in this scenario: all recovered MPO is sold as washed flakes.'));
      $('chart-recipe-data').replaceChildren();
    } else {
      draw('chart-recipe', [{
        type: 'pie', hole: 0.45, sort: false, direction: 'clockwise',
        labels: recipe.map(row => t(row.item)), values: recipe.map(row => row.mass),
        marker: { colors: [colors.mpo, colors.refillen, colors.additives], line: { color: 'white', width: 2 } },
        texttemplate: '%{percent:.1%}', textposition: 'inside', insidetextfont: { color: 'white' },
        text: recipe.map(row => kg(row.mass / 1000)), hovertemplate: '%{label}<br>%{text} · %{percent:.1%}<extra></extra>',
      }], { margin: { t: 10, b: 10 }, legend: { orientation: 'h', x: 0, y: -0.05, yanchor: 'top' } });
      chartData('chart-recipe', [t('Component'), t('kg per year'), t('Share of the blend')],
        recipe.map(row => [t(row.item), number(row.mass, 1), percent(row.share)]));
    }

    const inputs = blendInputs(ctx.r);
    if (!inputs.length) {
      for (const id of ['chart-additive-mass', 'chart-additive-cost']) {
        message(id, t('No Refillen or additives are used without compounding.'));
        $(id + '-data').replaceChildren();
      }
    } else {
      const names = inputs.map(row => t(row.item));
      draw('chart-additive-mass', [{
        type: 'bar', x: names, y: inputs.map(row => row.mass), marker: { color: colors.input },
        text: inputs.map(row => number(row.mass, 1) + ' kg'), textposition: 'none',
        hovertemplate: '%{x}<br>%{text}<extra></extra>',
      }], { margin: { t: 10, b: 10 }, showlegend: false,
        xaxis: { automargin: true, tickangle: -20 }, yaxis: { title: { text: t('kg per year') }, tickformat: ',d', automargin: true, gridcolor: '#e6ece8' } });
      chartData('chart-additive-mass', [t('Input'), t('kg per year')], inputs.map(row => [t(row.item), number(row.mass, 1)]));
      draw('chart-additive-cost', [{
        type: 'bar', x: names, y: inputs.map(row => row.cost),
        marker: { color: inputs.map(row => (row.cost >= 0 ? colors.input : colors.revenue)) },
        text: inputs.map(row => euros(row.cost)), textposition: 'none',
        hovertemplate: '%{x}<br>%{text}<extra></extra>',
      }], { margin: { t: 10, b: 10 }, showlegend: false,
        xaxis: { automargin: true, tickangle: -20 },
        yaxis: { title: { text: t('€ per year') }, tickformat: ',d', automargin: true, zerolinecolor: '#8a9a9b', gridcolor: '#e6ece8' } });
      chartData('chart-additive-cost', [t('Input'), t('€ per year')], inputs.map(row => [t(row.item), euros(row.cost)]));
    }

    $('properties-table').innerHTML = table(
      [t('Formulation and material'), t('Young’s modulus (MPa)'), t('Tensile strength (MPa)'), t('Elongation at break (%)'), t('Printability')],
      mechanicalProperties.map(row => [t(row.material), number(row.modulus, 0), number(row.strength, 1),
        number(row.elongation, 1), t(row.printability)]), 1);
  }

  function renderSensitivity(ctx) {
    const rows = sensitivity(ctx.p, ctx.r.mode_traitement);
    const names = rows.map(row => t(row.parameter));
    const order = [...names].reverse();
    const hatch = { shape: '/', fgcolor: 'rgba(255,255,255,.55)', size: 6 };
    // Bar colour shows the direction of the effect; the legend only explains the hatching.
    const legend = [
      [t('Assumption −30%'), '#6b7b7c', hatch, 'lower'], [t('Assumption +30%'), '#6b7b7c', undefined, 'upper'],
      [t('Improves the result'), colors.revenue, undefined, 'upper'], [t('Worsens the result'), colors.cost, undefined, 'upper'],
    ].map(([name, color, pattern, offsetgroup]) => ({
      type: 'bar', orientation: 'h', name, offsetgroup, x: [null], y: [names[0]], marker: { color, pattern }, hoverinfo: 'skip',
    }));
    draw('chart-sensitivity', [...[['lower', '−30%'], ['upper', '+30%']].map(([key, label]) => ({
      type: 'bar', orientation: 'h', name: label, offsetgroup: key, y: names, x: rows.map(row => row[key]), showlegend: false,
      marker: {
        color: rows.map(row => (row[key] >= 0 ? colors.revenue : colors.cost)),
        pattern: key === 'lower' ? hatch : undefined,
      },
      text: rows.map(row => `${label}: ${signedEuros(row[key])}`), textposition: 'none',
      hovertemplate: '%{y}<br>%{text}<extra></extra>',
    })), ...legend], {
      barmode: 'group', margin: { t: 34, b: 40 }, height: 560,
      yaxis: { automargin: true, categoryorder: 'array', categoryarray: order },
      xaxis: { title: { text: t('Change in annual net result (€ per year)') }, tickformat: ',d', automargin: true, zerolinecolor: '#8a9a9b', gridcolor: '#e6ece8' },
    });
    chartData('chart-sensitivity', [t('Parameter'), '−30%', '+30%'],
      rows.map(row => [t(row.parameter), signedEuros(row.lower), signedEuros(row.upper)]));
  }

  function renderReferences() {
    $('corepla-table').innerHTML = table([t('COREPLA flow or service'), t('Quality or impurity threshold'),
      t('2025 fee (€/t)'), t('2026 fee (€/t)')],
    coreplaFees.map(row => [t(row.category), t(row.threshold), number(row.fee2025, 2), number(row.fee2026, 2)]), 2);
  }

  const renderers = { pathways: renderPathways, recipe: renderRecipe, sensitivity: renderSensitivity, references: renderReferences, town: () => {} };   // the town planner renders itself (workflow-municipal.mjs)

  function render() {
    if (!panel.open || !current) return;
    const statusQuo = current.mode === 'status';
    $('analysis-pathway').textContent = t(statusQuo
      ? 'The status quo has no recycling, so the recipe, breakdown and sensitivity show the centralized REVET pathway. Select a pathway above to change it.'
      : 'Recipe, breakdown and sensitivity show the selected pathway: {pathway}.', {
      pathway: t(current.mode === 'local' ? 'Local plant' : 'Centralized REVET'),
    });
    renderers[activeTab](current);
  }

  function selectTab(id, focus = false) {
    activeTab = id;
    for (const tab of tabs) {
      const selected = tab.dataset.tab === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = !selected;
      if (selected && focus) tab.focus();
    }
    render();
  }

  $('analysis-tabs').addEventListener('click', event => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) selectTab(tab.dataset.tab);
  });
  $('analysis-tabs').addEventListener('keydown', event => {
    const index = tabs.findIndex(tab => tab.dataset.tab === activeTab);
    const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - 1 - index };
    if (!(event.key in moves)) return;
    event.preventDefault();
    selectTab(tabs[(index + moves[event.key] + tabs.length) % tabs.length].dataset.tab, true);
  });
  panel.addEventListener('toggle', () => {
    if (!panel.open) return;
    render();
    if (plotly || chartsFailed) return;
    loadPlotly().then(library => {
      plotly = library;
      render();
    }, () => {
      chartsFailed = true;
      render();
    });
  });

  selectTab(activeTab);
  return {
    update(ctx) {
      current = ctx;
      render();
    },
    localize: render,
  };
}
