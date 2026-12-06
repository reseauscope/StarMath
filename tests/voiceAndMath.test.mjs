import assert from 'node:assert/strict';
import { extractFrenchNumbers, matchesTargetNumber } from '../src/voice/frenchNumberParser.js';
import { MathGenerator } from '../src/game/mathGenerator.js';

// Table de référence officielle en toutes lettres de 0 à 100
const FRENCH_0_TO_100 = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
  'vingt', 'vingt et un', 'vingt-deux', 'vingt-trois', 'vingt-quatre', 'vingt-cinq', 'vingt-six', 'vingt-sept', 'vingt-huit', 'vingt-neuf',
  'trente', 'trente et un', 'trente-deux', 'trente-trois', 'trente-quatre', 'trente-cinq', 'trente-six', 'trente-sept', 'trente-huit', 'trente-neuf',
  'quarante', 'quarante et un', 'quarante-deux', 'quarante-trois', 'quarante-quatre', 'quarante-cinq', 'quarante-six', 'quarante-sept', 'quarante-huit', 'quarante-neuf',
  'cinquante', 'cinquante et un', 'cinquante-deux', 'cinquante-trois', 'cinquante-quatre', 'cinquante-cinq', 'cinquante-six', 'cinquante-sept', 'cinquante-huit', 'cinquante-neuf',
  'soixante', 'soixante et un', 'soixante-deux', 'soixante-trois', 'soixante-quatre', 'soixante-cinq', 'soixante-six', 'soixante-sept', 'soixante-huit', 'soixante-neuf',
  'soixante-dix', 'soixante et onze', 'soixante-douze', 'soixante-treize', 'soixante-quatorze', 'soixante-quinze', 'soixante-seize', 'soixante-dix-sept', 'soixante-dix-huit', 'soixante-dix-neuf',
  'quatre-vingts', 'quatre-vingt-un', 'quatre-vingt-deux', 'quatre-vingt-trois', 'quatre-vingt-quatre', 'quatre-vingt-cinq', 'quatre-vingt-six', 'quatre-vingt-sept', 'quatre-vingt-huit', 'quatre-vingt-neuf',
  'quatre-vingt-dix', 'quatre-vingt-onze', 'quatre-vingt-douze', 'quatre-vingt-treize', 'quatre-vingt-quatorze', 'quatre-vingt-quinze', 'quatre-vingt-seize', 'quatre-vingt-dix-sept', 'quatre-vingt-dix-huit', 'quatre-vingt-dix-neuf',
  'cent',
];

// 1. Vérification exhaustive de 0 à 100 en toutes lettres et en chiffres
for (let n = 0; n <= 100; n += 1) {
  const word = FRENCH_0_TO_100[n];
  assert.deepEqual(
    extractFrenchNumbers(word),
    [n],
    `Échec sur le mot français "${word}" (attendu [${n}])`
  );
  assert.deepEqual(
    extractFrenchNumbers(String(n)),
    [n],
    `Échec sur le chiffre "${n}"`
  );
  assert.equal(matchesTargetNumber(`euh je dis ${word} !`, n), true);
}

// 2. Cas spécifiques du cahier des charges + transcriptions intermédiaires hybrides
assert.deepEqual(extractFrenchNumbers('vingt-quatre'), [24]);
assert.deepEqual(extractFrenchNumbers('douze'), [12]);
assert.deepEqual(extractFrenchNumbers('soixante-douze'), [72]);
assert.deepEqual(extractFrenchNumbers('quatre-vingt-dix-huit'), [98]);
assert.deepEqual(extractFrenchNumbers('60 douze'), [72]);
assert.deepEqual(extractFrenchNumbers('quatre-vingt 18'), [98]);
assert.deepEqual(extractFrenchNumbers('septante-deux'), [72]);
assert.deepEqual(extractFrenchNumbers('nonante-huit'), [98]);

// Vérifie qu'une mauvaise réponse composée ("vingt-quatre") ne valide PAS "4" ni "20"
assert.equal(matchesTargetNumber('vingt-quatre', 4), false);
assert.equal(matchesTargetNumber('vingt-quatre', 20), false);
assert.equal(matchesTargetNumber('quatre-vingt-dix-huit', 8), false);

// 3. Vérification anti-répétition consécutive des réponses (y compris avec 1 seule table active !)
for (let singleTable = 2; singleTable <= 9; singleTable += 1) {
  const gen = new MathGenerator([singleTable]);
  let prevAnswer = null;
  for (let step = 0; step < 80; step += 1) {
    const prob = gen.nextProblem();
    assert.notEqual(
      prob.answer,
      prevAnswer,
      `Deux réponses identiques consécutives détectées (${prob.answer}) sur la table ×${singleTable}`
    );
    assert.equal(prob.a * prob.b, prob.answer);
    prevAnswer = prob.answer;
  }
}

console.log('✓ Tous les tests (parseur vocal français 0-100 + générateur anti-doublon) sont validés !');
