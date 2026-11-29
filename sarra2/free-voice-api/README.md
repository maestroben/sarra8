# 🎙️ Free-IA-vocales-Apis

**16 fournisseurs d'IA vocale. ~10 000 minutes gratuites par mois. Un seul endpoint `/v1`.**

Application inspirée de [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi), mais dédiée aux **API vocales gratuites** : elle agrège les free tiers (ElevenLabs, Cartesia, Rime, Google Cloud TTS, Azure, Deepgram…) derrière un endpoint unique compatible OpenAI, avec clés chiffrées, routage intelligent, failover automatique et suivi des quotas.

## Démarrage

```bash
node server.js          # ou : npm start
# Dashboard : http://localhost:3000/
```

Aucune dépendance — Node.js ≥ 18 suffit.

## Fonctionnalités

| Fonctionnalité | Détail |
| --- | --- |
| 📊 **Catalogue** | 16 services (11 cloud + 5 open source), quotas, modèles, licence, pièges, liens de clés API |
| 🔐 **Clé API unifiée** | Une clé `fva_live_…` pour votre appli ; `GET /v1/providers` liste les IA vocales configurées et attachées à cette clé |
| ⚡ **Endpoint unifié** | `POST /v1/audio/speech` (compatible OpenAI TTS) — le routeur choisit le meilleur fournisseur gratuit |
| 🔀 **Failover** | En cas d'échec/rate-limit, passage automatique au fournisseur suivant |
| 🔑 **Clés chiffrées** | AES-256-GCM, stockées localement (`data/keys.json`, `data/appkeys.json`), jamais exposées |
| 📈 **Suivi d'usage** | Consommation mensuelle par fournisseur vs quota gratuit, réinitialisable |
| 🧭 **Simulation** | `POST /api/simulate` — dry-run de la chaîne de routage |
| 🎭 **Mode démo** | Sans clé fournisseur, le routeur renvoie un audio de démonstration + sa décision de routage |

## API

Les routes `/v1/*` exigent votre **clé API unifiée** (`Authorization: Bearer fva_live_…`), créée dans l'onglet « 🔐 Clé unifiée » du tableau de bord.

```bash
# IA vocales configurées et attachées à votre clé unifiée
curl http://localhost:3000/v1/providers \
  -H "Authorization: Bearer fva_live_VOTRE_CLE"

# Synthèse vocale (routeur intelligent, failover inclus)
curl -X POST http://localhost:3000/v1/audio/speech \
  -H "Authorization: Bearer fva_live_VOTRE_CLE" \
  -H "Content-Type: application/json" \
  -d '{"input": "Bonjour le monde !", "voice": "fr-FR-DeniseNeural"}' \
  --output sortie.mp3

# Modèles disponibles des IA attachées (compat. OpenAI)
curl http://localhost:3000/v1/models \
  -H "Authorization: Bearer fva_live_VOTRE_CLE"

# Gestion des clés unifiées (tableau de bord)
curl http://localhost:3000/api/appkeys
curl -X POST http://localhost:3000/api/appkeys \
  -H "Content-Type: application/json" \
  -d '{"name": "Mon appli", "providers": ["deepgram", "google-cloud-tts"]}'

# Catalogue avec filtres, usage du mois
curl "http://localhost:3000/api/providers?q=gemini&offer=monthly&card=no"
curl http://localhost:3000/api/usage
```

**Clé unifiée** : chaque clé peut être attachée à toutes les IA vocales (`"providers": "all"`) ou à un sous-ensemble — le routeur et `/v1/providers` sont alors limités à ce périmètre. Révoquer une clé bloque immédiatement les applications qui l'utilisent (401).

**En-têtes de réponse du routeur** : `X-Provider-Used`, `X-Model-Used`, `X-Characters-Billed`, `X-Quota-Remaining`, `X-Failover-Count`, `X-Router-Mode` (`live` ou `demo`).

## Politique de routage

1. Fournisseurs **routables** avec une clé configurée et du quota restant ce mois-ci
2. Tri par priorité : free tiers mensuels les plus généreux d'abord, puis crédits uniques
3. Tentative en cascade jusqu'au premier succès
4. Chaque synthèse débite le quota du fournisseur utilisé (≈ 1 000 caractères ≈ 1 min)

## Catalogue (vérifié le 29 novembre 2026)

| Type | Fournisseurs |
| --- | --- |
| 🔄 Mensuel | ElevenLabs (10k crédits), Cartesia (20k), Rime (50 $/mois), Fish Audio (8k), Google Cloud (4M car.), Azure (500k), Amazon Polly (5M car./12 mois) |
| 🎁 Unique | Deepgram (200 $), Hume (20 $), Murf (10 $), Sarvam (₹100) |
| 🆓 Open source | Kokoro-82M, Piper, Chatterbox, F5-TTS, Fish Speech |

## Structure

```
free-voice-api/
├── server.js              # Serveur HTTP + routeur /v1 (zéro dépendance)
├── lib/
│   ├── store.js           # Persistance + chiffrement AES-256-GCM des clés
│   ├── forward.js         # Envoi réel vers les API des fournisseurs
│   └── demo.js            # Audio de démonstration (WAV)
├── data/
│   ├── providers.json     # Catalogue (quotas, modèles, endpoints, liens)
│   ├── keys.json          # Clés fournisseurs chiffrées (généré)
│   ├── appkeys.json       # Clés API unifiées chiffrées (généré)
│   └── usage.json         # Usage mensuel (généré)
└── public/                # Tableau de bord (4 onglets)
```

## Avertissement

Usage personnel / expérimental. Les quotas gratuits évoluent — vérifiez les pages tarifaires officielles. L'usage commercial dépend de chaque fournisseur (voir la colonne « Licence » du catalogue).
