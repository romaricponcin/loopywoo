/* ═══════════════════════════════════════════════════════════════
   Loopywoo — export WAV (étape 6)
   Mixage hors ligne des pistes actives puis encodage RIFF/PCM 16 bits.
   La durée du fichier est celle de la piste la plus longue : les pistes
   plus courtes y tournent autant de fois que nécessaire.
   ═══════════════════════════════════════════════════════════════ */

import { creerLimiteur } from "./audio-engine.js";

/**
 * Rend le mix des pistes que l'on entend dans un AudioBuffer : on exporte
 * ce qui sort des enceintes, mutes et solos compris.
 * @param {import("./looper.js").PisteBoucle[]} boucles
 * @returns {Promise<AudioBuffer|null>} null s'il n'y a rien à exporter
 */
export async function rendreMix(boucles) {
  const actives = boucles.filter((boucle) => boucle.audible);
  if (actives.length === 0) return null;

  const frequence = actives[0].tampon.sampleRate;
  const duree = Math.max(...actives.map((boucle) => boucle.duree));
  const longueur = Math.round(duree * frequence);

  const horsLigne = new OfflineAudioContext(1, longueur, frequence);
  const limiteur = creerLimiteur(horsLigne);
  limiteur.connect(horsLigne.destination);

  for (const boucle of actives) {
    const source = horsLigne.createBufferSource();
    source.buffer = boucle.tampon;
    source.loop = true; // les pistes courtes se répètent jusqu'au bout

    const gain = horsLigne.createGain();
    gain.gain.value = boucle.volume;

    source.connect(gain).connect(limiteur);
    source.start(0);
    source.stop(duree);
  }

  const mix = await horsLigne.startRendering();
  ramenerSousUn(mix);
  return mix;
}

/**
 * Le limiteur laisse passer les transitoires : sans ce garde-fou, les
 * crêtes au-dessus de 1 seraient écrêtées à l'encodage. Une simple
 * réduction de gain préserve la forme d'onde.
 */
function ramenerSousUn(tampon) {
  const donnees = tampon.getChannelData(0);
  let crete = 0;
  for (const echantillon of donnees) crete = Math.max(crete, Math.abs(echantillon));
  if (crete <= 1) return;
  const facteur = 1 / crete;
  for (let i = 0; i < donnees.length; i += 1) donnees[i] *= facteur;
}

/**
 * Encode un AudioBuffer en fichier WAV (PCM 16 bits).
 * @param {AudioBuffer} tampon
 * @returns {Blob}
 */
export function encoderWav(tampon) {
  const canaux = tampon.numberOfChannels;
  const frequence = tampon.sampleRate;
  const images = tampon.length;
  const octetsParEchantillon = 2;
  const alignementBloc = canaux * octetsParEchantillon;
  const tailleDonnees = images * alignementBloc;

  const vue = new DataView(new ArrayBuffer(44 + tailleDonnees));
  let position = 0;

  const ecrireTexte = (texte) => {
    for (let i = 0; i < texte.length; i += 1) {
      vue.setUint8(position, texte.charCodeAt(i));
      position += 1;
    }
  };
  const ecrire32 = (valeur) => {
    vue.setUint32(position, valeur, true);
    position += 4;
  };
  const ecrire16 = (valeur) => {
    vue.setUint16(position, valeur, true);
    position += 2;
  };

  ecrireTexte("RIFF");
  ecrire32(36 + tailleDonnees);
  ecrireTexte("WAVE");

  ecrireTexte("fmt ");
  ecrire32(16); // taille du bloc fmt
  ecrire16(1); // PCM non compressé
  ecrire16(canaux);
  ecrire32(frequence);
  ecrire32(frequence * alignementBloc); // octets par seconde
  ecrire16(alignementBloc);
  ecrire16(8 * octetsParEchantillon);

  ecrireTexte("data");
  ecrire32(tailleDonnees);

  const pistes = [];
  for (let c = 0; c < canaux; c += 1) pistes.push(tampon.getChannelData(c));

  for (let i = 0; i < images; i += 1) {
    for (let c = 0; c < canaux; c += 1) {
      const echantillon = Math.max(-1, Math.min(1, pistes[c][i]));
      // Asymétrie du PCM 16 bits : 32767 en positif, 32768 en négatif
      vue.setInt16(position, echantillon * (echantillon < 0 ? 32768 : 32767), true);
      position += 2;
    }
  }

  return new Blob([vue.buffer], { type: "audio/wav" });
}

/** Déclenche le téléchargement du blob sous le nom donné. */
export function telecharger(blob, nom) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}

/** Nom de fichier lisible : loopywoo-120bpm-2026-07-26-1432.wav */
export function nomFichier(tempo) {
  const maintenant = new Date();
  const deuxChiffres = (n) => String(n).padStart(2, "0");
  const date = [
    maintenant.getFullYear(),
    deuxChiffres(maintenant.getMonth() + 1),
    deuxChiffres(maintenant.getDate()),
  ].join("-");
  const heure = deuxChiffres(maintenant.getHours()) + deuxChiffres(maintenant.getMinutes());
  return `loopywoo-${Math.round(tempo)}bpm-${date}-${heure}.wav`;
}
