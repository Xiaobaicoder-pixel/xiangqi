/// <reference lib="webworker" />

interface PikafishModule {
  ccall: (name: string, returnType: string, argTypes: string[], args: unknown[]) => unknown;
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    unlink: (path: string) => void;
  };
}

type CreatePikafish = (options: {
  locateFile: (path: string) => string;
}) => Promise<PikafishModule>;

type Inbound =
  | { type: "init"; jsUrl: string; wasmUrl: string; netUrl: string }
  | { type: "command"; id: number; command: string };

let engine: PikafishModule | null = null;

function fail(message: string): void {
  self.postMessage({ type: "failed", message });
}

async function readNet(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`无法下载 NNUE（${response.status}）`);
  }
  const total = Number(response.headers.get("content-length") || 0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    if (!step.value) continue;
    chunks.push(step.value);
    loaded += step.value.byteLength;
    self.postMessage({ type: "progress", loaded, total });
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function loadNet(url: string): Promise<Uint8Array> {
  try {
    return await readNet(url);
  } catch (error) {
    const fallback = new URL(url);
    if (fallback.pathname !== "/__cursor/assets/pikafish.nnue") throw error;
    fallback.pathname = "/engine/pikafish.nnue";
    return await readNet(fallback.href);
  }
}

async function boot(message: Extract<Inbound, { type: "init" }>): Promise<void> {
  const net = await loadNet(message.netUrl);
  const imported = (await import(/* @vite-ignore */ message.jsUrl)) as {
    default: CreatePikafish;
  };
  engine = await imported.default({
    locateFile: (path) => (path.endsWith(".wasm") ? message.wasmUrl : message.jsUrl),
  });
  engine.FS.writeFile("/pikafish.nnue", net);
  const code = engine.ccall("pikafish_initialize", "number", [], []);
  if (code !== 0) throw new Error("pikafish_initialize 失败");
  try {
    engine.FS.unlink("/pikafish.nnue");
  } catch {
    // The weights are already copied into the engine. Keeping the file is fine.
  }
  self.postMessage({ type: "ready" });
}

self.onmessage = (event: MessageEvent<Inbound>) => {
  const message = event.data;
  if (message.type === "init") {
    boot(message).catch((error: unknown) => {
      fail(error instanceof Error ? error.message : String(error));
    });
    return;
  }
  if (!engine) {
    fail("引擎还没有准备好");
    return;
  }
  try {
    const output = String(
      engine.ccall("pikafish_command", "string", ["string"], [message.command]),
    );
    self.postMessage({ type: "result", id: message.id, output });
  } catch (error: unknown) {
    fail(error instanceof Error ? error.message : String(error));
  }
};
