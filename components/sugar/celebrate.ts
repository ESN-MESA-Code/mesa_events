// The send moment: the note folds into a little card and flies to the Sugar
// item of the navigation, with a burst of ESN-coloured confetti where it
// left. Plain DOM and the CSS animations in app/globals.css (no library);
// nothing at all with prefers-reduced-motion. Browser only.

const COLOURS = ["#EC008C", "#00AEEF", "#F47B20", "#7AC143", "#A9A6F5", "#2E3192"];

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The visible Sugar link (header bar on wide screens, tab bar on phones). */
function sugarTarget(): DOMRect | null {
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href="/sugar"]')) {
    const r = a.getBoundingClientRect();
    if (r.width && r.height && getComputedStyle(a).visibility !== "hidden") return r;
  }
  return null;
}

function layer(): HTMLDivElement {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;overflow:hidden";
  document.body.appendChild(el);
  return el;
}

/** A burst of confetti at (x, y) in viewport pixels. */
export function burst(x: number, y: number, pieces = 22): void {
  if (typeof window === "undefined" || reducedMotion()) return;
  const root = layer();
  const box = document.createElement("div");
  box.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0`;
  root.appendChild(box);
  for (let i = 0; i < pieces; i++) {
    const p = document.createElement("span");
    p.className = "sugar-burst-piece";
    const angle = (Math.PI * 2 * i) / pieces + Math.random() * 0.5;
    const dist = 50 + Math.random() * 70;
    p.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    p.style.setProperty("--dy", `${Math.sin(angle) * dist - 20}px`);
    p.style.setProperty("--spin", `${Math.round(Math.random() * 540 - 270)}deg`);
    p.style.setProperty("--delay", `${Math.round(Math.random() * 80)}ms`);
    p.style.background = COLOURS[i % COLOURS.length]!;
    if (i % 3 === 0) p.style.borderRadius = "50%";
    if (i % 4 === 1) p.style.width = "4px";
    box.appendChild(p);
  }
  setTimeout(() => root.remove(), 1200);
}

/** The note flies from `from` (the Send button or the form) to the board, then confetti. */
export function celebrateSend(from: DOMRect | null, tint = "#FBE3F1"): void {
  if (typeof window === "undefined" || reducedMotion()) return;
  const start = from ?? new DOMRect(window.innerWidth / 2 - 80, window.innerHeight / 2 - 50, 160, 100);
  const cx = start.left + start.width / 2;
  const cy = start.top + start.height / 2;
  burst(cx, cy);
  const target = sugarTarget();
  const tx = target ? target.left + target.width / 2 : window.innerWidth - 40;
  const ty = target ? target.top + target.height / 2 : window.innerHeight - 40;
  const root = layer();
  const note = document.createElement("div");
  note.className = "sugar-fly";
  note.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:150px;height:96px;border-radius:14px;background:${tint};box-shadow:0 10px 24px rgb(29 27 58 / .25)`;
  note.style.setProperty("--fly-x", `${tx - cx}px`);
  note.style.setProperty("--fly-y", `${ty - cy}px`);
  // Three "lines of handwriting" and a heart.
  note.innerHTML =
    '<div style="position:absolute;left:16px;right:30px;top:22px;height:5px;border-radius:3px;background:rgb(29 27 58 / .22)"></div>' +
    '<div style="position:absolute;left:16px;right:46px;top:38px;height:5px;border-radius:3px;background:rgb(29 27 58 / .16)"></div>' +
    '<div style="position:absolute;left:16px;right:60px;top:54px;height:5px;border-radius:3px;background:rgb(29 27 58 / .12)"></div>' +
    '<svg viewBox="0 0 24 24" width="22" height="22" style="position:absolute;right:12px;bottom:10px" fill="#EC008C"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/></svg>';
  root.appendChild(note);
  setTimeout(() => {
    burst(tx, ty, 12);
    root.remove();
  }, 880);
}
