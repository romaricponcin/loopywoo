/* ═══════════════════════════════════════════════════════════════
   Loopywoo — worklet d'enregistrement (étape 3)
   Tourne sur le thread audio : quand la capture est active, chaque
   bloc d'échantillons (mono, canal 0) est transféré au thread
   principal sans copie (transfert de l'ArrayBuffer).
   ═══════════════════════════════════════════════════════════════ */

class ProcesseurEnregistreur extends AudioWorkletProcessor {
  constructor() {
    super();
    this.actif = false;
    this.port.onmessage = (evenement) => {
      if (evenement.data === "demarrer") this.actif = true;
      else if (evenement.data === "arreter") this.actif = false;
    };
  }

  process(entrees) {
    const canal = entrees[0]?.[0];
    if (this.actif && canal && canal.length > 0) {
      // Copie obligatoire : le tampon d'entrée est réutilisé par le moteur
      const bloc = new Float32Array(canal.length);
      bloc.set(canal);
      this.port.postMessage(bloc, [bloc.buffer]);
    }
    return true; // rester vivant même sans capture en cours
  }
}

registerProcessor("enregistreur", ProcesseurEnregistreur);
