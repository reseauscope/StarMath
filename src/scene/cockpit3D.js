import * as THREE from 'three';

/**
 * Cockpit 3D complet de chasseur spatial (type X-Wing) modélisé autour de la caméra :
 * - Montants latéraux et arceau supérieur de verrière 3D métallique
 * - Tableau de bord 3D incliné avec écran radar tactique 3D animé, voyants boucliers physiques et ordinateur de tir
 * - Nez profilé extérieur + canons lasers latéraux S-Foils avec recul mécanique au tir
 * - Viseur holographique central 3D projeté devant le pilote
 * - Cinématique d'esquive 3D (translation latérale + tonneau/roulis) et secousse d'impact
 */
export class PlayerCockpitRig {
  /**
   * @param {THREE.PerspectiveCamera} camera
   */
  constructor(camera) {
    this.camera = camera;
    this.rig = new THREE.Group();
    this.rig.position.set(0, 0, 0);

    // Groupe interne pour les micro-mouvements de vol et secousses caméra
    this.cabinPivot = new THREE.Group();
    this.rig.add(this.cabinPivot);

    this.camera.position.set(0, 0.12, 0);
    this.cabinPivot.add(this.camera);

    this.cockpitGroup = new THREE.Group();
    this.cabinPivot.add(this.cockpitGroup);

    // État d'animation d'esquive 3D, recul canons et secousse d'impact
    this.dodgeActive = false;
    this.dodgeTimer = 0;
    this.dodgeDuration = 0.92;
    this.dodgeDirection = 1; // +1 droite, -1 gauche
    this.nextDodgeSign = 1;

    this.shakeIntensity = 0;
    this.recoilAmount = 0;
    this.flightTime = 0;

    this.shieldLedMeshes = [];
    this.cannons = [];
    this.muzzleAnchorLeft = new THREE.Object3D();
    this.muzzleAnchorRight = new THREE.Object3D();

    this.buildCockpitGeometry();
  }

  buildCockpitGeometry() {
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x26303d,
      metalness: 0.78,
      roughness: 0.34,
    });

    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x121821,
      metalness: 0.65,
      roughness: 0.52,
    });

    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xd8dee9,
      metalness: 0.45,
      roughness: 0.38,
    });

    const rebelStripeMat = new THREE.MeshStandardMaterial({
      color: 0xc94a29,
      metalness: 0.35,
      roughness: 0.45,
    });

    // --- 1. Montants latéraux et arceau de la verrière 3D ---
    const strutGeo = new THREE.CylinderGeometry(0.042, 0.055, 3.3, 10);

    // Montants avant gauche et droit (partent du tableau de bord vers le haut/arrière)
    const leftFrontStrut = new THREE.Mesh(strutGeo, hullMat);
    leftFrontStrut.position.set(-1.35, 0.18, -1.75);
    leftFrontStrut.rotation.set(0.72, 0, -0.34);
    this.cockpitGroup.add(leftFrontStrut);

    const rightFrontStrut = new THREE.Mesh(strutGeo, hullMat);
    rightFrontStrut.position.set(1.35, 0.18, -1.75);
    rightFrontStrut.rotation.set(0.72, 0, 0.34);
    this.cockpitGroup.add(rightFrontStrut);

    // Montants latéraux secondaires (fenêtres de côté pour voir filer les lasers esquivés !)
    const sideStrutGeo = new THREE.CylinderGeometry(0.036, 0.045, 2.5, 8);
    const leftSideStrut = new THREE.Mesh(sideStrutGeo, darkTrimMat);
    leftSideStrut.position.set(-2.05, 0.05, -0.95);
    leftSideStrut.rotation.set(0.35, 0, -0.18);
    this.cockpitGroup.add(leftSideStrut);

    const rightSideStrut = new THREE.Mesh(sideStrutGeo, darkTrimMat);
    rightSideStrut.position.set(2.05, 0.05, -0.95);
    rightSideStrut.rotation.set(0.35, 0, 0.18);
    this.cockpitGroup.add(rightSideStrut);

    // Traverse supérieure de verrière
    const topBarGeo = new THREE.BoxGeometry(1.75, 0.075, 0.11);
    const topBar = new THREE.Mesh(topBarGeo, hullMat);
    topBar.position.set(0, 1.24, -1.55);
    topBar.rotation.x = 0.25;
    this.cockpitGroup.add(topBar);

    // Arceau bas de pare-brise avant
    const lowerArchGeo = new THREE.BoxGeometry(3.4, 0.09, 0.16);
    const lowerArch = new THREE.Mesh(lowerArchGeo, hullMat);
    lowerArch.position.set(0, -0.58, -2.28);
    this.cockpitGroup.add(lowerArch);

    // --- 2. Nez profilé 3D du chasseur visible devant la verrière ---
    const noseGeo = new THREE.ConeGeometry(0.88, 4.4, 6);
    const noseCone = new THREE.Mesh(noseGeo, noseMat);
    noseCone.rotation.x = -Math.PI / 2;
    noseCone.scale.set(1.15, 0.36, 1.0);
    noseCone.position.set(0, -0.92, -4.35);
    this.cockpitGroup.add(noseCone);

    const stripeGeo = new THREE.BoxGeometry(0.36, 0.05, 2.8);
    const noseStripe = new THREE.Mesh(stripeGeo, rebelStripeMat);
    noseStripe.position.set(0, -0.73, -3.7);
    noseStripe.rotation.x = 0.06;
    this.cockpitGroup.add(noseStripe);

    // --- 3. Tableau de bord 3D complet ---
    const dashGroup = new THREE.Group();
    dashGroup.position.set(0, -0.88, -1.78);
    dashGroup.rotation.x = -0.28;
    this.cockpitGroup.add(dashGroup);

    // Corps principal du tableau de bord
    const mainConsole = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.56, 0.92), darkTrimMat);
    dashGroup.add(mainConsole);

    // Casquette anti-reflet supérieure
    const dashHood = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.1, 0.62), hullMat);
    dashHood.position.set(0, 0.29, 0.08);
    dashGroup.add(dashHood);

    // Écran Radar Tactique 3D central
    const radarBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.34, 0.08, 28),
      hullMat
    );
    radarBezel.rotation.x = Math.PI / 2;
    radarBezel.position.set(0, 0.06, 0.45);
    dashGroup.add(radarBezel);

    const radarScreenMat = new THREE.MeshBasicMaterial({
      color: 0x06202e,
    });
    const radarScreen = new THREE.Mesh(new THREE.CircleGeometry(0.27, 28), radarScreenMat);
    radarScreen.position.set(0, 0.06, 0.495);
    dashGroup.add(radarScreen);

    // Grille circulaire du radar
    const radarRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const radarOuterRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.24, 32), radarRingMat);
    radarOuterRing.position.set(0, 0.06, 0.5);
    dashGroup.add(radarOuterRing);

    const radarInnerRing = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.112, 24), radarRingMat);
    radarInnerRing.position.set(0, 0.06, 0.5);
    dashGroup.add(radarInnerRing);

    // Point cible ennemi mobile sur le radar 3D
    this.radarBlipMat = new THREE.MeshBasicMaterial({ color: 0xf5b731 });
    this.radarBlip = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), this.radarBlipMat);
    this.radarBlip.position.set(0, 0.06, 0.505);
    dashGroup.add(this.radarBlip);

    // Console gauche : 5 barres physiques lumineuses d'état des boucliers
    for (let i = 0; i < 5; i += 1) {
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x2ee574 });
      const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.04), ledMat);
      ledMesh.position.set(-0.88 + i * 0.125, 0.08, 0.46);
      dashGroup.add(ledMesh);
      this.shieldLedMeshes.push(ledMesh);
    }

    // Console droite : jauges d'énergie canons lasers
    const weaponPanelMat = new THREE.MeshBasicMaterial({ color: 0x2ee574 });
    for (let i = 0; i < 4; i += 1) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.032, 0.04),
        i < 3 ? weaponPanelMat : new THREE.MeshBasicMaterial({ color: 0xf5b731 })
      );
      bar.position.set(0.68, 0.15 - i * 0.06, 0.46);
      dashGroup.add(bar);
    }

    // Éclairage intérieur subtil du tableau de bord sur les montants 3D
    this.cockpitLight = new THREE.PointLight(0x38bdf8, 0.85, 6);
    this.cockpitLight.position.set(0, -0.35, -1.2);
    this.cockpitGroup.add(this.cockpitLight);

    // Lumière flash dynamique (verte au tir, rouge à l'impact)
    this.flashLight = new THREE.PointLight(0x2ee574, 0, 10);
    this.flashLight.position.set(0, 0.2, -1.8);
    this.cockpitGroup.add(this.flashLight);

    // --- 4. Canons lasers latéraux 3D (type X-Wing S-Foils) ---
    const cannonSides = [-1, 1];
    cannonSides.forEach((sign) => {
      const cannonGroup = new THREE.Group();
      cannonGroup.position.set(sign * 2.15, -0.56, -2.6);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.068, 2.3, 10),
        hullMat
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = -0.8;
      cannonGroup.add(barrel);

      const emitterTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.035, 0.28, 10),
        new THREE.MeshBasicMaterial({ color: 0x2ee574 })
      );
      emitterTip.rotation.x = Math.PI / 2;
      emitterTip.position.z = -2.02;
      cannonGroup.add(emitterTip);

      const wingStrut = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.055, 0.42),
        darkTrimMat
      );
      wingStrut.position.set(-sign * 0.35, -0.05, 0.1);
      wingStrut.rotation.z = sign * 0.14;
      cannonGroup.add(wingStrut);

      this.cockpitGroup.add(cannonGroup);
      this.cannons.push(cannonGroup);
    });

    // Ancres exactes de sortie des lasers verts en coordonnées monde
    this.muzzleAnchorLeft.position.set(0, 0, -2.15);
    this.cannons[0].add(this.muzzleAnchorLeft);
    this.muzzleAnchorRight.position.set(0, 0, -2.15);
    this.cannons[1].add(this.muzzleAnchorRight);

    // --- 5. Viseur holographique central 3D (centre grand ouvert, discret, sous le panneau de calcul) ---
    this.holoSight = new THREE.Group();
    this.holoSight.position.set(0, -0.14, -2.55);
    this.cockpitGroup.add(this.holoSight);

    this.reticleOuterMat = new THREE.MeshBasicMaterial({
      color: 0xf5b731,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.reticleInnerMat = new THREE.MeshBasicMaterial({
      color: 0x2ee574,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.outerReticleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.292, 40, 1, 0, Math.PI * 1.5),
      this.reticleOuterMat
    );
    this.holoSight.add(this.outerReticleRing);

    this.innerReticleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.228, 32, 1, Math.PI * 0.25, Math.PI * 1.5),
      this.reticleInnerMat
    );
    this.holoSight.add(this.innerReticleRing);

    // 4 repères latéraux extérieurs discrets laissant tout le centre libre
    for (let i = 0; i < 4; i += 1) {
      const tick = new THREE.Mesh(
        new THREE.PlaneGeometry(0.055, 0.01),
        this.reticleOuterMat
      );
      const angle = (i * Math.PI) / 2;
      tick.position.set(Math.cos(angle) * 0.34, Math.sin(angle) * 0.34, 0);
      tick.rotation.z = angle;
      this.holoSight.add(tick);
    }
  }

  /**
   * Met à jour les 5 voyants 3D de boucliers sur le tableau de bord.
   * @param {number} shields 0..5
   */
  setShieldDisplay(shields) {
    const activeColor = shields <= 1 ? 0xff3b3b : shields <= 2 ? 0xf5b731 : 0x2ee574;
    this.shieldLedMeshes.forEach((mesh, idx) => {
      mesh.material.color.setHex(idx < shields ? activeColor : 0x1e293b);
    });
  }

  /**
   * Déclenche immédiatement la manœuvre d'esquive 3D (translation latérale + tonneau/inclinaison)
   * et le recul des canons lasers verts.
   * @param {number} [preferredDir] +1 ou -1
   */
  triggerDodgeAndFire(preferredDir) {
    this.dodgeDirection = preferredDir || this.nextDodgeSign;
    this.nextDodgeSign = -this.dodgeDirection;
    this.dodgeActive = true;
    this.dodgeTimer = 0;
    this.recoilAmount = 1.0;

    this.flashLight.color.setHex(0x2ee574);
    this.flashLight.intensity = 3.2;
  }

  /**
   * Déclenche la secousse 3D et le flash lumineux rouge lors d'un impact sur les boucliers.
   */
  triggerImpactShake() {
    this.shakeIntensity = 1.0;
    this.flashLight.color.setHex(0xff2a2a);
    this.flashLight.intensity = 4.5;
  }

  /**
   * Retourne les positions monde des deux canons lasers du joueur pour tirer les lasers verts 3D.
   * @returns {[THREE.Vector3, THREE.Vector3]}
   */
  getMuzzleWorldPositions() {
    this.rig.updateMatrixWorld(true);
    const leftPos = new THREE.Vector3();
    const rightPos = new THREE.Vector3();
    this.muzzleAnchorLeft.getWorldPosition(leftPos);
    this.muzzleAnchorRight.getWorldPosition(rightPos);
    return [leftPos, rightPos];
  }

  /**
   * Retourne la position monde actuelle du centre du pare-brise joueur.
   * @returns {THREE.Vector3}
   */
  getWindshieldWorldPosition() {
    this.rig.updateMatrixWorld(true);
    const pos = new THREE.Vector3(0, 0.05, -1.6);
    return pos.applyMatrix4(this.rig.matrixWorld);
  }

  /**
   * Réinitialise la posture du vaisseau.
   */
  reset() {
    this.dodgeActive = false;
    this.dodgeTimer = 0;
    this.shakeIntensity = 0;
    this.recoilAmount = 0;
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0, 0, 0);
    this.cabinPivot.position.set(0, 0, 0);
    this.cabinPivot.rotation.set(0, 0, 0);
    this.setShieldDisplay(5);
  }

  /**
   * Mise à jour frame par frame (60 FPS avec deltaTime).
   * @param {number} dt
   * @param {Object | null} enemyInfo { position: THREE.Vector3, isLockedOn: boolean }
   */
  update(dt, enemyInfo = null) {
    this.flightTime += dt;

    // 1. Cinématique d'esquive 3D (translation latérale franche + tonneau/inclinaison)
    if (this.dodgeActive) {
      this.dodgeTimer += dt;
      const t = Math.min(1, this.dodgeTimer / this.dodgeDuration);

      // Courbe rapide au départ (esquive immédiate des lasers rouges !) puis retour fluide
      // sin(pi * t^0.68) atteint son pic très vite vers t ~ 0.35
      const envelope = Math.sin(Math.PI * Math.pow(t, 0.68));
      const lateralOffset = this.dodgeDirection * 5.8 * envelope;
      const verticalLift = 1.05 * Math.sin(Math.PI * t);

      this.rig.position.x = lateralOffset;
      this.rig.position.y = verticalLift;

      // Tonneau complet stylisé ou forte inclinaison dynamique de chasseur spatial
      const rollAngle = -this.dodgeDirection * Math.sin(t * Math.PI * 2) * 0.62 - this.dodgeDirection * envelope * 0.42;
      const yawAngle = -this.dodgeDirection * envelope * 0.11;
      const pitchAngle = Math.sin(Math.PI * t) * 0.07;

      this.rig.rotation.set(pitchAngle, yawAngle, rollAngle);

      if (t >= 1) {
        this.dodgeActive = false;
        this.rig.position.set(0, 0, 0);
        this.rig.rotation.set(0, 0, 0);
      }
    } else {
      // Léger flottement naturel de vol spatial
      this.rig.position.x = THREE.MathUtils.lerp(
        this.rig.position.x,
        Math.sin(this.flightTime * 0.9) * 0.16,
        dt * 4
      );
      this.rig.position.y = THREE.MathUtils.lerp(
        this.rig.position.y,
        Math.cos(this.flightTime * 1.25) * 0.1,
        dt * 4
      );
      this.rig.rotation.z = THREE.MathUtils.lerp(
        this.rig.rotation.z,
        Math.sin(this.flightTime * 0.85) * -0.022,
        dt * 4
      );
    }

    // 2. Secousse caméra 3D en cas d'impact sur les boucliers
    if (this.shakeIntensity > 0.001) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);
      const mag = this.shakeIntensity * 0.24;
      this.cabinPivot.position.set(
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag * 0.5
      );
      this.cabinPivot.rotation.z = (Math.random() - 0.5) * mag * 0.45;
    } else {
      this.cabinPivot.position.set(0, 0, 0);
      this.cabinPivot.rotation.z = 0;
    }

    // 3. Recul mécanique des canons lasers S-Foils et extinction du flash
    if (this.recoilAmount > 0.001) {
      this.recoilAmount = Math.max(0, this.recoilAmount - dt * 5.5);
      const zOffset = -2.6 + this.recoilAmount * 0.34;
      this.cannons.forEach((c) => {
        c.position.z = zOffset;
      });
    }

    if (this.flashLight.intensity > 0.01) {
      this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 11);
    }

    // 4. Animation du viseur holographique central et du radar 3D
    this.outerReticleRing.rotation.z += dt * (enemyInfo?.isLockedOn ? 3.4 : 0.85);
    this.innerReticleRing.rotation.z -= dt * (enemyInfo?.isLockedOn ? 2.6 : 0.6);

    if (enemyInfo && enemyInfo.position) {
      const isRed = Boolean(enemyInfo.isLockedOn);
      this.reticleOuterMat.color.setHex(isRed ? 0xff3b3b : 0xf5b731);
      this.reticleInnerMat.color.setHex(isRed ? 0xff6b6b : 0x2ee574);

      // Suivi horizontal discret centré sur la coque du chasseur (jamais sur le panneau de multiplication au-dessus)
      const targetX = THREE.MathUtils.clamp(enemyInfo.position.x * 0.018, -0.24, 0.24);
      const targetY = THREE.MathUtils.clamp(-0.14 + enemyInfo.position.y * 0.014, -0.26, -0.04);
      this.holoSight.position.x = THREE.MathUtils.lerp(this.holoSight.position.x, targetX, dt * 8);
      this.holoSight.position.y = THREE.MathUtils.lerp(this.holoSight.position.y, targetY, dt * 8);

      // Mise à jour du point radar 3D sur le tableau de bord
      this.radarBlip.visible = true;
      this.radarBlipMat.color.setHex(isRed ? 0xff3b3b : 0x2ee574);
      const radarX = THREE.MathUtils.clamp((enemyInfo.position.x - this.rig.position.x) * 0.012, -0.19, 0.19);
      const distNorm = THREE.MathUtils.clamp(Math.abs(enemyInfo.position.z) / 185, 0, 1);
      const radarY = 0.06 + distNorm * 0.19 - 0.06;
      this.radarBlip.position.set(radarX, radarY, 0.505);
    } else {
      this.reticleOuterMat.color.setHex(0x38bdf8);
      this.reticleInnerMat.color.setHex(0x2ee574);
      this.holoSight.position.x = THREE.MathUtils.lerp(this.holoSight.position.x, 0, dt * 5);
      this.holoSight.position.y = THREE.MathUtils.lerp(this.holoSight.position.y, -0.14, dt * 5);
      this.radarBlip.visible = false;
    }
  }
}
