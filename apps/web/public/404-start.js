// Only the generated 404 document uses this deferred, same-origin script.
// Keep the static heading and its working link independent of app startup.
(() => {
  const entry = document.currentScript.dataset.entry;
  // A missing URL already has working HTML. Avoid starting a full app
  // download for a redirect or an immediate exit to the directory.
  let pending;
  const start = () => {
    window.removeEventListener("pageshow", schedule);
    window.removeEventListener("pagehide", cancel);
    const app = document.createElement("script");
    app.type = "module";
    app.crossOrigin = "anonymous";
    app.src = entry;
    document.head.append(app);
  };
  const cancel = () => clearTimeout(pending);
  const schedule = () => {
    cancel();
    pending = setTimeout(start, 350);
  };
  window.addEventListener("pageshow", schedule);
  window.addEventListener("pagehide", cancel);
})();
