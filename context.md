# Contexte du projet — Sarra-Final

> État des lieux du dépôt au **1 décembre 2026**, établi à partir du code présent dans cette branche. Ce document est un aide-mémoire technique : le code fait foi si une information diverge.

## Résumé

Sarra-Final est une application de bureau Electron pour Windows (et potentiellement d’autres plateformes) qui affiche un avatar 3D VRM dans une fenêtre overlay transparente. L’interface est rendue avec Three.js et `@pixiv/three-vrm`. La conversation du frontend appelle directement les fournisseurs d’IA ; un serveur Express local fournit entre autres la synthèse vocale locale, la capture d’écran et des actions de navigation.

Le dépôt ne contient pas de README à la racine. Les principaux points d’entrée sont `main.js`, `preload.cjs`, `index.html`, `index.mjs` et `server.js`.

## Architecture et flux

```text
Electron (main.js)
  ├─ fenêtre overlay transparente, always-on-top
  ├─ raccourcis globaux et IPC sécurisé
  └─ charge Vite en développement / dist/index.html en production
       │
       ├─ preload.cjs : expose window.sarraAPI via contextBridge
       └─ UI (index.html + index.mjs)
            ├─ Three.js / VRM : public/sarra7.vrm
            ├─ micro, VAD, chat, mémoire et configuration
            ├─ appels IA directs depuis le renderer (Gemini, Groq, OpenRouter)
            ├─ TTS distant (Gemini / ElevenLabs) et voix navigateur
            └─ appels au backend local pour TTS Supertonic, capture et actions

Express (server.js, 127.0.0.1:3000)
  ├─ /api/health, /api/chat, /api/test-key
  ├─ /api/screenshot, /api/action, /api/tts
  └─ contrôle d’accès client, CORS, limites de débit
```

### Frontend et avatar

- `index.html` porte la structure et les styles de l’overlay et du panneau de configuration.
- `index.mjs` contient le renderer et l’essentiel de la logique : chargement VRM, animation idle, lipsync, micro/VAD, appels IA, TTS, mémoire, configuration et interactions.
- L’avatar par défaut est `./sarra7.vrm`, servi depuis `public/sarra7.vrm`; une autre URL peut être passée par `?avatar=...`.
- Le renderer inclut Three.js, les utilitaires VRM, animation faciale/lipsync et gestion du fond transparent.
- Le micro démarre en écoute continue avec détection d’activité vocale (VAD) ; le bouton sert à couper/rétablir l’écoute.
- La capture d’écran peut passer par l’IPC Electron, avec repli sur `/api/screenshot`. L’image est réduite avant d’être transmise à l’IA.
- Les actions de recherche/ouverture passent par `/api/action`. Ne pas traiter un texte de confirmation de l’IA comme preuve d’exécution : le frontend attend un appel d’outil et le résultat de l’API.

### Electron et sécurité

- `main.js` crée une fenêtre sans cadre, transparente, always-on-top, non redimensionnable nativement.
- En développement, Electron charge `http://localhost:5173/`; sinon il ouvre `dist/index.html` avec `file://`.
- `preload.cjs` expose `window.sarraAPI` via `contextBridge`. `nodeIntegration` est désactivé et `contextIsolation` activé.
- Canaux exposés : bascule du panneau, capture d’écran, ouverture de liens approuvés, click-through OS, minimisation et fermeture.
- Le raccourci du panneau est `Ctrl+Shift+K`. D’autres raccourcis de développement/fermeture sont définis dans `main.js`.
- La fenêtre reçoit les événements de click-through via `setIgnoreMouseEvents`; l’état est piloté depuis `index.mjs` selon les zones survolées.
- `index.html` définit une CSP restrictive. Avant toute modification de sécurité ou d’IPC, vérifier ensemble `main.js`, `preload.cjs` et la CSP.

### Modèles et fournisseurs

- La conversation standard (`askSarraDirect`) appelle les services depuis le renderer, sans passer par `/api/chat` dans le flux normal.
- Le fournisseur de raisonnement par défaut codé dans `index.mjs` est Gemini, modèle `gemini-3.5-flash-lite`, avec une cascade de secours incluant `gemini-flash-lite-latest` et `gemini-2.5-flash-lite`.
- Les options alternatives comprennent Groq et OpenRouter. Lorsqu’une image est jointe, Groq est écarté car le code indique qu’il ne traite pas l’image dans ce flux.
- Les options TTS comprennent Gemini, ElevenLabs, la voix navigateur et le moteur local Supertonic 3. Les modèles Gemini TTS et les voix sélectionnées dépendent des préférences sauvegardées.
- Les modèles et fallbacks ne sont pas identiques entre frontend et backend : `server.js` utilise ses propres valeurs (`gemini-2.5-flash` et `gemini-3.1-flash-lite`). Toujours vérifier le chemin effectivement utilisé avant de changer un modèle.
- Une clé de démonstration fictive (`TA_CLE_API_ICI`) est présente dans `index.mjs`. Le code l’ignore et cherche ensuite la clé saisie dans `localStorage`. Ne jamais remplacer cette chaîne par une vraie clé dans un commit ; saisir les clés dans l’interface et ne pas les journaliser.

### Backend local

- `server.js` écoute uniquement sur `127.0.0.1:3000`.
- Les routes `/api/*` requièrent le header `X-Sarra-Client: sarra-desktop`. CORS et des limites de fréquence sont configurés pour les routes sensibles.
- Routes : `/api/health`, `/api/chat`, `/api/test-key`, `/api/screenshot`, `/api/action`, `/api/tts`.
- `/api/tts` utilise `sherpa-onnx-node` et le modèle Supertonic 3, avec cache WAV. L’état de préparation dépend des poids disponibles.
- `scripts/setup-supertonic3.mjs` télécharge/valide les poids dans `models/supertonic-3` par défaut (somme SHA-256 vérifiée). Les poids sont volumineux : ne pas les ajouter à Git sans raison explicite.
- Le backend IA `/api/chat` existe toujours, mais le frontend courant effectue sa conversation directement auprès des fournisseurs. Le serveur reste nécessaire pour les fonctions locales qui l’utilisent (notamment TTS local, capture de repli et actions).

## Démarrage et commandes

```sh
npm install
npm start                 # launcher.js : backend, Vite puis Electron
```

Commandes séparées disponibles :

```sh
npm run dev               # Vite, port 5173
npm run electron-dev      # Electron (attend que Vite soit accessible)
node server.js            # backend local, port 3000
npm run build             # build Vite vers dist/
node scripts/setup-supertonic3.mjs          # télécharger/vérifier les poids TTS
node scripts/setup-supertonic3.mjs --verify-only
```

`npm start` démarre les trois composants dans cet ordre et les arrête ensemble. `start.bat` existe également, mais `launcher.js` est le lanceur Node multiplateforme référencé par le script `start` de `package.json`.

## Fichiers importants

| Fichier | Rôle |
|---|---|
| `main.js` | Processus principal Electron, fenêtre, raccourcis et handlers IPC |
| `preload.cjs` | Pont IPC restreint `window.sarraAPI` |
| `index.html` | Interface, styles, CSP et éléments overlay |
| `index.mjs` | Renderer, avatar, conversation, micro, lipsync, TTS, mémoire et panneau |
| `server.js` | API locale Express, TTS local, capture d’écran et actions navigateur |
| `core-protocol.md` | Spécification de comportement/persona de Sarra |
| `src/lipsync/` | Modules de lipsync réutilisables |
| `public/sarra7.vrm` | Avatar VRM chargé par défaut |
| `scripts/setup-supertonic3.mjs` | Installation et validation des poids TTS locaux |
| `vite.config.js` | Configuration de Vite (port 5173, hôtes autorisés) |
| `launcher.js` | Lance et supervise backend, Vite et Electron |

`core-protocol.md` décrit les règles/persona attendues, mais le renderer construit son prompt depuis les directives enregistrées dans `localStorage` (`coreDirectives`) et ses valeurs par défaut. Le fichier Markdown n’est pas automatiquement injecté tel quel par le code actuel.

## Données locales et configuration

- Les réglages et clés sont principalement conservés dans `localStorage` du renderer Electron : clés fournisseur, modèles, voix, directives, paramètres de lèvres/émotions, mémoire, état du panneau et géométrie de l’avatar.
- La géométrie de l’avatar est sauvegardée dans `sarra_window_state`.
- La mémoire de conversation est configurable et plafonnée à 10 entrées dans le code de gestion de mémoire.
- `GEMINI_API_KEY` et `DEFAULT_MODEL` peuvent servir au backend via l’environnement/`.env`; aucun secret ne doit être copié dans la documentation.
- En production, l’origine `file://` a un `localStorage` différent de l’origine Vite de développement (`http://localhost:5173`).

## Consignes de modification

1. Lire le code concerné avant d’éditer : ce contexte résume le dépôt et ne remplace pas la vérification du comportement réel.
2. Préserver le fond transparent, le rendu VRM, l’IPC restreint, la CSP et le click-through, sauf demande explicite de changement.
3. Éviter de modifier les routines sensibles d’animation/lipsync (`buildVisemeTrack`, `applyMouthMorphs`, `startThinking`, `updateIdleAnimation`, `frameAvatar`) sans tests ciblés.
4. Garder les clés API hors du code, des logs, des captures et de Git. Les clés sont actuellement stockées dans `localStorage` : ce choix a une limite de sécurité.
5. Pour les routes backend, conserver le header `X-Sarra-Client`, les validations d’entrée, le loopback et les limites de débit.
6. Toute option UI persistante doit avoir une valeur par défaut cohérente et être lue/écrite au même endroit dans `index.mjs`.
7. Après un changement JavaScript, lancer au minimum les vérifications pertinentes (`node --check` sur le fichier concerné et/ou `npm run build`). Aucun script de test dédié n’est défini dans `package.json`.

## Écarts et limites à garder en tête

- **Blocage détecté dans l’état actuel** : `node --check index.mjs` échoue autour de la ligne 1247, dans `micTranscribeWav()` (propriétés `method`/`headers` isolées sans appel `fetch`). Le build frontend n’a donc pas été validé ; corriger ce bloc avant de considérer l’application compilable.
- `docs/GUIDE_STREAMING.md` décrit une architecture Gemini Live et des chemins `desktop/` qui ne correspondent pas aux fichiers présents dans ce dépôt. Le considérer comme document historique, pas comme procédure à jour.
- Le backend est requis pour certaines fonctions locales, mais la conversation habituelle et le TTS distant sont gérés dans le renderer.
- La persistance des clés dans `localStorage` n’est pas un coffre sécurisé.
- La reconnaissance micro dépend des permissions et capacités audio de l’environnement Electron/du système.
- Les modèles et limites de quota des fournisseurs évoluent ; les valeurs indiquées ci-dessus sont celles codées au moment de cette mise à jour, pas une garantie de disponibilité distante.
