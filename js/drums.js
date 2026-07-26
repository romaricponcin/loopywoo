/* ═══════════════════════════════════════════════════════════════
   Loopywoo — percussions (étape 5)
   Les huit sons sont synthétisés une fois pour toutes dans des
   AudioBuffer au démarrage : le jeu en direct et le rendu dans les
   boucles utilisent exactement le même son.

   Pour passer à des samples WAV dans samples/ plus tard, seule
   `precharger()` change — `jouer()` et `tampon()` ne bougent pas.
   ═══════════════════════════════════════════════════════════════ */

export const SONS = [
  "kick",
  "snare",
  "hihat-ferme",
  "hihat-ouvert",
  "clap",
  "shaker",
  "tom",
  "cowbell",
];

/** Durée de rendu de chaque son, en secondes. */
const DUREES = {
  kick: 0.45,
  snare: 0.25,
  "hihat-ferme": 0.08,
  "hihat-ouvert": 0.4,
  clap: 0.3,
  shaker: 0.1,
  tom: 0.4,
  cowbell: 0.35,
};

/**
 * Crête visée après rendu. Les recettes ne produisent pas des niveaux
 * comparables : on les normalise pour obtenir un kit équilibré, et pour
 * qu'aucun son ne sature à lui seul.
 */
const NIVEAUX = {
  kick: 0.9,
  snare: 0.75,
  "hihat-ferme": 0.45,
  "hihat-ouvert": 0.4,
  clap: 0.65,
  shaker: 0.35,
  tom: 0.8,
  cowbell: 0.55,
};

/* ── Briques de synthèse ─────────────────────────────────────── */

function bruit(contexte, duree) {
  const tampon = contexte.createBuffer(1, Math.ceil(duree * contexte.sampleRate), contexte.sampleRate);
  const donnees = tampon.getChannelData(0);
  for (let i = 0; i < donnees.length; i += 1) donnees[i] = Math.random() * 2 - 1;
  const source = contexte.createBufferSource();
  source.buffer = tampon;
  return source;
}

function enveloppe(contexte, debut, duree, niveau = 1, attaque = 0.001) {
  const gain = contexte.createGain();
  gain.gain.setValueAtTime(0.0001, debut);
  gain.gain.exponentialRampToValueAtTime(niveau, debut + attaque);
  gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
  return gain;
}

/* ── Recettes ────────────────────────────────────────────────── */

const RECETTES = {
  kick(contexte) {
    const osc = contexte.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(130, 0);
    osc.frequency.exponentialRampToValueAtTime(45, 0.11);
    const g = enveloppe(contexte, 0, 0.42, 1);
    osc.connect(g).connect(contexte.destination);
    osc.start(0);
    osc.stop(0.45);
  },

  snare(contexte) {
    const souffle = bruit(contexte, 0.25);
    const passeHaut = contexte.createBiquadFilter();
    passeHaut.type = "highpass";
    passeHaut.frequency.value = 1200;
    souffle.connect(passeHaut).connect(enveloppe(contexte, 0, 0.2, 0.7)).connect(contexte.destination);
    souffle.start(0);

    const corps = contexte.createOscillator();
    corps.type = "triangle";
    corps.frequency.setValueAtTime(190, 0);
    corps.frequency.exponentialRampToValueAtTime(120, 0.1);
    corps.connect(enveloppe(contexte, 0, 0.11, 0.5)).connect(contexte.destination);
    corps.start(0);
    corps.stop(0.25);
  },

  "hihat-ferme"(contexte) {
    const souffle = bruit(contexte, 0.08);
    const passeHaut = contexte.createBiquadFilter();
    passeHaut.type = "highpass";
    passeHaut.frequency.value = 7000;
    souffle.connect(passeHaut).connect(enveloppe(contexte, 0, 0.05, 0.5)).connect(contexte.destination);
    souffle.start(0);
  },

  "hihat-ouvert"(contexte) {
    const souffle = bruit(contexte, 0.4);
    const passeHaut = contexte.createBiquadFilter();
    passeHaut.type = "highpass";
    passeHaut.frequency.value = 6500;
    souffle.connect(passeHaut).connect(enveloppe(contexte, 0, 0.35, 0.45)).connect(contexte.destination);
    souffle.start(0);
  },

  clap(contexte) {
    // Trois rafales rapprochées puis une queue : le geste d'un applaudissement
    const passeBande = contexte.createBiquadFilter();
    passeBande.type = "bandpass";
    passeBande.frequency.value = 1400;
    passeBande.Q.value = 1.2;
    passeBande.connect(contexte.destination);

    [0, 0.011, 0.022].forEach((depart) => {
      const souffle = bruit(contexte, 0.03);
      souffle.connect(enveloppe(contexte, depart, 0.025, 0.6)).connect(passeBande);
      souffle.start(depart);
    });
    const queue = bruit(contexte, 0.25);
    queue.connect(enveloppe(contexte, 0.03, 0.22, 0.35)).connect(passeBande);
    queue.start(0.03);
  },

  shaker(contexte) {
    const souffle = bruit(contexte, 0.1);
    const passeBande = contexte.createBiquadFilter();
    passeBande.type = "bandpass";
    passeBande.frequency.value = 6000;
    passeBande.Q.value = 1.5;
    souffle
      .connect(passeBande)
      .connect(enveloppe(contexte, 0, 0.07, 0.4, 0.008))
      .connect(contexte.destination);
    souffle.start(0);
  },

  tom(contexte) {
    const osc = contexte.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, 0);
    osc.frequency.exponentialRampToValueAtTime(110, 0.22);
    osc.connect(enveloppe(contexte, 0, 0.35, 0.9)).connect(contexte.destination);
    osc.start(0);
    osc.stop(0.4);

    const souffle = bruit(contexte, 0.05);
    souffle.connect(enveloppe(contexte, 0, 0.03, 0.15)).connect(contexte.destination);
    souffle.start(0);
  },

  cowbell(contexte) {
    const passeBande = contexte.createBiquadFilter();
    passeBande.type = "bandpass";
    passeBande.frequency.value = 2640;
    passeBande.Q.value = 1.8;
    const g = enveloppe(contexte, 0, 0.3, 0.5);
    passeBande.connect(g).connect(contexte.destination);

    [540, 800].forEach((frequence) => {
      const osc = contexte.createOscillator();
      osc.type = "square";
      osc.frequency.value = frequence;
      osc.connect(passeBande);
      osc.start(0);
      osc.stop(0.35);
    });
  },
};

/** Met le tampon à la crête voulue, en place. */
function normaliser(tampon, cible) {
  const donnees = tampon.getChannelData(0);
  let crete = 0;
  for (const echantillon of donnees) crete = Math.max(crete, Math.abs(echantillon));
  if (crete === 0) return;
  const facteur = cible / crete;
  for (let i = 0; i < donnees.length; i += 1) donnees[i] *= facteur;
}

/* ── Boîte à rythmes ─────────────────────────────────────────── */

export class BoiteARythmes {
  /**
   * @param {AudioContext} contexte
   * @param {AudioNode} destination bus de sortie du moteur
   */
  constructor(contexte, destination) {
    this.contexte = contexte;
    this.destination = destination;
    this.tampons = new Map();
  }

  /** Rend les huit sons hors ligne. À appeler une fois au démarrage. */
  async precharger() {
    await Promise.all(
      SONS.map(async (nom) => {
        const duree = DUREES[nom];
        const horsLigne = new OfflineAudioContext(
          1,
          Math.ceil(duree * this.contexte.sampleRate),
          this.contexte.sampleRate
        );
        RECETTES[nom](horsLigne);
        const tampon = await horsLigne.startRendering();
        normaliser(tampon, NIVEAUX[nom]);
        this.tampons.set(nom, tampon);
      })
    );
  }

  tampon(nom) {
    return this.tampons.get(nom) ?? null;
  }

  /** @param {number} [temps] instant de déclenchement, par défaut maintenant */
  jouer(nom, temps = this.contexte.currentTime) {
    const tampon = this.tampon(nom);
    if (!tampon) return;
    const source = this.contexte.createBufferSource();
    source.buffer = tampon;
    source.connect(this.destination);
    source.start(temps);
  }
}
