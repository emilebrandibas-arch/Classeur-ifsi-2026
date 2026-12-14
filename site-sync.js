/* Mise à jour automatique du classeur public : vérifie la version réellement déployée. */
(() => {
  "use strict";
  const current = window.__IFSI_RELEASE__ || window.__IFSI_RELEASE;
  if (!current || !current.sha) return;

  const script = document.currentScript;
  const manifestUrl = new URL("version.json", script ? script.src : document.baseURI);
  const currentTime = Date.parse(current.builtAt || "") || 0;
  let checking = false;
  const busy = () => !!document.querySelector("#modalLayer .modal, #ifsiAudioPanel") || ["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName);

  async function checkForPublishedUpdate() {
    if (checking || document.visibilityState === "hidden") return;
    checking = true;
    try {
      const url = new URL(manifestUrl.href);
      url.searchParams.set("nocache", String(Date.now()));
      const response = await fetch(url.href, {cache: "no-store"});
      if (!response.ok) return;
      const latest = await response.json();
      if (!latest.sha || latest.sha === current.sha) return;
      const latestTime = Date.parse(latest.builtAt || "") || 0;
      if (latestTime < currentTime) return;

      const reload = () => {
        // Évite une boucle pendant la propagation du cache de GitHub Pages.
        const storageKey = "ifsi-autorefresh-" + latest.sha;
        try {
          const last = Number(sessionStorage.getItem(storageKey) || "0");
          if (Date.now() - last < 120000) return;
          sessionStorage.setItem(storageKey, String(Date.now()));
        } catch (_) {}
        const next = new URL(window.location.href);
        next.searchParams.set("ifsi_version", latest.sha.slice(0, 12));
        next.searchParams.set("ifsi_refresh", String(Date.now()));
        window.location.replace(next.href);
      };
      if (!busy()) { reload(); return; }
      // Ne pas fermer un lexique, un quiz ou une lecture en cours sans prévenir.
      if (!document.getElementById("ifsi-update-ready")) {
        const button = document.createElement("button");
        button.id = "ifsi-update-ready";
        button.type = "button";
        button.className = "pill";
        button.style.cssText = "position:fixed;bottom:12px;right:12px;z-index:60;box-shadow:0 2px 9px #0003";
        button.textContent = "Actualiser le classeur";
        document.body.append(button);
      }
      document.getElementById("ifsi-update-ready").onclick = reload;
    } catch (_) {
      // Hors connexion : la version déjà affichée reste lisible.
    } finally {
      checking = false;
    }
  }

  setTimeout(checkForPublishedUpdate, 2000);
  setInterval(checkForPublishedUpdate, 30000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForPublishedUpdate();
  });
  window.addEventListener("focus", checkForPublishedUpdate);
})();
