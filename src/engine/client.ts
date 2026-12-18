export type EnginePhase = "loading" | "ready" | "thinking" | "failed";

type WorkerEvent =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "failed"; message: string }
  | { type: "result"; id: number; output: string };

interface Pending {
  resolve: (output: string) => void;
  reject: (error: Error) => void;
}

export class EngineClient {
  phase: EnginePhase = "loading";
  detail = "正在加载引擎";
  onChange: () => void = () => {};
  onProgress: (loaded: number, total: number) => void = () => {};

  private worker: Worker;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private readyPromise: Promise<void>;
  private markReady = () => {};
  private markFailed = (_error: Error) => {};

  constructor() {
    this.readyPromise = new Promise((resolve, reject) => {
      this.markReady = resolve;
      this.markFailed = reject;
    });
    this.worker = new Worker(new URL("./pikafish.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.onmessage = (event: MessageEvent<WorkerEvent>) => {
      this.handle(event.data);
    };
    this.worker.onerror = () => {
      this.fail("Worker 无法启动");
    };
    const origin = location.origin;
    this.worker.postMessage({
      type: "init",
      jsUrl: `${origin}/engine/pikafish.js`,
      wasmUrl: `${origin}/engine/pikafish.wasm`,
      netUrl: `${origin}/__cursor/assets/pikafish.nnue`,
    });
  }

  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  async command(command: string): Promise<string> {
    await this.readyPromise;
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ type: "command", id, command });
    });
  }

  private handle(event: WorkerEvent): void {
    if (event.type === "progress") {
      const percent = event.total > 0 ? Math.round((event.loaded / event.total) * 100) : 0;
      this.detail = event.total > 0 ? `正在加载引擎 ${percent}%` : "正在加载引擎";
      this.onProgress(event.loaded, event.total);
      this.onChange();
      return;
    }
    if (event.type === "ready") {
      this.phase = "ready";
      this.detail = "就绪";
      this.markReady();
      this.onChange();
      return;
    }
    if (event.type === "failed") {
      this.fail(event.message);
      return;
    }
    const pending = this.pending.get(event.id);
    if (!pending) return;
    this.pending.delete(event.id);
    pending.resolve(event.output);
  }

  private fail(message: string): void {
    this.phase = "failed";
    this.detail = "引擎加载失败";
    const error = new Error(message);
    this.markFailed(error);
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
    this.onChange();
  }
}

export function bestMove(output: string): string | null {
  const match = output.match(/bestmove\s+(\S+)/);
  return match?.[1] ?? null;
}
