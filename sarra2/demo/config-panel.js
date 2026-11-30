// demo/config-panel.js
import { screenVisionEnabled, toggleScreenVision } from './flags.js';
import { i18n } from './i18n.js';

const CONFIG_PANEL_ROOT_ID = 'config-panel-root';
const SCREEN_VISION_TOGGLE_ID = 'config-screen-vision-toggle';
const LIPSYNC_FLUIDITY_SLIDER_ID = 'config-lipsync-fluidity-slider';

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => root.querySelectorAll(selector);

export function initConfigPanel(avatarCanvas, setLerpFactorFn) {
    const root = $(CONFIG_PANEL_ROOT_ID);
    if (!root) {
        console.error('Config panel root element #' + CONFIG_PANEL_ROOT_ID + ' not found.');
        return;
    }

    root.innerHTML = '' +
        '<div class="config-panel-overlay" aria-hidden="true"></div>' +
        '<div class="config-panel" role="dialog" aria-modal="true" aria-labelledby="config-panel-title" tabindex="-1">' +
        '<h2 id="config-panel-title">' + i18n.CONFIG_PANEL_TITLE + '</h2>' +
        '<div class="config-item">' +
        '<label for="' + SCREEN_VISION_TOGGLE_ID + '">' + i18n.CONFIG_SCREEN_VISION_LABEL + '</label>' +
        '<div class="toggle-switch">' +
        '<input type="checkbox" id="' + SCREEN_VISION_TOGGLE_ID + '" role="switch" aria-checked="' + screenVisionEnabled() + '" />' +
        '<label for="' + SCREEN_VISION_TOGGLE_ID + '" class="slider"></label>' +
        '</div>' +
        '</div>' +
        '<div class="config-item">' +
        '<label for="' + LIPSYNC_FLUIDITY_SLIDER_ID + '">' + i18n.CONFIG_LIPSYNC_FLUIDITY_LABEL + '</label>' +
        '<div class="slider-with-labels">' +
        '<span class="slider-label">' + i18n.CONFIG_LIPSYNC_FLUIDITY_SLOW + '</span>' +
        '<input type="range" id="' + LIPSYNC_FLUIDITY_SLIDER_ID + '" min="0" max="100" step="1" value="50" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="' + i18n.CONFIG_LIPSYNC_FLUIDITY_SLOW + '" />' +
        '<span class="slider-label">' + i18n.CONFIG_LIPSYNC_FLUIDITY_FAST + '</span>' +
        '</div>' +
        '</div>' +
        '<button class="close-button" aria-label="' + i18n.CONFIG_CLOSE + '">&times;</button>' +
        '</div>';

    const panel = $('.config-panel');
    const closeButton = $('.config-panel .close-button');
    const screenVisionToggle = $('#' + SCREEN_VISION_TOGGLE_ID);
    const lipsyncFluiditySlider = $('#' + LIPSYNC_FLUIDITY_SLIDER_ID);

    // Initial state for screen vision toggle
    screenVisionToggle.checked = screenVisionEnabled();
    screenVisionToggle.setAttribute('aria-checked', screenVisionEnabled());

    // Initial state for lipsync fluidity slider (défaut 50, persistance localStorage)
    const storedFluidity = localStorage.getItem('sarra.lipsync.fluidity.v1');
    const fluidityValue = storedFluidity !== null ? storedFluidity : '50';
    lipsyncFluiditySlider.value = fluidityValue;

    // Appliquer immédiatement au slider UI ET au lipsync (visemeSpeed)
    const initialLerpValue = Number(fluidityValue);
    if (setLerpFactorFn) {
        setLerpFactorFn(initialLerpValue);
    }
    updateLipsyncFluidity(initialLerpValue, false);

    // Event Listeners
    avatarCanvas.addEventListener('dblclick', togglePanel);
    closeButton.addEventListener('click', () => togglePanel(null, false));
    root.addEventListener('keydown', handleKeydown);
    screenVisionToggle.addEventListener('change', handleScreenVisionToggle);
    lipsyncFluiditySlider.addEventListener('input', handleLipsyncFluidityChange);

    // Prevent text selection on avatar
    avatarCanvas.style.userSelect = 'none';
    avatarCanvas.style.webkitUserSelect = 'none';
    avatarCanvas.style.mozUserSelect = 'none';
    avatarCanvas.style.msUserSelect = 'none';

    let isPanelOpen = false;

    function togglePanel(event, forceState = null) {
        if (forceState !== null) {
            isPanelOpen = forceState;
        } else {
            isPanelOpen = !isPanelOpen;
        }

        root.classList.toggle('is-open', isPanelOpen);
        panel.setAttribute('aria-expanded', String(isPanelOpen));

        if (isPanelOpen) {
            panel.focus();
            trapFocus(panel);
        } else {
            avatarCanvas.focus();
        }
    }

    function handleKeydown(event) {
        if (event.key === 'Escape' && isPanelOpen) {
            togglePanel(null, false);
        }
    }

    function handleScreenVisionToggle(event) {
        const isEnabled = event.target.checked;
        toggleScreenVision(isEnabled);
        event.target.setAttribute('aria-checked', String(isEnabled));
        announce('Partage d\'écran: ' + (isEnabled ? 'Activé' : 'Désactivé'));
    }

    function handleLipsyncFluidityChange(event) {
        const value = Number(event.target.value);
        updateLipsyncFluidity(value, true);
    }

    function updateLipsyncFluidity(value, persist = true) {
        // value est 0..100, setLerpFactor modifie visemeSpeed dans FacialComposer
        if (setLerpFactorFn) {
            setLerpFactorFn(value);
        }

        const ariaValueText = value === 0 ? i18n.CONFIG_LIPSYNC_FLUIDITY_SLOW :
                              value === 100 ? i18n.CONFIG_LIPSYNC_FLUIDITY_FAST :
                              i18n.CONFIG_LIPSYNC_FLUIDITY_SLOW + ' à ' + i18n.CONFIG_LIPSYNC_FLUIDITY_FAST + ' (' + value + '%)';
        lipsyncFluiditySlider.setAttribute('aria-valuenow', String(value));
        lipsyncFluiditySlider.setAttribute('aria-valuetext', ariaValueText);

        if (persist) {
            localStorage.setItem('sarra.lipsync.fluidity.v1', String(value));
            announce('Fluidité des lèvres: ' + ariaValueText);
        }
    }

    function trapFocus(element) {
        const focusableEls = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', element);
        const firstFocusableEl = focusableEls[0];
        const lastFocusableEl = focusableEls[focusableEls.length - 1];

        element.addEventListener('keydown', function(e) {
            const isTabPressed = (e.key === 'Tab' || e.keyCode === 9);

            if (!isTabPressed) {
                return;
            }

            if (e.shiftKey) {
                if (document.activeElement === firstFocusableEl) {
                    lastFocusableEl.focus();
                    e.preventDefault();
                }
            } else {
                if (document.activeElement === lastFocusableEl) {
                    firstFocusableEl.focus();
                    e.preventDefault();
                }
            }
        });
    }

    // Simple announce function for aria-live regions
    function announce(message) {
        let liveRegion = $('#aria-live-announcer');
        if (!liveRegion) {
            liveRegion = document.createElement('div');
            liveRegion.id = 'aria-live-announcer';
            liveRegion.setAttribute('aria-live', 'polite');
            liveRegion.setAttribute('aria-atomic', 'true');
            liveRegion.style.position = 'absolute';
            liveRegion.style.width = '1px';
            liveRegion.style.height = '1px';
            liveRegion.style.padding = '0';
            liveRegion.style.margin = '-1px';
            liveRegion.style.overflow = 'hidden';
            liveRegion.style.clip = 'rect(0, 0, 0, 0)';
            liveRegion.style.whiteSpace = 'nowrap';
            liveRegion.style.border = '0';
            document.body.appendChild(liveRegion);
        }
        liveRegion.textContent = message;
    }
}