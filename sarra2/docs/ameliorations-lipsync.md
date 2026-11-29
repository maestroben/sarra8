# Vérification et améliorations du lipsync

## Utilisation

Dans l'atelier web, importer un avatar VRM autorisé, puis ouvrir « Réglages lipsync » sous Voix et micro. Les curseurs sont appliqués en direct ; le débit vocal prend effet à la phrase suivante. Les réglages sont enregistrés sous `sarra.workshop.lipsync.v1` dans le navigateur, séparément de `lipcfg`, `lipdef` et de la calibration du rig. « Rétablir les valeurs de départ » rétablit les valeurs chargées à l'ouverture de l'atelier, y compris celles provenant d'un profil existant.

- **Amplitude des lèvres / de la mâchoire** : adapter au rig sans déformer le visage.
- **Réactivité / relâchement** : réduire le temps rend les mouvements plus vifs ; augmenter le relâchement les adoucit.
- **Coarticulation et anticipation des consonnes** : préparer les formes labiales suivantes ; un excès peut déformer l'articulation.
- **Avance bouche sur voix** : une valeur positive avance l'animation et une valeur négative la retarde. Tester par petits pas avec la voix utilisée.
- **Seuil de silence / sensibilité** : augmenter le seuil si le bruit ambiant anime le visage, ou le baisser si les syllabes faibles disparaissent. La sensibilité agit avant ce seuil.

Le panneau de l'application complète conserve ses profils existants ; les paramètres numériques connus sont bornés au chargement et à la réception. Les modifications du moteur audio partagé bénéficient aux deux interfaces.

## Correctifs

- Transition continue entre l'anticipation et le chevauchement du visème suivant, sans anticipation à travers un intervalle silencieux prolongé. Les profils historiques sans anticipation restent compatibles.
- Suppression douce du bruit sous le seuil micro et adaptation du gain indépendante de la fréquence d'images.
- Conservation de la timeline tant que la synthèse est active, permettant à une frontière de mot tardive de recaler une voix plus lente que l'estimation.
- Respect de la rotation initiale de la mâchoire dans l'atelier ; restauration à l'arrêt.
- Le lanceur de tests saute les dossiers facultatifs absents au lieu d'échouer immédiatement.

## Limites et validation

Le texte français est converti en graphèmes approximatifs, pas en phonèmes réellement reconnus. Web Speech ne fournit pas toujours les frontières des mots ni l'audio au moteur d'analyse ; le micro estime des voyelles à partir de bandes spectrales et ne reconnaît pas fiablement les consonnes. Le résultat dépend aussi du rig, du navigateur, du débit et de la voix. Ces améliorations ne garantissent donc pas un lipsync humain ou une précision temporelle mesurée. Pour viser plus haut, utiliser une source TTS fournissant des événements de phonèmes/visèmes horodatés, ou un alignement forcé audio-texte, puis comparer à des enregistrements réels sur le modèle cible.

Tests : `npm test`, `npm --prefix demo ci`, `npm --prefix demo test`, `npm run demo:build`. Le pont Electron et les voix natives Windows ne sont pas testables dans cet environnement. Valider visuellement les phrases « Papa fait un beau sourire », « Bonjour, comment allez-vous ? » et une phrase avec pauses ; tester aussi le silence, la parole faible, les consonnes P/F et l'arrêt micro sur le modèle réel.

## Correction de la faible amplitude — version desktop

Le profil d'origine combinait de faibles gains et poids de mapping avec un deuxième lissage `smoothstep` appliqué à l'amplitude déjà lissée. Il écrasait notamment P et F. La nouvelle commande **Amplitude visuelle des visèmes** (valeur initiale 2,2, plage 0–4) utilise une réponse linéaire sur les poids déjà lissés et multiplie leur sortie. Les anciens appels qui ne fournissent pas ce paramètre conservent l'ancienne courbe. Les contributions unitaires restent bornées à 1 et le compositeur applique ses propres limites et protections.

La valeur 2,2 s'applique aussi aux profils existants qui ne contiennent pas encore ce nouveau paramètre, sans remplacer leurs gains ou mappings. Dans le panneau desktop, **Réinitialiser** applique les valeurs recommandées aux curseurs de ce panneau (cela modifie les réglages dynamiques enregistrés ; pas les mappings). Le bouton **Enregistrer comme défaut** les utilise ensuite comme défaut. Ajuster l'amplitude vers le bas en cas de déformation. Le panneau n'écrase plus les paramètres non touchés lorsqu'un curseur est déplacé. Le module du panneau est inclus dans la configuration du paquet portable.

Sur une simulation numérique à 60 Hz avec « Papa fait un beau sourire. Bonjour, comment allez-vous ? », le maximum de PP passe de 0,005 à 0,059 avec les anciens réglages et le nouveau gain 2,2, puis à 0,210 avec les valeurs recommandées ; aa passe de 0,120 à 0,301 puis 0,351. Il s'agit de poids calculés, pas d'une mesure d'ouverture physique ni d'une validation visuelle ou acoustique. Le modèle fourni `sarra7.vrm` contient bien les cibles aa, ih, E, oh, ou, PP et FF.

Le dossier desktop est désormais présent dans le dépôt. Ses tests automatisés sont exécutés ; l'application Electron/Windows, les voix système et Gemini Live n'ont pas été exécutés dans cet environnement Linux sans session graphique.
