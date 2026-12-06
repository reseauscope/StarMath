/**
 * Générateur d'opérations de multiplication pour Star Maths 3D.
 * Garantit qu'aucune réponse numérique identique n'est posée deux fois consécutivement
 * afin d'éliminer tout faux positif vocal entre deux vaisseaux ennemis successifs.
 */
export class MathGenerator {
  /**
   * @param {number[]} activeTables ex: [2, 3, 4, 5, 6, 7, 8, 9]
   */
  constructor(activeTables = [2, 3, 4, 5, 6, 7, 8, 9]) {
    this.lastAnswer = null;
    this.lastKey = null;
    this.deck = [];
    this.setTables(activeTables);
  }

  /**
   * Met à jour les tables sélectionnées (au moins une table active garantie).
   * @param {number[]} tables
   */
  setTables(tables) {
    const valid = Array.isArray(tables)
      ? tables.filter((t) => Number.isInteger(t) && t >= 2 && t <= 9)
      : [];
    this.activeTables = valid.length > 0 ? [...new Set(valid)].sort((a, b) => a - b) : [2, 3, 4, 5];
    this.rebuildDeck();
  }

  rebuildDeck() {
    const pool = [];
    // Multiplicateurs de 2 à 10 pour couvrir toute chaque table (réponses entre 4 et 90, <= 100)
    for (const a of this.activeTables) {
      for (let b = 2; b <= 10; b += 1) {
        // Alterne parfois l'ordre d'affichage (ex: 7 × 8 ou 8 × 7) pour stimuler la commutativité
        const swap = b <= 9 && Math.random() < 0.35;
        const left = swap ? b : a;
        const right = swap ? a : b;
        pool.push({
          a: left,
          b: right,
          answer: a * b,
          label: `${left} × ${right}`,
          key: `${Math.min(left, right)}x${Math.max(left, right)}`,
        });
      }
    }

    // Mélange de Fisher-Yates
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    this.deck = pool;
  }

  resetHistory() {
    this.lastAnswer = null;
    this.lastKey = null;
    this.rebuildDeck();
  }

  /**
   * Tire la prochaine multiplication en garantissant `answer !== this.lastAnswer`.
   * @returns {{ a: number, b: number, answer: number, label: string }}
   */
  nextProblem() {
    if (this.deck.length === 0) {
      this.rebuildDeck();
    }

    // Cherche la première carte du paquet dont le résultat diffère strictement du précédent
    let chosenIdx = this.deck.findIndex(
      (item) => item.answer !== this.lastAnswer && item.key !== this.lastKey
    );

    if (chosenIdx === -1) {
      this.rebuildDeck();
      chosenIdx = this.deck.findIndex((item) => item.answer !== this.lastAnswer);
    }

    if (chosenIdx === -1) {
      chosenIdx = 0;
    }

    const [picked] = this.deck.splice(chosenIdx, 1);
    this.lastAnswer = picked.answer;
    this.lastKey = picked.key;
    return picked;
  }
}
