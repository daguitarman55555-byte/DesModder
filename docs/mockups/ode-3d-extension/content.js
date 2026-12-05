const script = document.createElement("script");
script.src = chrome.runtime.getURL("main.js");
script.onload = () => {
  window.dispatchEvent(
    new CustomEvent("ode3d-init", {
      detail: chrome.runtime.getURL("worker.js"),
    })
  );
  script.remove();
};
(document.head || document.documentElement).append(script);
