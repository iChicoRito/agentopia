// Draws the app's own cursor art at the pointer: headless screenshots and screencasts never include the system cursor.
// The image and hotspot come from the computed CSS cursor of the element under the pointer (src/sandbox/cursors.css).
() => {
  const img = document.createElement("img");
  img.setAttribute("data-recording-cursor", "");
  Object.assign(img.style, { position: "fixed", left: "0px", top: "0px", zIndex: "2147483647", pointerEvents: "none", imageRendering: "pixelated", display: "none" });
  const parse = (c) => {
    const m = /url\("?([^")]+)"?\)\s*(-?\d+)?\s*(-?\d+)?/.exec(c || "");
    return m ? { src: m[1], hx: Number(m[2] || 0), hy: Number(m[3] || 0) } : null;
  };
  let last = null;
  const place = () => {
    if (!last) return;
    const [x, y] = last;
    const el = document.elementFromPoint(x, y);
    const p = parse(el ? getComputedStyle(el).cursor : "") ?? parse(getComputedStyle(document.documentElement).cursor);
    if (!p) {
      img.style.display = "none";
      return;
    }
    if (img.getAttribute("src") !== p.src) img.src = p.src;
    img.style.display = "block";
    img.style.transform = `translate(${x - p.hx}px, ${y - p.hy}px)`;
  };
  const track = (e) => {
    last = [e.clientX, e.clientY];
    place();
  };
  for (const type of ["mousemove", "pointermove", "pointerdown", "pointerup"]) window.addEventListener(type, track, true);
  const attach = () => document.body.appendChild(img);
  if (document.body) attach();
  else document.addEventListener("DOMContentLoaded", attach);
  // The cursor can change without a move (a tool switch): look again every frame.
  const tick = () => {
    place();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
