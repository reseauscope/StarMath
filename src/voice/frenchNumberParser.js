/**
 * Parseur robuste de nombres français parlés (0 à 100) pour la commande vocale temps réel.
 * Gère :
 * - Les chiffres directs ("24", "8", "72", "100")
 * - Les nombres écrits en toutes lettres ("vingt-quatre", "soixante-douze", "quatre-vingt-dix-huit", "cent", etc.)
 * - Les variantes belges/suisses ("septante", "huitante", "octante", "nonante")
 * - Les transcriptions hybrides chiffres + mots fréquentes avec Web Speech API ("60 douze", "quatre-vingt 18")
 * - Les homophones vocaux courants sur mots courts ("vin" -> 20, "sans"/"sang" -> 100, "sis" -> 6, "cette" -> 7)
 */

const UNIT_WORDS = {
  zero: 0,
  un: 1,
  une: 1,
  hein: 1,
  deux: 2,
  trois: 3,
  troie: 3,
  quatre: 4,
  quatres: 4,
  cat: 4,
  kat: 4,
  cinq: 5,
  cinqs: 5,
  six: 6,
  sis: 6,
  sisse: 6,
  cisse: 6,
  sept: 7,
  septs: 7,
  set: 7,
  cette: 7,
  cet: 7,
  huit: 8,
  huits: 8,
  huite: 8,
  uit: 8,
  neuf: 9,
  neufs: 9,
  neuve: 9,
  oeuf: 9,
};

const TEEN_WORDS = {
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
};

const TENS_WORDS = {
  vingt: 20,
  vingts: 20,
  vin: 20,
  vins: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
  soixantes: 60,
  septante: 70,
  huitante: 80,
  octante: 80,
  nonante: 90,
};

const HUNDRED_WORDS = new Set(['cent', 'cents', 'sans', 'sang']);

/**
 * Normalise une chaîne vocale : minuscules, suppression des accents, ligatures œ->oe,
 * remplacement des tirets/apostrophes/ponctuations par des espaces.
 * @param {string} raw
 * @returns {string[]}
 */
export function tokenizeFrenchSpeech(raw) {
  if (!raw || typeof raw !== 'string') return [];

  const normalized = raw
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Sépare d'éventuels collages chiffres/lettres ("20quatre" -> "20 quatre")
    .replace(/(\d+)([a-z]+)/g, '$1 $2')
    .replace(/([a-z]+)(\d+)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  return normalized ? normalized.split(/\s+/) : [];
}

/**
 * Convertit un token individuel en valeur primitive si applicable.
 * @param {string} token
 */
function classifyToken(token) {
  if (/^\d+$/.test(token)) {
    const val = Number.parseInt(token, 10);
    if (Number.isFinite(val)) {
      return { kind: 'digit', value: val };
    }
  }
  if (token === 'et') {
    return { kind: 'et', value: null };
  }
  if (HUNDRED_WORDS.has(token)) {
    return { kind: 'hundred', value: 100 };
  }
  if (Object.prototype.hasOwnProperty.call(UNIT_WORDS, token)) {
    return { kind: 'unit', value: UNIT_WORDS[token], raw: token };
  }
  if (Object.prototype.hasOwnProperty.call(TEEN_WORDS, token)) {
    return { kind: 'teen', value: TEEN_WORDS[token], raw: token };
  }
  if (Object.prototype.hasOwnProperty.call(TENS_WORDS, token)) {
    return { kind: 'tens', value: TENS_WORDS[token], raw: token };
  }
  return { kind: 'other', value: null, raw: token };
}

/**
 * Essaie de lire une valeur entre 1 et 19 à partir de l'index `pos`
 * (utilisé après "soixante" ou "quatre-vingt" ou seul).
 * Retourne { value, nextPos } ou null.
 */
function readSubTwenty(tokens, pos) {
  if (pos >= tokens.length) return null;
  const tok = tokens[pos];

  // Cas 1 : "dix sept", "dix huit", "dix neuf" (ou "10 7", "10 sept")
  if ((tok.kind === 'teen' && tok.value === 10) || (tok.kind === 'digit' && tok.value === 10)) {
    const next = tokens[pos + 1];
    if (next && (next.kind === 'unit' || next.kind === 'digit') && next.value >= 7 && next.value <= 9) {
      return { value: 10 + next.value, nextPos: pos + 2 };
    }
    return { value: 10, nextPos: pos + 1 };
  }

  // Cas 2 : onze..seize ou chiffre 11..19
  if (tok.kind === 'teen' && tok.value >= 11 && tok.value <= 16) {
    return { value: tok.value, nextPos: pos + 1 };
  }
  if (tok.kind === 'digit' && tok.value >= 11 && tok.value <= 19) {
    return { value: tok.value, nextPos: pos + 1 };
  }

  // Cas 3 : unité 1..9
  if ((tok.kind === 'unit' || tok.kind === 'digit') && tok.value >= 1 && tok.value <= 9) {
    return { value: tok.value, nextPos: pos + 1 };
  }

  return null;
}

/**
 * Essaie de lire une unité 1..9 à partir de `pos`.
 */
function readUnitOneToNine(tokens, pos) {
  if (pos >= tokens.length) return null;
  const tok = tokens[pos];
  if ((tok.kind === 'unit' || tok.kind === 'digit') && tok.value >= 1 && tok.value <= 9) {
    return { value: tok.value, nextPos: pos + 1 };
  }
  return null;
}

/**
 * Extrait tous les nombres compris entre 0 et 100 présents dans une transcription vocale française.
 * @param {string} transcript
 * @returns {number[]} Liste ordonnée et dédoublonnée des nombres [0..100] détectés
 */
export function extractFrenchNumbers(transcript) {
  const rawTokens = tokenizeFrenchSpeech(transcript);
  if (rawTokens.length === 0) return [];

  const tokens = rawTokens.map(classifyToken);
  const results = [];
  const pushValid = (n) => {
    if (Number.isInteger(n) && n >= 0 && n <= 100 && !results.includes(n)) {
      results.push(n);
    }
  };

  let i = 0;
  while (i < tokens.length) {
    const cur = tokens[i];

    // 1. Cas "un cent" ou "cent" -> 100
    if (
      (cur.kind === 'unit' || cur.kind === 'digit') &&
      cur.value === 1 &&
      tokens[i + 1]?.kind === 'hundred'
    ) {
      pushValid(100);
      i += 2;
      continue;
    }

    if (cur.kind === 'hundred') {
      pushValid(100);
      i += 1;
      continue;
    }

    // 2. Cas "quatre vingt ..." (ou "4 vingt ...", "4 20 ...", "80 ...") -> 80..99
    const isQuatreVingtWords =
      (cur.kind === 'unit' || cur.kind === 'digit') &&
      cur.value === 4 &&
      tokens[i + 1] &&
      ((tokens[i + 1].kind === 'tens' && tokens[i + 1].value === 20) ||
        (tokens[i + 1].kind === 'digit' && tokens[i + 1].value === 20));

    const isEightyDigit = cur.kind === 'digit' && cur.value === 80;

    if (isQuatreVingtWords || isEightyDigit) {
      let nextIdx = isQuatreVingtWords ? i + 2 : i + 1;
      let cursor = nextIdx;
      if (tokens[cursor]?.kind === 'et') {
        cursor += 1;
      }
      const rem = readSubTwenty(tokens, cursor);
      if (rem) {
        pushValid(80 + rem.value);
        i = rem.nextPos;
      } else {
        pushValid(80);
        i = nextIdx;
      }
      continue;
    }

    // 3. Cas "soixante ..." (ou "60 ...") -> 60..79
    if ((cur.kind === 'tens' && cur.value === 60) || (cur.kind === 'digit' && cur.value === 60)) {
      let cursor = i + 1;
      if (tokens[cursor]?.kind === 'et') {
        cursor += 1;
      }
      const rem = readSubTwenty(tokens, cursor);
      if (rem) {
        pushValid(60 + rem.value);
        i = rem.nextPos;
      } else {
        pushValid(60);
        i += 1;
      }
      continue;
    }

    // 4. Autres dizaines : vingt (20), trente (30), quarante (40), cinquante (50),
    //    septante (70), huitante/octante (80), nonante (90)
    if (
      (cur.kind === 'tens' && cur.value !== 60) ||
      (cur.kind === 'digit' && [20, 30, 40, 50, 70, 90].includes(cur.value))
    ) {
      const base = cur.value;
      let cursor = i + 1;
      if (tokens[cursor]?.kind === 'et') {
        cursor += 1;
      }
      const unit = readUnitOneToNine(tokens, cursor);
      if (unit && base + unit.value <= 100) {
        pushValid(base + unit.value);
        i = unit.nextPos;
      } else {
        pushValid(base);
        i += 1;
      }
      continue;
    }

    // 5. Dix..dix-neuf et onze..seize
    if (cur.kind === 'teen' || (cur.kind === 'digit' && cur.value === 10)) {
      const teen = readSubTwenty(tokens, i);
      if (teen) {
        pushValid(teen.value);
        i = teen.nextPos;
        continue;
      }
    }

    // 6. Chiffre direct entre 0 et 100 (ex: "24", "72", "8", "0", "100")
    if (cur.kind === 'digit') {
      if (cur.value >= 0 && cur.value <= 100) {
        pushValid(cur.value);
      }
      i += 1;
      continue;
    }

    // 7. Unité 0..9 en toutes lettres
    if (cur.kind === 'unit') {
      pushValid(cur.value);
      i += 1;
      continue;
    }

    i += 1;
  }

  return results;
}

/**
 * Vérifie si `transcript` contient le nombre cible `targetNumber` (0..100).
 * @param {string} transcript
 * @param {number} targetNumber
 * @returns {boolean}
 */
export function matchesTargetNumber(transcript, targetNumber) {
  if (!Number.isInteger(targetNumber) || targetNumber < 0 || targetNumber > 100) {
    return false;
  }
  const extracted = extractFrenchNumbers(transcript);
  return extracted.includes(targetNumber);
}
