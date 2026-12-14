/**
 * The SymPy worker's keeper, in the Chrome offscreen document and the
 * Firefox background page: started on the first request (3–6 s, measured
 * in docs/CAS_ENGINE_CHROME_PROBE.md), stopped after a few idle minutes so
 * its ~340 MB is given back, and restarted after a request that runs past
 * its time (SymPy's integrate can search for minutes).
 */
import type { SympyAnswer, SympyRequest } from "./protocol";

/** Longest a request may run before the worker is stopped. */
const TIME_LIMIT_MS = 30_000;
/** Idle time after which the worker is stopped. */
const IDLE_MS = 3 * 60_000;

interface Pending {
  resolve: (answer: SympyAnswer) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class SympyHost {
  private worker?: Worker;
  private next = 0;
  private readonly pending = new Map<number, Pending>();
  private idle?: ReturnType<typeof setTimeout>;

  constructor(private readonly workerURL: string) {}

  async ask(request: SympyRequest): Promise<SympyAnswer> {
    const worker = this.start();
    const id = this.next++;
    if (this.idle) clearTimeout(this.idle);
    return await new Promise((resolve) => {
      const timer = setTimeout(() => {
        // Pyodide cannot be interrupted from here: the whole worker goes,
        // and every request waiting on it is answered "no".
        this.stop("SymPy took too long");
      }, TIME_LIMIT_MS);
      this.pending.set(id, { resolve, timer });
      worker.postMessage({ id, request });
    });
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(this.workerURL);
    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as
        | { type: "answer"; id: number; answer: SympyAnswer }
        | { type: "ready" }
        | { type: "fatal"; error: string };
      if (data.type === "fatal")
        this.stop(`SymPy did not start: ${data.error}`);
      if (data.type !== "answer") return;
      const waiting = this.pending.get(data.id);
      if (!waiting) return;
      clearTimeout(waiting.timer);
      this.pending.delete(data.id);
      waiting.resolve(data.answer);
      if (!this.pending.size)
        this.idle = setTimeout(() => this.stop("idle"), IDLE_MS);
    };
    worker.onerror = () => this.stop("SymPy stopped");
    this.worker = worker;
    return worker;
  }

  private stop(reason: string) {
    this.worker?.terminate();
    this.worker = undefined;
    for (const { resolve, timer } of this.pending.values()) {
      clearTimeout(timer);
      resolve({ ok: false, error: reason });
    }
    this.pending.clear();
  }
}
