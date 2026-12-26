/*
 * Reads code by name instead of by line, to save an assistant from printing whole stretches of files.
 * It uses the TypeScript that the project already has, and also reads the scripts inside .html files.
 *   node docs/mockups/code.cjs map  <file> [word]     what is defined, with its lines; with a word, only those
 *   node docs/mockups/code.cjs show <file> <name>...  the text of those definitions and nothing else
 *   node docs/mockups/code.cjs uses <name> <file or folder>...   where a name is used, not in comments or text
 */
const ts = require("typescript"),
  fs = require("fs"),
  path = require("path");
const [what, ...rest] = process.argv.slice(2);

/** the text with all that is not script made blank, so that its lines keep their numbers */
function script(file) {
  const text = fs.readFileSync(file, "utf8");
  if (!/\.html?$/.test(file)) return text;
  const blank = (s) => s.replace(/[^\n]/g, " ");
  let out = "",
    at = 0;
  for (const m of text.matchAll(
    /(<script(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)<\/script>/g
  )) {
    // prettier-ignore
    const from = m.index + m[1].length;
    out += `${blank(text.slice(at, from))}${m[2]}`;
    at = from + m[2].length;
  }
  return out + blank(text.slice(at));
}
const parse = (file) =>
  ts.createSourceFile(
    file,
    script(file),
    ts.ScriptTarget.Latest,
    true,
    /\.tsx?$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX
  );

/** every named function, class, method, type and value that spans some lines or stands at the top */
function defined(sf) {
  const list = [],
    line = (p) => sf.getLineAndCharacterOfPosition(p).line + 1;
  const visit = (n, inside, deep) => {
    let name = n.name && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) ? n.name.text : null; // prettier-ignore
    if (ts.isParameter(n) || ts.isBindingElement(n) || ts.isImportSpecifier(n)) name = null; // prettier-ignore
    let whole = n;
    if (name !== null && ts.isVariableDeclaration(n) && n.parent.declarations?.length === 1) whole = n.parent.parent; // prettier-ignore
    if (name !== null) {
      const from = whole.getStart(sf, true),
        a = line(from),
        b = line(whole.end),
        value = n.initializer ?? n,
        code = ts.isFunctionLike(value) || ts.isClassLike(value);
      if (code || b - a >= 4 || deep === 0) {
        list.push({ name: inside ? `${inside}.${name}` : name, a, b, from, to: whole.end, code, deep }); // prettier-ignore
        inside = inside ? `${inside}.${name}` : name;
        deep++;
      }
    }
    ts.forEachChild(n, (k) => visit(k, inside, deep));
  };
  visit(sf, "", 0);
  return list;
}
function files(places) {
  const out = [];
  const walk = (p) => {
    if (fs.statSync(p).isDirectory()) {
      for (const f of fs.readdirSync(p))
        if (!/^(node_modules|dist|\..*)$/.test(f)) walk(path.join(p, f));
    } else if (/\.([cm]?[jt]sx?|html)$/.test(p)) out.push(p);
  };
  places.forEach(walk);
  return out;
}

if (what === "map") {
  const [file, word] = rest,
    all = defined(parse(file)),
    seen = word
      ? all.filter((d) => d.name.toLowerCase().includes(word.toLowerCase()))
      : all.filter((d) => d.deep < 2 && (d.code || d.b - d.a >= 4));
  for (const d of seen) console.log(`${d.a}-${d.b} ${d.name}${d.code ? "()" : ""}`); // prettier-ignore
} else if (what === "show") {
  const [file, ...names] = rest,
    sf = parse(file),
    all = defined(sf);
  for (const name of names) {
    const hits = all.filter((d) => d.name === name || d.name.endsWith(`.${name}`)); // prettier-ignore
    if (!hits.length) console.log(`no ${name} in ${file}: try map ${file} ${name}`); // prettier-ignore
    for (const d of hits)
      console.log(`// ${path.basename(file)}:${d.a} ${d.name}\n${sf.text.slice(d.from, d.to)}`); // prettier-ignore
  }
} else if (what === "uses") {
  const [name, ...places] = rest;
  for (const file of files(places)) {
    if (!fs.readFileSync(file, "utf8").includes(name)) continue;
    const sf = parse(file),
      lines = sf.text.split("\n"),
      at = new Set();
    const visit = (n) => {
      if (ts.isIdentifier(n) && n.text === name)
        at.add(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line);
      ts.forEachChild(n, visit);
    };
    visit(sf);
    for (const l of at) console.log(`${file}:${l + 1} ${lines[l].trim().slice(0, 110)}`); // prettier-ignore
  }
} else
  console.log(
    fs.readFileSync(__filename, "utf8").split("*/")[0].replace("/*\n", "")
  );
