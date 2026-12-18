import {
  FILES,
  RANKS,
  START_FEN,
  type Color,
  type Piece,
  type Position,
} from "./types.ts";

const PIECES = new Set("RNBAKCP rnbakcp".replace(" ", "").split(""));

function emptyBoard(): (Piece | null)[][] {
  return Array.from({ length: RANKS }, () => Array<Piece | null>(FILES).fill(null));
}

export function parseFen(fen: string): Position {
  const parts = fen.trim().split(/\s+/);
  const ranks = parts[0]?.split("/") ?? [];
  if (ranks.length !== RANKS) {
    throw new Error("FEN 棋盘应有 10 行");
  }
  const board = emptyBoard();
  for (let i = 0; i < RANKS; i += 1) {
    const rank = RANKS - 1 - i;
    let file = 0;
    for (const ch of ranks[i] ?? "") {
      if (ch >= "1" && ch <= "9") {
        file += Number(ch);
      } else if (PIECES.has(ch)) {
        if (file >= FILES) throw new Error("FEN 超出棋盘");
        board[rank][file] = ch as Piece;
        file += 1;
      } else {
        throw new Error(`FEN 中有无法识别的符号 ${ch}`);
      }
    }
    if (file !== FILES) throw new Error("FEN 某一行长度不对");
  }
  const side = parts[1];
  if (side !== "w" && side !== "b") throw new Error("FEN 行棋方应为 w 或 b");
  const halfmove = parts.length > 4 ? Number(parts[4]) : 0;
  const fullmove = parts.length > 5 ? Number(parts[5]) : 1;
  return {
    board,
    side: side as Color,
    halfmove: Number.isFinite(halfmove) ? halfmove : 0,
    fullmove: Number.isFinite(fullmove) ? fullmove : 1,
  };
}

export function toFen(pos: Position): string {
  const rows: string[] = [];
  for (let rank = RANKS - 1; rank >= 0; rank -= 1) {
    let row = "";
    let empty = 0;
    for (let file = 0; file < FILES; file += 1) {
      const piece = pos.board[rank][file];
      if (!piece) {
        empty += 1;
      } else {
        if (empty) {
          row += String(empty);
          empty = 0;
        }
        row += piece;
      }
    }
    if (empty) row += String(empty);
    rows.push(row);
  }
  return `${rows.join("/")} ${pos.side} - - ${pos.halfmove} ${pos.fullmove}`;
}

export function startPosition(): Position {
  return parseFen(START_FEN);
}

/** Enough to spot a repeated position. Clocks are left out on purpose. */
export function positionKey(pos: Position): string {
  return `${toFen(pos).split(" ")[0]} ${pos.side}`;
}
