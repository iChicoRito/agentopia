import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./sandbox/cursors.css";

// A touchpad pinch arrives as Ctrl+wheel: the office canvases zoom on it, the window itself must not (prompt-10).
window.addEventListener("wheel", (e) => e.ctrlKey && e.preventDefault(), { passive: false });
// No WebView2 browser menu anywhere. Runs after React's root listener, so the app's own right-click menus still open.
window.addEventListener("contextmenu", (e) => e.preventDefault());

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
