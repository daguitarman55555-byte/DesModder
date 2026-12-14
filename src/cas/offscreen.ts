/**
 * Chrome's offscreen document for SymPy: a service worker cannot start a
 * dedicated worker, so this page does, and answers the background's
 * "cas-sympy-run" messages through it.
 */
import { SympyHost } from "./host";
import type { SympyRequest } from "./protocol";

const host = new SympyHost(chrome.runtime.getURL("cas/worker.js"));

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const message = msg as { type?: string; request?: SympyRequest };
  if (message.type !== "cas-sympy-run" || !message.request) return false;
  void host.ask(message.request).then(sendResponse);
  return true;
});
