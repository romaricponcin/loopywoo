/* ═══════════════════════════════════════════════════════════════
   Loopywoo — service worker

   Stratégie « réseau d'abord, cache en secours ». Deux raisons :

   1. En développement, on veut toujours la version fraîche des
      fichiers — un cache agressif ferait travailler sur du vieux code.
   2. Une fois installée, l'application doit s'ouvrir même si le
      serveur local n'est pas lancé : le cache prend alors le relais.
   ═══════════════════════════════════════════════════════════════ */

const CACHE = "loopywoo-v2";

const ESSENTIELS = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/main.js",
  "./js/audio-engine.js",
  "./js/transport.js",
  "./js/looper.js",
  "./js/metronome.js",
  "./js/drums.js",
  "./js/export-wav.js",
  "./js/tuner.js",
  "./js/latence.js",
  "./js/profils.js",
  "./worklets/recorder-worklet.js",
  "./manifest.webmanifest",
  "./icones/icone-192.png",
  "./icones/icone-512.png",
];

self.addEventListener("install", (evenement) => {
  evenement.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ESSENTIELS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evenement) => {
  evenement.waitUntil(
    caches
      .keys()
      .then((noms) =>
        Promise.all(noms.filter((nom) => nom !== CACHE).map((nom) => caches.delete(nom)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evenement) => {
  const requete = evenement.request;
  if (requete.method !== "GET") return;

  evenement.respondWith(
    // « no-cache » : on revalide toujours auprès du serveur. Sans cela, le
    // cache HTTP du navigateur peut resservir un ancien main.js pendant des
    // jours, et une modification du code semble ne jamais arriver.
    fetch(requete, { cache: "no-cache" })
      .then((reponse) => {
        // Copie silencieuse dans le cache pour la prochaine fois hors ligne
        if (reponse.ok) {
          const copie = reponse.clone();
          caches.open(CACHE).then((cache) => cache.put(requete, copie)).catch(() => {});
        }
        return reponse;
      })
      .catch(() =>
        caches.match(requete).then(
          (enCache) =>
            enCache ||
            caches.match("./index.html") // navigation hors ligne
        )
      )
  );
});
