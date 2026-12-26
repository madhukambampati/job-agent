// Only the generated 404 document uses this deferred, same-origin script.
// Keep the static heading and its working link independent of app startup.
(() => {
  const entry = document.currentScript.dataset.entry;
  window.addEventListener("load", () => {
    const app = document.createElement("script");
    app.type = "module";
    app.crossOrigin = "anonymous";
    app.src = entry;
    document.head.append(app);
  }, { once: true });
})();
