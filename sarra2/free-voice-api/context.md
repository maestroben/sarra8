# context.md — Free-IA-vocales-Apis

> Document de contexte du projet : à lire par tout développeur ou assistant IA qui modifie ce dépôt.
> Dernière mise à jour : 29 novembre 2026.

## 🎯 Ce qu'est ce produit

**Free-IA-vocales-Apis** agrège les **free tiers d'API vocale (TTS)** de 16 fournisseurs derrière **un seul endpoint `/v1/audio/speech`** compatible OpenAI, avec :

- un **routeur intelligent** qui choisit le meilleur fournisseur gratuit disponible ;
- un **failover automatique** vers le fournisseur suivant en cas d'échec ;
- une **clé API unifiée** (`fva_live_…`) à utiliser depuis votre application, avec `GET /v1/providers` qui liste les IA vocales configurées et attachées à cette clé ;
- des **clés API chiffrées** (AES-256-GCM) stockées localement ;
- un **suivi d'usage mensuel** par fournisseur vs quota gratuit ;
- un **tableau de bord** web en 5 onglets (Catalogue, Clés API, Clé unifiée, Utilisation, Routeur).

Inspiré de [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) (agrégateur de free tiers LLM), dédié ici aux API **voix**. Les données du catalogue proviennent du tableau comparatif « Free-IA-vocales-Apis » vérifié le **29 novembre 2026**.

## 📁 Cartographie du dépôt

```
free-voice-api/
├── server.js               # Serveur HTTP + routeur /v1 (zéro dépendance, Node ≥ 18)
├── package.json            # npm start / npm run dev (node --watch)
├── start.bat               # Lancement Windows (vérifie Node, ouvre le navigateur)
├── context.md              # ← ce fichier
├── README.md               # Présentation publique + démarrage rapide
├── lib/
│   ├── store.js            # Persistance JSON + chiffrement AES-256-GCM des clés + usage
│   ├── forward.js          # Envoi réel des requêtes TTS vers chaque API fournisseur
│   └── demo.js             # Génération d'un WAV de démonstration (sans clé)
├── data/
│   ├── providers.json      # ★ Source de vérité du catalogue (quotas, modèles, endpoints…)
│   ├── keys.json           # Clés fournisseurs chiffrées (généré, local, ne pas committer)
│   ├── appkeys.json        # Clés API unifiées chiffrées (généré, local, ne pas committer)
│   ├── usage.json          # Usage mensuel (généré)
│   └── .secret             # Clé de chiffrement locale (généré, mode 600)
└── public/                 # Tableau de bord (front statique, sans framework)
    ├── index.html
    ├── app.js
    └── styles.css
```

## 🗂️ Modèle de données — `data/providers.json`

Chaque fournisseur du tableau :

```jsonc
{
  "id": "elevenlabs",                 // identifiant stable (utilisé par l'API et le routeur)
  "name": "ElevenLabs",
  "tagline": "…",
  "category": "startup",              // startup | cloud | opensource
  "offer": {
    "type": "monthly",                // monthly | one-time | free (open source)
    "label": "Plan Free",
    "quantity": "10 000 crédits / mois",
    "estCharactersPerMonth": 10000,   // quota gratuit exprimé en caractères (-1 = illimité)
    "estMinutesPerMonth": 10,         // conversion indicative (1 000 car. ≈ 1 min)
    "rollover": false
  },
  "cardRequired": false,
  "commercialUse": "no",              // yes | no | limited | unknown
  "commercialNote": "…",
  "models": ["Eleven v4", "…"],       // modèles TTS
  "sttModels": ["Scribe v2"],
  "voices": "20 000+", "languages": "90+",
  "links": { "site": "…", "key": "…", "docs": "…", "pricing": "…" },
  "api": {
    "routable": true,                 // false → exclu du routeur (SigV4 ou auto-hébergé)
    "baseUrl": "https://api.elevenlabs.io",
    "ttsPath": "/v1/text-to-speech/{voice_id}",
    "method": "POST",
    "auth": { "type": "header", "name": "xi-api-key", "template": "xi-api-key: VOTRE_CLE" },
    "bodyHint": "…",                  // exemple de corps affiché dans la modale
    "voiceDefault": "21m00Tcm4TlvDq8ikWAM",
    "returnsAudio": true,             // false → l'API renvoie une URL d'audio (Murf)
    "notRoutableReason": "…"
  },
  "verifiedAt": "2026-11-27",
  "score": 95,                        // score de 0 à 100 (tri par défaut)
  "priority": 1,                      // ordre de routage (plus petit = tenté en premier)
  "catch": "…"                        // le « piège » de l'offre gratuite
}
```

## 🔀 Politique de routage (`/v1/audio/speech`)

1. **Authentification** : toute route `/v1/*` exige la clé API unifiée (`Authorization: Bearer fva_live_…`, ou en-tête `x-api-key`, ou `?key=`). Sans clé valide → 401.
2. Candidats = fournisseurs `api.routable` **attachés à la clé unifiée**, **avec clé configurée** et **quota restant ce mois-ci**.
3. Tri par `priority` : free tiers mensuels les plus généreux d'abord, puis crédits uniques.
4. Tentative en cascade (`forward.js`) jusqu'au premier succès → réponse audio + en-têtes de traçabilité.
5. Si tous échouent : repli **mode démonstration** (WAV généré) sauf `?demo=0` → alors 502 avec détail des tentatives.
6. Sans aucun candidat : mode démonstration direct (`X-Router-Mode: demo`).
7. Chaque synthèse réussie débite `input.length` caractères dans `data/usage.json` (mois courant, 6 mois d'historique).

### Clé API unifiée

- Format : `fva_live_` + 48 hex (aléatoire `crypto.randomBytes`). Plusieurs clés possibles (une par application).
- Chaque clé porte un périmètre `providers` : `"all"` (toutes les IA routables) ou une liste d'ids — le routeur et `/v1/providers` sont limités à ce périmètre.
- Stockage : chiffrée AES-256-GCM dans `data/appkeys.json` ; vérification par comparaison de hachés SHA-256 (`timingSafeEqual`) ; compteur `requests` + `lastUsedAt` incrémentés à chaque appel.
- `GET /v1/providers` renvoie la clé (masquée) + la liste des **IA vocales attachées** : modèles, free tier, quota restant, statut de la clé fournisseur (configurée / manquante).
- La révocation (`DELETE /api/appkeys/:id`) est immédiate (401 dès l'appel suivant).

**En-têtes de réponse** : `X-Router-Mode` (`live` | `demo` | `demo-fallback`), `X-Provider-Used`, `X-Model-Used`, `X-Characters-Billed`, `X-Quota-Remaining`, `X-Failover-Count`, `X-Failed-Attempts`.

## 🌐 Surface API

| Méthode | Route | Rôle |
| --- | --- | --- |
| GET | `/v1/providers` | 🔐 IA vocales configurées & attachées à la clé unifiée |
| POST | `/v1/audio/speech` | 🔐 Synthèse vocale routée (corps : `input`, `voice?`, `model?`, `provider?`) |
| GET | `/v1/models` | 🔐 Modèles des IA attachées (format compatible OpenAI) |
| GET | `/api/overview` | Statistiques du catalogue |
| GET | `/api/providers` | Catalogue + filtres (`q`, `offer`, `category`, `card`, `commercial`, `routable`, `sort`) |
| GET | `/api/providers/:id` | Fiche complète d'un fournisseur |
| GET/POST | `/api/keys` | État masqué des clés fournisseurs / enregistrer une clé (`{id, key}`) |
| DELETE | `/api/keys/:id` | Supprimer une clé fournisseur |
| GET/POST | `/api/appkeys` | Clés unifiées (liste masquée / créer `{name, providers}` → clé complète une fois) |
| GET | `/api/appkeys/:id/reveal` | Révéler une clé unifiée (propriétaire local) |
| GET | `/api/appkeys/:id/attached` | IA vocales attachées à une clé unifiée |
| DELETE | `/api/appkeys/:id` | Révoquer une clé unifiée |
| POST | `/api/synthesize` | Synthèse interne du tableau de bord (sans clé, routeur complet) |
| GET | `/api/usage` | Consommation du mois vs quotas |
| POST | `/api/usage/reset` | Réinitialiser (`{id?}` — tout si absent) |
| POST | `/api/simulate` | Dry-run de la chaîne de routage |
| GET | `/api/health` | Santé du serveur |

🔐 = route protégée par la clé API unifiée.

## 🔐 Sécurité

- Les clés API (fournisseurs **et unifiées**) sont chiffrées en **AES-256-GCM** avec une clé locale (`data/.secret`, générée au premier lancement, mode 600).
- L'API ne renvoie **jamais** une clé fournisseur en clair — uniquement un masque (`sk-t…••••••cdef`).
- Les clés unifiées (`fva_live_…`) sont vérifiées par comparaison de hachés SHA-256 en temps constant ; leur valeur complète n'est accessible qu'au créateur (dashboard local : `/api/appkeys/:id/reveal`).
- `data/keys.json`, `data/appkeys.json`, `data/usage.json` et `data/.secret` sont locaux : **ne pas les committer**.
- Le serveur n'expose que `public/` en statique (chemins normalisés, protection de traversée).

## 🎨 Conventions

- **Zéro dépendance** : Node.js ≥ 18 uniquement (`node:http`, `fetch` global). Ne pas introduire de package npm sans besoin réel.
- **CommonJS** (`require`/`module.exports`), pas de transpilation, pas de framework front.
- **Interface en français**, code/identifiants en anglais.
- Données horodatées : toute donnée du catalogue porte `verifiedAt` ; mettre à jour `meta.verifiedAt` à chaque révision.

## ▶️ Commandes

```bash
node server.js        # démarrer (PORT=3000 par défaut, variable d'env PORT/HOST)
npm run dev           # démarrage avec rechargement automatique
start.bat             # Windows : vérifie Node, démarre, ouvre le navigateur
```

## ✅ État actuel (29 nov. 2026)

- Serveur, routeur, failover, mode démo/démo-fallback : **testés et fonctionnels**.
- CRUD des clés (chiffrement + masquage), usage, filtres catalogue, `/v1/models`, `/api/simulate` : **testés**.
- Envoi réel vers les API : construit selon la documentation publique de chaque fournisseur — **à valider avec de vraies clés** (les formats de réponse peuvent évoluer : Murf renvoie une URL, Google/Sarvam du base64, les autres des octets audio).
- 16 fournisseurs au catalogue : 7 mensuels, 4 crédits uniques, 5 open source.

## 🧭 Pistes d'évolution

1. Valider les appels réels fournisseur par fournisseur et ajuster `lib/forward.js`.
2. Endpoint personnalisé « tout compatible OpenAI » (comme FreeLLMAPI) pour brancher un TTS auto-hébergé (Kokoro, Piper…).
3. Export Docker / docker-compose.
4. Vérification automatique des quotas (cron léger qui relit les pages tarifaires).
5. Multi-utilisateurs + authentification du dashboard si déploiement partagé.

## ⚠️ Rappel

Usage personnel / expérimental. Les free tiers évoluent souvent ; vérifier les pages tarifaires officielles avant toute mise en production. L'usage commercial dépend de chaque fournisseur (champ `commercialUse` / `commercialNote`).
