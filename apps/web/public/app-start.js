// WebKit can miss the native load event on consecutive pages that start
// module preloads during parsing. Keep the initial document independent.
window.addEventListener("load", () => {
  const assets = document.getElementById("app-assets");
  const app = document.createElement("script");
  app.type = "module";
  app.crossOrigin = "anonymous";
  app.src = assets.content.querySelector('script[type="module"]').src;
  document.head.append(...assets.content.querySelectorAll("link"), app);
  assets.remove();
}, { once: true });
