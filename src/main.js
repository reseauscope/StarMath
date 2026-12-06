import './style.css';
import { StarMathsGame } from './game/starMathsGame.js';

/**
 * Point d'entrée principal de "Star Maths 3D" :
 * - Connecte l'interface utilisateur (Menu, HUD, Clavier de secours, Game Over) au moteur 3D Three.js
 * - Enregistre le Service Worker PWA (`sw.js`)
 */

const dom = {
  sceneContainer: document.getElementById('scene-container'),
  screenFx: document.getElementById('screen-fx'),

  // Menu d'accueil
  menuScreen: document.getElementById('menu-screen'),
  tableButtons: Array.from(document.querySelectorAll('.table-toggle')),
  selectAllTablesBtn: document.getElementById('select-all-tables-btn'),
  selectHardTablesBtn: document.getElementById('select-hard-tables-btn'),
  tablesHint: document.getElementById('tables-hint'),
  difficultyButtons: Array.from(document.querySelectorAll('.difficulty-card')),
  launchBtn: document.getElementById('launch-btn'),

  // HUD en jeu
  hudScreen: document.getElementById('hud-screen'),
  shieldBar: document.getElementById('shield-bar'),
  shieldSegments: Array.from(document.querySelectorAll('#shield-bar .shield-seg')),
  shieldCountText: document.getElementById('shield-count-text'),
  comboPill: document.getElementById('combo-pill'),
  comboValue: document.getElementById('combo-value'),
  scoreValue: document.getElementById('score-value'),
  muteBtn: document.getElementById('mute-btn'),
  abortMissionBtn: document.getElementById('abort-mission-btn'),

  actionBanner: document.getElementById('action-banner'),
  bannerTitle: document.getElementById('banner-title'),
  bannerSubtitle: document.getElementById('banner-subtitle'),

  micStatusBtn: document.getElementById('mic-status-btn'),
  micStatusLabel: document.getElementById('mic-status-label'),
  heardTranscript: document.getElementById('heard-transcript'),
  fallbackForm: document.getElementById('keyboard-fallback-form'),
  fallbackInput: document.getElementById('fallback-input'),

  // Game Over
  gameoverScreen: document.getElementById('gameover-screen'),
  gameoverRank: document.getElementById('gameover-rank'),
  finalScore: document.getElementById('final-score'),
  finalDestroyed: document.getElementById('final-destroyed'),
  finalBestCombo: document.getElementById('final-best-combo'),
  replayBtn: document.getElementById('replay-btn'),
  backToMenuBtn: document.getElementById('back-to-menu-btn'),
};

let bannerTimeout = null;
let fxTimeout = null;
const activeTablesSet = new Set([2, 3, 4, 5, 6, 7, 8, 9]);

function showBanner(title, subtitle, variant = 'dodge', durationMs = 1250) {
  clearTimeout(bannerTimeout);
  dom.bannerTitle.textContent = title;
  dom.bannerSubtitle.textContent = subtitle;
  dom.actionBanner.className = `action-banner is-${variant}`;
  dom.actionBanner.hidden = false;

  bannerTimeout = setTimeout(() => {
    dom.actionBanner.hidden = true;
  }, durationMs);
}

function triggerScreenFlash(kind) {
  clearTimeout(fxTimeout);
  dom.screenFx.className = `screen-fx is-${kind}`;
  fxTimeout = setTimeout(() => {
    dom.screenFx.className = 'screen-fx';
  }, 340);
}

function updateShieldHUD(shields, maxShields = 5) {
  dom.shieldCountText.textContent = `${shields}/${maxShields}`;
  dom.shieldBar.setAttribute('aria-valuenow', String(shields));

  dom.shieldBar.classList.toggle('is-warn', shields === 2);
  dom.shieldBar.classList.toggle('is-critical', shields <= 1);

  dom.shieldSegments.forEach((seg, index) => {
    seg.classList.toggle('is-on', index < shields);
  });
}

function computePilotRank(destroyedCount, score) {
  if (destroyedCount >= 25 || score >= 4500) return 'Rang : Grand Maître de la Flotte Stellaire';
  if (destroyedCount >= 15 || score >= 2400) return 'Rang : As de l’Escadron Rouge';
  if (destroyedCount >= 7 || score >= 1000) return 'Rang : Chevalier Stellaire';
  return 'Rang : Apprenti Pilote Padawan';
}

// Initialisation du moteur de jeu 3D
const game = new StarMathsGame({
  container: dom.sceneContainer,
  ui: {
    onGameStart({ shields, maxShields, score, combo }) {
      dom.menuScreen.hidden = true;
      dom.gameoverScreen.hidden = true;
      dom.hudScreen.hidden = false;
      dom.actionBanner.hidden = true;

      updateShieldHUD(shields, maxShields);
      dom.scoreValue.textContent = String(score);
      dom.comboValue.textContent = String(combo);
      dom.heardTranscript.textContent = '"..."';
      dom.fallbackInput.value = '';
    },

    onMenuShow() {
      dom.hudScreen.hidden = true;
      dom.gameoverScreen.hidden = true;
      dom.menuScreen.hidden = false;
    },

    onProblemChanged() {
      dom.fallbackInput.value = '';
    },

    onEnemyLockOn(problem) {
      showBanner('VERROUILLAGE LASER !', `Résous vite ${problem.label} !`, 'hit', 900);
    },

    onDodgeSuccess({ score, pointsEarned, combo, problem }) {
      dom.scoreValue.textContent = String(score);
      dom.comboValue.textContent = String(combo);
      dom.fallbackInput.value = '';

      dom.comboPill.classList.remove('is-pop');
      void dom.comboPill.offsetWidth;
      dom.comboPill.classList.add('is-pop');

      triggerScreenFlash('dodge');
      showBanner(
        'ESQUIVE & RIPOSTE !',
        `${problem.label} = ${problem.answer}  •  +${pointsEarned} PTS`,
        'dodge',
        1250
      );
    },

    onShieldHit({ shields, maxShields, combo, missedProblem }) {
      updateShieldHUD(shields, maxShields);
      dom.comboValue.textContent = String(combo);
      dom.fallbackInput.value = '';

      triggerScreenFlash('hit');
      const correction = missedProblem
        ? `${missedProblem.label} = ${missedProblem.answer}`
        : 'Bouclier déflecteur touché';
      showBanner('IMPACT BOUCLIER !', correction, 'hit', 1550);
    },

    onTranscript(transcript) {
      if (transcript) {
        dom.heardTranscript.textContent = `"${transcript}"`;
      }
    },

    onMicStatus({ status, message }) {
      dom.micStatusBtn.classList.remove('is-listening', 'is-warning', 'is-offline');

      if (status === 'listening') {
        dom.micStatusBtn.classList.add('is-listening');
        dom.micStatusLabel.textContent = 'Micro actif (fr-FR)';
      } else if (status === 'starting') {
        dom.micStatusBtn.classList.add('is-warning');
        dom.micStatusLabel.textContent = 'Activation micro...';
      } else if (status === 'denied' || status === 'unsupported' || status === 'error') {
        dom.micStatusBtn.classList.add('is-offline');
        dom.micStatusLabel.textContent = 'Mode clavier actif';
        if (message) {
          dom.heardTranscript.textContent = `"${message}"`;
        }
      } else {
        dom.micStatusBtn.classList.add('is-warning');
        dom.micStatusLabel.textContent = 'Micro en veille';
      }
    },

    onGameOver({ score, destroyedCount, bestCombo }) {
      dom.hudScreen.hidden = true;
      dom.menuScreen.hidden = true;
      dom.gameoverScreen.hidden = false;

      dom.finalScore.textContent = String(score);
      dom.finalDestroyed.textContent = String(destroyedCount);
      dom.finalBestCombo.textContent = `🔥 ${bestCombo}`;
      dom.gameoverRank.textContent = computePilotRank(destroyedCount, score);
    },
  },
});

// =========================================================================
// Gestion de la sélection des tables (×2 à ×9, au moins 1 table active)
// =========================================================================
function syncTableButtonsUI(customHint = '') {
  dom.tableButtons.forEach((btn) => {
    const t = Number.parseInt(btn.dataset.table, 10);
    const active = activeTablesSet.has(t);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const sorted = [...activeTablesSet].sort((a, b) => a - b);
  game.setTables(sorted);

  if (customHint) {
    dom.tablesHint.textContent = customHint;
  } else {
    const listStr = sorted.map((n) => `×${n}`).join(', ');
    dom.tablesHint.textContent = `${sorted.length} ${
      sorted.length > 1 ? 'tables actives' : 'table active'
    } (${listStr})`;
  }
}

dom.tableButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tableNum = Number.parseInt(btn.dataset.table, 10);
    if (activeTablesSet.has(tableNum)) {
      // Garantit qu'au moins une table reste toujours active
      if (activeTablesSet.size <= 1) {
        btn.classList.remove('is-locked-shake');
        void btn.offsetWidth;
        btn.classList.add('is-locked-shake');
        syncTableButtonsUI('Au moins une table de multiplication doit rester sélectionnée.');
        return;
      }
      activeTablesSet.delete(tableNum);
    } else {
      activeTablesSet.add(tableNum);
    }
    syncTableButtonsUI();
  });
});

dom.selectAllTablesBtn.addEventListener('click', () => {
  [2, 3, 4, 5, 6, 7, 8, 9].forEach((n) => activeTablesSet.add(n));
  syncTableButtonsUI();
});

dom.selectHardTablesBtn.addEventListener('click', () => {
  activeTablesSet.clear();
  [6, 7, 8, 9].forEach((n) => activeTablesSet.add(n));
  syncTableButtonsUI();
});

syncTableButtonsUI();

// =========================================================================
// Sélection de la difficulté (Padawan / Chevalier Jedi / Maître Jedi)
// =========================================================================
dom.difficultyButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const diffKey = btn.dataset.difficulty;
    game.setDifficulty(diffKey);
    dom.difficultyButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-checked', String(active));
    });
  });
});

// =========================================================================
// Actions de lancement, son, relance micro et mode secours clavier
// =========================================================================
dom.launchBtn.addEventListener('click', () => {
  game.startGame();
});

dom.replayBtn.addEventListener('click', () => {
  game.startGame();
});

dom.backToMenuBtn.addEventListener('click', () => {
  game.returnToMenu();
});

dom.abortMissionBtn.addEventListener('click', () => {
  game.returnToMenu();
});

dom.muteBtn.addEventListener('click', () => {
  const muted = game.toggleMute();
  dom.muteBtn.textContent = muted ? '🔇' : '🔊';
});

dom.micStatusBtn.addEventListener('click', () => {
  if (game.state === 'PLAYING') {
    game.voice.start();
  }
});

// Mode secours clavier : validation automatique dès que le bon nombre est saisi ou via Entrée
dom.fallbackInput.addEventListener('input', () => {
  const cleaned = dom.fallbackInput.value.replace(/[^0-9]/g, '');
  if (dom.fallbackInput.value !== cleaned) {
    dom.fallbackInput.value = cleaned;
  }
  if (cleaned.length > 0) {
    const val = Number.parseInt(cleaned, 10);
    if (Number.isFinite(val)) {
      dom.heardTranscript.textContent = `"${val}" (clavier)`;
      game.submitNumericAnswer(val);
    }
  }
});

dom.fallbackForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const val = Number.parseInt(dom.fallbackInput.value, 10);
  if (Number.isFinite(val)) {
    const matched = game.submitNumericAnswer(val);
    if (!matched) {
      dom.fallbackInput.select();
    }
  }
});

// Permet aussi de taper directement les chiffres au clavier sur PC sans cliquer dans le champ !
window.addEventListener('keydown', (event) => {
  if (game.state !== 'PLAYING') return;
  if (document.activeElement === dom.fallbackInput) return;

  if (/^[0-9]$/.test(event.key)) {
    if (dom.fallbackInput.value.length < 3) {
      dom.fallbackInput.value += event.key;
      const val = Number.parseInt(dom.fallbackInput.value, 10);
      dom.heardTranscript.textContent = `"${val}" (clavier)`;
      game.submitNumericAnswer(val);
    }
  } else if (event.key === 'Backspace') {
    dom.fallbackInput.value = dom.fallbackInput.value.slice(0, -1);
  } else if (event.key === 'Enter' && dom.fallbackInput.value) {
    const val = Number.parseInt(dom.fallbackInput.value, 10);
    if (Number.isFinite(val) && !game.submitNumericAnswer(val)) {
      dom.fallbackInput.value = '';
    }
  }
});

// =========================================================================
// Bouton d'installation PWA 1-clic (Android Chrome / Edge / Desktop) & Service Worker
// =========================================================================
const installPwaBtn = document.getElementById('install-pwa-btn');
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (installPwaBtn) {
    installPwaBtn.hidden = false;
  }
});

installPwaBtn?.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice?.outcome === 'accepted') {
    installPwaBtn.hidden = true;
  }
  deferredInstallPrompt = null;
});

window.addEventListener('appinstalled', () => {
  if (installPwaBtn) {
    installPwaBtn.hidden = true;
  }
  deferredInstallPrompt = null;
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
