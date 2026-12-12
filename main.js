const dialog = document.querySelector("dialog");
const video = dialog.querySelector("video");
const chapters = [...dialog.querySelectorAll("[data-time]")];
const openPlayer = document.querySelector(".play");
function playAt(time) {
  // Keep the entire frame visible after choosing a chapter below the fold.
  dialog.scrollTop = 0;
  if (Number.isFinite(time)) video.currentTime = time;
  video.play().catch(() => {
    /* Native video controls remain available. */
  });
}
openPlayer.addEventListener("click", () => {
  if (!dialog.showModal) {
    location.href = video.src;
    return;
  }
  dialog.showModal();
  playAt(video.ended ? 0 : undefined);
});
dialog.querySelector("#close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  video.pause();
  openPlayer.focus({ preventScroll: true });
});
chapters.forEach((chapter) =>
  chapter.addEventListener("click", () => playAt(+chapter.dataset.time)),
);
function markChapter() {
  const current = chapters
    .filter((c) => video.currentTime >= +c.dataset.time)
    .pop();
  for (const c of chapters) {
    if (c === current) c.setAttribute("aria-current", "step");
    else c.removeAttribute("aria-current");
  }
}
video.addEventListener("timeupdate", markChapter);
markChapter();

const cells = [...document.querySelectorAll(".cell")];
const pins = [...document.querySelectorAll(".pin")];
const total = cells.length / 2;
let selected = 0;
function inspect(index) {
  selected = index;
  const first = cells[index],
    last = cells[index + total];
  const before = first.classList.contains("pass"),
    after = last.classList.contains("pass");
  cells.forEach((c) =>
    c.setAttribute("aria-pressed", String(+c.dataset.index === index)),
  );
  const tag = document.querySelector("#result");
  tag.classList.toggle("regression", !after);
  tag.textContent =
    before === after
      ? after
        ? "Still passing"
        : "Still failing"
      : after
        ? "Fixed"
        : "Regression";
  document.querySelector("#position").textContent = index + 1 + " / " + total;
  document.querySelector("#status").textContent =
    "Test " + (index + 1) + " of " + total + ". " + tag.textContent + ".";
  document.querySelector("#test-title").textContent = first.dataset.name;
  document.querySelector("#test-detail").textContent = first.dataset.reason;
}
cells.forEach((c) =>
  c.addEventListener("click", () => inspect(+c.dataset.index)),
);
pins.forEach((pin) =>
  pin.addEventListener("click", () => inspect(+pin.dataset.test)),
);

document.querySelectorAll("[data-delta]").forEach((button) => {
  button.addEventListener("click", () =>
    inspect((selected + +button.dataset.delta + total) % total),
  );
});
document.querySelector(".pairs").addEventListener("keydown", (event) => {
  const cell = event.target.closest(".cell");
  if (!cell || event.metaKey || event.altKey || event.ctrlKey) return;
  const current = +cell.dataset.index;
  const next = {
    ArrowRight: (current + 1) % total,
    ArrowLeft: (current + total - 1) % total,
    Home: 0,
    End: total - 1,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const start = cells.indexOf(cell) >= total ? total : 0;
  cells[start + next].focus();
  inspect(next);
});

// Decorative paired signals. Only the linked labels correspond to individual tests.
const canvas = document.querySelector(".signal canvas");
const ctx = canvas.getContext("2d");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
function drawWave(shift = 0) {
  const scale = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * scale);
  if (!w) return;
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = Math.round(w / 1.5);
  }
  ctx.setTransform(w / 720, 0, 0, w / 720, 0, 0);
  ctx.clearRect(0, 0, 721, 482);
  const gauss = (n) => Math.exp(-n * n);
  const green = ctx.createLinearGradient(25, 0, 724, 0);
  [
    [0, "#20ae9400"],
    [0.14, "#2ae5b99c"],
    [0.31, "#7dffe2"],
    [0.52, "#2de6bb"],
    [0.68, "#99ffeb"],
    [0.9, "#1abdad"],
    [1, "#19666200"],
  ].forEach((p) => green.addColorStop(...p));
  const red = ctx.createLinearGradient(236, 0, 700, 0);
  [
    [0, "#ac395800"],
    [0.24, "#e9595233"],
    [0.52, "#ff9a85"],
    [0.74, "#fc806a"],
    [1, "#df584800"],
  ].forEach((p) => red.addColorStop(...p));
  function plot(count, color, coral) {
    for (let row = 0; row < count; row++) {
      const v = row / (count - 1);
      ctx.beginPath();
      for (let x = 0; x <= 720; x += 2) {
        const u = x / 720;
        const amplitude = Math.sin(Math.PI * u);
        const z = shift * amplitude;
        let y;
        if (!coral) {
          y =
            276 +
            (v - 0.5) * (24 + 126 * amplitude) -
            (174 - 74 * v) * gauss((x - 230 - 132 * v + z) / 86) +
            (92 + 24 * v) * gauss((x - 362 - 52 * v - z) / 92) -
            (126 + 40 * v) * gauss((x - 574 + 102 * v + z) / 92) +
            18 * Math.sin(12 * u + 4.5 * v + z * 0.04) * amplitude;
        } else {
          y =
            271 +
            (v - 0.5) * 36 -
            (48 - 30 * v) * gauss((x - 325 + 85 * v) / 99) +
            (57 + 36 * v) * gauss((x - 434 - 107 * v - z) / 58) -
            (48 + 95 * v) * gauss((x - 552 - 75 * v + z) / 110);
        }
        if (!x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = coral ? 0.37 + 0.48 * v : 0.16 + 0.58 * (1 - v);
      ctx.lineWidth = coral ? 0.9 : 0.86;
      ctx.stroke();
    }
  }
  plot(54, green, false);
  plot(16, red, true);
  ctx.globalAlpha = 1;
}
let frameId,
  target = 0,
  phase = 0;
function paint() {
  phase += (target - phase) * 0.12;
  drawWave(phase);
  frameId =
    Math.abs(target - phase) > 0.15 ? requestAnimationFrame(paint) : null;
}
function nudge(value) {
  if (reduce.matches) return;
  target = value;
  if (!frameId) frameId = requestAnimationFrame(paint);
}
canvas.parentElement.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const box = canvas.getBoundingClientRect();
  nudge(((event.clientX - box.x) / box.width - 0.5) * 36);
});
canvas.parentElement.addEventListener("pointerleave", () => nudge(0));
new ResizeObserver(() => drawWave(phase)).observe(canvas);
drawWave();
