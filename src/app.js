const STORAGE_KEY = "infinite-canvas-platform.board.v1";

const canvas = document.querySelector("#canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const stage = document.querySelector("#stage");
const minimap = document.querySelector("#minimap");
const miniCtx = minimap.getContext("2d");
const textEditor = document.querySelector("#textEditor");
const selectionBox = document.querySelector("#selectionBox");
const fileInput = document.querySelector("#fileInput");

const els = {
  boardTitle: document.querySelector("#boardTitle"),
  saveState: document.querySelector("#saveState"),
  activeToolLabel: document.querySelector("#activeToolLabel"),
  pointerLabel: document.querySelector("#pointerLabel"),
  objectCountLabel: document.querySelector("#objectCountLabel"),
  historyLabel: document.querySelector("#historyLabel"),
  viewportBadge: document.querySelector("#viewportBadge"),
  selectionSummary: document.querySelector("#selectionSummary"),
  layersList: document.querySelector("#layersList"),
  fillInput: document.querySelector("#fillInput"),
  strokeInput: document.querySelector("#strokeInput"),
  strokeWidthInput: document.querySelector("#strokeWidthInput"),
  strokeWidthOutput: document.querySelector("#strokeWidthOutput"),
  opacityInput: document.querySelector("#opacityInput"),
  opacityOutput: document.querySelector("#opacityOutput"),
  fontSizeInput: document.querySelector("#fontSizeInput"),
  fontSizeOutput: document.querySelector("#fontSizeOutput"),
  gridToggle: document.querySelector("#gridToggle"),
  snapToggle: document.querySelector("#snapToggle"),
  gridSizeInput: document.querySelector("#gridSizeInput"),
  gridSizeOutput: document.querySelector("#gridSizeOutput"),
  zoomResetBtn: document.querySelector("#zoomResetBtn")
};

const shapeTools = new Set([
  "rect",
  "roundrect",
  "ellipse",
  "diamond",
  "sticky",
  "text",
  "database",
  "cloud",
  "server",
  "swimlane"
]);

const state = {
  board: loadBoard(),
  tool: "select",
  pointer: { screen: { x: 0, y: 0 }, world: { x: 0, y: 0 } },
  selectedIds: [],
  hoverId: null,
  drag: null,
  undoStack: [],
  redoStack: [],
  historyOpen: false,
  dirty: false,
  saveTimer: null,
  clipboard: [],
  spaceDown: false,
  imageCache: new Map(),
  defaultStyle: {
    fill: "#ffffff",
    stroke: "#252a32",
    strokeWidth: 2,
    opacity: 1,
    fontSize: 18,
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    shadow: true
  }
};

function uid(prefix = "el") {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
}

function defaultBoard() {
  const createdAt = new Date().toISOString();
  const elements = [
    {
      id: uid("note"),
      type: "sticky",
      x: -180,
      y: -120,
      w: 240,
      h: 150,
      rotation: -2,
      text: "Phase 1\nFast local canvas\nPolished editing loop",
      style: {
        fill: "#fff2b8",
        stroke: "#d5a92f",
        strokeWidth: 2,
        opacity: 1,
        fontSize: 18,
        shadow: true
      }
    },
    {
      id: uid("rect"),
      type: "roundrect",
      x: 160,
      y: -130,
      w: 260,
      h: 118,
      rotation: 0,
      text: "Canvas Engine",
      style: {
        fill: "#c9f3ed",
        stroke: "#008a8a",
        strokeWidth: 2,
        opacity: 1,
        fontSize: 20,
        shadow: true
      }
    },
    {
      id: uid("db"),
      type: "database",
      x: 170,
      y: 78,
      w: 230,
      h: 150,
      rotation: 0,
      text: "Local Board Store",
      style: {
        fill: "#dce6ff",
        stroke: "#4863b4",
        strokeWidth: 2,
        opacity: 1,
        fontSize: 18,
        shadow: true
      }
    }
  ];

  elements.push({
    id: uid("arrow"),
    type: "arrow",
    x1: 60,
    y1: -48,
    x2: 160,
    y2: -72,
    text: "render loop",
    style: {
      fill: "#ffffff",
      stroke: "#252a32",
      strokeWidth: 2,
      opacity: 1,
      fontSize: 13,
      shadow: false,
      dash: []
    }
  });

  elements.push({
    id: uid("arrow"),
    type: "arrow",
    x1: 285,
    y1: -12,
    x2: 285,
    y2: 78,
    text: "autosave",
    style: {
      fill: "#ffffff",
      stroke: "#252a32",
      strokeWidth: 2,
      opacity: 1,
      fontSize: 13,
      shadow: false,
      dash: [10, 8]
    }
  });

  return {
    id: uid("board"),
    title: "Systems thinking board",
    createdAt,
    updatedAt: createdAt,
    viewport: { x: 0, y: 0, scale: 1 },
    settings: {
      grid: true,
      gridType: "dot",
      gridSize: 32,
      snap: true
    },
    elements
  };
}

function loadBoard() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultBoard();
    const parsed = JSON.parse(raw);
    return normalizeBoard(parsed);
  } catch {
    return defaultBoard();
  }
}

function normalizeBoard(board) {
  const fallback = defaultBoard();
  return {
    ...fallback,
    ...board,
    viewport: { ...fallback.viewport, ...(board.viewport || {}) },
    settings: { ...fallback.settings, ...(board.settings || {}) },
    elements: Array.isArray(board.elements) ? board.elements.map(normalizeElement) : fallback.elements
  };
}

function normalizeElement(el) {
  const style = {
    fill: "#ffffff",
    stroke: "#252a32",
    strokeWidth: 2,
    opacity: 1,
    fontSize: 18,
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    shadow: false,
    ...(el.style || {})
  };
  if (el.type === "arrow") {
    return {
      id: el.id || uid("arrow"),
      type: "arrow",
      x1: Number(el.x1 || 0),
      y1: Number(el.y1 || 0),
      x2: Number(el.x2 || 160),
      y2: Number(el.y2 || 0),
      text: el.text || "",
      locked: Boolean(el.locked),
      hidden: Boolean(el.hidden),
      style
    };
  }
  return {
    id: el.id || uid(el.type || "el"),
    type: el.type || "rect",
    x: Number(el.x || 0),
    y: Number(el.y || 0),
    w: Math.max(10, Number(el.w || 120)),
    h: Math.max(10, Number(el.h || 80)),
    rotation: Number(el.rotation || 0),
    text: el.text || "",
    src: el.src || "",
    locked: Boolean(el.locked),
    hidden: Boolean(el.hidden),
    style
  };
}

function serializeBoard() {
  return JSON.stringify(
    {
      ...state.board,
      updatedAt: new Date().toISOString()
    },
    null,
    2
  );
}

function scheduleSave() {
  state.dirty = true;
  els.saveState.textContent = "Saving";
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveNow, 220);
}

function saveNow() {
  state.board.updatedAt = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.board));
  state.dirty = false;
  els.saveState.textContent = "Saved";
  updateUi();
}

function snapshot() {
  return JSON.stringify({
    title: state.board.title,
    settings: state.board.settings,
    viewport: state.board.viewport,
    elements: state.board.elements
  });
}

function restoreSnapshot(raw) {
  const parsed = JSON.parse(raw);
  state.board.title = parsed.title;
  state.board.settings = parsed.settings;
  state.board.viewport = parsed.viewport;
  state.board.elements = parsed.elements.map(normalizeElement);
  state.selectedIds = state.selectedIds.filter((id) => getElement(id));
  hydrateImageCache();
  scheduleSave();
  requestRender();
  updateUi();
}

function beginHistory() {
  if (state.historyOpen) return;
  state.undoStack.push(snapshot());
  if (state.undoStack.length > 80) state.undoStack.shift();
  state.redoStack.length = 0;
  state.historyOpen = true;
}

function endHistory(mutated = true) {
  if (!state.historyOpen) return;
  state.historyOpen = false;
  if (!mutated) {
    state.undoStack.pop();
    return;
  }
  scheduleSave();
  updateUi();
}

function undo() {
  if (!state.undoStack.length) return;
  const current = snapshot();
  const previous = state.undoStack.pop();
  state.redoStack.push(current);
  state.historyOpen = false;
  restoreSnapshot(previous);
}

function redo() {
  if (!state.redoStack.length) return;
  const current = snapshot();
  const next = state.redoStack.pop();
  state.undoStack.push(current);
  state.historyOpen = false;
  restoreSnapshot(next);
}

function getElement(id) {
  return state.board.elements.find((el) => el.id === id);
}

function selectedElements() {
  return state.selectedIds.map(getElement).filter(Boolean);
}

function stageRect() {
  return stage.getBoundingClientRect();
}

function toWorld(screen) {
  const v = state.board.viewport;
  return {
    x: (screen.x - v.x) / v.scale,
    y: (screen.y - v.y) / v.scale
  };
}

function toScreen(world) {
  const v = state.board.viewport;
  return {
    x: world.x * v.scale + v.x,
    y: world.y * v.scale + v.y
  };
}

function screenEvent(event) {
  const rect = stageRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function snap(value) {
  if (!state.board.settings.snap) return value;
  const size = state.board.settings.gridSize;
  return Math.round(value / size) * size;
}

function snapPoint(point) {
  return { x: snap(point.x), y: snap(point.y) };
}

function clampScale(scale) {
  return Math.min(4, Math.max(0.08, scale));
}

function resizeCanvas() {
  const rect = stageRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  requestRender();
}

let renderRequested = false;
function requestRender() {
  if (renderRequested) return;
  renderRequested = true;
  requestAnimationFrame(() => {
    renderRequested = false;
    render();
  });
}

function render() {
  const rect = stageRect();
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.fillStyle = "#fdfcf8";
  ctx.fillRect(0, 0, rect.width, rect.height);

  drawGrid(rect);

  const bounds = visibleWorldBounds(rect);
  for (const el of state.board.elements) {
    if (el.hidden) continue;
    if (!intersects(bounds, elementBounds(el, 24))) continue;
    drawElement(ctx, el);
  }

  drawSelection();
  drawMarquee();
  drawMinimap();
  updateViewportBadge();
}

function visibleWorldBounds(rect) {
  const topLeft = toWorld({ x: 0, y: 0 });
  const bottomRight = toWorld({ x: rect.width, y: rect.height });
  return {
    x: topLeft.x,
    y: topLeft.y,
    w: bottomRight.x - topLeft.x,
    h: bottomRight.y - topLeft.y
  };
}

function intersects(a, b) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

function drawGrid(rect) {
  if (!state.board.settings.grid) return;
  const { gridSize, gridType } = state.board.settings;
  const v = state.board.viewport;
  let step = gridSize * v.scale;
  while (step < 12) step *= 2;
  while (step > 96) step /= 2;
  const originX = mod(v.x, step);
  const originY = mod(v.y, step);

  if (gridType === "dot") {
    ctx.fillStyle = "rgba(108, 113, 122, 0.28)";
    for (let x = originX; x < rect.width; x += step) {
      for (let y = originY; y < rect.height; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  ctx.lineWidth = 1;
  ctx.strokeStyle = gridType === "iso" ? "rgba(108, 113, 122, 0.15)" : "rgba(108, 113, 122, 0.18)";
  ctx.beginPath();
  for (let x = originX; x < rect.width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, rect.height);
  }
  for (let y = originY; y < rect.height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(rect.width, y);
  }
  ctx.stroke();

  if (gridType === "iso") {
    const diagonal = step * 2;
    ctx.beginPath();
    for (let x = -rect.height; x < rect.width + rect.height; x += diagonal) {
      ctx.moveTo(x + originX, rect.height);
      ctx.lineTo(x + rect.height + originX, 0);
      ctx.moveTo(x + originX, 0);
      ctx.lineTo(x + rect.height + originX, rect.height);
    }
    ctx.stroke();
  }
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

function drawElement(targetCtx, el, options = {}) {
  if (el.type === "arrow") {
    drawArrow(targetCtx, el, options);
    return;
  }

  if (el.type === "image") {
    drawImageElement(targetCtx, el);
    return;
  }

  const p = toScreen({ x: el.x, y: el.y });
  const scale = state.board.viewport.scale;
  const w = el.w * scale;
  const h = el.h * scale;
  const rotation = ((el.rotation || 0) * Math.PI) / 180;

  targetCtx.save();
  targetCtx.translate(p.x + w / 2, p.y + h / 2);
  targetCtx.rotate(rotation);
  targetCtx.globalAlpha = el.style.opacity ?? 1;
  if (el.style.shadow) {
    targetCtx.shadowColor = "rgba(31, 35, 40, 0.18)";
    targetCtx.shadowBlur = 18 * scale;
    targetCtx.shadowOffsetY = 8 * scale;
  }
  targetCtx.lineWidth = Math.max(1, (el.style.strokeWidth || 2) * scale);
  targetCtx.strokeStyle = el.style.stroke || "#252a32";
  targetCtx.fillStyle = el.style.fill || "#ffffff";
  targetCtx.setLineDash((el.style.dash || []).map((n) => n * scale));

  const x = -w / 2;
  const y = -h / 2;
  drawShapePath(targetCtx, el.type, x, y, w, h, 12 * scale);
  targetCtx.fill();
  if (el.type === "swimlane") {
    targetCtx.save();
    targetCtx.shadowColor = "transparent";
    targetCtx.beginPath();
    targetCtx.moveTo(x, y + Math.min(48 * scale, h * 0.34));
    targetCtx.lineTo(x + w, y + Math.min(48 * scale, h * 0.34));
    targetCtx.moveTo(x + w / 3, y);
    targetCtx.lineTo(x + w / 3, y + h);
    targetCtx.moveTo(x + (w * 2) / 3, y);
    targetCtx.lineTo(x + (w * 2) / 3, y + h);
    targetCtx.stroke();
    targetCtx.restore();
  } else if (el.type === "server") {
    drawServerLines(targetCtx, x, y, w, h, scale);
  } else if (el.type === "database") {
    drawDatabaseLines(targetCtx, x, y, w, h, scale);
  }
  targetCtx.stroke();
  targetCtx.shadowColor = "transparent";

  if (el.text) {
    drawElementText(targetCtx, el, x, y, w, h, scale);
  }
  targetCtx.restore();
}

function drawShapePath(targetCtx, type, x, y, w, h, radius) {
  targetCtx.beginPath();
  if (type === "ellipse") {
    targetCtx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
  } else if (type === "diamond") {
    targetCtx.moveTo(x + w / 2, y);
    targetCtx.lineTo(x + w, y + h / 2);
    targetCtx.lineTo(x + w / 2, y + h);
    targetCtx.lineTo(x, y + h / 2);
    targetCtx.closePath();
  } else if (type === "cloud") {
    cloudPath(targetCtx, x, y, w, h);
  } else if (type === "database") {
    databasePath(targetCtx, x, y, w, h);
  } else if (type === "roundrect" || type === "sticky" || type === "server") {
    roundRectPath(targetCtx, x, y, w, h, Math.min(radius, Math.abs(w) / 4, Math.abs(h) / 4));
  } else if (type === "swimlane") {
    roundRectPath(targetCtx, x, y, w, h, Math.min(8 * state.board.viewport.scale, Math.abs(w) / 4, Math.abs(h) / 4));
  } else {
    targetCtx.rect(x, y, w, h);
  }
}

function roundRectPath(targetCtx, x, y, w, h, r) {
  targetCtx.moveTo(x + r, y);
  targetCtx.lineTo(x + w - r, y);
  targetCtx.quadraticCurveTo(x + w, y, x + w, y + r);
  targetCtx.lineTo(x + w, y + h - r);
  targetCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  targetCtx.lineTo(x + r, y + h);
  targetCtx.quadraticCurveTo(x, y + h, x, y + h - r);
  targetCtx.lineTo(x, y + r);
  targetCtx.quadraticCurveTo(x, y, x + r, y);
  targetCtx.closePath();
}

function cloudPath(targetCtx, x, y, w, h) {
  const cx = x + w / 2;
  targetCtx.moveTo(x + w * 0.26, y + h * 0.68);
  targetCtx.bezierCurveTo(x + w * 0.06, y + h * 0.66, x + w * 0.06, y + h * 0.38, x + w * 0.28, y + h * 0.4);
  targetCtx.bezierCurveTo(x + w * 0.31, y + h * 0.13, x + w * 0.61, y + h * 0.12, x + w * 0.66, y + h * 0.36);
  targetCtx.bezierCurveTo(x + w * 0.9, y + h * 0.33, x + w * 0.97, y + h * 0.65, x + w * 0.72, y + h * 0.7);
  targetCtx.quadraticCurveTo(cx, y + h * 0.84, x + w * 0.26, y + h * 0.68);
  targetCtx.closePath();
}

function databasePath(targetCtx, x, y, w, h) {
  const cap = Math.min(h * 0.24, 36 * state.board.viewport.scale);
  targetCtx.ellipse(x + w / 2, y + cap, Math.abs(w / 2), Math.abs(cap), 0, Math.PI, 0);
  targetCtx.lineTo(x + w, y + h - cap);
  targetCtx.ellipse(x + w / 2, y + h - cap, Math.abs(w / 2), Math.abs(cap), 0, 0, Math.PI);
  targetCtx.lineTo(x, y + cap);
  targetCtx.closePath();
}

function drawDatabaseLines(targetCtx, x, y, w, h, scale) {
  const cap = Math.min(h * 0.24, 36 * scale);
  targetCtx.save();
  targetCtx.shadowColor = "transparent";
  targetCtx.beginPath();
  targetCtx.ellipse(x + w / 2, y + cap, Math.abs(w / 2), Math.abs(cap), 0, 0, Math.PI * 2);
  targetCtx.moveTo(x, y + cap + h * 0.28);
  targetCtx.bezierCurveTo(x + w * 0.18, y + cap + h * 0.46, x + w * 0.82, y + cap + h * 0.46, x + w, y + cap + h * 0.28);
  targetCtx.stroke();
  targetCtx.restore();
}

function drawServerLines(targetCtx, x, y, w, h, scale) {
  targetCtx.save();
  targetCtx.shadowColor = "transparent";
  targetCtx.beginPath();
  targetCtx.moveTo(x, y + h / 3);
  targetCtx.lineTo(x + w, y + h / 3);
  targetCtx.moveTo(x, y + (h * 2) / 3);
  targetCtx.lineTo(x + w, y + (h * 2) / 3);
  targetCtx.fillStyle = targetCtx.strokeStyle;
  const r = Math.max(2.5, 3.5 * scale);
  targetCtx.moveTo(x + 18 * scale, y + h / 6);
  targetCtx.arc(x + 18 * scale, y + h / 6, r, 0, Math.PI * 2);
  targetCtx.moveTo(x + 18 * scale, y + h / 2);
  targetCtx.arc(x + 18 * scale, y + h / 2, r, 0, Math.PI * 2);
  targetCtx.moveTo(x + 18 * scale, y + (h * 5) / 6);
  targetCtx.arc(x + 18 * scale, y + (h * 5) / 6, r, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.stroke();
  targetCtx.restore();
}

function drawElementText(targetCtx, el, x, y, w, h, scale) {
  const fontSize = (el.style.fontSize || 18) * scale;
  const padding = Math.min(18 * scale, Math.max(8 * scale, Math.abs(w) * 0.08));
  targetCtx.fillStyle = readableTextColor(el.style.fill || "#ffffff");
  targetCtx.font = `700 ${fontSize}px ${el.style.fontFamily || state.defaultStyle.fontFamily}`;
  targetCtx.textAlign = "center";
  targetCtx.textBaseline = "middle";
  const lines = wrapText(targetCtx, el.text, Math.max(20, Math.abs(w) - padding * 2));
  const lineHeight = fontSize * 1.25;
  const maxLines = Math.max(1, Math.floor((Math.abs(h) - padding * 2) / lineHeight));
  const visible = lines.slice(0, maxLines);
  const startY = y + h / 2 - ((visible.length - 1) * lineHeight) / 2;
  for (let i = 0; i < visible.length; i += 1) {
    targetCtx.fillText(visible[i], x + w / 2, startY + i * lineHeight);
  }
}

function readableTextColor(hex) {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#1f2328";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luma < 0.48 ? "#ffffff" : "#1f2328";
}

function wrapText(targetCtx, text, maxWidth) {
  const result = [];
  for (const rawLine of String(text).split("\n")) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (!words.length) {
      result.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (targetCtx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else {
        result.push(line);
        line = word;
      }
    }
    result.push(line);
  }
  return result;
}

function drawArrow(targetCtx, el) {
  const a = toScreen({ x: el.x1, y: el.y1 });
  const b = toScreen({ x: el.x2, y: el.y2 });
  const scale = state.board.viewport.scale;
  targetCtx.save();
  targetCtx.globalAlpha = el.style.opacity ?? 1;
  targetCtx.strokeStyle = el.style.stroke || "#252a32";
  targetCtx.fillStyle = el.style.stroke || "#252a32";
  targetCtx.lineWidth = Math.max(1, (el.style.strokeWidth || 2) * scale);
  targetCtx.lineCap = "round";
  targetCtx.lineJoin = "round";
  targetCtx.setLineDash((el.style.dash || []).map((n) => n * scale));
  targetCtx.beginPath();
  targetCtx.moveTo(a.x, a.y);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bend = Math.min(120, Math.hypot(dx, dy) * 0.22);
  if (Math.abs(dx) > 40 && Math.abs(dy) > 40) {
    targetCtx.bezierCurveTo(a.x + Math.sign(dx) * bend, a.y, b.x - Math.sign(dx) * bend, b.y, b.x, b.y);
  } else {
    targetCtx.lineTo(b.x, b.y);
  }
  targetCtx.stroke();
  targetCtx.setLineDash([]);
  drawArrowHead(targetCtx, a, b, Math.max(9, 12 * scale));

  if (el.text) {
    targetCtx.font = `700 ${Math.max(10, (el.style.fontSize || 13) * scale)}px ${state.defaultStyle.fontFamily}`;
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const textWidth = targetCtx.measureText(el.text).width + 14;
    targetCtx.fillStyle = "rgba(253, 252, 248, 0.9)";
    roundRectPath(targetCtx, mx - textWidth / 2, my - 12 * scale, textWidth, 24 * scale, 5 * scale);
    targetCtx.fill();
    targetCtx.fillStyle = "#353b44";
    targetCtx.fillText(el.text, mx, my);
  }
  targetCtx.restore();
}

function drawArrowHead(targetCtx, a, b, size) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  targetCtx.beginPath();
  targetCtx.moveTo(b.x, b.y);
  targetCtx.lineTo(b.x - size * Math.cos(angle - Math.PI / 6), b.y - size * Math.sin(angle - Math.PI / 6));
  targetCtx.lineTo(b.x - size * Math.cos(angle + Math.PI / 6), b.y - size * Math.sin(angle + Math.PI / 6));
  targetCtx.closePath();
  targetCtx.fill();
}

function drawImageElement(targetCtx, el) {
  const img = state.imageCache.get(el.id);
  const p = toScreen({ x: el.x, y: el.y });
  const scale = state.board.viewport.scale;
  const w = el.w * scale;
  const h = el.h * scale;
  targetCtx.save();
  targetCtx.translate(p.x + w / 2, p.y + h / 2);
  targetCtx.rotate(((el.rotation || 0) * Math.PI) / 180);
  targetCtx.globalAlpha = el.style.opacity ?? 1;
  if (img?.complete) {
    targetCtx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    targetCtx.fillStyle = "#f3f0e8";
    targetCtx.strokeStyle = "#b9b4aa";
    roundRectPath(targetCtx, -w / 2, -h / 2, w, h, 8);
    targetCtx.fill();
    targetCtx.stroke();
  }
  targetCtx.restore();
}

function drawSelection() {
  const selected = selectedElements();
  if (!selected.length) return;
  const b = combinedBounds(selected);
  const tl = toScreen({ x: b.x, y: b.y });
  const br = toScreen({ x: b.x + b.w, y: b.y + b.h });
  const x = Math.min(tl.x, br.x);
  const y = Math.min(tl.y, br.y);
  const w = Math.abs(br.x - tl.x);
  const h = Math.abs(br.y - tl.y);
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#008a8a";
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  if (selected.length === 1 && !selected[0].locked) {
    for (const handle of handleRects(b)) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#008a8a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(handle.x, handle.y, handle.w, handle.h);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMarquee() {
  const drag = state.drag;
  if (!drag || drag.type !== "marquee") {
    selectionBox.hidden = true;
    return;
  }
  const x = Math.min(drag.startScreen.x, drag.currentScreen.x);
  const y = Math.min(drag.startScreen.y, drag.currentScreen.y);
  const w = Math.abs(drag.currentScreen.x - drag.startScreen.x);
  const h = Math.abs(drag.currentScreen.y - drag.startScreen.y);
  selectionBox.hidden = false;
  selectionBox.style.left = `${x}px`;
  selectionBox.style.top = `${y}px`;
  selectionBox.style.width = `${w}px`;
  selectionBox.style.height = `${h}px`;
}

function handleRects(bounds) {
  const tl = toScreen({ x: bounds.x, y: bounds.y });
  const br = toScreen({ x: bounds.x + bounds.w, y: bounds.y + bounds.h });
  const x = Math.min(tl.x, br.x);
  const y = Math.min(tl.y, br.y);
  const w = Math.abs(br.x - tl.x);
  const h = Math.abs(br.y - tl.y);
  const size = 9;
  return [
    { name: "nw", x: x - size / 2, y: y - size / 2, w: size, h: size },
    { name: "n", x: x + w / 2 - size / 2, y: y - size / 2, w: size, h: size },
    { name: "ne", x: x + w - size / 2, y: y - size / 2, w: size, h: size },
    { name: "e", x: x + w - size / 2, y: y + h / 2 - size / 2, w: size, h: size },
    { name: "se", x: x + w - size / 2, y: y + h - size / 2, w: size, h: size },
    { name: "s", x: x + w / 2 - size / 2, y: y + h - size / 2, w: size, h: size },
    { name: "sw", x: x - size / 2, y: y + h - size / 2, w: size, h: size },
    { name: "w", x: x - size / 2, y: y + h / 2 - size / 2, w: size, h: size }
  ];
}

function hitHandle(screen) {
  const selected = selectedElements();
  if (selected.length !== 1 || selected[0].locked) return null;
  const bounds = elementBounds(selected[0]);
  return handleRects(bounds).find(
    (h) => screen.x >= h.x - 3 && screen.x <= h.x + h.w + 3 && screen.y >= h.y - 3 && screen.y <= h.y + h.h + 3
  );
}

function elementBounds(el, pad = 0) {
  if (el.type === "arrow") {
    const x = Math.min(el.x1, el.x2) - pad;
    const y = Math.min(el.y1, el.y2) - pad;
    return { x, y, w: Math.abs(el.x2 - el.x1) + pad * 2, h: Math.abs(el.y2 - el.y1) + pad * 2 };
  }
  return { x: el.x - pad, y: el.y - pad, w: el.w + pad * 2, h: el.h + pad * 2 };
}

function combinedBounds(elements) {
  if (!elements.length) return { x: 0, y: 0, w: 0, h: 0 };
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const el of elements) {
    const b = elementBounds(el);
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.w);
    bottom = Math.max(bottom, b.y + b.h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function hitTest(world) {
  const threshold = 8 / state.board.viewport.scale;
  for (let i = state.board.elements.length - 1; i >= 0; i -= 1) {
    const el = state.board.elements[i];
    if (el.hidden) continue;
    if (el.type === "arrow") {
      if (distanceToSegment(world, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }) <= threshold) return el;
      continue;
    }
    if (pointInElement(world, el)) return el;
  }
  return null;
}

function pointInElement(p, el) {
  const local = rotatePoint(
    { x: p.x - (el.x + el.w / 2), y: p.y - (el.y + el.h / 2) },
    (-(el.rotation || 0) * Math.PI) / 180
  );
  const x = local.x + el.w / 2;
  const y = local.y + el.h / 2;
  if (el.type === "diamond") {
    const dx = Math.abs(x - el.w / 2) / (el.w / 2);
    const dy = Math.abs(y - el.h / 2) / (el.h / 2);
    return dx + dy <= 1;
  }
  if (el.type === "ellipse") {
    const dx = (x - el.w / 2) / (el.w / 2);
    const dy = (y - el.h / 2) / (el.h / 2);
    return dx * dx + dy * dy <= 1;
  }
  return x >= 0 && x <= el.w && y >= 0 && y <= el.h;
}

function rotatePoint(p, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
}

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pointerDown(event) {
  if (event.button !== 0 && event.button !== 1) return;
  commitTextEditor();
  const screen = screenEvent(event);
  const world = toWorld(screen);
  state.pointer = { screen, world };
  canvas.setPointerCapture(event.pointerId);

  if (event.button === 1 || state.tool === "pan" || state.spaceDown) {
    state.drag = {
      type: "pan",
      startScreen: screen,
      viewport: { ...state.board.viewport }
    };
    stage.dataset.dragging = "pan";
    return;
  }

  const handle = hitHandle(screen);
  if (handle) {
    beginHistory();
    state.drag = {
      type: "resize",
      handle: handle.name,
      startWorld: world,
      startBounds: elementBounds(selectedElements()[0]),
      element: structuredClone(selectedElements()[0])
    };
    return;
  }

  if (state.tool === "select") {
    const hit = hitTest(world);
    if (hit) {
      if (event.shiftKey) toggleSelection(hit.id);
      else if (!state.selectedIds.includes(hit.id)) state.selectedIds = [hit.id];
      if (!hit.locked) {
        beginHistory();
        state.drag = {
          type: "move",
          startWorld: world,
          originals: selectedElements().map((el) => structuredClone(el))
        };
      }
    } else {
      if (!event.shiftKey) state.selectedIds = [];
      state.drag = {
        type: "marquee",
        startScreen: screen,
        currentScreen: screen,
        startWorld: world,
        currentWorld: world
      };
    }
    updateUi();
    requestRender();
    return;
  }

  if (state.tool === "arrow") {
    beginHistory();
    const p = snapPoint(world);
    const el = {
      id: uid("arrow"),
      type: "arrow",
      x1: p.x,
      y1: p.y,
      x2: p.x,
      y2: p.y,
      text: "",
      style: { ...state.defaultStyle, fill: "#ffffff", shadow: false }
    };
    state.board.elements.push(el);
    state.selectedIds = [el.id];
    state.drag = { type: "create-arrow", id: el.id, startWorld: p };
    requestRender();
    return;
  }

  if (shapeTools.has(state.tool)) {
    beginHistory();
    const p = snapPoint(world);
    const el = createElementForTool(state.tool, p.x, p.y);
    state.board.elements.push(el);
    state.selectedIds = [el.id];
    if (state.tool === "text") {
      state.drag = null;
      endHistory(true);
      openTextEditor(el);
      setTool("select");
    } else {
      state.drag = { type: "create-shape", id: el.id, startWorld: p };
    }
    requestRender();
  }
}

function pointerMove(event) {
  const screen = screenEvent(event);
  const world = toWorld(screen);
  state.pointer = { screen, world };
  els.pointerLabel.textContent = `x ${Math.round(world.x)} · y ${Math.round(world.y)}`;

  const drag = state.drag;
  if (!drag) {
    const hit = hitTest(world);
    state.hoverId = hit?.id || null;
    return;
  }

  if (drag.type === "pan") {
    state.board.viewport.x = drag.viewport.x + screen.x - drag.startScreen.x;
    state.board.viewport.y = drag.viewport.y + screen.y - drag.startScreen.y;
    requestRender();
    return;
  }

  if (drag.type === "move") {
    const dx = world.x - drag.startWorld.x;
    const dy = world.y - drag.startWorld.y;
    for (const original of drag.originals) {
      const el = getElement(original.id);
      if (!el || el.locked) continue;
      if (el.type === "arrow") {
        el.x1 = snap(original.x1 + dx);
        el.y1 = snap(original.y1 + dy);
        el.x2 = snap(original.x2 + dx);
        el.y2 = snap(original.y2 + dy);
      } else {
        el.x = snap(original.x + dx);
        el.y = snap(original.y + dy);
      }
    }
    requestRender();
    updateUi();
    return;
  }

  if (drag.type === "resize") {
    resizeSelected(drag, world);
    requestRender();
    updateUi();
    return;
  }

  if (drag.type === "create-shape") {
    const el = getElement(drag.id);
    if (!el) return;
    const p = snapPoint(world);
    const x = Math.min(drag.startWorld.x, p.x);
    const y = Math.min(drag.startWorld.y, p.y);
    const w = Math.max(18, Math.abs(p.x - drag.startWorld.x));
    const h = Math.max(18, Math.abs(p.y - drag.startWorld.y));
    el.x = x;
    el.y = y;
    el.w = w;
    el.h = h;
    requestRender();
    updateUi();
    return;
  }

  if (drag.type === "create-arrow") {
    const el = getElement(drag.id);
    if (!el) return;
    const p = snapPoint(world);
    el.x2 = p.x;
    el.y2 = p.y;
    requestRender();
    updateUi();
    return;
  }

  if (drag.type === "marquee") {
    drag.currentScreen = screen;
    drag.currentWorld = world;
    const b = rectFromPoints(drag.startWorld, drag.currentWorld);
    state.selectedIds = state.board.elements
      .filter((el) => !el.hidden && intersects(b, elementBounds(el)))
      .map((el) => el.id);
    requestRender();
    updateUi();
  }
}

function pointerUp(event) {
  try {
    canvas.releasePointerCapture(event.pointerId);
  } catch {
    // The browser may release capture when the pointer leaves the document.
  }
  const drag = state.drag;
  stage.dataset.dragging = "";
  state.drag = null;
  selectionBox.hidden = true;

  if (!drag) return;
  if (drag.type === "pan") {
    scheduleSave();
    return;
  }
  if (drag.type === "create-shape") {
    const el = getElement(drag.id);
    if (el && (el.w < 20 || el.h < 20)) {
      el.w = defaultSizeFor(el.type).w;
      el.h = defaultSizeFor(el.type).h;
    }
    endHistory(Boolean(el));
    setTool("select");
  } else if (drag.type === "create-arrow") {
    const el = getElement(drag.id);
    if (el && Math.hypot(el.x2 - el.x1, el.y2 - el.y1) < 12) {
      state.board.elements = state.board.elements.filter((item) => item.id !== el.id);
      state.selectedIds = [];
      endHistory(false);
    } else {
      endHistory(true);
      setTool("select");
    }
  } else if (drag.type === "marquee") {
    updateUi();
  } else {
    endHistory(true);
  }
  requestRender();
}

function rectFromPoints(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

function resizeSelected(drag, world) {
  const el = getElement(drag.element.id);
  if (!el || el.type === "arrow") return;
  const b = { ...drag.startBounds };
  const dx = world.x - drag.startWorld.x;
  const dy = world.y - drag.startWorld.y;
  const min = 24;

  if (drag.handle.includes("e")) b.w = Math.max(min, drag.startBounds.w + dx);
  if (drag.handle.includes("s")) b.h = Math.max(min, drag.startBounds.h + dy);
  if (drag.handle.includes("w")) {
    const right = drag.startBounds.x + drag.startBounds.w;
    b.x = Math.min(right - min, drag.startBounds.x + dx);
    b.w = right - b.x;
  }
  if (drag.handle.includes("n")) {
    const bottom = drag.startBounds.y + drag.startBounds.h;
    b.y = Math.min(bottom - min, drag.startBounds.y + dy);
    b.h = bottom - b.y;
  }

  el.x = snap(b.x);
  el.y = snap(b.y);
  el.w = Math.max(min, snap(b.w));
  el.h = Math.max(min, snap(b.h));
}

function createElementForTool(tool, x, y) {
  const type = tool === "rect" ? "rect" : tool;
  const size = defaultSizeFor(type);
  const fillByType = {
    sticky: "#fff2b8",
    database: "#dce6ff",
    cloud: "#c9f3ed",
    server: "#f3dcff",
    swimlane: "#ffffff",
    text: "rgba(255,255,255,0)"
  };
  return {
    id: uid(type),
    type,
    x,
    y,
    w: size.w,
    h: size.h,
    rotation: 0,
    text: defaultTextFor(type),
    style: {
      ...state.defaultStyle,
      fill: fillByType[type] || state.defaultStyle.fill,
      stroke: type === "sticky" ? "#d5a92f" : state.defaultStyle.stroke,
      shadow: type !== "text"
    }
  };
}

function defaultSizeFor(type) {
  const sizes = {
    sticky: { w: 210, h: 150 },
    text: { w: 220, h: 72 },
    database: { w: 220, h: 140 },
    cloud: { w: 220, h: 120 },
    server: { w: 200, h: 150 },
    swimlane: { w: 420, h: 230 }
  };
  return sizes[type] || { w: 180, h: 110 };
}

function defaultTextFor(type) {
  const text = {
    sticky: "New note",
    text: "Text",
    database: "Entity",
    cloud: "Service",
    server: "Server",
    swimlane: "Lane"
  };
  return text[type] || "";
}

function toggleSelection(id) {
  if (state.selectedIds.includes(id)) {
    state.selectedIds = state.selectedIds.filter((item) => item !== id);
  } else {
    state.selectedIds = [...state.selectedIds, id];
  }
}

function setTool(tool) {
  state.tool = tool;
  document.querySelectorAll(".tool").forEach((button) => {
    button.classList.toggle("active", button.dataset.tool === tool);
  });
  stage.dataset.cursor = tool;
  const label = document.querySelector(`.tool[data-tool="${tool}"]`)?.title || tool;
  els.activeToolLabel.textContent = label;
}

function updateUi() {
  const selected = selectedElements();
  els.boardTitle.value = state.board.title;
  els.objectCountLabel.textContent = `${state.board.elements.length} objects`;
  els.historyLabel.textContent = `Undo ${state.undoStack.length} · Redo ${state.redoStack.length}`;
  els.gridToggle.checked = state.board.settings.grid;
  els.snapToggle.checked = state.board.settings.snap;
  els.gridSizeInput.value = state.board.settings.gridSize;
  els.gridSizeOutput.textContent = String(state.board.settings.gridSize);

  document.querySelectorAll(".segmented [data-grid]").forEach((button) => {
    button.classList.toggle("active", button.dataset.grid === state.board.settings.gridType);
  });

  if (!selected.length) {
    els.selectionSummary.textContent = "Nothing selected";
  } else if (selected.length === 1) {
    const el = selected[0];
    const b = elementBounds(el);
    els.selectionSummary.textContent = `${labelForType(el.type)} · ${Math.round(b.w)} x ${Math.round(b.h)}`;
    syncStyleControls(el);
  } else {
    els.selectionSummary.textContent = `${selected.length} objects selected`;
    syncStyleControls(selected[0]);
  }
  renderLayers();
}

function syncStyleControls(el) {
  if (!el?.style) return;
  if (isHex(el.style.fill)) els.fillInput.value = el.style.fill;
  if (isHex(el.style.stroke)) els.strokeInput.value = el.style.stroke;
  els.strokeWidthInput.value = el.style.strokeWidth || 2;
  els.strokeWidthOutput.textContent = String(el.style.strokeWidth || 2);
  els.opacityInput.value = Math.round((el.style.opacity ?? 1) * 100);
  els.opacityOutput.textContent = `${Math.round((el.style.opacity ?? 1) * 100)}%`;
  els.fontSizeInput.value = el.style.fontSize || 18;
  els.fontSizeOutput.textContent = String(el.style.fontSize || 18);
}

function isHex(value) {
  return /^#[0-9a-f]{6}$/i.test(value || "");
}

function labelForType(type) {
  const labels = {
    rect: "Rectangle",
    roundrect: "Rounded rectangle",
    ellipse: "Ellipse",
    diamond: "Diamond",
    sticky: "Sticky note",
    text: "Text",
    arrow: "Arrow",
    database: "Database",
    cloud: "Cloud",
    server: "Server",
    swimlane: "Swimlane",
    image: "Image"
  };
  return labels[type] || type;
}

function renderLayers() {
  els.layersList.replaceChildren();
  const frag = document.createDocumentFragment();
  for (const el of [...state.board.elements].reverse()) {
    const row = document.createElement("div");
    row.className = "layer-item";
    row.classList.toggle("selected", state.selectedIds.includes(el.id));

    const visible = document.createElement("button");
    visible.type = "button";
    visible.title = el.hidden ? "Show" : "Hide";
    visible.textContent = el.hidden ? "Off" : "On";
    visible.addEventListener("click", () => {
      beginHistory();
      el.hidden = !el.hidden;
      endHistory(true);
      requestRender();
    });

    const lock = document.createElement("button");
    lock.type = "button";
    lock.title = el.locked ? "Unlock" : "Lock";
    lock.textContent = el.locked ? "L" : "-";
    lock.addEventListener("click", () => {
      beginHistory();
      el.locked = !el.locked;
      endHistory(true);
      requestRender();
    });

    const name = document.createElement("button");
    name.type = "button";
    name.className = "layer-name";
    name.title = labelForType(el.type);
    name.textContent = el.text ? `${labelForType(el.type)} · ${el.text.split("\n")[0]}` : labelForType(el.type);
    name.addEventListener("click", () => {
      state.selectedIds = [el.id];
      focusElement(el);
      updateUi();
      requestRender();
    });

    const more = document.createElement("button");
    more.type = "button";
    more.title = "Duplicate";
    more.textContent = "+";
    more.addEventListener("click", () => duplicateElements([el.id]));

    row.append(visible, lock, name, more);
    frag.append(row);
  }
  els.layersList.append(frag);
}

function updateViewportBadge() {
  const zoom = Math.round(state.board.viewport.scale * 100);
  els.viewportBadge.textContent = `${zoom}% · ${state.board.elements.length} objects`;
  els.zoomResetBtn.textContent = `${zoom}%`;
}

function applyStyle(mutator) {
  const selected = selectedElements();
  if (!selected.length) {
    mutator(state.defaultStyle);
    updateUi();
    return;
  }
  beginHistory();
  for (const el of selected) {
    mutator(el.style);
  }
  endHistory(true);
  requestRender();
}

function deleteSelected() {
  if (!state.selectedIds.length) return;
  beginHistory();
  const ids = new Set(state.selectedIds);
  state.board.elements = state.board.elements.filter((el) => !ids.has(el.id) || el.locked);
  state.selectedIds = [];
  endHistory(true);
  requestRender();
}

function duplicateElements(ids = state.selectedIds) {
  if (!ids.length) return;
  beginHistory();
  const copies = ids.map((id) => structuredClone(getElement(id))).filter(Boolean);
  for (const copy of copies) {
    copy.id = uid(copy.type);
    if (copy.type === "arrow") {
      copy.x1 += 28;
      copy.y1 += 28;
      copy.x2 += 28;
      copy.y2 += 28;
    } else {
      copy.x += 28;
      copy.y += 28;
    }
    state.board.elements.push(copy);
  }
  state.selectedIds = copies.map((el) => el.id);
  hydrateImageCache();
  endHistory(true);
  requestRender();
}

function moveLayer(direction) {
  const ids = new Set(state.selectedIds);
  if (!ids.size) return;
  beginHistory();
  if (direction > 0) {
    for (let i = state.board.elements.length - 2; i >= 0; i -= 1) {
      if (ids.has(state.board.elements[i].id) && !ids.has(state.board.elements[i + 1].id)) {
        [state.board.elements[i], state.board.elements[i + 1]] = [state.board.elements[i + 1], state.board.elements[i]];
      }
    }
  } else {
    for (let i = 1; i < state.board.elements.length; i += 1) {
      if (ids.has(state.board.elements[i].id) && !ids.has(state.board.elements[i - 1].id)) {
        [state.board.elements[i], state.board.elements[i - 1]] = [state.board.elements[i - 1], state.board.elements[i]];
      }
    }
  }
  endHistory(true);
  requestRender();
}

function alignSelection(mode) {
  const selected = selectedElements().filter((el) => el.type !== "arrow" && !el.locked);
  if (selected.length < 2) return;
  beginHistory();
  const b = combinedBounds(selected);
  for (const el of selected) {
    if (mode === "left") el.x = b.x;
    if (mode === "center") el.x = b.x + b.w / 2 - el.w / 2;
    if (mode === "right") el.x = b.x + b.w - el.w;
  }
  endHistory(true);
  requestRender();
}

function openTextEditor(el) {
  if (!el || el.type === "arrow" || el.type === "image" || el.locked) return;
  const topLeft = toScreen({ x: el.x, y: el.y });
  const scale = state.board.viewport.scale;
  textEditor.dataset.editingId = el.id;
  textEditor.textContent = el.text || "";
  textEditor.style.display = "block";
  textEditor.style.left = `${topLeft.x}px`;
  textEditor.style.top = `${topLeft.y}px`;
  textEditor.style.width = `${Math.max(72, el.w * scale)}px`;
  textEditor.style.minHeight = `${Math.max(36, el.h * scale)}px`;
  textEditor.style.fontSize = `${(el.style.fontSize || 18) * scale}px`;
  textEditor.style.fontFamily = el.style.fontFamily || state.defaultStyle.fontFamily;
  textEditor.style.color = readableTextColor(el.style.fill || "#ffffff");
  textEditor.style.background = isHex(el.style.fill) ? `${el.style.fill}f0` : "rgba(255,255,255,0.96)";
  textEditor.focus();
  document.execCommand("selectAll", false, null);
}

function commitTextEditor() {
  const id = textEditor.dataset.editingId;
  if (!id) return;
  const el = getElement(id);
  if (el) {
    beginHistory();
    el.text = textEditor.textContent.trim() || defaultTextFor(el.type);
    const rect = textEditor.getBoundingClientRect();
    const worldSize = {
      w: Math.max(48, rect.width / state.board.viewport.scale),
      h: Math.max(32, rect.height / state.board.viewport.scale)
    };
    el.w = Math.max(el.w, worldSize.w);
    el.h = Math.max(el.h, worldSize.h);
    endHistory(true);
  }
  textEditor.style.display = "none";
  textEditor.dataset.editingId = "";
  requestRender();
}

function zoomAt(screen, nextScale) {
  const before = toWorld(screen);
  state.board.viewport.scale = clampScale(nextScale);
  const after = toScreen(before);
  state.board.viewport.x += screen.x - after.x;
  state.board.viewport.y += screen.y - after.y;
  scheduleSave();
  requestRender();
}

function fitToContent() {
  const visible = state.board.elements.filter((el) => !el.hidden);
  if (!visible.length) {
    state.board.viewport = { x: stageRect().width / 2, y: stageRect().height / 2, scale: 1 };
    requestRender();
    return;
  }
  const b = combinedBounds(visible);
  const rect = stageRect();
  const pad = 120;
  const scale = clampScale(Math.min((rect.width - pad) / Math.max(1, b.w), (rect.height - pad) / Math.max(1, b.h)));
  state.board.viewport.scale = scale;
  state.board.viewport.x = rect.width / 2 - (b.x + b.w / 2) * scale;
  state.board.viewport.y = rect.height / 2 - (b.y + b.h / 2) * scale;
  scheduleSave();
  requestRender();
}

function focusElement(el) {
  const b = elementBounds(el);
  const rect = stageRect();
  state.board.viewport.x = rect.width / 2 - (b.x + b.w / 2) * state.board.viewport.scale;
  state.board.viewport.y = rect.height / 2 - (b.y + b.h / 2) * state.board.viewport.scale;
  scheduleSave();
}

function drawMinimap() {
  const w = minimap.width;
  const h = minimap.height;
  miniCtx.clearRect(0, 0, w, h);
  miniCtx.fillStyle = "#fbfaf6";
  miniCtx.fillRect(0, 0, w, h);
  const visible = state.board.elements.filter((el) => !el.hidden);
  if (!visible.length) return;
  const b = combinedBounds(visible);
  const pad = 18;
  const scale = Math.min((w - pad * 2) / Math.max(1, b.w), (h - pad * 2) / Math.max(1, b.h));
  const tx = pad - b.x * scale + (w - pad * 2 - b.w * scale) / 2;
  const ty = pad - b.y * scale + (h - pad * 2 - b.h * scale) / 2;

  for (const el of visible) {
    miniCtx.fillStyle = el.style?.fill || "#dce6ff";
    miniCtx.strokeStyle = el.style?.stroke || "#252a32";
    miniCtx.lineWidth = 1;
    if (el.type === "arrow") {
      miniCtx.beginPath();
      miniCtx.moveTo(el.x1 * scale + tx, el.y1 * scale + ty);
      miniCtx.lineTo(el.x2 * scale + tx, el.y2 * scale + ty);
      miniCtx.stroke();
    } else {
      miniCtx.fillRect(el.x * scale + tx, el.y * scale + ty, Math.max(2, el.w * scale), Math.max(2, el.h * scale));
      miniCtx.strokeRect(el.x * scale + tx, el.y * scale + ty, Math.max(2, el.w * scale), Math.max(2, el.h * scale));
    }
  }

  const rect = stageRect();
  const vw = visibleWorldBounds(rect);
  miniCtx.strokeStyle = "#ef6048";
  miniCtx.lineWidth = 1.5;
  miniCtx.strokeRect(vw.x * scale + tx, vw.y * scale + ty, vw.w * scale, vw.h * scale);
}

function exportPng() {
  commitTextEditor();
  const visible = state.board.elements.filter((el) => !el.hidden);
  const b = visible.length ? combinedBounds(visible) : visibleWorldBounds(stageRect());
  const pad = 80;
  const exportCanvas = document.createElement("canvas");
  const exportCtx = exportCanvas.getContext("2d");
  const scale = 2;
  exportCanvas.width = Math.max(600, Math.ceil((b.w + pad * 2) * scale));
  exportCanvas.height = Math.max(400, Math.ceil((b.h + pad * 2) * scale));
  const originalViewport = { ...state.board.viewport };
  state.board.viewport = {
    x: (-b.x + pad) * scale,
    y: (-b.y + pad) * scale,
    scale
  };
  exportCtx.fillStyle = "#fdfcf8";
  exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  for (const el of visible) drawElement(exportCtx, el);
  state.board.viewport = originalViewport;
  downloadBlob(dataUrlToBlob(exportCanvas.toDataURL("image/png")), `${safeName(state.board.title)}.png`);
  requestRender();
}

function dataUrlToBlob(dataUrl) {
  const [meta, data] = dataUrl.split(",");
  const mime = /:(.*?);/.exec(meta)?.[1] || "application/octet-stream";
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function exportJson() {
  commitTextEditor();
  downloadBlob(new Blob([serializeBoard()], { type: "application/json" }), `${safeName(state.board.title)}.json`);
}

function exportSvg() {
  commitTextEditor();
  const visible = state.board.elements.filter((el) => !el.hidden);
  const b = visible.length ? combinedBounds(visible) : { x: -400, y: -300, w: 800, h: 600 };
  const pad = 80;
  const width = Math.ceil(b.w + pad * 2);
  const height = Math.ceil(b.h + pad * 2);
  const body = visible.map((el) => svgForElement(el, -b.x + pad, -b.y + pad)).join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#fdfcf8"/>
${body}
</svg>`;
  downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${safeName(state.board.title)}.svg`);
}

function svgForElement(el, tx, ty) {
  const style = `fill="${escapeAttr(el.style.fill || "#ffffff")}" stroke="${escapeAttr(el.style.stroke || "#252a32")}" stroke-width="${el.style.strokeWidth || 2}" opacity="${el.style.opacity ?? 1}"`;
  if (el.type === "arrow") {
    const id = `arrowhead-${el.id}`;
    return `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${escapeAttr(el.style.stroke || "#252a32")}"/></marker></defs>
  <line x1="${el.x1 + tx}" y1="${el.y1 + ty}" x2="${el.x2 + tx}" y2="${el.y2 + ty}" fill="none" stroke="${escapeAttr(el.style.stroke || "#252a32")}" stroke-width="${el.style.strokeWidth || 2}" marker-end="url(#${id})"/>
  ${el.text ? `<text x="${(el.x1 + el.x2) / 2 + tx}" y="${(el.y1 + el.y2) / 2 + ty}" text-anchor="middle" font-size="${el.style.fontSize || 13}" font-weight="700" fill="#353b44">${escapeText(el.text)}</text>` : ""}`;
  }
  if (el.type === "image" && el.src) {
    return `<image href="${escapeAttr(el.src)}" x="${el.x + tx}" y="${el.y + ty}" width="${el.w}" height="${el.h}" opacity="${el.style.opacity ?? 1}"/>`;
  }
  const x = el.x + tx;
  const y = el.y + ty;
  let shape = "";
  if (el.type === "ellipse") {
    shape = `<ellipse cx="${x + el.w / 2}" cy="${y + el.h / 2}" rx="${el.w / 2}" ry="${el.h / 2}" ${style}/>`;
  } else if (el.type === "diamond") {
    shape = `<polygon points="${x + el.w / 2},${y} ${x + el.w},${y + el.h / 2} ${x + el.w / 2},${y + el.h} ${x},${y + el.h / 2}" ${style}/>`;
  } else {
    const rx = ["roundrect", "sticky", "server", "swimlane"].includes(el.type) ? 12 : 0;
    shape = `<rect x="${x}" y="${y}" width="${el.w}" height="${el.h}" rx="${rx}" ${style}/>`;
  }
  const text = el.text
    ? `<text x="${x + el.w / 2}" y="${y + el.h / 2}" text-anchor="middle" dominant-baseline="middle" font-size="${el.style.fontSize || 18}" font-weight="700" fill="${readableTextColor(el.style.fill || "#ffffff")}">${escapeText(el.text)}</text>`
    : "";
  return `${shape}${text}`;
}

function escapeAttr(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escapeText(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function safeName(name) {
  return (name || "board").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "board";
}

function handleImport(file) {
  if (!file) return;
  const reader = new FileReader();
  if (file.type.includes("json") || file.name.toLowerCase().endsWith(".json")) {
    reader.onload = () => {
      try {
        beginHistory();
        state.board = normalizeBoard(JSON.parse(String(reader.result)));
        state.selectedIds = [];
        hydrateImageCache();
        endHistory(true);
        fitToContent();
      } catch {
        window.alert("That JSON file does not look like a board export.");
      }
    };
    reader.readAsText(file);
    return;
  }

  reader.onload = () => {
    const center = toWorld({ x: stageRect().width / 2, y: stageRect().height / 2 });
    const img = new Image();
    img.onload = () => {
      beginHistory();
      const ratio = img.width / Math.max(1, img.height);
      const w = Math.min(420, Math.max(160, img.width));
      const h = w / ratio;
      const el = {
        id: uid("image"),
        type: "image",
        x: center.x - w / 2,
        y: center.y - h / 2,
        w,
        h,
        rotation: 0,
        text: "",
        src: String(reader.result),
        style: { ...state.defaultStyle, fill: "#ffffff", shadow: false }
      };
      state.board.elements.push(el);
      state.selectedIds = [el.id];
      hydrateImageCache();
      endHistory(true);
      requestRender();
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
}

function hydrateImageCache() {
  state.imageCache.clear();
  for (const el of state.board.elements) {
    if (el.type !== "image" || !el.src) continue;
    const img = new Image();
    img.onload = requestRender;
    img.src = el.src;
    state.imageCache.set(el.id, img);
  }
}

function addTemplate(kind) {
  const center = snapPoint(toWorld({ x: stageRect().width / 2, y: stageRect().height / 2 }));
  const builders = {
    flowchart: buildFlowchart,
    erd: buildErd,
    architecture: buildArchitecture,
    mindmap: buildMindmap
  };
  const build = builders[kind];
  if (!build) return;
  beginHistory();
  const created = build(center);
  state.board.elements.push(...created);
  state.selectedIds = created.map((el) => el.id);
  endHistory(true);
  requestRender();
}

function styled(type, x, y, w, h, text, fill, stroke = "#252a32") {
  return {
    id: uid(type),
    type,
    x,
    y,
    w,
    h,
    rotation: 0,
    text,
    style: { ...state.defaultStyle, fill, stroke, shadow: true }
  };
}

function connector(x1, y1, x2, y2, text = "") {
  return {
    id: uid("arrow"),
    type: "arrow",
    x1,
    y1,
    x2,
    y2,
    text,
    style: { ...state.defaultStyle, fill: "#ffffff", stroke: "#252a32", shadow: false, fontSize: 13 }
  };
}

function buildFlowchart(c) {
  return [
    styled("roundrect", c.x - 90, c.y - 210, 180, 74, "Start", "#c9f3ed", "#008a8a"),
    styled("rect", c.x - 110, c.y - 70, 220, 82, "Process request", "#ffffff"),
    styled("diamond", c.x - 100, c.y + 70, 200, 120, "Approved?", "#fff2b8", "#d99c23"),
    styled("roundrect", c.x - 270, c.y + 260, 180, 74, "Revise", "#ffd9cf", "#ef6048"),
    styled("roundrect", c.x + 90, c.y + 260, 180, 74, "Ship", "#dce6ff", "#4863b4"),
    connector(c.x, c.y - 136, c.x, c.y - 70),
    connector(c.x, c.y + 12, c.x, c.y + 70),
    connector(c.x - 100, c.y + 130, c.x - 180, c.y + 260, "No"),
    connector(c.x + 100, c.y + 130, c.x + 180, c.y + 260, "Yes")
  ];
}

function buildErd(c) {
  return [
    styled("database", c.x - 340, c.y - 80, 230, 160, "users\nid PK\nemail\nrole", "#dce6ff", "#4863b4"),
    styled("database", c.x + 110, c.y - 80, 230, 160, "boards\nid PK\nowner_id FK\ntitle", "#c9f3ed", "#008a8a"),
    styled("database", c.x - 110, c.y + 190, 230, 160, "elements\nid PK\nboard_id FK\ntype", "#fff2b8", "#d99c23"),
    connector(c.x - 110, c.y, c.x + 110, c.y, "1:N"),
    connector(c.x + 225, c.y + 80, c.x + 5, c.y + 190, "1:N")
  ];
}

function buildArchitecture(c) {
  return [
    styled("cloud", c.x - 350, c.y - 60, 220, 120, "Client", "#c9f3ed", "#008a8a"),
    styled("server", c.x - 40, c.y - 80, 230, 160, "Editor Runtime", "#f3dcff", "#8c55b8"),
    styled("database", c.x + 290, c.y - 65, 220, 130, "Local Store", "#dce6ff", "#4863b4"),
    styled("roundrect", c.x - 40, c.y + 170, 230, 100, "Exporter", "#fff2b8", "#d99c23"),
    connector(c.x - 130, c.y, c.x - 40, c.y, "events"),
    connector(c.x + 190, c.y, c.x + 290, c.y, "persist"),
    connector(c.x + 75, c.y + 80, c.x + 75, c.y + 170, "render")
  ];
}

function buildMindmap(c) {
  return [
    styled("ellipse", c.x - 90, c.y - 50, 180, 100, "Product", "#252a32", "#252a32"),
    styled("roundrect", c.x - 400, c.y - 180, 210, 90, "Diagramming", "#c9f3ed", "#008a8a"),
    styled("roundrect", c.x + 190, c.y - 180, 210, 90, "Performance", "#fff2b8", "#d99c23"),
    styled("roundrect", c.x - 400, c.y + 120, 210, 90, "Persistence", "#dce6ff", "#4863b4"),
    styled("roundrect", c.x + 190, c.y + 120, 210, 90, "Export", "#ffd9cf", "#ef6048"),
    connector(c.x - 90, c.y - 20, c.x - 190, c.y - 135),
    connector(c.x + 90, c.y - 20, c.x + 190, c.y - 135),
    connector(c.x - 90, c.y + 20, c.x - 190, c.y + 165),
    connector(c.x + 90, c.y + 20, c.x + 190, c.y + 165)
  ];
}

function initEvents() {
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("dblclick", () => {
    const hit = hitTest(state.pointer.world);
    if (hit) openTextEditor(hit);
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      commitTextEditor();
      const screen = screenEvent(event);
      if (event.ctrlKey || event.metaKey) {
        const next = state.board.viewport.scale * Math.exp(-event.deltaY * 0.0016);
        zoomAt(screen, next);
      } else {
        state.board.viewport.x -= event.deltaX;
        state.board.viewport.y -= event.deltaY;
        scheduleSave();
        requestRender();
      }
    },
    { passive: false }
  );

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", (event) => {
    if (event.code === "Space") state.spaceDown = false;
  });
  textEditor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      textEditor.style.display = "none";
      textEditor.dataset.editingId = "";
      requestRender();
    }
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      commitTextEditor();
    }
  });
  textEditor.addEventListener("blur", commitTextEditor);

  document.querySelectorAll(".tool").forEach((button) => {
    button.addEventListener("click", () => setTool(button.dataset.tool));
  });
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => setTab(button.dataset.tab));
  });
  document.querySelectorAll(".swatches button").forEach((button) => {
    button.addEventListener("click", () => {
      const color = button.dataset.color;
      els.fillInput.value = color;
      applyStyle((style) => {
        style.fill = color;
      });
    });
  });
  document.querySelectorAll("[data-grid]").forEach((button) => {
    button.addEventListener("click", () => {
      beginHistory();
      state.board.settings.gridType = button.dataset.grid;
      endHistory(true);
      requestRender();
    });
  });
  document.querySelectorAll("[data-template]").forEach((button) => {
    button.addEventListener("click", () => addTemplate(button.dataset.template));
  });

  document.querySelector("#undoBtn").addEventListener("click", undo);
  document.querySelector("#redoBtn").addEventListener("click", redo);
  document.querySelector("#fitBtn").addEventListener("click", fitToContent);
  document.querySelector("#exportPngBtn").addEventListener("click", exportPng);
  document.querySelector("#exportSvgBtn").addEventListener("click", exportSvg);
  document.querySelector("#exportJsonBtn").addEventListener("click", exportJson);
  document.querySelector("#importBtn").addEventListener("click", () => fileInput.click());
  document.querySelector("#resetBtn").addEventListener("click", resetBoard);
  document.querySelector("#saveLocalBtn").addEventListener("click", saveNow);
  document.querySelector("#clearStorageBtn").addEventListener("click", clearStorage);
  document.querySelector("#duplicateBtn").addEventListener("click", () => duplicateElements());
  document.querySelector("#deleteBtn").addEventListener("click", deleteSelected);
  document.querySelector("#bringForwardBtn").addEventListener("click", () => moveLayer(1));
  document.querySelector("#sendBackBtn").addEventListener("click", () => moveLayer(-1));
  document.querySelector("#alignLeftBtn").addEventListener("click", () => alignSelection("left"));
  document.querySelector("#alignCenterBtn").addEventListener("click", () => alignSelection("center"));
  document.querySelector("#alignRightBtn").addEventListener("click", () => alignSelection("right"));
  document.querySelector("#zoomOutBtn").addEventListener("click", () => zoomAt(centerScreen(), state.board.viewport.scale / 1.18));
  document.querySelector("#zoomInBtn").addEventListener("click", () => zoomAt(centerScreen(), state.board.viewport.scale * 1.18));
  document.querySelector("#zoomResetBtn").addEventListener("click", () => zoomAt(centerScreen(), 1));

  fileInput.addEventListener("change", () => {
    handleImport(fileInput.files?.[0]);
    fileInput.value = "";
  });
  els.boardTitle.addEventListener("input", () => {
    state.board.title = els.boardTitle.value.trim() || "Untitled board";
    scheduleSave();
  });
  els.fillInput.addEventListener("input", () =>
    applyStyle((style) => {
      style.fill = els.fillInput.value;
    })
  );
  els.strokeInput.addEventListener("input", () =>
    applyStyle((style) => {
      style.stroke = els.strokeInput.value;
    })
  );
  els.strokeWidthInput.addEventListener("input", () =>
    applyStyle((style) => {
      style.strokeWidth = Number(els.strokeWidthInput.value);
      els.strokeWidthOutput.textContent = els.strokeWidthInput.value;
    })
  );
  els.opacityInput.addEventListener("input", () =>
    applyStyle((style) => {
      style.opacity = Number(els.opacityInput.value) / 100;
      els.opacityOutput.textContent = `${els.opacityInput.value}%`;
    })
  );
  els.fontSizeInput.addEventListener("input", () =>
    applyStyle((style) => {
      style.fontSize = Number(els.fontSizeInput.value);
      els.fontSizeOutput.textContent = els.fontSizeInput.value;
    })
  );
  els.gridToggle.addEventListener("change", () => {
    beginHistory();
    state.board.settings.grid = els.gridToggle.checked;
    endHistory(true);
    requestRender();
  });
  els.snapToggle.addEventListener("change", () => {
    beginHistory();
    state.board.settings.snap = els.snapToggle.checked;
    endHistory(true);
  });
  els.gridSizeInput.addEventListener("input", () => {
    state.board.settings.gridSize = Number(els.gridSizeInput.value);
    els.gridSizeOutput.textContent = els.gridSizeInput.value;
    scheduleSave();
    requestRender();
  });
}

function keyDown(event) {
  const isEditing = textEditor.style.display === "block" || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
  if (event.code === "Space" && !isEditing) {
    state.spaceDown = true;
    return;
  }
  if (isEditing) return;
  const modKey = event.metaKey || event.ctrlKey;
  if (modKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  } else if (modKey && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  } else if (modKey && event.key.toLowerCase() === "c") {
    event.preventDefault();
    state.clipboard = selectedElements().map((el) => structuredClone(el));
  } else if (modKey && event.key.toLowerCase() === "v") {
    event.preventDefault();
    pasteClipboard();
  } else if (modKey && event.key.toLowerCase() === "d") {
    event.preventDefault();
    duplicateElements();
  } else if (modKey && event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveNow();
  } else if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    deleteSelected();
  } else if (event.key === "Enter" && state.selectedIds.length === 1) {
    event.preventDefault();
    openTextEditor(selectedElements()[0]);
  } else if (event.key === "Escape") {
    state.selectedIds = [];
    setTool("select");
    updateUi();
    requestRender();
  } else if (event.key === "=" || event.key === "+") {
    zoomAt(centerScreen(), state.board.viewport.scale * 1.14);
  } else if (event.key === "-") {
    zoomAt(centerScreen(), state.board.viewport.scale / 1.14);
  } else if (event.key === "0") {
    zoomAt(centerScreen(), 1);
  } else {
    const toolKey = {
      v: "select",
      h: "pan",
      r: "rect",
      o: "ellipse",
      d: "diamond",
      n: "sticky",
      t: "text",
      a: "arrow"
    }[event.key.toLowerCase()];
    if (toolKey) setTool(toolKey);
  }
}

function pasteClipboard() {
  if (!state.clipboard.length) return;
  beginHistory();
  const pasted = state.clipboard.map((el) => structuredClone(el));
  for (const el of pasted) {
    el.id = uid(el.type);
    if (el.type === "arrow") {
      el.x1 += 36;
      el.y1 += 36;
      el.x2 += 36;
      el.y2 += 36;
    } else {
      el.x += 36;
      el.y += 36;
    }
    state.board.elements.push(el);
  }
  state.selectedIds = pasted.map((el) => el.id);
  hydrateImageCache();
  endHistory(true);
  requestRender();
}

function setTab(tab) {
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("visible", panel.dataset.panel === tab);
  });
}

function centerScreen() {
  const rect = stageRect();
  return { x: rect.width / 2, y: rect.height / 2 };
}

function resetBoard() {
  if (!window.confirm("Reset this local board?")) return;
  beginHistory();
  state.board = defaultBoard();
  state.selectedIds = [];
  hydrateImageCache();
  endHistory(true);
  fitToContent();
}

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
  els.saveState.textContent = "Cleared";
}

function init() {
  els.boardTitle.value = state.board.title;
  hydrateImageCache();
  initEvents();
  setTool("select");
  resizeCanvas();
  fitToContent();
  updateUi();
  requestRender();
}

init();
