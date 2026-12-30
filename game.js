const { species, trees } = TREE_DATA;
const bytes = Uint8Array.from(atob(TREE_DATA.points), (c) => c.charCodeAt(0));
const TRUE = 0, PREDICTED = 1, CONFIDENCE = 2, HEIGHT = 3, OFFSET = 4, COUNT = 5;

/* Drawing: points turn around the trunk and are coloured by height. The camera looks down a little. */
const canvas = document.getElementById("tree");
const pen = canvas.getContext("2d");
const RAMP = [[92, 76, 176], [58, 124, 196], [52, 184, 166], [132, 208, 104], [242, 220, 93]];
const COLOURS = Array.from({ length: 256 }, (_, z) => {
  const at = (z / 255) * (RAMP.length - 1), i = Math.min(Math.floor(at), RAMP.length - 2), f = at - i;
  return RAMP[i].map((c, k) => Math.round(c + (RAMP[i + 1][k] - c) * f)).join(",");
});
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TILT = 0.24, UP = Math.cos(TILT), DOWN = Math.sin(TILT);
/* Rings of dots mark the ground, because a drone sees little of the trunk. */
const GROUND = [0.08, 0.16, 0.24, 0.32].flatMap((radius) => {
  const dots = Math.round(radius * 300);
  return Array.from({ length: dots }, (_, i) => [radius * Math.cos((i / dots) * 2 * Math.PI), radius * Math.sin((i / dots) * 2 * Math.PI)]);
});
let angle = 0.6, dragging = false, lastX = 0, current;

function draw() {
  const ratio = devicePixelRatio || 1, w = canvas.clientWidth * ratio, h = canvas.clientHeight * ratio;
  if (canvas.width !== Math.round(w) || canvas.height !== Math.round(h)) { canvas.width = Math.round(w); canvas.height = Math.round(h); }
  pen.clearRect(0, 0, w, h);
  const size = h * 0.88, dot = 2.3 * ratio, floor = h * 0.91, cos = Math.cos(angle), sin = Math.sin(angle);
  const place = (x, y, z) => {
    const depth = x * sin + y * cos;
    return [w / 2 + (x * cos - y * sin) * size, floor - (z * UP + depth * DOWN) * size, depth];
  };
  for (const [x, y] of GROUND) {
    const [left, top, depth] = place(x, y, 0);
    pen.fillStyle = `rgba(140,128,214,${(0.5 - depth).toFixed(2)})`;
    pen.fillRect(left, top, dot * 0.8, dot * 0.8);
  }
  const end = current[OFFSET] + current[COUNT] * 3;
  for (let i = current[OFFSET]; i < end; i += 3) {
    const [left, top, depth] = place(bytes[i] / 255 - 0.5, bytes[i + 1] / 255 - 0.5, bytes[i + 2] / 255);
    pen.fillStyle = `rgba(${COLOURS[bytes[i + 2]]},${(0.78 - depth).toFixed(2)})`;
    pen.fillRect(left, top, dot, dot);
  }
}
let lastTime;
function spin(time) {
  if (!dragging && lastTime) angle += (time - lastTime) * 0.00035;
  lastTime = time;
  draw();
  requestAnimationFrame(spin);
}
canvas.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { if (dragging) { angle += (e.clientX - lastX) * 0.01; lastX = e.clientX; draw(); } });
for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => { dragging = false; });
canvas.addEventListener("keydown", (e) => {
  const step = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key];
  if (step) { angle += step; draw(); e.preventDefault(); }
});
addEventListener("resize", draw);

/* The game: every test tree once, in random order. */
const verdict = document.getElementById("verdict"), choices = document.getElementById("choices");
const order = trees.map((_, i) => i);
for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
let turn = -1, yours = 0, model = 0;

const buttons = species.map((name, i) => {
  const button = document.createElement("button");
  button.textContent = name;
  button.onclick = () => answer(i);
  choices.append(button);
  return button;
});

function next() {
  turn = (turn + 1) % order.length;
  current = trees[order[turn]];
  document.getElementById("height").textContent = `${current[HEIGHT]} m tall. Drag to turn it.`;
  verdict.replaceChildren();
  choices.hidden = false;
  draw();
}
const mark = (guess) => { const s = document.createElement("span"); s.className = guess === current[TRUE] ? "right" : "wrong"; s.textContent = species[guess]; return s; };
function answer(guess) {
  choices.hidden = true;
  yours += guess === current[TRUE];
  model += current[PREDICTED] === current[TRUE];
  const result = document.createElement("p"), score = document.createElement("p"), button = document.createElement("button");
  result.append(`It’s ${/^A/.test(species[current[TRUE]]) ? "an" : "a"} ${species[current[TRUE]].toLowerCase()}. You said `, mark(guess), ", the model said ", mark(current[PREDICTED]), ` (${Math.round(current[CONFIDENCE] * 100)}% sure).`);
  score.textContent = `Score: you ${yours}, model ${model}, out of ${turn + 1}.`;
  button.className = "next"; button.textContent = "Next tree"; button.onclick = () => { next(); buttons[0].focus({ preventScroll: true }); };
  verdict.replaceChildren(result, score, button);
  button.focus({ preventScroll: true });
}

/* The table of mistakes, counted from the same predictions the game uses. */
const counts = species.map(() => species.map(() => 0));
for (const t of trees) counts[t[TRUE]][t[PREDICTED]]++;
const table = document.getElementById("matrix"), head = table.createTHead().insertRow(), body = table.createTBody();
const header = (text, scope) => { const th = document.createElement("th"); th.scope = scope; th.textContent = text; return th; };
head.append(document.createElement("td"), ...species.map((s) => header(s, "col")));
head.firstChild.style.background = "none";
counts.forEach((row, i) => {
  const tr = body.insertRow(), total = row.reduce((a, b) => a + b);
  tr.append(header(species[i], "row"));
  row.forEach((n, j) => {
    const td = tr.insertCell();
    td.textContent = n || "";
    if (n) { td.className = i === j ? "hit" : "miss"; td.style.setProperty("--share", `${Math.round((n / total) * 70)}%`); }
  });
});

next();
if (!still) requestAnimationFrame(spin);
