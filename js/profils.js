/* ═══════════════════════════════════════════════════════════════
   Loopywoo — profils de réglages

   Un profil rassemble tout ce qui se règle une fois pour toutes :
   ambiance, compensation de latence, volumes, seuil de déclenchement,
   mode de départ, tempo, signature, longueur de boucle, et le nom du
   périphérique d'entrée.

   Ce que le profil NE contient pas : le contenu des boucles, les
   volumes de piste et les mutes/solos — ce sont des choix musicaux
   du moment, pas des préférences.

   Tout tient dans une seule clé de stockage, ce qui rend l'export et
   l'import triviaux. Les réglages enregistrés avant l'arrivée des
   profils sont récupérés au premier lancement.
   ═══════════════════════════════════════════════════════════════ */

const CLE = "loopywoo-profils";
const VERSION = 1;

/** Anciennes clés, lues une seule fois pour ne rien perdre. */
const CLES_HISTORIQUES = {
  theme: "loopywoo-theme",
  latenceMs: "loopywoo-latence",
  volumeGeneral: "loopywoo-volume-general",
  volumeMetronome: "loopywoo-volume-metronome",
  seuil: "loopywoo-seuil",
  depart: "loopywoo-depart",
};

export const REGLAGES_PAR_DEFAUT = {
  theme: "funk",
  latenceMs: 0,
  volumeGeneral: 100,
  volumeMetronome: 50,
  seuil: 3,
  depart: "immediat",
  mode: "quantifie",
  tempo: 120,
  signature: 4,
  mesures: 4,
  peripherique: null, // libellé, pas identifiant : plus stable d'une session à l'autre
};

function lireStockage() {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const donnees = JSON.parse(brut);
    if (!donnees || typeof donnees !== "object" || !donnees.profils) return null;
    return donnees;
  } catch {
    return null; // stockage illisible : on repart proprement
  }
}

function ecrireStockage(donnees) {
  try {
    localStorage.setItem(CLE, JSON.stringify(donnees));
    return true;
  } catch {
    return false; // navigation privée, quota : on continue sans persister
  }
}

/** Récupère les réglages enregistrés avant l'arrivée des profils. */
function recupererHistorique() {
  const reglages = { ...REGLAGES_PAR_DEFAUT };
  let trouve = false;
  for (const [champ, cle] of Object.entries(CLES_HISTORIQUES)) {
    const valeur = localStorage.getItem(cle);
    if (valeur === null) continue;
    trouve = true;
    reglages[champ] =
      typeof REGLAGES_PAR_DEFAUT[champ] === "number" ? Number(valeur) : valeur;
  }
  return trouve ? reglages : null;
}

/** Ne garde que les champs connus : un import bricolé ne casse rien. */
export function assainir(reglages) {
  const propre = { ...REGLAGES_PAR_DEFAUT };
  if (!reglages || typeof reglages !== "object") return propre;
  for (const champ of Object.keys(REGLAGES_PAR_DEFAUT)) {
    if (!(champ in reglages)) continue;
    const valeur = reglages[champ];
    const attendu = typeof REGLAGES_PAR_DEFAUT[champ];
    if (attendu === "number") {
      const nombre = Number(valeur);
      if (Number.isFinite(nombre)) propre[champ] = nombre;
    } else if (valeur === null || typeof valeur === "string") {
      propre[champ] = valeur;
    }
  }
  return propre;
}

export class Profils {
  constructor() {
    const stockage = lireStockage();
    if (stockage) {
      this.profils = stockage.profils;
      this.actif = stockage.actif in this.profils ? stockage.actif : Object.keys(this.profils)[0];
    } else {
      const historique = recupererHistorique();
      this.profils = { "Mes réglages": historique ?? { ...REGLAGES_PAR_DEFAUT } };
      this.actif = "Mes réglages";
      this._enregistrer();
    }
  }

  get noms() {
    return Object.keys(this.profils).sort((a, b) => a.localeCompare(b, "fr"));
  }

  get reglagesActifs() {
    return assainir(this.profils[this.actif]);
  }

  _enregistrer() {
    return ecrireStockage({ version: VERSION, actif: this.actif, profils: this.profils });
  }

  /** Écrit des réglages dans un profil (créé au besoin) et l'active. */
  enregistrer(nom, reglages) {
    const propre = (nom ?? "").trim();
    if (!propre) return false;
    this.profils[propre] = assainir(reglages);
    this.actif = propre;
    return this._enregistrer();
  }

  activer(nom) {
    if (!(nom in this.profils)) return false;
    this.actif = nom;
    this._enregistrer();
    return true;
  }

  /** Le dernier profil ne peut pas être supprimé : il faut bien des réglages. */
  supprimer(nom) {
    if (!(nom in this.profils) || this.noms.length <= 1) return false;
    delete this.profils[nom];
    if (this.actif === nom) this.actif = this.noms[0];
    this._enregistrer();
    return true;
  }

  /** Contenu du fichier de sauvegarde. */
  exporter() {
    return JSON.stringify(
      { application: "Loopywoo", version: VERSION, actif: this.actif, profils: this.profils },
      null,
      2
    );
  }

  /**
   * Fusionne une sauvegarde : les profils importés s'ajoutent, ceux qui
   * portent un nom déjà pris reçoivent un suffixe plutôt que d'écraser.
   * @returns {{importes: string[]}|null} null si le fichier est inexploitable
   */
  importer(texte) {
    let donnees;
    try {
      donnees = JSON.parse(texte);
    } catch {
      return null;
    }
    if (!donnees || typeof donnees.profils !== "object" || donnees.profils === null) return null;

    const importes = [];
    for (const [nom, reglages] of Object.entries(donnees.profils)) {
      let cible = String(nom).trim() || "Sans nom";
      if (cible in this.profils) {
        let suffixe = 2;
        while (`${cible} (${suffixe})` in this.profils) suffixe += 1;
        cible = `${cible} (${suffixe})`;
      }
      this.profils[cible] = assainir(reglages);
      importes.push(cible);
    }
    if (importes.length === 0) return null;
    this.actif = importes[0];
    this._enregistrer();
    return { importes };
  }
}

/** Nom de fichier de sauvegarde, daté. */
export function nomSauvegarde() {
  const m = new Date();
  const deux = (n) => String(n).padStart(2, "0");
  return `loopywoo-profils-${m.getFullYear()}-${deux(m.getMonth() + 1)}-${deux(m.getDate())}.json`;
}
