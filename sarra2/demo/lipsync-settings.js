import { CALIBRATED_DEFAULTS, NATURAL_LIPSYNC_DEFAULTS } from '../audio/profile.js';

// Réglages de l'atelier isolés des clés historiques lipcfg/lipdef du bureau.
export const WORKSHOP_SETTINGS_KEY = 'sarra.workshop.lipsync.v1';
export const WORKSHOP_CONTROLS = Object.freeze([
  { key: 'articulationBoost', label: 'Amplitude visuelle des visèmes', min: 0, max: 4, step: 0.05 },
  { key: 'gain', label: 'Gain des lèvres', min: 0, max: 3, step: 0.05 },
  { key: 'jawG', label: 'Amplitude de la mâchoire', min: 0, max: 3, step: 0.05 },
  { key: 'atk', label: 'Réactivité à l’ouverture (ms)', min: 5, max: 250, step: 1 },
  { key: 'rel', label: 'Relâchement des lèvres (ms)', min: 5, max: 500, step: 1 },
  { key: 'coart', label: 'Coarticulation', min: 0, max: 1, step: 0.01 },
  { key: 'consonantLead', label: 'Anticipation des consonnes (ms)', min: 0, max: 150, step: 5 },
  { key: 'lat', label: 'Avance bouche sur voix (ms)', min: -300, max: 400, step: 5 },
  { key: 'gate', label: 'Seuil de silence micro', min: 0, max: 0.3, step: 0.005 },
  { key: 'sens', label: 'Sensibilité du micro', min: 0.2, max: 10, step: 0.1 },
  { key: 'rate', label: 'Débit vocal', min: 0.5, max: 1.6, step: 0.05 },
]);

export function sanitizeWorkshopSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result = {};
  for (const { key, min, max } of WORKSHOP_CONTROLS) {
    const n = value[key];
    if (typeof n === 'number' && Number.isFinite(n)) result[key] = Math.max(min, Math.min(max, n));
  }
  return result;
}

export function createWorkshopLipsyncSettings({ cfg, storage, container }) {
  const base = { ...CALIBRATED_DEFAULTS, ...NATURAL_LIPSYNC_DEFAULTS };
  const safe = sanitizeWorkshopSettings(cfg);
  const defaults = Object.fromEntries(WORKSHOP_CONTROLS.map(({ key }) => [key, safe[key] ?? base[key]]));
  Object.assign(cfg, defaults);
  try { Object.assign(cfg, sanitizeWorkshopSettings(JSON.parse(storage?.getItem(WORKSHOP_SETTINGS_KEY) || 'null'))); } catch { /* stockage indisponible */ }
  const fields = new Map();
  function sync() {
    for (const { key } of WORKSHOP_CONTROLS) {
      const { input, output } = fields.get(key);
      input.value = cfg[key];
      output.value = String(cfg[key]);
      output.textContent = String(cfg[key]);
    }
  }
  function persist() {
    try { storage?.setItem(WORKSHOP_SETTINGS_KEY, JSON.stringify(sanitizeWorkshopSettings(cfg))); }
    catch { status.textContent = 'Stockage indisponible : réglages conservés pour cette session.'; return; }
    status.textContent = 'Réglages enregistrés dans ce navigateur.';
  }
  for (const { key, label, min, max, step } of WORKSHOP_CONTROLS) {
    const row = document.createElement('label');
    row.className = 'lipsync-row';
    const title = document.createElement('span'); title.textContent = label;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String(step) });
    const output = document.createElement('output');
    input.addEventListener('input', () => { cfg[key] = Number(input.value); output.value = input.value; output.textContent = input.value; persist(); });
    row.append(title, input, output); container.append(row); fields.set(key, { input, output });
  }
  const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = 'Rétablir les valeurs de départ';
  const status = document.createElement('p'); status.className = 'hint'; status.setAttribute('role', 'status');
  reset.addEventListener('click', () => { Object.assign(cfg, defaults); sync(); persist(); });
  container.append(reset, status); sync();
}
