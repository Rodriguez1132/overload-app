import React from "react";
import ReactDOM from "react-dom/client";
import "./storage-shim.js";
import "./index.css";
import App from "./App.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Offline use and updates (public/sw.js). A new version downloads in the background, then the app reloads
// into it: right away if you haven't touched anything since opening, otherwise next time you come back.
if ("serviceWorker" in navigator) {
  if (import.meta.env.DEV) {
    // No offline copy in development: it would show old code.
    navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister()));
    window.caches?.keys().then((keys) => keys.filter((k) => k.startsWith("overload-")).forEach((k) => caches.delete(k)));
  } else {
    const sw = navigator.serviceWorker;
    let reg, touched = false, updating = false;
    const applyUpdate = () => {
      if (!reg?.waiting || !sw.controller || touched || updating || document.querySelector("[role=dialog]")) return;
      updating = true;
      reg.waiting.postMessage("activate");
    };
    for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => { touched = true; }, { capture: true, passive: true });
    sw.addEventListener("controllerchange", () => { if (updating) window.location.reload(); });
    // iPhone home-screen apps are often resumed rather than reloaded, so check again on every return.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      touched = false;
      applyUpdate();
      reg?.update().catch(() => {}); // offline
    });
    sw.register(import.meta.env.BASE_URL + "sw.js", { updateViaCache: "none" }).then((r) => {
      reg = r;
      applyUpdate();
      const watch = (worker) => worker?.addEventListener("statechange", () => { if (worker.state === "installed") applyUpdate(); });
      watch(r.installing);
      r.addEventListener("updatefound", () => watch(r.installing));
    }).catch(() => {});
  }
}
