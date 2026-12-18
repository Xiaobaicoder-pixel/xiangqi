import assert from "node:assert/strict";
import { parseFen, startPosition, toFen } from "./fen.ts";
import {
  generateLegalMoves,
  inCheck,
  kingsFace,
  moveFromUci,
  perft,
} from "./movegen.ts";
import { START_FEN } from "./types.ts";

function ucis(fen: string): string[] {
  return generateLegalMoves(parseFen(fen))
    .map((move) => move.uci)
    .sort();
}

const start = startPosition();
assert.equal(toFen(start), START_FEN);
assert.equal(perft(start, 1), 44);
assert.equal(perft(start, 2), 1920);
assert.equal(perft(start, 3), 79666);

const opening = new Set(ucis(START_FEN));
assert.equal(opening.has("a0a1"), true);
assert.equal(opening.has("b0a2"), true);
assert.equal(opening.has("b0c2"), true);
assert.equal(opening.has("b2b3"), true);
assert.equal(opening.has("h2e2"), true);
assert.equal(opening.has("e0e1"), true);
assert.equal(opening.has("a3a4"), true);
assert.equal(opening.has("b0d1"), false, "马腿被相挡住");

const cannon = ucis("3k5/9/9/9/9/9/9/CN1r5/9/4K4 w - - 0 1");
assert.equal(cannon.includes("a2d2"), true, "隔一子可以吃");
assert.equal(cannon.includes("a2b2"), false, "不能吃紧挨着的炮架");
assert.equal(cannon.includes("a2c2"), false, "翻过炮架后的空位不是走子");
assert.equal(cannon.includes("a2a3"), true, "无子直线可以走");
assert.equal(ucis("3k5/9/9/9/9/9/9/n2R5/9/4K4 w - - 0 1").includes("d2a2"), true);

const horse = ucis("3k5/9/9/9/9/9/9/9/1P7/1N2K4 w - - 0 1");
assert.equal(horse.includes("b0a2"), false, "马腿被兵挡住");
assert.equal(horse.includes("b0c2"), false, "马腿被兵挡住");

const elephant = ucis("3k5/9/9/9/9/9/9/9/3P5/2B1K4 w - - 0 1");
assert.equal(elephant.includes("c0e2"), false, "塞象眼");
assert.equal(elephant.includes("c0a2"), true);
assert.equal(
  ucis("3k5/9/9/9/9/4B4/9/9/9/4K4 w - - 0 1").includes("e4g6"),
  false,
  "相不能过河",
);

const palace = ucis("3k5/9/9/9/9/9/9/9/9/3AK4 w - - 0 1");
assert.equal(palace.includes("d0e1"), true);
assert.equal(palace.includes("d0c1"), false, "仕不能出宫");
assert.equal(palace.includes("e0d0"), false, "帅不能吃自己的仕，也不能出宫到被占格以外");
assert.equal(palace.includes("e0e1"), true);
assert.equal(palace.includes("e0f0"), true);

const pawn = ucis("3k5/9/9/9/9/4P4/9/9/9/4K4 w - - 0 1");
assert.deepEqual(
  pawn.filter((move) => move.startsWith("e4")),
  ["e4e5"],
);
const crossed = ucis("3k5/9/9/9/4P4/9/9/9/9/4K4 w - - 0 1");
assert.equal(crossed.includes("e5d5"), true);
assert.equal(crossed.includes("e5f5"), true);
assert.equal(crossed.includes("e5e6"), true);
assert.equal(crossed.includes("e5e4"), false, "兵不能后退");

const blackPawn = ucis("3k5/9/9/9/9/4p4/9/9/9/4K4 b - - 0 1");
assert.equal(blackPawn.includes("e4e3"), true);
assert.equal(blackPawn.includes("e4d4"), true);
assert.equal(blackPawn.includes("e4e5"), false);

const facing = parseFen("4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1");
assert.equal(kingsFace(facing.board), true);
assert.equal(inCheck(facing, "w"), true);
const facingMoves = generateLegalMoves(facing).map((move) => move.uci);
assert.equal(facingMoves.includes("e0e1"), false, "飞将：帅不能再面对将");
assert.equal(facingMoves.includes("e0d0"), true);
assert.equal(facingMoves.includes("e0f0"), true);

const rookCheck = parseFen("3k5/4r4/9/9/9/9/9/9/9/4K4 w - - 0 1");
assert.equal(inCheck(rookCheck, "w"), true);
assert.equal(moveFromUci(rookCheck, "e0e1"), null, "走后仍被将军");
assert.equal(moveFromUci(rookCheck, "e0d0"), null, "走到 d 路会和对方将面对面");
assert.ok(moveFromUci(rookCheck, "e0f0"));

console.log("rules ok", { perft1: 44, perft2: 1920, perft3: 79666 });
