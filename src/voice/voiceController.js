import { SpeechRecognition as CapSpeechPlugin } from '@capacitor-community/speech-recognition';
import { extractFrenchNumbers } from './frenchNumberParser.js';

/**
 * Contrôleur vocal hybride temps réel (fr-FR) :
 * - Navigateur / PWA : Web Speech API (SpeechRecognition / webkitSpeechRecognition)
 * - Mobile Android / iOS (Capacitor) : window.Capacitor?.Plugins?.SpeechRecognition
 *   (@capacitor-community/speech-recognition) avec permission RECORD_AUDIO
 * - Zéro latence : interimResults: true / partialResults: true
 * - Écoute continue : relance automatique en cas d'arrêt lié au silence
 */
export class VoiceController {
  /**
   * @param {Object} callbacks
   * @param {(payload: { transcript: string, numbers: number[], isFinal: boolean }) => void} callbacks.onSpeech
   * @param {(state: { status: 'idle'|'starting'|'listening'|'unsupported'|'denied'|'error', mode: 'web'|'capacitor'|'none', message?: string }) => void} callbacks.onStatusChange
   */
  constructor({ onSpeech, onStatusChange }) {
    this.onSpeech = onSpeech;
    this.onStatusChange = onStatusChange;

    this.shouldListen = false;
    this.isListening = false;
    this.mode = this.detectMode();
    this.recognition = null;
    this.restartTimer = null;
    this.capacitorListeners = [];
    this.consumedNumbersInCurrentSegment = new Set();
    this.lastActiveResultIndex = -1;
    this.consecutiveQuickErrors = 0;
    this.lastStartTimestamp = 0;
  }

  /**
   * Détecte automatiquement l'environnement Capacitor natif ou Web Speech API.
   * @returns {'capacitor' | 'web' | 'none'}
   */
  detectMode() {
    const win = typeof window !== 'undefined' ? window : undefined;
    if (!win) return 'none';

    const isNativeCapacitor = Boolean(
      win.Capacitor?.isNativePlatform?.() &&
        (win.Capacitor?.Plugins?.SpeechRecognition || CapSpeechPlugin)
    );
    if (isNativeCapacitor) {
      return 'capacitor';
    }

    // Détection explicite demandée si le plugin Capacitor est injecté directement
    if (win.Capacitor?.Plugins?.SpeechRecognition && !(win.SpeechRecognition || win.webkitSpeechRecognition)) {
      return 'capacitor';
    }

    if (win.SpeechRecognition || win.webkitSpeechRecognition) {
      return 'web';
    }

    return 'none';
  }

  /**
   * Marque un nombre comme consommé dans le segment vocal en cours pour éviter un double déclenchement,
   * tout en autorisant immédiatement tout autre nombre prononcé dans la foulée.
   * @param {number} matchedNumber
   */
  consumeNumber(matchedNumber) {
    this.consumedNumbersInCurrentSegment.add(matchedNumber);
  }

  /**
   * Réinitialise les nombres consommés quand un nouveau segment commence.
   */
  resetConsumed() {
    this.consumedNumbersInCurrentSegment.clear();
  }

  /**
   * Démarre l'écoute continue en français (fr-FR).
   */
  async start() {
    this.shouldListen = true;
    clearTimeout(this.restartTimer);
    this.mode = this.detectMode();

    if (this.mode === 'none') {
      this.emitStatus('unsupported', 'Micro vocal non supporté sur ce navigateur — utilisez le clavier HUD.');
      return false;
    }

    if (this.mode === 'capacitor') {
      return this.startCapacitor();
    }

    return this.startWebSpeech();
  }

  /**
   * Arrête proprement l'écoute vocale.
   */
  async stop() {
    this.shouldListen = false;
    this.isListening = false;
    clearTimeout(this.restartTimer);
    this.resetConsumed();

    if (this.mode === 'capacitor') {
      const plugin = this.getCapacitorPlugin();
      try {
        await this.clearCapacitorListeners();
        await plugin?.stop?.();
      } catch {
        // Ignorer si déjà arrêté
      }
    } else if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.abort();
      } catch {
        // Ignorer
      }
      this.recognition = null;
    }

    this.emitStatus('idle', 'Micro en veille');
  }

  getCapacitorPlugin() {
    return window.Capacitor?.Plugins?.SpeechRecognition || CapSpeechPlugin;
  }

  async clearCapacitorListeners() {
    for (const handle of this.capacitorListeners) {
      try {
        await handle?.remove?.();
      } catch {
        // Ignorer
      }
    }
    this.capacitorListeners = [];
    const plugin = this.getCapacitorPlugin();
    try {
      await plugin?.removeAllListeners?.();
    } catch {
      // Ignorer
    }
  }

  /**
   * Démarrage natif Android / iOS via @capacitor-community/speech-recognition
   * avec vérification et demande de permission RECORD_AUDIO.
   */
  async startCapacitor() {
    const plugin = this.getCapacitorPlugin();
    if (!plugin) {
      this.emitStatus('unsupported', 'Plugin Capacitor SpeechRecognition introuvable.');
      return false;
    }

    this.emitStatus('starting', 'Initialisation micro natif...');

    try {
      if (typeof plugin.available === 'function') {
        const { available } = await plugin.available();
        if (!available) {
          this.emitStatus('unsupported', 'Reconnaissance vocale indisponible sur cet appareil.');
          return false;
        }
      }

      // Gestion explicite de la permission RECORD_AUDIO
      let permState = 'prompt';
      if (typeof plugin.checkPermissions === 'function') {
        const perms = await plugin.checkPermissions();
        permState = perms?.speechRecognition || 'prompt';
      }

      if (permState !== 'granted' && typeof plugin.requestPermissions === 'function') {
        const req = await plugin.requestPermissions();
        permState = req?.speechRecognition || 'denied';
      }

      if (permState !== 'granted') {
        this.shouldListen = false;
        this.emitStatus('denied', 'Permission microphone (RECORD_AUDIO) refusée.');
        return false;
      }

      await this.clearCapacitorListeners();

      const partialHandle = await plugin.addListener('partialResults', (data) => {
        if (!this.shouldListen) return;
        const matches = Array.isArray(data?.matches) ? data.matches : [];
        if (matches.length > 0) {
          this.processTranscriptCandidates(matches, false);
        }
      });
      this.capacitorListeners.push(partialHandle);

      if (typeof plugin.addListener === 'function') {
        try {
          const stateHandle = await plugin.addListener('listeningState', (state) => {
            if (!this.shouldListen) return;
            if (state?.status === 'stopped') {
              this.isListening = false;
              this.resetConsumed();
              this.scheduleCapacitorRestart(160);
            } else if (state?.status === 'started') {
              this.isListening = true;
              this.emitStatus('listening', 'Écoute vocale active (fr-FR)');
            }
          });
          this.capacitorListeners.push(stateHandle);
        } catch {
          // Certaines versions n'exposent que partialResults
        }
      }

      await this.launchCapacitorSession();
      return true;
    } catch (err) {
      this.emitStatus('error', err?.message || 'Erreur microphone natif');
      if (this.shouldListen) {
        this.scheduleCapacitorRestart(600);
      }
      return false;
    }
  }

  async launchCapacitorSession() {
    if (!this.shouldListen) return;
    const plugin = this.getCapacitorPlugin();
    try {
      this.isListening = true;
      this.emitStatus('listening', 'Écoute vocale active (fr-FR)');

      const result = await plugin.start({
        language: 'fr-FR',
        maxResults: 5,
        partialResults: true,
        popup: false,
      });

      // Sur Android, start() peut résoudre avec matches finaux quand une phrase se termine
      if (result && Array.isArray(result.matches) && result.matches.length > 0) {
        this.processTranscriptCandidates(result.matches, true);
      }

      // Relance automatique en écoute continue tant que la partie est en cours
      if (this.shouldListen) {
        this.resetConsumed();
        this.scheduleCapacitorRestart(120);
      }
    } catch (err) {
      this.isListening = false;
      if (this.shouldListen) {
        this.scheduleCapacitorRestart(350);
      }
    }
  }

  scheduleCapacitorRestart(delayMs = 150) {
    clearTimeout(this.restartTimer);
    if (!this.shouldListen) return;
    this.restartTimer = setTimeout(() => {
      if (this.shouldListen) {
        this.launchCapacitorSession();
      }
    }, delayMs);
  }

  /**
   * Démarrage navigateur / PWA via Web Speech API (SpeechRecognition / webkitSpeechRecognition).
   */
  startWebSpeech() {
    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      this.emitStatus('unsupported', 'Web Speech API non supportée — utilisez le clavier HUD.');
      return false;
    }

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.abort();
      } catch {
        // Ignorer
      }
    }

    const rec = new SpeechRecognitionCtor();
    rec.lang = 'fr-FR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    rec.onstart = () => {
      this.isListening = true;
      this.lastStartTimestamp = performance.now();
      this.emitStatus('listening', 'Écoute vocale active (fr-FR)');
    };

    rec.onresult = (event) => {
      if (!this.shouldListen) return;
      this.consecutiveQuickErrors = 0;

      const latestIndex = event.results.length - 1;
      if (latestIndex < 0) return;

      if (latestIndex !== this.lastActiveResultIndex) {
        this.lastActiveResultIndex = latestIndex;
        this.resetConsumed();
      }

      // Inspecte les résultats récents depuis event.resultIndex pour zéro latence
      const candidates = [];
      let isFinal = false;

      const startIdx = Math.max(event.resultIndex ?? latestIndex, latestIndex);
      for (let i = startIdx; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) isFinal = true;
        for (let a = 0; a < res.length; a += 1) {
          const altText = res[a]?.transcript?.trim();
          if (altText) {
            candidates.push(altText);
          }
        }
      }

      if (candidates.length > 0) {
        this.processTranscriptCandidates(candidates, isFinal);
      }

      if (isFinal) {
        this.resetConsumed();
      }
    };

    rec.onerror = (event) => {
      const code = event?.error || 'unknown';

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.shouldListen = false;
        this.isListening = false;
        this.emitStatus('denied', 'Accès micro refusé — autorisez le micro ou jouez au clavier.');
        return;
      }

      if (code === 'audio-capture') {
        this.shouldListen = false;
        this.isListening = false;
        this.emitStatus('error', 'Aucun microphone détecté — mode clavier actif.');
        return;
      }

      // 'no-speech' ou 'aborted' ou 'network' : on laisse onend relancer automatiquement
      if (code !== 'no-speech' && code !== 'aborted') {
        this.consecutiveQuickErrors += 1;
      }
    };

    rec.onend = () => {
      this.isListening = false;
      this.resetConsumed();

      if (!this.shouldListen) {
        this.emitStatus('idle', 'Micro en veille');
        return;
      }

      // Relance automatique continue en cas de silence ou fin de session Web Speech
      const elapsed = performance.now() - this.lastStartTimestamp;
      const delay = elapsed < 400 && this.consecutiveQuickErrors > 3 ? 900 : 90;

      clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(() => {
        if (this.shouldListen) {
          this.startWebSpeech();
        }
      }, delay);
    };

    this.recognition = rec;
    try {
      this.emitStatus('starting', 'Activation du micro...');
      rec.start();
      return true;
    } catch (err) {
      this.scheduleWebRestart(250);
      return false;
    }
  }

  scheduleWebRestart(delayMs = 200) {
    clearTimeout(this.restartTimer);
    if (!this.shouldListen) return;
    this.restartTimer = setTimeout(() => {
      if (this.shouldListen) {
        this.startWebSpeech();
      }
    }, delayMs);
  }

  /**
   * Analyse en temps réel l'ensemble des hypothèses vocales (alternatives)
   * et émet immédiatement les nombres français [0..100] non encore consommés.
   * @param {string[]} candidates
   * @param {boolean} isFinal
   */
  processTranscriptCandidates(candidates, isFinal) {
    const primaryTranscript = candidates[0] || '';
    const allNumbers = [];

    for (const candidate of candidates) {
      const nums = extractFrenchNumbers(candidate);
      for (const n of nums) {
        if (!this.consumedNumbersInCurrentSegment.has(n) && !allNumbers.includes(n)) {
          allNumbers.push(n);
        }
      }
    }

    this.onSpeech?.({
      transcript: primaryTranscript,
      numbers: allNumbers,
      isFinal,
    });
  }

  emitStatus(status, message = '') {
    this.onStatusChange?.({
      status,
      mode: this.mode,
      message,
    });
  }
}
