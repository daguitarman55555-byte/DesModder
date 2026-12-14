import "./globals/env";
import { SympyHost } from "./cas/host";
import type { SympyAnswer, SympyRequest } from "./cas/protocol";
import { sendHeartbeat } from "./plugins/wakatime/heartbeat.ts";
import {
  spotifyIsSignedIn,
  spotifyNext,
  spotifyOpen,
  spotifyPause,
  spotifyPlay,
  spotifyPlaybackState,
  spotifyPrevious,
  spotifyResume,
  spotifySignIn,
  spotifySignOut,
} from "./spotify";

// SymPy, behind the extension's own engine (src/cas): in Chrome through an
// offscreen document, since a service worker cannot start a worker; in
// Firefox's background page directly.
const SYMPY_URL = "cas/offscreen.html";
let firefoxHost: SympyHost | undefined;
let creating: Promise<void> | undefined;
async function askSympy(request: SympyRequest): Promise<SympyAnswer> {
  if (BROWSER !== "chrome") {
    firefoxHost ??= new SympyHost(chrome.runtime.getURL("cas/worker.js"));
    return await firefoxHost.ask(request);
  }
  const { offscreen } = chrome as unknown as {
    offscreen: {
      hasDocument?: () => Promise<boolean>;
      createDocument: (o: {
        url: string;
        reasons: string[];
        justification: string;
      }) => Promise<void>;
    };
  };
  const open = (await offscreen.hasDocument?.()) ?? false;
  if (!open) {
    creating ??= offscreen
      .createDocument({
        url: SYMPY_URL,
        reasons: ["WORKERS"],
        justification: "Runs SymPy in a worker for exact calculus answers.",
      })
      .finally(() => (creating = undefined));
    await creating;
  }
  return await chrome.runtime.sendMessage({
    type: "cas-sympy-run",
    request,
  });
}

// Send requests that would otherwise be blocked by CORS if sent from a content script
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "cas-sympy-run") return false;
  if (msg.type === "cas-sympy") {
    void askSympy(msg.request as SympyRequest).then(sendResponse, (error) =>
      sendResponse({ ok: false, error: String(error) })
    );
    return true;
  }
  if (msg.type === "send-background-heartbeat") {
    void sendHeartbeat(msg.options, sendResponse);
  } else if (msg.type === "audio-lab-spotify") {
    const operation = async () => {
      switch (msg.action) {
        case "sign-in":
          return await spotifySignIn();
        case "status":
          return await spotifyIsSignedIn();
        case "play":
          await spotifyPlay(msg.uri);
          return undefined;
        case "pause":
          await spotifyPause();
          return undefined;
        case "resume":
          await spotifyResume();
          return undefined;
        case "next":
          await spotifyNext();
          return undefined;
        case "previous":
          await spotifyPrevious();
          return undefined;
        case "playback-state":
          return await spotifyPlaybackState();
        case "open":
          await spotifyOpen();
          return undefined;
        case "sign-out":
          await spotifySignOut();
          return undefined;
        default:
          throw new Error("Unknown Spotify operation.");
      }
    };
    void operation().then(
      (value) => sendResponse({ ok: true, value }),
      (error: unknown) =>
        sendResponse({
          ok: false,
          error:
            error instanceof Error ? error.message : "Spotify request failed.",
        })
    );
  }
  return true;
});

// Open /calculator when the browser action is clicked.
if (BROWSER === "chrome") {
  chrome.action.onClicked?.addListener(() => {
    void chrome.tabs.create({
      url: "https://www.desmos.com/calculator",
    });
  });
} else {
  // MV2, see https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/browserAction
  chrome.browserAction.onClicked?.addListener(() => {
    void chrome.tabs.create({
      url: "https://www.desmos.com/calculator",
    });
  });
}

if (BROWSER === "firefox") {
  // Inside this block is the manifest v2 web request manipulation
  // The MV3 manipulation is done through public/chrome/net_request_rules.json
  // Description of why this works is in public/chrome/net_request_rules.md

  // Block the initial load of calculator.js in order to run a modified version later
  chrome.webRequest.onBeforeRequest.addListener(
    ({ url }) => ({
      cancel:
        url.endsWith(".js") && !url.startsWith("https://maintain.desmos.com"),
    }),
    {
      urls: [
        "https://*.desmos.com/assets/build/calculator_desktop-*.js",
        "https://*.desmos.com/assets/build/calculator_geometry-*.js",
        "https://*.desmos.com/assets/build/calculator_3d-*.js",
        "https://*.desmos.com/assets/build/shared_calculator_desktop-*.js",
      ],
    },
    ["blocking"]
  );
  // Modify headers on all resources to enabled SharedArrayBuffer for FFmpeg
  chrome.webRequest.onHeadersReceived.addListener(
    (details) => ({
      ...details,
      responseHeaders: [
        ...(details.responseHeaders?.filter(
          ({ name }) =>
            name !== "Cross-Origin-Embedder-Policy" &&
            name !== "Cross-Origin-Opener-Policy"
        ) ?? []),
        {
          name: "Cross-Origin-Embedder-Policy",
          value: "require-corp",
        },
        {
          name: "Cross-Origin-Opener-Policy",
          value: "same-origin",
        },
      ],
    }),
    {
      urls: [
        "https://*.desmos.com/calculator*",
        "https://*.desmos.com/geometry*",
        "https://*.desmos.com/3d*",
        "https://*.desmos.com/notebook*",
      ],
    },
    ["blocking", "responseHeaders"]
  );
  chrome.webRequest.onHeadersReceived.addListener(
    (details) => ({
      ...details,
      responseHeaders: [
        ...(details.responseHeaders?.filter(
          ({ name }) => name !== "Cross-Origin-Resource-Policy"
        ) ?? []),
        {
          name: "Cross-Origin-Resource-Policy",
          value: "cross-origin",
        },
      ],
    }),
    {
      urls: [
        "https://saved-work.desmos.com/calc_thumbs/**/*",
        "https://saved-work.desmos.com/calc-recovery-thumbs/**/*",
        "https://saved-work.desmos.com/calc-3d-thumbs/**/*",
      ],
    },
    ["blocking", "responseHeaders"]
  );
}
