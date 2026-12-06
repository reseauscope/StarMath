/**
 * Synthétiseur Audio Procédural temps réel (Web Audio API — zéro fichier audio externe).
 * Génère :
 * - Tir laser vert du joueur (aigu, percutant, double canon X-Wing)
 * - Tir laser rouge ennemi (strident type chasseur TIE)
 * - Explosion spatiale (bruit blanc filtré passe-bas + impact sub-bass)
 * - Alarme d'impact sur les boucliers
 * - Verrouillage cible, esquive propulseur, saut hyperespace et Game Over
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  /**
   * Initialise ou réveille l'AudioContext suite à un geste utilisateur.
   */
  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createWhiteNoiseBuffer(2.0);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  createWhiteNoiseBuffer(durationSec = 2.0) {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Tir laser vert du joueur : aigu, percutant, double impulsion X-Wing.
   */
  playPlayerLaser() {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const now = this.ctx.currentTime;

    // Double canon légèrement décalé (0ms et 45ms) pour un rendu stéréo/cinéma percutant
    [0, 0.045].forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = this.ctx.createOscillator();
      const sub = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      const startFreq = idx === 0 ? 1680 : 1540;
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(240, t0 + 0.16);

      sub.type = 'square';
      sub.frequency.setValueAtTime(startFreq * 0.5, t0);
      sub.frequency.exponentialRampToValueAtTime(140, t0 + 0.14);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1350, t0);
      filter.frequency.exponentialRampToValueAtTime(420, t0 + 0.16);
      filter.Q.value = 2.4;

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.32, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.17);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t0);
      sub.start(t0);
      osc.stop(t0 + 0.18);
      sub.stop(t0 + 0.18);
    });
  }

  /**
   * Tir laser rouge ennemi : timbre strident modulé typique chasseur TIE.
   */
  playEnemyLaser() {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const now = this.ctx.currentTime;

    [0, 0.055].forEach((offset) => {
      const t0 = now + offset;
      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      carrier.type = 'sawtooth';
      carrier.frequency.setValueAtTime(980, t0);
      carrier.frequency.exponentialRampToValueAtTime(165, t0 + 0.24);

      mod.type = 'sine';
      mod.frequency.setValueAtTime(78, t0);
      modGain.gain.setValueAtTime(135, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.28, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(gain);
      gain.connect(this.masterGain);

      carrier.start(t0);
      mod.start(t0);
      carrier.stop(t0 + 0.26);
      mod.stop(t0 + 0.26);
    });
  }

  /**
   * Explosion spatiale : bruit blanc filtré passe-bas + onde de choc grave.
   */
  playExplosion() {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || this.muted) return;

    const now = this.ctx.currentTime;

    // 1. Bruit blanc filtré passe-bas balayé de 1400 Hz vers 55 Hz
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1450, now);
    lowpass.frequency.exponentialRampToValueAtTime(55, now + 0.95);
    lowpass.Q.setValueAtTime(3.2, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.68, now + 0.02);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    noise.connect(lowpass);
    lowpass.connect(noiseGain);
    noiseGain.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + 1.1);

    // 2. Onde de choc sub-bass
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(135, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.65);

    boomGain.gain.setValueAtTime(0.52, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

    boom.connect(boomGain);
    boomGain.connect(this.masterGain);

    boom.start(now);
    boom.stop(now + 0.7);
  }

  /**
   * Alarme d'impact sur les boucliers : choc sourd + sirène d'alerte bicolore cockpit.
   */
  playShieldAlarm() {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const now = this.ctx.currentTime;

    // Choc métallique sur le bouclier déflecteur
    if (this.noiseBuffer) {
      const hitNoise = this.ctx.createBufferSource();
      hitNoise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(320, now);
      bp.Q.value = 1.6;
      const hitGain = this.ctx.createGain();
      hitGain.gain.setValueAtTime(0.55, now);
      hitGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      hitNoise.connect(bp);
      bp.connect(hitGain);
      hitGain.connect(this.masterGain);
      hitNoise.start(now);
      hitNoise.stop(now + 0.35);
    }

    // Alarme cockpit (3 bips d'alerte rapides 880Hz / 520Hz)
    for (let i = 0; i < 3; i += 1) {
      const t0 = now + i * 0.14;
      const alarm = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      alarm.type = 'square';
      alarm.frequency.setValueAtTime(880, t0);
      alarm.frequency.setValueAtTime(520, t0 + 0.065);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.22, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.125);

      alarm.connect(gain);
      gain.connect(this.masterGain);

      alarm.start(t0);
      alarm.stop(t0 + 0.13);
    }
  }

  /**
   * Bip discret de verrouillage lorsque le capteur du chasseur TIE passe au rouge.
   */
  playLockWarning() {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.setValueAtTime(1480, now + 0.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Souffle des propulseurs latéraux pendant le tonneau d'esquive 3D.
   */
  playDodgeWhoosh() {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || this.muted) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.34);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + 0.38);
  }

  /**
   * Son de décollage / saut en hyper-vitesse.
   */
  playHyperspaceLaunch() {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.55);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(400, now);
    lp.frequency.exponentialRampToValueAtTime(2800, now + 0.55);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.65);
  }

  /**
   * Séquence synthétique dramatique de Game Over.
   */
  playGameOver() {
    this.unlock();
    if (!this.ctx || this.muted) return;

    const now = this.ctx.currentTime;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.18;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(950, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.2, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }
}
