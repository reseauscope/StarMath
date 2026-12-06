import * as THREE from 'three';
import { SoundEngine } from '../audio/soundEngine.js';
import { PlayerCockpitRig } from '../scene/cockpit3D.js';
import {
  DeepSpaceEnvironment3D,
  ExplosionSystem3D,
  HyperStarfield3D,
  LaserSystem3D,
} from '../scene/effects3D.js';
import { TieFighter3D } from '../scene/tieFighter3D.js';
import { VoiceController } from '../voice/voiceController.js';
import { MathGenerator } from './mathGenerator.js';

export const DIFFICULTY_PRESETS = {
  padawan: {
    id: 'padawan',
    name: 'Padawan',
    subtitle: 'Lent',
    enemySpeed: 18,
    maxEnemySpeed: 26,
    laserSpeed: 54,
    spawnZ: -180,
    lockZ: -88,
    scoreMultiplier: 1,
  },
  chevalier: {
    id: 'chevalier',
    name: 'Chevalier Jedi',
    subtitle: 'Normal',
    enemySpeed: 26,
    maxEnemySpeed: 38,
    laserSpeed: 72,
    spawnZ: -184,
    lockZ: -94,
    scoreMultiplier: 1.5,
  },
  maitre: {
    id: 'maitre',
    name: 'Maître Jedi',
    subtitle: 'Rapide',
    enemySpeed: 36,
    maxEnemySpeed: 50,
    laserSpeed: 94,
    spawnZ: -188,
    lockZ: -102,
    scoreMultiplier: 2,
  },
};

/**
 * Moteur principal 3D de "Star Maths 3D" (Three.js / WebGL / 60 FPS).
 */
export class StarMathsGame {
  /**
   * @param {Object} options
   * @param {HTMLElement} options.container conteneur du canvas WebGL
   * @param {Object} options.ui callbacks vers l'interface HUD / Menus
   */
  constructor({ container, ui }) {
    this.container = container;
    this.ui = ui;

    this.state = 'MENU'; // 'MENU' | 'PLAYING' | 'GAMEOVER'
    this.selectedTables = [2, 3, 4, 5, 6, 7, 8, 9];
    this.difficultyKey = 'chevalier';

    this.shields = 5;
    this.maxShields = 5;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.destroyedCount = 0;

    this.enemyIdCounter = 0;
    this.activeEnemy = null;
    this.flybyEnemies = [];
    this.spawnTimer = 0;

    this.sound = new SoundEngine();
    this.mathGen = new MathGenerator(this.selectedTables);

    this.voice = new VoiceController({
      onSpeech: (payload) => this.handleVoiceInput(payload),
      onStatusChange: (micState) => this.ui.onMicStatus?.(micState),
    });

    this.initThreeScene();
    this.bindResize();

    this.lastFrameTime = performance.now();
    this.renderer.setAnimationLoop((now) => this.onAnimationFrame(now));
  }

  initThreeScene() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030711);
    this.scene.fog = new THREE.FogExp2(0x040917, 0.0021);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.08, 600);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Éclairages spatiaux 3D (soleil stellaire directionnel + lumière hémisphérique + contre-jour bleuté)
    const hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x101827, 0.85);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.3);
    sunLight.position.set(-90, 65, 45);
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(85, -35, -120);
    this.scene.add(rimLight);

    // Systèmes 3D de l'environnement et du gameplay
    this.starfield = new HyperStarfield3D(this.scene, 1500);
    this.environment = new DeepSpaceEnvironment3D(this.scene);
    this.cockpitRig = new PlayerCockpitRig(this.camera);
    this.scene.add(this.cockpitRig.rig);

    this.laserSystem = new LaserSystem3D(this.scene);
    this.explosionSystem = new ExplosionSystem3D(this.scene);

    this.updateResponsiveCamera(width, height);
  }

  updateResponsiveCamera(width, height) {
    const aspect = width / Math.max(1, height);
    this.isPortrait = aspect < 0.92;
    // Élargit automatiquement le champ de vision vertical sur mobile portrait pour garder tout le cockpit 3D visible
    this.camera.fov = aspect < 0.65 ? 82 : aspect < 0.95 ? 74 : 62;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  bindResize() {
    this.handleResize = () => {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(width, height);
      this.updateResponsiveCamera(width, height);
    };
    window.addEventListener('resize', this.handleResize);
  }

  setTables(tables) {
    if (!Array.isArray(tables) || tables.length === 0) return this.selectedTables;
    this.selectedTables = [...tables];
    this.mathGen.setTables(this.selectedTables);
    return this.selectedTables;
  }

  setDifficulty(diffKey) {
    if (DIFFICULTY_PRESETS[diffKey]) {
      this.difficultyKey = diffKey;
    }
    return this.difficultyKey;
  }

  toggleMute() {
    return this.sound.toggleMute();
  }

  /**
   * Lance une nouvelle partie 3D ("Décoller en 3D" ou "Rejouer").
   */
  async startGame() {
    this.sound.unlock();
    this.sound.playHyperspaceLaunch();
    this.starfield.triggerWarpSurge(4.8);

    this.clearActiveEntities();
    this.cockpitRig.reset();

    this.shields = this.maxShields;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.destroyedCount = 0;

    this.mathGen.setTables(this.selectedTables);
    this.mathGen.resetHistory();

    this.state = 'PLAYING';
    this.spawnTimer = 0.55;

    this.ui.onGameStart?.({
      shields: this.shields,
      maxShields: this.maxShields,
      score: this.score,
      combo: this.combo,
      destroyedCount: this.destroyedCount,
    });

    // Démarre l'écoute vocale continue fr-FR
    await this.voice.start();
  }

  /**
   * Retourne au menu principal.
   */
  async returnToMenu() {
    this.state = 'MENU';
    this.clearActiveEntities();
    this.cockpitRig.reset();
    await this.voice.stop();
    this.ui.onMenuShow?.();
  }

  clearActiveEntities() {
    if (this.activeEnemy) {
      this.scene.remove(this.activeEnemy.group);
      this.activeEnemy.dispose();
      this.activeEnemy = null;
    }
    for (const ship of this.flybyEnemies) {
      this.scene.remove(ship.group);
      ship.dispose();
    }
    this.flybyEnemies = [];
    this.laserSystem.clearAll();
    this.explosionSystem.clearAll();
  }

  spawnNextEnemy() {
    if (this.state !== 'PLAYING' || this.activeEnemy) return;

    const preset = DIFFICULTY_PRESETS[this.difficultyKey] || DIFFICULTY_PRESETS.chevalier;
    const problem = this.mathGen.nextProblem();
    const progressiveSpeed = Math.min(
      preset.maxEnemySpeed,
      preset.enemySpeed + this.destroyedCount * 0.32
    );

    const fighter = new TieFighter3D({
      problem,
      speed: progressiveSpeed,
      spawnZ: preset.spawnZ,
      lockZ: preset.lockZ,
    });
    fighter.id = ++this.enemyIdCounter;

    this.scene.add(fighter.group);
    this.activeEnemy = fighter;

    this.ui.onProblemChanged?.(problem);
  }

  /**
   * Réception temps réel de la reconnaissance vocale (résultats intermédiaires et finaux).
   */
  handleVoiceInput({ transcript, numbers }) {
    this.ui.onTranscript?.(transcript, numbers);

    if (this.state !== 'PLAYING' || !this.activeEnemy || this.activeEnemy.isDestroyed) {
      return;
    }

    const expected = this.activeEnemy.problem.answer;
    if (numbers.includes(expected)) {
      this.voice.consumeNumber(expected);
      this.executeDodgeAndRiposte('voice');
    }
  }

  /**
   * Validation via le clavier de secours du HUD (instantanée ou sur validation).
   * @param {number} numericValue
   * @returns {boolean} true si bonne réponse
   */
  submitNumericAnswer(numericValue) {
    if (this.state !== 'PLAYING' || !this.activeEnemy || this.activeEnemy.isDestroyed) {
      return false;
    }

    if (numericValue === this.activeEnemy.problem.answer) {
      this.sound.unlock();
      this.executeDodgeAndRiposte('keyboard');
      return true;
    }
    return false;
  }

  /**
   * L'ennemi verrouille le joueur (capteur rouge) et tire ses deux lasers rouges 3D vers le pare-brise.
   */
  triggerEnemyLaserAttack(enemy) {
    if (enemy.hasFiredLasers || enemy.isDestroyed) return;

    enemy.hasFiredLasers = true;
    enemy.activateRedLock();
    this.sound.playLockWarning();
    this.sound.playEnemyLaser();

    const preset = DIFFICULTY_PRESETS[this.difficultyKey] || DIFFICULTY_PRESETS.chevalier;
    const origins = enemy.getCannonWorldPositions();
    const windshieldTarget = this.cockpitRig.getWindshieldWorldPosition();

    this.laserSystem.spawnEnemyRedPair(
      origins,
      windshieldTarget,
      preset.laserSpeed,
      enemy.id,
      () => this.handleShieldImpact(enemy)
    );

    this.ui.onEnemyLockOn?.(enemy.problem);
  }

  /**
   * Mécanique signature de "Star Maths 3D" :
   * 1. Si l'ennemi n'avait pas encore tiré, il lâche une salve réflexe vers l'ancienne position du cockpit
   *    pour que les lasers rouges passent visuellement à côté de la verrière pendant l'esquive !
   * 2. Esquive 3D immédiate (translation latérale + tonneau) : les lasers rouges ennemis ratent le cockpit.
   * 3. Riposte automatique : 2 lasers verts 3D convergent vers le TIE Fighter.
   * 4. Explosion 3D en débris + onde de choc lumineuse.
   */
  executeDodgeAndRiposte(source = 'voice') {
    const enemy = this.activeEnemy;
    if (!enemy || enemy.isDestroyed) return;

    enemy.isDestroyed = true;
    this.activeEnemy = null;

    // Si le joueur répond très vite avant mi-distance, l'ennemi tire tout de même sa salve vers la position initiale
    if (!enemy.hasFiredLasers) {
      const preset = DIFFICULTY_PRESETS[this.difficultyKey] || DIFFICULTY_PRESETS.chevalier;
      enemy.hasFiredLasers = true;
      enemy.activateRedLock();
      const origins = enemy.getCannonWorldPositions();
      const preDodgeTarget = this.cockpitRig.getWindshieldWorldPosition();
      this.laserSystem.spawnEnemyRedPair(
        origins,
        preDodgeTarget,
        preset.laserSpeed * 1.15,
        enemy.id,
        null
      );
    }

    // Les lasers rouges ennemis continuent sur leur trajectoire initiale et manquent le cockpit esquivé !
    this.laserSystem.markEnemyBoltsDodged(enemy.id);

    // Choisit le sens d'esquive opposé à la position X de l'ennemi pour maximiser l'effet cinématographique
    const preferredDir = enemy.group.position.x >= 0 ? -1 : 1;
    this.cockpitRig.triggerDodgeAndFire(preferredDir);
    this.starfield.triggerWarpSurge(2.15);
    this.sound.playDodgeWhoosh();
    this.sound.playPlayerLaser();

    // Score & série de combos
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.destroyedCount += 1;

    const preset = DIFFICULTY_PRESETS[this.difficultyKey] || DIFFICULTY_PRESETS.chevalier;
    const pointsEarned = Math.round((100 + Math.min(this.combo - 1, 10) * 25) * preset.scoreMultiplier);
    this.score += pointsEarned;

    // Garde temporairement le vaisseau dans flybyEnemies le temps ( ~150ms ) que les 2 lasers verts l'atteignent
    this.flybyEnemies.push(enemy);

    const muzzles = this.cockpitRig.getMuzzleWorldPositions();
    this.laserSystem.spawnPlayerGreenPair(muzzles, enemy, () => {
      const boomPos = enemy.group.position.clone();
      this.explosionSystem.spawnExplosion(boomPos);
      this.sound.playExplosion();

      this.scene.remove(enemy.group);
      enemy.dispose();
      const idx = this.flybyEnemies.indexOf(enemy);
      if (idx !== -1) this.flybyEnemies.splice(idx, 1);
    });

    this.ui.onDodgeSuccess?.({
      score: this.score,
      pointsEarned,
      combo: this.combo,
      destroyedCount: this.destroyedCount,
      problem: enemy.problem,
      source,
    });

    // Prochain chasseur ennemi après la manœuvre
    this.spawnTimer = 0.92;
  }

  /**
   * Impact sur les boucliers (temps écoulé / lasers rouges non esquivés).
   */
  handleShieldImpact(enemy) {
    if (this.state !== 'PLAYING') return;

    const missedProblem = enemy?.problem || this.activeEnemy?.problem;

    if (this.activeEnemy && (!enemy || this.activeEnemy.id === enemy.id)) {
      const passingShip = this.activeEnemy;
      this.activeEnemy = null;
      passingShip.isRetreating = true;
      passingShip.billboardSprite.visible = false;
      this.flybyEnemies.push(passingShip);
    }

    this.shields = Math.max(0, this.shields - 1);
    this.combo = 0;

    this.cockpitRig.setShieldDisplay(this.shields);
    this.cockpitRig.triggerImpactShake();
    this.sound.playShieldAlarm();

    this.ui.onShieldHit?.({
      shields: this.shields,
      maxShields: this.maxShields,
      combo: this.combo,
      score: this.score,
      missedProblem,
    });

    if (this.shields <= 0) {
      this.triggerGameOver();
    } else {
      this.spawnTimer = 1.05;
    }
  }

  async triggerGameOver() {
    this.state = 'GAMEOVER';
    this.sound.playGameOver();
    await this.voice.stop();

    if (this.activeEnemy) {
      this.scene.remove(this.activeEnemy.group);
      this.activeEnemy.dispose();
      this.activeEnemy = null;
    }
    this.laserSystem.clearAll();

    this.ui.onGameOver?.({
      score: this.score,
      destroyedCount: this.destroyedCount,
      bestCombo: this.bestCombo,
    });
  }

  /**
   * Boucle de rendu principale 60 FPS avec deltaTime borné.
   */
  onAnimationFrame(now) {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.starfield.update(dt);
    this.environment.update(dt);

    if (this.state === 'PLAYING') {
      if (!this.activeEnemy) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnNextEnemy();
        }
      } else {
        const enemy = this.activeEnemy;
        enemy.update(dt, this.isPortrait);

        // Phase d'attaque ennemie : arrivé à mi-distance, capteur rouge + tir des 2 lasers rouges 3D
        if (!enemy.hasFiredLasers && enemy.group.position.z >= enemy.lockZ) {
          this.triggerEnemyLaserAttack(enemy);
        }

        // Sécurité collision coque si les lasers n'avaient pas encore touché
        if (!enemy.isDestroyed && enemy.group.position.z >= -4.5) {
          this.laserSystem.markEnemyBoltsDodged(enemy.id);
          this.handleShieldImpact(enemy);
        }
      }
    }

    // Vaisseaux en train d'être percutés par les lasers verts ou de filer au-dessus du cockpit après impact
    for (let i = this.flybyEnemies.length - 1; i >= 0; i -= 1) {
      const ship = this.flybyEnemies[i];
      if (ship.isRetreating) {
        ship.group.position.z += 95 * dt;
        ship.group.position.y += 18 * dt;
        ship.shipBody.rotation.z += 2.2 * dt;
        if (ship.group.position.z > 18) {
          this.scene.remove(ship.group);
          ship.dispose();
          this.flybyEnemies.splice(i, 1);
        }
      } else {
        // Cible verrouillée par les lasers verts du joueur (~0.15s avant explosion)
        ship.group.position.z += ship.speed * 0.35 * dt;
      }
    }

    this.laserSystem.update(dt);
    this.explosionSystem.update(dt);

    const enemyTelemetry = this.activeEnemy
      ? {
          position: this.activeEnemy.group.position,
          isLockedOn: this.activeEnemy.isLockedOn,
        }
      : null;
    this.cockpitRig.update(dt, enemyTelemetry);

    this.renderer.render(this.scene, this.camera);
  }
}
