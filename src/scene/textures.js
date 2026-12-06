import * as THREE from 'three';

/**
 * Générateurs de textures procédurales haute définition (Canvas 2D -> THREE.CanvasTexture)
 * pour un rendu 3D riche, instantané et 100 % autonome hors-ligne (PWA / APK).
 */

export function createGlowTexture(innerColor = '#ffffff', midColor = '#38bdf8', outerColor = 'rgba(0,0,0,0)') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.28, midColor);
  grad.addColorStop(0.7, outerColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Texture procédurale de géante gazeuse / planète lointaine avec bandes atmosphériques et tempêtes.
 */
export function createPlanetTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Dégradé latitudinal de base (tons ocre, ambre doré, ardoise sidérale et bleu profond)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#142136');
  baseGrad.addColorStop(0.15, '#2b4564');
  baseGrad.addColorStop(0.3, '#8a5d3b');
  baseGrad.addColorStop(0.46, '#d19a5c');
  baseGrad.addColorStop(0.52, '#f0c987');
  baseGrad.addColorStop(0.6, '#b87642');
  baseGrad.addColorStop(0.76, '#395575');
  baseGrad.addColorStop(0.9, '#1f334d');
  baseGrad.addColorStop(1.0, '#101a2b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Bandes turbulentes horizontales
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 140; i += 1) {
    const y = rand() * h;
    const bandH = 2 + rand() * 14;
    const alpha = 0.04 + rand() * 0.14;
    const warm = rand() > 0.42;
    ctx.fillStyle = warm
      ? `rgba(248, 204, 138, ${alpha.toFixed(3)})`
      : `rgba(22, 42, 68, ${alpha.toFixed(3)})`;

    ctx.beginPath();
    ctx.moveTo(0, y);
    const amp = 2 + rand() * 7;
    const freq = 2 + Math.floor(rand() * 5);
    for (let x = 0; x <= w; x += 16) {
      const wave = Math.sin((x / w) * Math.PI * 2 * freq + i) * amp;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(w, y + bandH);
    ctx.lineTo(0, y + bandH);
    ctx.closePath();
    ctx.fill();
  }

  // Quelques cyclones ovales façon Grande Tache
  for (let s = 0; s < 7; s += 1) {
    const cx = 100 + rand() * (w - 200);
    const cy = h * 0.25 + rand() * (h * 0.5);
    const rx = 22 + rand() * 48;
    const ry = 10 + rand() * 20;

    const stormGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    stormGrad.addColorStop(0, 'rgba(255, 226, 175, 0.55)');
    stormGrad.addColorStop(0.55, 'rgba(196, 110, 56, 0.35)');
    stormGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = stormGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Texture concentrique planaire pour RingGeometry (anneaux planétaires avec divisions de Cassini).
 */
export function createPlanetRingTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;
  const innerRatio = 0.44; // Correspond au ratio innerRadius / outerRadius du RingGeometry

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, maxR * innerRatio, cx, cy, maxR);
  grad.addColorStop(0.0, 'rgba(210, 175, 125, 0.0)');
  grad.addColorStop(0.06, 'rgba(235, 198, 145, 0.55)');
  grad.addColorStop(0.24, 'rgba(205, 165, 118, 0.72)');
  grad.addColorStop(0.38, 'rgba(18, 25, 38, 0.08)'); // Division sombre type Cassini
  grad.addColorStop(0.45, 'rgba(242, 212, 162, 0.78)');
  grad.addColorStop(0.68, 'rgba(176, 196, 222, 0.48)');
  grad.addColorStop(0.84, 'rgba(218, 182, 134, 0.32)');
  grad.addColorStop(1.0, 'rgba(218, 182, 134, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  // Fines stries concentriques haute précision
  ctx.lineWidth = 1.4;
  for (let r = maxR * innerRatio + 4; r < maxR - 4; r += 3.5) {
    const t = (r - maxR * innerRatio) / (maxR * (1 - innerRatio));
    // Saute la division principale
    if (t > 0.35 && t < 0.42) continue;
    const alpha = 0.08 + Math.abs(Math.sin(r * 0.25)) * 0.2;
    ctx.strokeStyle =
      Math.sin(r * 0.7) > 0
        ? `rgba(255, 236, 198, ${alpha.toFixed(3)})`
        : `rgba(120, 150, 185, ${(alpha * 0.6).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Texture métallique de station spatiale orbitale géante (plaques de coque, tranchée équatoriale et lumières).
 */
export function createStationTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#394452';
  ctx.fillRect(0, 0, w, h);

  // Plaques de blindage
  let seed = 19;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < 240; i += 1) {
    const x = Math.floor(rand() * 32) * 16;
    const y = Math.floor(rand() * 16) * 16;
    const pw = (1 + Math.floor(rand() * 3)) * 16;
    const ph = (1 + Math.floor(rand() * 2)) * 16;
    const shade = 44 + Math.floor(rand() * 36);
    ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 18})`;
    ctx.fillRect(x + 1, y + 1, pw - 2, ph - 2);
  }

  // Tranchée équatoriale illuminée
  ctx.fillStyle = '#18202b';
  ctx.fillRect(0, h / 2 - 7, w, 14);
  ctx.fillStyle = '#7dd3fc';
  for (let x = 4; x < w; x += 14) {
    if (rand() > 0.25) {
      ctx.fillRect(x, h / 2 - 2, 6, 4);
    }
  }

  // Cratère / parabole technologique dans l'hémisphère nord
  const dishX = w * 0.32;
  const dishY = h * 0.34;
  const dishR = 34;
  const dishGrad = ctx.createRadialGradient(dishX, dishY, 3, dishX, dishY, dishR);
  dishGrad.addColorStop(0, '#121821');
  dishGrad.addColorStop(0.65, '#27313f');
  dishGrad.addColorStop(0.92, '#5c6b7e');
  dishGrad.addColorStop(1, 'rgba(92,107,126,0)');
  ctx.fillStyle = dishGrad;
  ctx.beginPath();
  ctx.arc(dishX, dishY, dishR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(dishX, dishY, dishR * 0.55, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Texture de cellules photovoltaïques sombres pour les ailes hexagonales des chasseurs TIE.
 */
export function createSolarWingTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0d131d';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#1e2c40';
  ctx.lineWidth = 1.5;
  const step = 16;
  for (let x = 0; x <= size; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 0; y <= size; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Dessine ou met à jour le panneau holographique 3D géant (`Sprite`) affichant la multiplication
 * au-dessus d'un chasseur TIE ennemi.
 * @param {HTMLCanvasElement} canvas
 * @param {string} label ex: "7 × 8"
 * @param {boolean} isLockedOn true quand l'ennemi passe au rouge et tire ses lasers
 * @param {number} urgencyRatio progression 0..1 vers l'impact
 */
export function drawMathBillboard(canvas, label, isLockedOn = false, urgencyRatio = 0) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  const padX = 36;
  const padY = 26;
  const boxW = w - padX * 2;
  const boxH = h - padY * 2;
  const cut = 28; // Coins biseautés sci-fi

  const primaryStroke = isLockedOn ? '#ff4545' : '#38bdf8';
  const accentColor = isLockedOn ? '#ff9e7d' : '#f5b731';
  const bgTop = isLockedOn ? 'rgba(42, 8, 14, 0.88)' : 'rgba(6, 16, 30, 0.86)';
  const bgBottom = isLockedOn ? 'rgba(24, 4, 8, 0.92)' : 'rgba(4, 10, 20, 0.92)';

  const traceOctagon = () => {
    ctx.beginPath();
    ctx.moveTo(padX + cut, padY);
    ctx.lineTo(padX + boxW - cut, padY);
    ctx.lineTo(padX + boxW, padY + cut);
    ctx.lineTo(padX + boxW, padY + boxH - cut);
    ctx.lineTo(padX + boxW - cut, padY + boxH);
    ctx.lineTo(padX + cut, padY + boxH);
    ctx.lineTo(padX, padY + boxH - cut);
    ctx.lineTo(padX, padY + cut);
    ctx.closePath();
  };

  // Fond vitré sombre haute lisibilité
  const bgGrad = ctx.createLinearGradient(0, padY, 0, padY + boxH);
  bgGrad.addColorStop(0, bgTop);
  bgGrad.addColorStop(1, bgBottom);
  traceOctagon();
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Contour lumineux principal
  ctx.save();
  ctx.shadowColor = primaryStroke;
  ctx.shadowBlur = isLockedOn ? 24 : 16;
  ctx.lineWidth = isLockedOn ? 6 : 4.5;
  ctx.strokeStyle = primaryStroke;
  traceOctagon();
  ctx.stroke();
  ctx.restore();

  // Équerres tactiques aux coins
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 5;
  const cornerLen = 42;
  // Haut-gauche
  ctx.beginPath();
  ctx.moveTo(padX + cut + cornerLen, padY - 5);
  ctx.lineTo(padX + cut - 2, padY - 5);
  ctx.lineTo(padX - 5, padY + cut - 2);
  ctx.lineTo(padX - 5, padY + cut + cornerLen);
  ctx.stroke();
  // Bas-droite
  ctx.beginPath();
  ctx.moveTo(padX + boxW - cut - cornerLen, padY + boxH + 5);
  ctx.lineTo(padX + boxW - cut + 2, padY + boxH + 5);
  ctx.lineTo(padX + boxW + 5, padY + boxH - cut + 2);
  ctx.lineTo(padX + boxW + 5, padY + boxH - cut - cornerLen);
  ctx.stroke();

  // En-tête télémétrique discret
  ctx.font = '700 24px "Orbitron", "Chakra Petch", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = isLockedOn ? '#ff6b6b' : '#7dd3fc';
  ctx.fillText(
    isLockedOn ? '▲ VERROUILLAGE LASER — DIS LA RÉPONSE ! ▲' : '◆ CIBLE PRIORITAIRE ◆',
    w / 2,
    padY + 18
  );

  // Texte mathématique géant ultra-lisible (ex: "7 × 8")
  ctx.save();
  ctx.font = '900 132px "Orbitron", "JetBrains Mono", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textY = h / 2 + 12;
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.strokeText(label, w / 2, textY);

  ctx.shadowColor = isLockedOn ? 'rgba(255, 75, 75, 0.75)' : 'rgba(56, 189, 248, 0.65)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, w / 2, textY);
  ctx.restore();

  // Jauge de proximité / temps restant en bas du panneau
  const barMargin = 88;
  const barW = boxW - barMargin * 2;
  const barH = 12;
  const barX = padX + barMargin;
  const barY = padY + boxH - 30;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(barX, barY, barW, barH);

  const clampedUrgency = Math.max(0, Math.min(1, urgencyRatio));
  const fillW = barW * (1 - clampedUrgency);
  ctx.fillStyle = isLockedOn ? '#ff4545' : clampedUrgency > 0.45 ? '#f5b731' : '#2ee574';
  ctx.fillRect(barX, barY, fillW, barH);
}
