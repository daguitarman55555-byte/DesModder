import type { Job } from "./worker";
/** Termination cancels a synchronous integrator too; stale answers never draw. */
export class WorkerClient {
  private worker?: Worker;
  private generation = 0;
  constructor(
    private url: string,
    private receive: (value: unknown) => void
  ) {}
  run(job: Omit<Job, "id">) {
    this.worker?.terminate();
    const id = ++this.generation;
    const worker = (this.worker = new Worker(this.url));
    worker.onmessage = (e) => {
      if (e.data.id === this.generation) this.receive(e.data);
    };
    worker.onerror = (e) => {
      if (id === this.generation) this.receive({ id, error: e.message });
    };
    worker.postMessage({ ...job, id });
  }
  stop() {
    this.generation++;
    this.worker?.terminate();
    this.worker = undefined;
  }
}
