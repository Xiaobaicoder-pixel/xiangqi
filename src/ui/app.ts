import { bestMove, EngineClient, type EnginePhase } from "../engine/client.ts";
import { parseFen, positionKey, startPosition } from "../xiangqi/fen.ts";
import {
  applyMove,
  generateLegalMoves,
  inCheck,
  moveFromUci,
  repeatCount,
  resultOf,
  type GameResult,
} from "../xiangqi/movegen.ts";
import {
  PIECE_GLYPH,
  pieceColor,
  START_FEN,
  type Color,
  type Move,
  type Piece,
  type Position,
  type Square,
} from "../xiangqi/types.ts";

const engine = new EngineClient();

let human: Color = "w";
let position: Position = startPosition();
let history: string[] = [positionKey(position)];
let moves: string[] = [];
let selected: Square | null = null;
let lastMove: Move | null = null;
let movetime = 1000;
let generation = 0;
let busy = false;
let outcome: GameResult = "playing";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("缺少 #app");

app.innerHTML = `
  <div class="app">
    <header class="top">
      <h1>中国象棋</h1>
      <div>
        <p class="status" id="status">正在加载引擎</p>
        <p class="note" id="note">点棋子，再点高亮的格子</p>
      </div>
    </header>
    <div class="board-wrap">
      <svg class="board" id="board" viewBox="0 0 9 10" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="disc-fill" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#fffaf1" />
            <stop offset="100%" stop-color="#f3e2c4" />
          </radialGradient>
        </defs>
        <g id="lines"></g>
        <g id="cells"></g>
      </svg>
    </div>
    <footer class="bottom">
      <div class="controls">
        <button class="choice" id="play-red" type="button" aria-pressed="true">执红</button>
        <button class="choice" id="play-black" type="button" aria-pressed="false">执黑</button>
        <button class="primary" id="new-game" type="button">新对局</button>
      </div>
      <label class="time">用时
        <input id="movetime" type="range" min="500" max="2000" step="100" value="1000" />
        <span id="movetime-label">1.0 秒</span>
      </label>
      <p class="legal">
        引擎 Pikafish（GPL-3）在本机浏览器里运行，不把棋局送到服务器。
        <a href="/engine/COPYING.txt">引擎许可</a>
        ·
        <a href="/engine/NNUE-LICENSE.txt">权重许可</a>
        ·
        <a href="/engine/SOURCE.txt">来源</a>
      </p>
    </footer>
  </div>
`;

const statusEl = must("#status");
const noteEl = must("#note");
const boardSvg = mustSvg("#board");
const linesEl = mustSvg("#lines");
const cellsEl = mustSvg("#cells");
const playRed = mustButton("#play-red");
const playBlack = mustButton("#play-black");
const newGame = mustButton("#new-game");
const timeInput = document.querySelector<HTMLInputElement>("#movetime");
const timeLabel = must("#movetime-label");
if (!timeInput) throw new Error("缺少用时滑杆");

drawGrid();
render();

playRed.addEventListener("click", () => begin("w"));
playBlack.addEventListener("click", () => begin("b"));
newGame.addEventListener("click", () => begin(human));
timeInput.addEventListener("input", () => {
  movetime = Number(timeInput.value);
  timeLabel.textContent = `${(movetime / 1000).toFixed(1)} 秒`;
});

engine.onChange = () => {
  render();
};

void (async () => {
  try {
    await engine.whenReady();
    await engine.command("uci");
    await engine.command("setoption name Threads value 1");
    await engine.command("setoption name Hash value 16");
    const ready = await engine.command("isready");
    if (!ready.includes("readyok")) throw new Error(ready || "isready 没有 readyok");
    await engine.command("ucinewgame");
    engine.phase = "ready";
    engine.detail = "就绪";
    render();
    await maybeEngineMove();
  } catch (error) {
    engine.phase = "failed";
    engine.detail = "引擎加载失败";
    noteEl.textContent = error instanceof Error ? error.message : "引擎加载失败";
    render();
  }
})();

function begin(color: Color): void {
  human = color;
  position = parseFen(START_FEN);
  history = [positionKey(position)];
  moves = [];
  selected = null;
  lastMove = null;
  outcome = "playing";
  generation += 1;
  busy = false;
  playRed.setAttribute("aria-pressed", color === "w" ? "true" : "false");
  playBlack.setAttribute("aria-pressed", color === "b" ? "true" : "false");
  render();
  void resetEngine();
}

async function resetEngine(): Promise<void> {
  if (engine.phase === "failed" || engine.phase === "loading") return;
  const gen = generation;
  try {
    await engine.command("ucinewgame");
    if (gen !== generation) return;
    await maybeEngineMove();
  } catch (error) {
    noteEl.textContent = error instanceof Error ? error.message : "引擎没有响应";
  }
}

function humanTurn(): boolean {
  return outcome === "playing" && position.side === human && !busy && engine.phase === "ready";
}

async function maybeEngineMove(): Promise<void> {
  if (outcome !== "playing" || position.side === human) return;
  if (engine.phase !== "ready" && engine.phase !== "thinking") return;
  if (busy) return;
  const gen = generation;
  busy = true;
  engine.phase = "thinking";
  engine.detail = "思考中";
  selected = null;
  render();
  try {
    const listed = moves.length ? `position startpos moves ${moves.join(" ")}` : "position startpos";
    await engine.command(listed);
    const output = await engine.command(`go movetime ${movetime}`);
    if (gen !== generation) return;
    const uci = bestMove(output);
    if (!uci || uci === "(none)" || uci === "0000") {
      noteEl.textContent = "引擎没有给出着法";
      return;
    }
    const move = moveFromUci(position, uci.toLowerCase());
    if (!move) {
      noteEl.textContent = `引擎着法无效：${uci}`;
      engine.phase = "ready";
      engine.detail = "就绪";
      return;
    }
    commit(move);
  } catch (error) {
    if (gen !== generation) return;
    noteEl.textContent = error instanceof Error ? error.message : "引擎没有响应";
  } finally {
    if (gen === generation) {
      busy = false;
      if (engine.phase === "thinking") {
        engine.phase = "ready";
        engine.detail = "就绪";
      }
      render();
    }
  }
}

function commit(move: Move): void {
  position = applyMove(position, move);
  moves.push(move.uci);
  history.push(positionKey(position));
  lastMove = move;
  selected = null;
  outcome = resultOf(position, repeatCount(history, position));
  render();
}

function tryMove(target: Square): void {
  if (!humanTurn() || !selected) return;
  const legal = legalMoves();
  const move = legal.find(
    (item) =>
      item.from.file === selected?.file &&
      item.from.rank === selected?.rank &&
      item.to.file === target.file &&
      item.to.rank === target.rank,
  );
  if (!move) return;
  commit(move);
  void maybeEngineMove();
}

function legalMoves(): Move[] {
  return humanTurn() ? generateLegalMoves(position) : [];
}

function render(): void {
  const phase = engineStatus();
  statusEl.textContent = phase.label;
  statusEl.className = `status ${phase.kind}`;
  noteEl.textContent = phase.note;
  const legal = legalMoves();
  const dests = new Set(
    selected
      ? legal
          .filter((move) => move.from.file === selected?.file && move.from.rank === selected?.rank)
          .map((move) => `${move.to.file},${move.to.rank}`)
      : [],
  );
  const parts: string[] = [];
  for (let row = 0; row < 10; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      const square = fromScreen(col, row);
      const piece = position.board[square.rank][square.file];
      const cx = col + 0.5;
      const cy = row + 0.5;
      const key = `${square.file},${square.rank}`;
      const classes = ["cell"];
      if (dests.has(key)) classes.push(piece ? "capture" : "dest");
      if (selected && selected.file === square.file && selected.rank === square.rank) {
        classes.push("selected");
      }
      if (
        lastMove &&
        ((lastMove.from.file === square.file && lastMove.from.rank === square.rank) ||
          (lastMove.to.file === square.file && lastMove.to.rank === square.rank))
      ) {
        classes.push("last");
      }
      parts.push(
        `<g class="${classes.join(" ")}" data-file="${square.file}" data-rank="${square.rank}" role="button" aria-label="${labelFor(square, piece)}">`,
        `<rect class="hit" x="${col}" y="${row}" width="1" height="1" />`,
      );
      if (classes.includes("last")) {
        parts.push(`<rect class="last-mark" x="${col + 0.12}" y="${row + 0.12}" width="0.76" height="0.76" rx="0.08" />`);
      }
      if (classes.includes("dest")) {
        parts.push(`<circle class="dest-mark" cx="${cx}" cy="${cy}" r="0.14" />`);
      }
      if (classes.includes("capture")) {
        parts.push(`<circle class="capture-mark" cx="${cx}" cy="${cy}" r="0.39" />`);
      }
      if (piece) {
        const color = pieceColor(piece) === "w" ? "red" : "black";
        parts.push(
          `<circle class="disc ${color}" cx="${cx}" cy="${cy}" r="0.42" />`,
          `<text class="glyph ${color}" x="${cx}" y="${cy}" font-size="0.46" dy="0.02">${PIECE_GLYPH[piece]}</text>`,
        );
      }
      parts.push("</g>");
    }
  }
  cellsEl.innerHTML = parts.join("");
}

let dragFrom: Square | null = null;
let dragMoved = false;
let dragX = 0;
let dragY = 0;
let ghost: HTMLElement | null = null;

boardSvg.addEventListener("pointerdown", (event) => {
  if (!humanTurn() || event.button > 0) return;
  const square = squareAt(event.clientX, event.clientY);
  if (!square) return;
  const piece = position.board[square.rank][square.file];
  if (!piece || pieceColor(piece) !== human) return;
  dragFrom = square;
  dragMoved = false;
  dragX = event.clientX;
  dragY = event.clientY;
  boardSvg.setPointerCapture(event.pointerId);
  event.preventDefault();
});

boardSvg.addEventListener("pointerup", (event) => {
  const target = squareAt(event.clientX, event.clientY);
  const from = dragFrom;
  const moved = dragMoved;
  dragFrom = null;
  dragMoved = false;
  ghost?.remove();
  ghost = null;
  if (from && moved && target) {
    selected = from;
    tryMove(target);
    return;
  }
  if (target) onTap(target);
});

boardSvg.addEventListener("pointermove", (event) => {
  if (!dragFrom) return;
  if (Math.hypot(event.clientX - dragX, event.clientY - dragY) > 12) {
    dragMoved = true;
    showGhost(event.clientX, event.clientY);
  }
});

function onTap(square: Square): void {
  if (!humanTurn()) return;
  const piece = position.board[square.rank][square.file];
  if (
    selected &&
    legalMoves().some(
      (move) =>
        move.from.file === selected?.file &&
        move.from.rank === selected?.rank &&
        move.to.file === square.file &&
        move.to.rank === square.rank,
    )
  ) {
    tryMove(square);
    return;
  }
  if (piece && pieceColor(piece) === human) {
    selected = square;
    render();
    return;
  }
  selected = null;
  render();
}

function showGhost(x: number, y: number): void {
  if (!dragFrom) return;
  const piece = position.board[dragFrom.rank][dragFrom.file];
  if (!piece) return;
  if (!ghost) {
    ghost = document.createElement("div");
    ghost.className = `ghost ${pieceColor(piece) === "w" ? "red" : "black"}`;
    ghost.textContent = PIECE_GLYPH[piece];
    const cell = boardSvg.getBoundingClientRect().width / 9;
    const disc = cell * 0.84;
    ghost.style.width = `${disc}px`;
    ghost.style.height = `${disc}px`;
    ghost.style.marginLeft = `${-disc / 2}px`;
    ghost.style.marginTop = `${-disc / 2}px`;
    ghost.style.fontSize = `${cell * 0.46}px`;
    document.body.append(ghost);
  }
  ghost.style.left = `${x}px`;
  ghost.style.top = `${y}px`;
}

function squareAt(x: number, y: number): Square | null {
  const hit = document.elementFromPoint(x, y);
  const node = hit instanceof Element ? hit.closest<SVGGElement>("[data-file]") : null;
  if (!node) return null;
  const file = Number(node.dataset.file);
  const rank = Number(node.dataset.rank);
  if (!Number.isInteger(file) || !Number.isInteger(rank)) return null;
  return { file, rank };
}

function fromScreen(col: number, row: number): Square {
  if (human === "w") return { file: col, rank: 9 - row };
  return { file: 8 - col, rank: row };
}

function engineStatus(): { label: string; kind: EnginePhase | "over"; note: string } {
  if (engine.phase === "failed") {
    return { label: "引擎加载失败", kind: "failed", note: noteEl.textContent || "请刷新页面再试" };
  }
  if (engine.phase === "loading") {
    return { label: engine.detail, kind: "loading", note: "权重约 48 MB，第一次会慢一些" };
  }
  if (busy || engine.phase === "thinking") {
    return { label: "思考中", kind: "thinking", note: "引擎正在本地计算" };
  }
  if (outcome === "checkmate") {
    const loser = position.side === human ? "你输了" : "你赢了";
    return { label: "就绪", kind: "ready", note: `将死，${loser}` };
  }
  if (outcome === "stalemate") {
    const loser = position.side === human ? "你输了" : "你赢了";
    return { label: "就绪", kind: "ready", note: `困毙，${loser}` };
  }
  if (outcome === "draw") {
    return { label: "就绪", kind: "ready", note: "和棋" };
  }
  if (inCheck(position, position.side)) {
    return {
      label: "就绪",
      kind: "ready",
      note: position.side === human ? "将军，轮到你走" : "将军",
    };
  }
  return {
    label: "就绪",
    kind: "ready",
    note: position.side === human ? "轮到你走" : "轮到引擎",
  };
}

function labelFor(square: Square, piece: Piece | null): string {
  const where = `${"abcdefghi"[square.file]}${square.rank}`;
  if (!piece) return where;
  return `${PIECE_GLYPH[piece]} ${where}`;
}

function drawGrid(): void {
  const parts: string[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`;
  for (let i = 0; i < 10; i += 1) {
    const y = i + 0.5;
    parts.push(line(0.5, y, 8.5, y));
  }
  parts.push(line(0.5, 0.5, 0.5, 9.5));
  parts.push(line(8.5, 0.5, 8.5, 9.5));
  for (let file = 1; file <= 7; file += 1) {
    const x = file + 0.5;
    parts.push(line(x, 0.5, x, 4.5));
    parts.push(line(x, 5.5, x, 9.5));
  }
  parts.push(line(3.5, 0.5, 5.5, 2.5));
  parts.push(line(5.5, 0.5, 3.5, 2.5));
  parts.push(line(3.5, 7.5, 5.5, 9.5));
  parts.push(line(5.5, 7.5, 3.5, 9.5));
  parts.push(
    `<text class="river-label" x="2.3" y="5" font-size="0.38">楚河</text>`,
    `<text class="river-label" x="6.7" y="5" font-size="0.38">汉界</text>`,
  );
  linesEl.innerHTML = parts.join("");
}

function must(selector: string): HTMLElement {
  const node = app?.querySelector<HTMLElement>(selector) ?? document.querySelector<HTMLElement>(selector);
  if (!node) throw new Error(`缺少 ${selector}`);
  return node;
}

function mustSvg(selector: string): SVGElement {
  const node = app?.querySelector(selector) ?? document.querySelector(selector);
  if (!(node instanceof SVGElement)) throw new Error(`缺少 ${selector}`);
  return node;
}

function mustButton(selector: string): HTMLButtonElement {
  const node = must(selector);
  if (!(node instanceof HTMLButtonElement)) throw new Error(selector);
  return node;
}
