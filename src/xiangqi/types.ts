export type Color = "w" | "b";

export type Piece =
  | "K"
  | "A"
  | "B"
  | "N"
  | "R"
  | "C"
  | "P"
  | "k"
  | "a"
  | "b"
  | "n"
  | "r"
  | "c"
  | "p";

export interface Square {
  file: number;
  rank: number;
}

export interface Position {
  /** board[rank][file], rank 0 is Red's back rank. */
  board: (Piece | null)[][];
  side: Color;
  halfmove: number;
  fullmove: number;
}

export interface Move {
  from: Square;
  to: Square;
  uci: string;
}

export const FILES = 9;
export const RANKS = 10;

export const START_FEN =
  "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";

export const PIECE_GLYPH: Record<Piece, string> = {
  K: "帅",
  A: "仕",
  B: "相",
  N: "马",
  R: "车",
  C: "炮",
  P: "兵",
  k: "将",
  a: "士",
  b: "象",
  n: "马",
  r: "车",
  c: "炮",
  p: "卒",
};

/** Whole-piece SVGs: disc and glyph are one image so they cannot drift. */
export const PIECE_ASSET: Record<Piece, string> = {
  K: "/pieces/red-shuai.svg",
  A: "/pieces/red-shi.svg",
  B: "/pieces/red-xiang.svg",
  N: "/pieces/red-ma.svg",
  R: "/pieces/red-che.svg",
  C: "/pieces/red-pao.svg",
  P: "/pieces/red-bing.svg",
  k: "/pieces/black-jiang.svg",
  a: "/pieces/black-shi.svg",
  b: "/pieces/black-xiang.svg",
  n: "/pieces/black-ma.svg",
  r: "/pieces/black-che.svg",
  c: "/pieces/black-pao.svg",
  p: "/pieces/black-zu.svg",
};

export function opposite(color: Color): Color {
  return color === "w" ? "b" : "w";
}

export function pieceColor(piece: Piece): Color {
  return piece === piece.toUpperCase() ? "w" : "b";
}

export function pieceKind(piece: Piece): string {
  return piece.toUpperCase();
}

export function onBoard(file: number, rank: number): boolean {
  return file >= 0 && file < FILES && rank >= 0 && rank < RANKS;
}

export function squareName(square: Square): string {
  return `${String.fromCharCode(97 + square.file)}${square.rank}`;
}

export function parseSquare(uci: string): Square | null {
  if (!/^[a-i][0-9]$/.test(uci)) return null;
  return { file: uci.charCodeAt(0) - 97, rank: Number(uci[1]) };
}

export function sameSquare(a: Square, b: Square): boolean {
  return a.file === b.file && a.rank === b.rank;
}

export function inPalace(color: Color, file: number, rank: number): boolean {
  if (file < 3 || file > 5) return false;
  return color === "w" ? rank <= 2 : rank >= 7;
}

export function onOwnSide(color: Color, rank: number): boolean {
  return color === "w" ? rank <= 4 : rank >= 5;
}
