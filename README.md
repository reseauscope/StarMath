# Star Maths 3D

**Star Maths 3D** est un jeu éducatif d'action spatiale en **vraie 3D** (**Three.js / WebGL / Capacitor**) conçu pour apprendre et réviser les **tables de multiplication (`×2` à `×9`)** grâce à la **commande vocale en temps réel (`fr-FR`)**.

## Fonctionnalités clés

- **Vue subjective cockpit 3D (type X-Wing)** : montants de verrière 3D, tableau de bord incliné avec radar tactique 3D animé, voyants de boucliers 3D, canons lasers latéraux S-Foils avec recul mécanique et viseur holographique central 3D.
- **Environnement spatial profond en 3D** : champ de 1 500 étoiles en hyper-vitesse, planète géante à anneau planétaire et station orbitale en rotation lente.
- **Chasseurs ennemis 3D (type TIE Fighter)** : sphère centrale, hublot octogonal avec capteur lumineux qui vire au **rouge** au verrouillage, ailes hexagonales 3D et panneau flottant haute lisibilité (`Sprite` 3D) affichant la multiplication (`7 × 8`).
- **Mécanique d'Esquive 3D & Riposte** :
  - Prononcez la bonne réponse à voix haute avant l'impact des deux lasers rouges 3D ennemis.
  - Le vaisseau effectue immédiatement un **tonneau d'esquive latéral 3D** (les lasers rouges passent à côté de la verrière), riposte par **deux lasers verts 3D convergents** et fait exploser l'ennemi en **débris 3D et onde de choc lumineuse**.
- **Commande vocale temps réel hybride (`fr-FR`)** :
  - Zéro latence (`interimResults: true` / `partialResults: true`), écoute continue auto-relancée et parseur français complet de `0` à `100` (chiffres et mots composés).
  - Compatible **Web / PWA** (`SpeechRecognition` / `webkitSpeechRecognition`) et **Mobile Android/iOS** (`@capacitor-community/speech-recognition` avec permission `RECORD_AUDIO`).
  - Clavier numérique de secours intégré au HUD.
- **Audio 100 % procédural (Web Audio API)** : lasers verts, lasers rouges ennemis, explosions spatiales filtrées passe-bas et alarme de bouclier synthétisés sans aucun fichier audio externe.

## Développement local

```bash
npm install
npm test
npm run dev
```

## Build PWA & synchronisation Android APK (Capacitor)

```bash
npm run build
npm run cap:sync
```

Le workflow GitHub Actions [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) compile automatiquement l'APK Android (`app-debug.apk`) dans le cloud à chaque `push` ou `workflow_dispatch`.
