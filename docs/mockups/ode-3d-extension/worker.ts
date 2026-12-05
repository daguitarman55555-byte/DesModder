import { compute } from "./compute";
export type Job = any;
self.onmessage = ({ data }: MessageEvent) => {
  try {
    compute(data, (v) => self.postMessage(v));
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e) });
  }
};
