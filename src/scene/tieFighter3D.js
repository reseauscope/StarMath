import * as THREE from 'three';
import { createGlowTexture, createSolarWingTexture, drawMathBillboard } from './textures.js';

let sharedSolarTex = null;
let sharedSensorGlowCyan = null;
let sharedSensorGlowRed = null;

function ensureSharedAssets() {
  if (!sharedSolarTex) {
    sharedSolarTex = createSolarWingTexture();
    sharedSensorGlowCyan = createGlowTexture('#ffffff', '#38bdf8', 'rgba(56,189,248,0)');
    sharedSensorGlowRed = createGlowTexture('#ffffff', '#ff2424', 'rgba(255,36,36,0)');
  }
}

/**
 * Chasseur ennemi 3D complet (type TIE Fighter) :
 * - Sphère centrale blindée, hublot octogonal et capteur lumineux central (passe au ROUGE au verrouillage)
 * - Deux pylônes latéraux et deux grandes ailes hexagonales 3D nervurées
 * - Deux canons lasers sous le cockpit
 * - Panneau holographique 3D géant (`THREE.Sprite`) flottant au-dessus du vaisseau avec la multiplication
 */
export class TieFighter3D {
  /**
   * @param {Object} params
   * @param {{ a: number, b: number, answer: number, label: string }} params.problem
   * @param {number} params.speed vitesse d'approche (unités/sec)
   * @param {number} params.spawnZ distance initiale (ex: -185)
   * @param {number} params.lockZ distance de verrouillage et tir des lasers rouges (ex: -96)
   */
  constructor({ problem, speed, spawnZ = -185, lockZ = -96 }) {
    ensureSharedAssets();

    this.problem = problem;
    this.speed = speed;
    this.spawnZ = spawnZ;
    this.lockZ = lockZ;

    this.group = new THREE.Group();
    this.shipBody = new THREE.Group();
    this.group.add(this.shipBody);

    // Paramètres de trajectoire sinusoïdale de vol spatial
    this.age = 0;
    this.phaseX = Math.random() * Math.PI * 2;
    this.phaseY = Math.random() * Math.PI * 2;
    this.ampX = 3.2 + Math.random() * 2.4;
    this.ampY = 1.3 + Math.random() * 1.1;
    this.baseX = (Math.random() - 0.5) * 3.6;
    this.baseY = 0.25 + (Math.random() - 0.5) * 1.2;

    this.isLockedOn = false;
    this.hasFiredLasers = false;
    this.isDestroyed = false;
    this.isRetreating = false; // Après esquive réussie ou passage

    this.chinCannonLeft = new THREE.Object3D();
    this.chinCannonRight = new THREE.Object3D();

    this.buildShipMesh();
    this.buildMathBillboard();

    this.group.position.set(this.baseX, this.baseY, spawnZ);
  }

  buildShipMesh() {
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x6f8299,
      metalness: 0.72,
      roughness: 0.32,
    });

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x465669,
      metalness: 0.76,
      roughness: 0.38,
    });

    const solarMat = new THREE.MeshStandardMaterial({
      map: sharedSolarTex,
      color: 0x16202e,
      metalness: 0.55,
      roughness: 0.42,
    });

    // 1. Sphère centrale du cockpit TIE
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1.18, 28, 22), hullMat);
    this.shipBody.add(pod);

    // Écoutille supérieure détaillée
    const topHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.18, 8), frameMat);
    topHatch.position.y = 1.08;
    this.shipBody.add(topHatch);

    // 2. Hublot octogonal avant + capteur lumineux qui vire au ROUGE
    const viewportRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.085, 10, 8),
      frameMat
    );
    viewportRim.position.z = 0.96;
    viewportRim.rotation.z = Math.PI / 8;
    this.shipBody.add(viewportRim);

    this.sensorMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
    });
    this.sensorEye = new THREE.Mesh(new THREE.CircleGeometry(0.66, 8), this.sensorMat);
    this.sensorEye.position.z = 0.98;
    this.sensorEye.rotation.z = Math.PI / 8;
    this.shipBody.add(this.sensorEye);

    // Croisillons métalliques du hublot TIE
    for (let i = 0; i < 4; i += 1) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.055, 0.06), frameMat);
      spoke.position.z = 1.02;
      spoke.rotation.z = (i * Math.PI) / 4;
      this.shipBody.add(spoke);
    }

    const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 8), frameMat);
    centerRing.position.z = 1.03;
    this.shipBody.add(centerRing);

    // Halo lumineux additif sur le capteur central
    this.sensorHaloMat = new THREE.SpriteMaterial({
      map: sharedSensorGlowCyan,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sensorHalo = new THREE.Sprite(this.sensorHaloMat);
    this.sensorHalo.position.set(0, 0, 1.18);
    this.sensorHalo.scale.set(2.2, 2.2, 1);
    this.shipBody.add(this.sensorHalo);

    // 3. Deux canons lasers sous la sphère centrale
    const chinMat = new THREE.MeshStandardMaterial({
      color: 0x2b3645,
      metalness: 0.8,
      roughness: 0.3,
    });
    [-0.36, 0.36].forEach((xPos, idx) => {
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.55, 8), chinMat);
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(xPos, -0.74, 0.88);
      this.shipBody.add(emitter);

      const anchor = idx === 0 ? this.chinCannonLeft : this.chinCannonRight;
      anchor.position.set(xPos, -0.74, 1.22);
      this.shipBody.add(anchor);
    });

    // 4. Bras cylindriques horizontaux reliant les ailes hexagonales
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4.7, 12), hullMat);
    pylon.rotation.z = Math.PI / 2;
    this.shipBody.add(pylon);

    [-1.45, 1.45].forEach((xCollar) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.32, 8), frameMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.x = xCollar;
      this.shipBody.add(collar);
    });

    // 5. Deux grandes ailes hexagonales 3D (gauche et droite)
    [-2.38, 2.38].forEach((wingX) => {
      const wingGroup = new THREE.Group();
      wingGroup.position.x = wingX;

      // Panneau solaire hexagonal (CylinderGeometry à 6 côtés orienté sur l'axe X)
      const wingRadius = 2.65;
      const solarPanel = new THREE.Mesh(
        new THREE.CylinderGeometry(wingRadius, wingRadius, 0.08, 6),
        solarMat
      );
      solarPanel.rotation.z = Math.PI / 2;
      solarPanel.rotation.x = Math.PI / 6;
      wingGroup.add(solarPanel);

      // Bordure structurelle hexagonale 3D épaisse
      const hexRim = new THREE.Mesh(
        new THREE.TorusGeometry(wingRadius, 0.11, 8, 6),
        frameMat
      );
      hexRim.rotation.y = Math.PI / 2;
      wingGroup.add(hexRim);

      // 6 nervures radiales métalliques croisées sur chaque aile
      for (let r = 0; r < 3; r += 1) {
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, wingRadius * 1.96, 0.11),
          frameMat
        );
        rib.rotation.x = (r * Math.PI) / 3;
        wingGroup.add(rib);
      }

      // Moyeu central d'attache de l'aile
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.22, 6), frameMat);
      hub.rotation.z = Math.PI / 2;
      wingGroup.add(hub);

      this.shipBody.add(wingGroup);
    });
  }

  buildMathBillboard() {
    this.billboardCanvas = document.createElement('canvas');
    this.billboardCanvas.width = 1024;
    this.billboardCanvas.height = 384;

    drawMathBillboard(this.billboardCanvas, this.problem.label, false, 0);

    this.billboardTexture = new THREE.CanvasTexture(this.billboardCanvas);
    this.billboardTexture.colorSpace = THREE.SRGBColorSpace;
    this.billboardTexture.minFilter = THREE.LinearFilter;
    this.billboardTexture.magFilter = THREE.LinearFilter;

    this.billboardMat = new THREE.SpriteMaterial({
      map: this.billboardTexture,
      transparent: true,
      fog: false,
      depthTest: false,
      depthWrite: false,
    });

    this.billboardSprite = new THREE.Sprite(this.billboardMat);
    // Toujours dessiné au premier plan, sans brouillard ni occultation par le viseur !
    this.billboardSprite.renderOrder = 30;
    this.billboardSprite.position.set(0, 6.5, 0);
    this.billboardSprite.scale.set(16, 6, 1);
    this.group.add(this.billboardSprite);

    this.lastRenderedUrgencyBucket = -1;
    this.lastRenderedLockState = false;
  }

  /**
   * Passe le capteur central et le panneau mathématique 3D en mode VERROUILLAGE ROUGE.
   */
  activateRedLock() {
    if (this.isLockedOn) return;
    this.isLockedOn = true;
    this.sensorMat.color.setHex(0xff1e1e);
    this.sensorHaloMat.map = sharedSensorGlowRed;
    this.sensorHaloMat.color.setHex(0xff2a2a);
    this.sensorHaloMat.opacity = 0.98;
    this.sensorHalo.scale.set(3.4, 3.4, 1);
    this.refreshBillboard(true);
  }

  refreshBillboard(force = false) {
    // Progression de spawnZ vers z = 0
    const totalDist = Math.abs(this.spawnZ);
    const traveled = Math.max(0, totalDist - Math.abs(this.group.position.z));
    const urgency = Math.min(1, traveled / totalDist);
    const bucket = Math.floor(urgency * 24);

    if (!force && bucket === this.lastRenderedUrgencyBucket && this.isLockedOn === this.lastRenderedLockState) {
      return;
    }

    this.lastRenderedUrgencyBucket = bucket;
    this.lastRenderedLockState = this.isLockedOn;

    drawMathBillboard(this.billboardCanvas, this.problem.label, this.isLockedOn, urgency);
    this.billboardTexture.needsUpdate = true;
  }

  /**
   * Positions monde des deux canons inférieurs du TIE Fighter.
   * @returns {[THREE.Vector3, THREE.Vector3]}
   */
  getCannonWorldPositions() {
    this.group.updateMatrixWorld(true);
    const left = new THREE.Vector3();
    const right = new THREE.Vector3();
    this.chinCannonLeft.getWorldPosition(left);
    this.chinCannonRight.getWorldPosition(right);
    return [left, right];
  }

  /**
   * Met à jour la trajectoire 3D du chasseur TIE vers la caméra.
   * @param {number} dt
   * @param {boolean} isPortrait
   * @param {THREE.PerspectiveCamera} [camera]
   */
  update(dt, isPortrait = false, camera = null) {
    this.age += dt;
    this.group.position.z += this.speed * dt;

    // Réduit légèrement l'écartement latéral quand le chasseur approche du pare-brise ou sur écran étroit
    const proximityFactor = THREE.MathUtils.clamp(Math.abs(this.group.position.z) / 95, 0.28, 1.0);
    const aspectScale = isPortrait ? 0.46 : 0.95;

    const targetX =
      (this.baseX + Math.sin(this.age * 1.65 + this.phaseX) * this.ampX) *
      proximityFactor *
      aspectScale;
    const targetY =
      -0.65 + Math.cos(this.age * 1.3 + this.phaseY) * (this.ampY * 0.72) * proximityFactor;

    const prevX = this.group.position.x;
    this.group.position.x = THREE.MathUtils.lerp(prevX, targetX, Math.min(1, dt * 6));
    this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, targetY, Math.min(1, dt * 6));

    // Inclinaison (roulis) réaliste proportionnelle au déplacement latéral
    const vx = (this.group.position.x - prevX) / Math.max(dt, 0.001);
    this.shipBody.rotation.z = THREE.MathUtils.clamp(-vx * 0.045, -0.45, 0.45);
    this.shipBody.rotation.y = THREE.MathUtils.clamp(vx * 0.02, -0.22, 0.22);

    // Pulsation du capteur rouge lorsqu'il est verrouillé
    if (this.isLockedOn) {
      const pulse = 3.1 + Math.sin(this.age * 18) * 0.65;
      this.sensorHalo.scale.set(pulse, pulse, 1);
    }

    // Compensation exacte de perspective caméra : le panneau 3D reste GÉANT et parfaitement lisible dès z = -185
    // et flotte nettement AU-DESSUS du vaisseau et du viseur central !
    const dist = Math.max(16, Math.abs(this.group.position.z));
    const fovRad = THREE.MathUtils.degToRad(camera?.fov || (isPortrait ? 78 : 62));
    const aspect = camera?.aspect || (isPortrait ? 0.56 : 1.6);
    const visibleHeight = 2 * dist * Math.tan(fovRad / 2);
    const visibleWidth = visibleHeight * aspect;

    const desiredWidth = isPortrait
      ? Math.min(visibleWidth * 0.68, visibleHeight * 0.36)
      : Math.min(visibleWidth * 0.34, visibleHeight * 0.34);

    const panelW = THREE.MathUtils.clamp(desiredWidth, 8.5, 58);
    const panelH = panelW * 0.375;
    this.billboardSprite.scale.set(panelW, panelH, 1);
    this.billboardSprite.position.set(0, 3.1 + panelH * 0.64, 0);

    this.refreshBillboard(false);
  }

  dispose() {
    this.billboardTexture?.dispose();
    this.billboardMat?.dispose();
  }
}
