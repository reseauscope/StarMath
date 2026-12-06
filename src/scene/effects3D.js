import * as THREE from 'three';
import {
  createGlowTexture,
  createPlanetRingTexture,
  createPlanetTexture,
  createStationTexture,
} from './textures.js';

/**
 * Champ d'étoiles 3D en hyper-vitesse (traits lumineux 3D filant vers la caméra).
 */
export class HyperStarfield3D {
  constructor(scene, count = 1500) {
    this.count = count;
    this.baseSpeed = 72;
    this.warpMultiplier = 1.0;

    this.starData = new Float32Array(count * 4); // x, y, z, speedFactor
    const positions = new Float32Array(count * 6); // 2 sommets (tête + traînée) par étoile
    const colors = new Float32Array(count * 6);

    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xcbe7ff),
      new THREE.Color(0x9fd6ff),
      new THREE.Color(0xffe8bf),
    ];

    for (let i = 0; i < count; i += 1) {
      this.respawnStar(i, true);

      const c = palette[i % palette.length];
      const ci = i * 6;
      // Sommet avant brillant
      colors[ci] = c.r;
      colors[ci + 1] = c.g;
      colors[ci + 2] = c.b;
      // Sommet arrière atténué pour effet de traînée hyper-vitesse
      colors[ci + 3] = c.r * 0.15;
      colors[ci + 4] = c.g * 0.22;
      colors[ci + 5] = c.b * 0.35;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.lines = new THREE.LineSegments(this.geometry, material);
    this.lines.frustumCulled = false;
    scene.add(this.lines);

    this.update(0.016);
  }

  respawnStar(index, randomDepth = false) {
    // Évite le cylindre central très proche pour ne pas gêner la lecture mais entoure tout le cockpit
    const angle = Math.random() * Math.PI * 2;
    const radius = 5 + Math.pow(Math.random(), 0.72) * 145;
    const i4 = index * 4;
    this.starData[i4] = Math.cos(angle) * radius;
    this.starData[i4 + 1] = Math.sin(angle) * radius * 0.78;
    this.starData[i4 + 2] = randomDepth ? -Math.random() * 340 : -320 - Math.random() * 40;
    this.starData[i4 + 3] = 0.65 + Math.random() * 0.85;
  }

  triggerWarpSurge(multiplier = 4.2) {
    this.warpMultiplier = Math.max(this.warpMultiplier, multiplier);
  }

  update(dt) {
    this.warpMultiplier = THREE.MathUtils.lerp(this.warpMultiplier, 1.0, Math.min(1, dt * 2.4));
    const effectiveSpeed = this.baseSpeed * this.warpMultiplier;
    const streakScale = 0.045 * effectiveSpeed;

    const arr = this.posAttr.array;
    for (let i = 0; i < this.count; i += 1) {
      const i4 = i * 4;
      const spd = this.starData[i4 + 3] * effectiveSpeed;
      this.starData[i4 + 2] += spd * dt;

      if (this.starData[i4 + 2] > 14) {
        this.respawnStar(i, false);
      }

      const x = this.starData[i4];
      const y = this.starData[i4 + 1];
      const z = this.starData[i4 + 2];
      const streakLen = Math.min(24, streakScale * this.starData[i4 + 3]);

      const p = i * 6;
      arr[p] = x;
      arr[p + 1] = y;
      arr[p + 2] = z;

      arr[p + 3] = x;
      arr[p + 4] = y;
      arr[p + 5] = z - streakLen;
    }

    this.posAttr.needsUpdate = true;
  }
}

/**
 * Arrière-plan spatial 3D monumental :
 * - Planète géante texturée avec atmosphère lumineuse et grand anneau planétaire en rotation lente
 * - Station spatiale orbitale géante en rotation lente dans le lointain
 */
export class DeepSpaceEnvironment3D {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // 1. Planète géante avec anneau incliné
    this.planetSystem = new THREE.Group();
    this.planetSystem.position.set(-78, 34, -320);
    this.planetSystem.rotation.set(0.36, 0.15, -0.28);
    this.group.add(this.planetSystem);

    const planetTex = createPlanetTexture();
    const planetMat = new THREE.MeshStandardMaterial({
      map: planetTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.planetMesh = new THREE.Mesh(new THREE.SphereGeometry(52, 64, 48), planetMat);
    this.planetSystem.add(this.planetMesh);

    // Halo atmosphérique autour de la planète
    const atmoGlowTex = createGlowTexture('rgba(125,211,252,0.22)', 'rgba(56,189,248,0.18)', 'rgba(0,0,0,0)');
    const atmoSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: atmoGlowTex,
        color: 0x7dd3fc,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    atmoSprite.scale.set(148, 148, 1);
    this.planetSystem.add(atmoSprite);

    // Grand anneau planétaire 3D en rotation lente
    const ringTex = createPlanetRingTexture();
    const ringMat = new THREE.MeshStandardMaterial({
      map: ringTex,
      transparent: true,
      opacity: 0.92,
      roughness: 0.65,
      metalness: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(new THREE.RingGeometry(64, 146, 96), ringMat);
    this.ringMesh.rotation.x = Math.PI / 2;
    this.planetSystem.add(this.ringMesh);

    // 2. Station spatiale orbitale géante à droite en arrière-plan
    this.stationSystem = new THREE.Group();
    this.stationSystem.position.set(74, -22, -265);
    this.stationSystem.rotation.set(0.18, -0.4, 0.12);
    this.group.add(this.stationSystem);

    const stationTex = createStationTexture();
    const stationMat = new THREE.MeshStandardMaterial({
      map: stationTex,
      roughness: 0.48,
      metalness: 0.68,
    });
    this.stationMesh = new THREE.Mesh(new THREE.SphereGeometry(17.5, 48, 36), stationMat);
    this.stationSystem.add(this.stationMesh);

    // Anneau orbital technologique autour de la station spatiale
    const dockRingMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.82,
      roughness: 0.3,
    });
    this.stationRing = new THREE.Mesh(new THREE.TorusGeometry(24.5, 0.45, 10, 64), dockRingMat);
    this.stationRing.rotation.x = Math.PI / 2.2;
    this.stationSystem.add(this.stationRing);
  }

  update(dt) {
    // Rotation lente majestueuse de la planète, de son anneau et de la station spatiale
    this.planetMesh.rotation.y += dt * 0.045;
    this.ringMesh.rotation.z -= dt * 0.025;
    this.stationMesh.rotation.y -= dt * 0.06;
    this.stationRing.rotation.z += dt * 0.08;
  }
}

/**
 * Gestionnaire des tirs lasers 3D :
 * - Lasers ROUGES ennemis : foncent vers la position initiale du pare-brise.
 *   Si le joueur esquive, ils continuent leur trajectoire monde et passent à côté du cockpit !
 * - Lasers VERTS du joueur : convergent vers le chasseur TIE ennemi et déclenchent son explosion.
 */
export class LaserSystem3D {
  constructor(scene) {
    this.scene = scene;
    this.bolts = [];

    this.coreGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.8, 8);
    this.coreGeo.rotateX(Math.PI / 2);

    this.glowGeo = new THREE.CylinderGeometry(0.17, 0.17, 5.2, 8);
    this.glowGeo.rotateX(Math.PI / 2);

    this.whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.redGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff2222,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.greenGlowMat = new THREE.MeshBasicMaterial({
      color: 0x2ee574,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.redTipTex = createGlowTexture('#ffffff', '#ff2a2a', 'rgba(255,0,0,0)');
    this.greenTipTex = createGlowTexture('#ffffff', '#2ee574', 'rgba(46,229,116,0)');
  }

  createBoltMesh(isEnemy) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.coreGeo, this.whiteMat);
    const sheath = new THREE.Mesh(this.glowGeo, isEnemy ? this.redGlowMat : this.greenGlowMat);
    group.add(core);
    group.add(sheath);

    const tipSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: isEnemy ? this.redTipTex : this.greenTipTex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tipSprite.scale.set(1.65, 1.65, 1);
    group.add(tipSprite);

    this.scene.add(group);
    return group;
  }

  /**
   * Tire deux lasers rouges 3D depuis les canons du TIE Fighter droit vers le pare-brise du joueur.
   */
  spawnEnemyRedPair(origins, targetPos, speed, ownerEnemyId, onShieldHit) {
    // Légère séparation latérale pour qu'on voie bien la paire de lasers jumeaux arriver de face
    const offsets = [-0.42, 0.42];
    offsets.forEach((ox, index) => {
      const start = origins[index].clone();
      const dest = targetPos.clone().add(new THREE.Vector3(ox, -0.05, 0));
      const dir = dest.clone().sub(start).normalize();
      const mesh = this.createBoltMesh(true);
      mesh.position.copy(start);
      mesh.lookAt(start.clone().add(dir));

      this.bolts.push({
        type: 'enemy',
        ownerEnemyId,
        mesh,
        velocity: dir.multiplyScalar(speed),
        dodged: false,
        hitTriggered: false,
        isLeadBolt: index === 0,
        onShieldHit,
      });
    });
  }

  /**
   * Marque les lasers rouges d'un ennemi comme esquivés :
   * ils poursuivent leur trajectoire 3D initiale et passent visuellement à côté du cockpit !
   */
  markEnemyBoltsDodged(ownerEnemyId) {
    for (const bolt of this.bolts) {
      if (bolt.type === 'enemy' && bolt.ownerEnemyId === ownerEnemyId) {
        bolt.dodged = true;
      }
    }
  }

  /**
   * Tire deux lasers verts 3D depuis le X-Wing du joueur qui convergent sur le chasseur TIE ennemi.
   */
  spawnPlayerGreenPair(muzzlePositions, targetEntity, onTargetReached) {
    let callbackFired = false;
    muzzlePositions.forEach((origin) => {
      const start = origin.clone();
      const targetPos = targetEntity.group.position.clone();
      const dir = targetPos.clone().sub(start).normalize();
      const mesh = this.createBoltMesh(false);
      mesh.position.copy(start);
      mesh.lookAt(targetPos);

      this.bolts.push({
        type: 'player',
        mesh,
        targetEntity,
        speed: 360,
        onReach: () => {
          if (!callbackFired) {
            callbackFired = true;
            onTargetReached?.();
          }
        },
      });
    });
  }

  clearAll() {
    for (const b of this.bolts) {
      this.scene.remove(b.mesh);
    }
    this.bolts = [];
  }

  update(dt) {
    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.bolts[i];

      if (bolt.type === 'enemy') {
        bolt.mesh.position.addScaledVector(bolt.velocity, dt);

        // Impact pare-brise si NON esquivé
        if (!bolt.dodged && !bolt.hitTriggered && bolt.mesh.position.z >= -1.65) {
          bolt.hitTriggered = true;
          if (bolt.isLeadBolt) {
            bolt.onShieldHit?.();
          }
          this.scene.remove(bolt.mesh);
          this.bolts.splice(i, 1);
          continue;
        }

        // Si esquivé, le laser rouge passe à côté de la verrière et disparaît derrière la caméra !
        if (bolt.mesh.position.z > 16) {
          this.scene.remove(bolt.mesh);
          this.bolts.splice(i, 1);
        }
      } else {
        // Laser vert du joueur à guidage convergent sur le chasseur TIE
        const targetPos = bolt.targetEntity?.group?.position;
        if (!targetPos) {
          this.scene.remove(bolt.mesh);
          this.bolts.splice(i, 1);
          continue;
        }

        const toTarget = targetPos.clone().sub(bolt.mesh.position);
        const dist = toTarget.length();
        const step = bolt.speed * dt;

        if (dist <= step + 1.8) {
          bolt.onReach?.();
          this.scene.remove(bolt.mesh);
          this.bolts.splice(i, 1);
          continue;
        }

        const dir = toTarget.normalize();
        bolt.mesh.position.addScaledVector(dir, step);
        bolt.mesh.lookAt(targetPos);
      }
    }
  }
}

/**
 * Système d'explosions 3D spectaculaires :
 * - Onde de choc lumineuse 3D en expansion (`RingGeometry` + `SphereGeometry` flash)
 * - Débris métalliques 3D tournoyants (fragments d'ailes hexagonales et de coque)
 * - Étincelles incandescentes 3D
 */
export class ExplosionSystem3D {
  constructor(scene) {
    this.scene = scene;
    this.explosions = [];
    this.debrisGeoShard = new THREE.TetrahedronGeometry(0.48, 0);
    this.debrisGeoPanel = new THREE.BoxGeometry(1.15, 0.72, 0.08);
    this.shockGeo = new THREE.RingGeometry(0.75, 1.05, 48);
    this.flashTex = createGlowTexture('#ffffff', '#ffae38', 'rgba(255,68,20,0)');
  }

  spawnExplosion(worldPosition) {
    const root = new THREE.Group();
    root.position.copy(worldPosition);
    this.scene.add(root);

    // 1. Onde de choc lumineuse 3D
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xffc65c,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shockRing = new THREE.Mesh(this.shockGeo, shockMat);
    shockRing.rotation.set(0.45, (Math.random() - 0.5) * 0.5, 0);
    root.add(shockRing);

    const shockMat2 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shockRing2 = new THREE.Mesh(this.shockGeo, shockMat2);
    shockRing2.rotation.set(-0.3, 0.3, 0);
    root.add(shockRing2);

    // 2. Boule de feu plasma centrale
    const flashMat = new THREE.SpriteMaterial({
      map: this.flashTex,
      color: 0xffd27d,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.scale.set(6, 6, 1);
    root.add(flashSprite);

    // 3. Lumière ponctuelle 3D éclairant l'espace proche
    const light = new THREE.PointLight(0xff9933, 6.5, 85);
    root.add(light);

    // 4. Débris métalliques 3D et fragments d'ailes hexagonales
    const debrisList = [];
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0xff5511,
      emissiveIntensity: 0.85,
      metalness: 0.7,
      roughness: 0.35,
    });

    for (let i = 0; i < 24; i += 1) {
      const isWingPiece = i < 6;
      const mesh = new THREE.Mesh(
        isWingPiece ? this.debrisGeoPanel : this.debrisGeoShard,
        shardMat.clone()
      );
      const scale = isWingPiece ? 0.8 + Math.random() * 0.7 : 0.55 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);

      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.35) * 2
      ).normalize();
      const speed = 12 + Math.random() * 34;

      root.add(mesh);
      debrisList.push({
        mesh,
        vel: dir.multiplyScalar(speed),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12
        ),
      });
    }

    // 5. Nuage d'étincelles lumineuses 3D
    const sparkCount = 48;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkVels = [];
    for (let s = 0; s < sparkCount; s += 1) {
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
      ).normalize();
      sparkVels.push(dir.multiplyScalar(22 + Math.random() * 48));
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xffb84d,
      size: 0.55,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    root.add(sparks);

    this.explosions.push({
      root,
      age: 0,
      duration: 1.35,
      shockRing,
      shockMat,
      shockRing2,
      shockMat2,
      flashSprite,
      flashMat,
      light,
      debrisList,
      sparks,
      sparkGeo,
      sparkMat,
      sparkVels,
    });
  }

  clearAll() {
    for (const exp of this.explosions) {
      this.scene.remove(exp.root);
      exp.sparkGeo.dispose();
      exp.sparkMat.dispose();
    }
    this.explosions = [];
  }

  update(dt) {
    for (let i = this.explosions.length - 1; i >= 0; i -= 1) {
      const exp = this.explosions[i];
      exp.age += dt;
      const t = exp.age / exp.duration;

      if (t >= 1) {
        this.scene.remove(exp.root);
        exp.sparkGeo.dispose();
        exp.sparkMat.dispose();
        this.explosions.splice(i, 1);
        continue;
      }

      // Expansion rapide de l'onde de choc 3D
      const ringScale = 1 + Math.pow(t, 0.52) * 22;
      exp.shockRing.scale.setScalar(ringScale);
      exp.shockMat.opacity = Math.max(0, (1 - t) * 0.95);

      const ringScale2 = 1 + Math.pow(t, 0.65) * 16;
      exp.shockRing2.scale.setScalar(ringScale2);
      exp.shockMat2.opacity = Math.max(0, (1 - t) * 0.72);

      // Flash central
      const flashScale = 6 + Math.sin(Math.min(1, t * 3) * Math.PI) * 14;
      exp.flashSprite.scale.set(flashScale, flashScale, 1);
      exp.flashMat.opacity = Math.max(0, 1 - t * 1.6);
      exp.light.intensity = Math.max(0, 6.5 * (1 - t * 1.8));

      // Débris 3D en rotation libre
      for (const d of exp.debrisList) {
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        d.mesh.material.emissiveIntensity = Math.max(0, 0.9 * (1 - t * 1.2));
        d.mesh.scale.multiplyScalar(1 - dt * 0.35);
      }

      // Étincelles
      const posAttr = exp.sparkGeo.getAttribute('position');
      const arr = posAttr.array;
      for (let s = 0; s < exp.sparkVels.length; s += 1) {
        const v = exp.sparkVels[s];
        arr[s * 3] += v.x * dt;
        arr[s * 3 + 1] += v.y * dt;
        arr[s * 3 + 2] += v.z * dt;
      }
      posAttr.needsUpdate = true;
      exp.sparkMat.opacity = Math.max(0, 1 - t * 1.15);
    }
  }
}
