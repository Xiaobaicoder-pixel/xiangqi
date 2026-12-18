import { positionKey } from "./fen.ts";
import {
  onBoard,
  onOwnSide,
  opposite,
  pieceColor,
  pieceKind,
  squareName,
  inPalace,
  type Color,
  type Move,
  type Piece,
  type Position,
  type Square,
} from "./types.ts";

const HORSE = [
  [1, 2, 0, 1],
  [-1, 2, 0, 1],
  [1, -2, 0, -1],
  [-1, -2, 0, -1],
  [2, 1, 1, 0],
  [2, -1, 1, 0],
  [-2, 1, -1, 0],
  [-2, -1, -1, 0],
] as const;

const ELEPHANT = [
  [2, 2],
  [2, -2],
  [-2, 2],
  [-2, -2],
] as const;

const ADVISOR = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

const KING = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const RAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function at(board: Position["board"], file: number, rank: number): Piece | null {
  return board[rank][file] ?? null;
}

function pushMove(moves: Move[], from: Square, to: Square): void {
  moves.push({ from, to, uci: squareName(from) + squareName(to) });
}

function findKing(pos: Position, color: Color): Square | null {
  const target = color === "w" ? "K" : "k";
  for (let rank = 0; rank < 10; rank += 1) {
    for (let file = 0; file < 9; file += 1) {
      if (pos.board[rank][file] === target) return { file, rank };
    }
  }
  return null;
}

export function kingsFace(board: Position["board"]): boolean {
  let red: Square | null = null;
  let black: Square | null = null;
  for (let rank = 0; rank < 10; rank += 1) {
    for (let file = 0; file < 9; file += 1) {
      const piece = board[rank][file];
      if (piece === "K") red = { file, rank };
      if (piece === "k") black = { file, rank };
    }
  }
  if (!red || !black || red.file !== black.file) return false;
  const file = red.file;
  const low = Math.min(red.rank, black.rank) + 1;
  const high = Math.max(red.rank, black.rank);
  for (let rank = low; rank < high; rank += 1) {
    if (board[rank][file]) return false;
  }
  return true;
}

/** Squares this piece attacks, including the first piece it runs into. */
function attackSquares(board: Position["board"], from: Square, piece: Piece): Square[] {
  const squares: Square[] = [];
  const color = pieceColor(piece);
  const kind = pieceKind(piece);
  const add = (file: number, rank: number): void => {
    if (onBoard(file, rank)) squares.push({ file, rank });
  };

  if (kind === "R") {
    for (const [df, dr] of RAYS) {
      let file = from.file + df;
      let rank = from.rank + dr;
      while (onBoard(file, rank)) {
        squares.push({ file, rank });
        if (at(board, file, rank)) break;
        file += df;
        rank += dr;
      }
    }
  } else if (kind === "C") {
    for (const [df, dr] of RAYS) {
      let file = from.file + df;
      let rank = from.rank + dr;
      let jumped = false;
      while (onBoard(file, rank)) {
        const occupant = at(board, file, rank);
        if (!jumped) {
          if (occupant) jumped = true;
        } else if (occupant) {
          squares.push({ file, rank });
          break;
        }
        file += df;
        rank += dr;
      }
    }
  } else if (kind === "N") {
    for (const [df, dr, legFile, legRank] of HORSE) {
      const eyeFile = from.file + legFile;
      const eyeRank = from.rank + legRank;
      if (!onBoard(eyeFile, eyeRank) || at(board, eyeFile, eyeRank)) continue;
      add(from.file + df, from.rank + dr);
    }
  } else if (kind === "B") {
    for (const [df, dr] of ELEPHANT) {
      const eyeFile = from.file + df / 2;
      const eyeRank = from.rank + dr / 2;
      const file = from.file + df;
      const rank = from.rank + dr;
      if (!onBoard(file, rank) || !onOwnSide(color, rank)) continue;
      if (at(board, eyeFile, eyeRank)) continue;
      squares.push({ file, rank });
    }
  } else if (kind === "A") {
    for (const [df, dr] of ADVISOR) {
      const file = from.file + df;
      const rank = from.rank + dr;
      if (onBoard(file, rank) && inPalace(color, file, rank)) squares.push({ file, rank });
    }
  } else if (kind === "K") {
    for (const [df, dr] of KING) {
      const file = from.file + df;
      const rank = from.rank + dr;
      if (onBoard(file, rank) && inPalace(color, file, rank)) squares.push({ file, rank });
    }
  } else if (kind === "P") {
    const forward = color === "w" ? 1 : -1;
    add(from.file, from.rank + forward);
    const crossed = color === "w" ? from.rank >= 5 : from.rank <= 4;
    if (crossed) {
      add(from.file - 1, from.rank);
      add(from.file + 1, from.rank);
    }
  }
  return squares;
}

function pseudoMoves(pos: Position): Move[] {
  const moves: Move[] = [];
  for (let rank = 0; rank < 10; rank += 1) {
    for (let file = 0; file < 9; file += 1) {
      const piece = pos.board[rank][file];
      if (!piece || pieceColor(piece) !== pos.side) continue;
      const from = { file, rank };
      const kind = pieceKind(piece);
      if (kind === "C") {
        for (const [df, dr] of RAYS) {
          let f = file + df;
          let r = rank + dr;
          let jumped = false;
          while (onBoard(f, r)) {
            const occupant = at(pos.board, f, r);
            if (!jumped) {
              if (!occupant) pushMove(moves, from, { file: f, rank: r });
              else jumped = true;
            } else if (occupant) {
              if (pieceColor(occupant) !== pos.side) pushMove(moves, from, { file: f, rank: r });
              break;
            }
            f += df;
            r += dr;
          }
        }
        continue;
      }
      for (const to of attackSquares(pos.board, from, piece)) {
        const occupant = at(pos.board, to.file, to.rank);
        if (occupant && pieceColor(occupant) === pos.side) continue;
        pushMove(moves, from, to);
      }
    }
  }
  return moves;
}

export function squareAttacked(pos: Position, target: Square, by: Color): boolean {
  for (let rank = 0; rank < 10; rank += 1) {
    for (let file = 0; file < 9; file += 1) {
      const piece = pos.board[rank][file];
      if (!piece || pieceColor(piece) !== by) continue;
      for (const square of attackSquares(pos.board, { file, rank }, piece)) {
        if (square.file === target.file && square.rank === target.rank) return true;
      }
    }
  }
  return false;
}

export function inCheck(pos: Position, color: Color): boolean {
  const king = findKing(pos, color);
  if (!king) return true;
  if (kingsFace(pos.board)) return true;
  return squareAttacked(pos, king, opposite(color));
}

export function applyMove(pos: Position, move: Move): Position {
  const board = pos.board.map((row) => row.slice());
  const piece = board[move.from.rank][move.from.file];
  if (!piece) throw new Error("起点没有棋子");
  const captured = board[move.to.rank][move.to.file];
  board[move.to.rank][move.to.file] = piece;
  board[move.from.rank][move.from.file] = null;
  const pawn = pieceKind(piece) === "P";
  return {
    board,
    side: opposite(pos.side),
    halfmove: captured || pawn ? 0 : pos.halfmove + 1,
    fullmove: pos.side === "b" ? pos.fullmove + 1 : pos.fullmove,
  };
}

export function generateLegalMoves(pos: Position): Move[] {
  const legal: Move[] = [];
  for (const move of pseudoMoves(pos)) {
    const next = applyMove(pos, move);
    if (!inCheck(next, pos.side)) legal.push(move);
  }
  return legal;
}

export function moveFromUci(pos: Position, uci: string): Move | null {
  const normalized = uci.trim().toLowerCase();
  return generateLegalMoves(pos).find((move) => move.uci === normalized) ?? null;
}

export type GameResult = "playing" | "checkmate" | "stalemate" | "draw";

export function resultOf(pos: Position, repeats: number): GameResult {
  if (pos.halfmove >= 120) return "draw";
  if (repeats >= 3) return "draw";
  const moves = generateLegalMoves(pos);
  if (moves.length > 0) return "playing";
  return inCheck(pos, pos.side) ? "checkmate" : "stalemate";
}

export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = generateLegalMoves(pos);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) nodes += perft(applyMove(pos, move), depth - 1);
  return nodes;
}

export function repeatCount(history: string[], pos: Position): number {
  const key = positionKey(pos);
  return history.filter((item) => item === key).length;
}
