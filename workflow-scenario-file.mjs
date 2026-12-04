// Saving and loading scenarios as JSON files, read and written entirely in the browser.
export const scenarioFormat = 'plastron-scenario';
export const scenarioVersion = 1;
const pathways = ['status', 'revet', 'local'];

export function scenarioFile({ params, mode, preset, savedAt = new Date() }) {
  return {
    format: scenarioFormat,
    version: scenarioVersion,
    model: 'PLASTRON v7.0',
    savedAt: savedAt.toISOString(),
    preset,
    pathway: mode,
    parameters: { ...params },
  };
}

// The file name carries the local date and time of saving, for example plastron-scenario-20261203-091530.json.
export function scenarioFileName(savedAt = new Date()) {
  const two = value => String(value).padStart(2, '0');
  const date = `${savedAt.getFullYear()}${two(savedAt.getMonth() + 1)}${two(savedAt.getDate())}`;
  const time = `${two(savedAt.getHours())}${two(savedAt.getMinutes())}${two(savedAt.getSeconds())}`;
  return `plastron-scenario-${date}-${time}.json`;
}

// Checks one value against its field: a number within the field's range, a boolean or a listed option.
function accepts(field, value) {
  if (field.checkbox) return typeof value === 'boolean';
  if (field.options) return typeof value === 'string' && Object.hasOwn(field.options, value);
  return typeof value === 'number' && Number.isFinite(value) && value >= field.min && value <= field.max;
}

// Reads a scenario file. Values that are missing or rejected take the given defaults, so the result is
// always a complete scenario; the lists say which parameters were affected. Throws for a file that is
// not a PLASTRON scenario.
export function readScenarioFile(text, { fields, defaults }) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (data?.format !== scenarioFormat || typeof data.parameters !== 'object' || data.parameters === null) {
    throw new Error('The file is not a PLASTRON scenario.');
  }
  if (data.version > scenarioVersion) throw new Error('The file comes from a newer version of the simulator.');
  const params = { ...defaults };
  const rejected = [];
  const missing = [];
  for (const [key, field] of fields) {
    if (!Object.hasOwn(data.parameters, key)) missing.push(key);
    else if (accepts(field, data.parameters[key])) params[key] = data.parameters[key];
    else rejected.push(key);
  }
  if (['revet', 'local'].includes(data.parameters.mode_traitement)) params.mode_traitement = data.parameters.mode_traitement;
  const ignored = Object.keys(data.parameters).filter(key => !fields.has(key) && !Object.hasOwn(defaults, key));
  // The two shares of the plastic portion always add up to 100.
  if (!rejected.includes('part_refillen_plastique') && !missing.includes('part_refillen_plastique')) {
    params.part_mpo_plastique = 100 - params.part_refillen_plastique;
  }
  const mode = pathways.includes(data.pathway) ? data.pathway : params.mode_traitement;
  return { params, mode, preset: typeof data.preset === 'string' ? data.preset : null, rejected, missing, ignored };
}
