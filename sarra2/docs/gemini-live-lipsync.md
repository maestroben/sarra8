# Lipsync Gemini Live : détection audio expérimentale

## Utiliser et comparer

1. Démarrer l'application desktop, choisir Gemini Live et lancer une conversation.
2. Dans **Ctrl+Shift+K → Lipsync naturel → Synchronisation**, choisir **Gemini Live : 0 historique / 1 audio expérimental**. Le mode 1 est activé par défaut pour les profils sans cette clé. Le mode 0 retrouve le mélange texte/spectre précédent.
3. Attendre le message « Détection audio prête » ; si le chargement est impossible, le mode historique est utilisé automatiquement. « Poids du texte en direct » agit uniquement sur le mode historique. L'option ne change pas la voix de Gemini.
4. Pour vérifier l'ouverture, régler **Amplitude visuelle des visèmes**, **Gain des lèvres**, **Fermeture P/B/M** et **Amplitude mâchoire** sans exagérer. Tester des phrases avec pauses et consonnes : « Papa fait un beau sourire » puis « Bonjour, comment allez-vous ? ». Comparer les modes 0 et 1 sur des réponses similaires.

## Principe et limites

HeadAudio 1.1.0 (MIT, auteur Mika Suominen, commit `9f7654914559cf3beaf731117d2efa91958ef640`) analyse localement le flux PCM **de réponse Gemini**, en parallèle de sa sortie audio et sans capturer le microphone pour cette analyse. Aucun service externe supplémentaire n'est utilisé par HeadAudio. Son modèle fourni a été entraîné sur des voix de synthèse **anglaises** : il peut se tromper sur le français, et la qualité ainsi que le décalage perçu doivent être évalués par l'utilisateur. Le traitement en temps réel introduit une latence ; aucun délai audio de compensation n'est ajouté automatiquement. Il ne s'agit pas de phonèmes horodatés fournis par Gemini et le résultat n'est pas garanti naturel ou exact.

Les 7 canaux communs A/E/I/O/U/P/F passent par le moteur facial de Sarra. Les consonnes restantes sont appliquées seulement si le rig contient les morphs correspondants. Le moteur historique prend le relais pendant le chargement ou en cas d'erreur AudioWorklet ; la conversation ne dépend pas de l'analyseur. À l'interruption ou à la fin du flux, les visèmes sont remis à zéro. L'ajout progressif de transcription ne fait plus avancer artificiellement le curseur historique.

## Validation réalisée

- Tests automatisés `npm test`, notamment mapping, valeurs bornées, annulation pendant le chargement, interruption, erreur processeur et compatibilité du paquet desktop.
- Test navigateur Chromium du vrai AudioWorklet et du modèle embarqué avec un extrait vocal anglais du projet HeadAudio : des visèmes non nuls et variés sont produits ; la remise à zéro est vérifiée.
- Test Chromium de la page avatar, du VRM `sarra7.vrm` et du flux `audio` Gemini **simulé** : le modèle est prêt et des poids de bouche non nuls sont appliqués au rig. L'audio employé n'est pas une réponse Gemini réelle.
- Electron sous Windows, une vraie session Gemini Live, une voix française et la qualité perceptuelle n'ont pas été validés ici. Une comparaison enregistrée est nécessaire avant de conclure que ce mode est meilleur que l'historique.

Les fichiers tiers et leur licence se trouvent dans `audio/vendor/headaudio/`.
