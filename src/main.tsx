import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./sandbox/cursors.css";

// A touchpad pinch arrives as Ctrl+wheel: the office canvases zoom on it, the window itself must not (prompt-10).
window.addEventListener("wheel", (e) => e.ctrlKey && e.preventDefault(), { passive: false });

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
