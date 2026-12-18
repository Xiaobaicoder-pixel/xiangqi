import { readFileSync } from "node:fs";
import { startPosition } from "../src/xiangqi/fen.ts";
import { moveFromUci } from "../src/xiangqi/movegen.ts";
import createPikafish from "../public/engine/pikafish.js";

interface Engine {
  ccall: (name: string, returnType: string, argTypes: string[], args: unknown[]) => unknown;
  FS: { writeFile: (path: string, data: Uint8Array) => void };
}

function netFile(): URL {
  const asset = new URL("../public/__cursor/assets/pikafish.nnue", import.meta.url);
  const legacy = new URL("../public/engine/pikafish.nnue", import.meta.url);
  try {
    readFileSync(asset);
    return asset;
  } catch {
    return legacy;
  }
}

const net = new Uint8Array(readFileSync(netFile()));
const engine = (await createPikafish({
  locateFile: (path: string) => new URL(`../public/engine/${path}`, import.meta.url).href,
})) as Engine;

engine.FS.writeFile("/pikafish.nnue", net);
const code = engine.ccall("pikafish_initialize", "number", [], []);
if (code !== 0) throw new Error(`initialize returned ${String(code)}`);

function command(line: string): string {
  const output = engine.ccall("pikafish_command", "string", ["string"], [line]);
  return String(output ?? "");
}

const id = command("uci");
if (!id.includes("uciok")) throw new Error(`uci failed:\n${id}`);
command("setoption name Threads value 1");
command("setoption name Hash value 16");
const ready = command("isready");
if (!ready.includes("readyok")) throw new Error(`isready failed:\n${ready}`);
command("ucinewgame");
command("position startpos");
const searched = command("go movetime 400");
const match = searched.match(/bestmove\s+([a-i][0-9][a-i][0-9])/);
if (!match) throw new Error(`no legal-looking bestmove:\n${searched}`);
const uci = match[1];
const move = moveFromUci(startPosition(), uci);
if (!move) throw new Error(`engine move ${uci} is illegal in the rules layer:\n${searched}`);
if (!searched.includes("NNUE evaluation using pikafish.nnue")) {
  throw new Error(`engine did not confirm the NNUE net:\n${searched}`);
}
console.log("smoke ok", uci);
