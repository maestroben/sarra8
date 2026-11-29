// demo/flags.js
// Feature flags pour le panneau de configuration de Sarra.
// Privacy-first : tout est opt-in par défaut.

const STORAGE_KEY = 'sarra.screen-vision.enabled.v1';

/**
 * Retourne l'état du partage d'écran.
 * @returns {boolean} true si activé, false par défaut (opt-in).
 */
export function screenVisionEnabled() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return false;
    return raw === 'true';
  } catch {
    return false;
  }
}

/**
 * Active ou désactive le partage d'écran.
 * Met à jour le localStorage et dispatche un événement custom `screen-vision:toggle`.
 * @param {boolean} enabled
 * @returns {boolean} la nouvelle valeur effective
 */
export function toggleScreenVision(enabled) {
  const next = !!enabled;
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    /* stockage indisponible : l'état est perdu à la fermeture de l'onglet */
  }
  window.dispatchEvent(new CustomEvent('screen-vision:toggle', {
    detail: { enabled: next }
  }));
  return next;
}