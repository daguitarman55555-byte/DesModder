/*
 * Which Chrome a check or a film runs in: the kind without any window ("shell") where the one this
 * puppeteer wants has been fetched, else the usual one without a window. A new computer may have only
 * the second.
 */
const fs = require("fs"),
  puppeteer = require("../../../node_modules/puppeteer");
module.exports = (() => {
  try {
    return fs.existsSync(puppeteer.executablePath({ headless: "shell" }))
      ? "shell"
      : true;
  } catch {
    return true;
  }
})();
