/*
 * Reads code by name instead of by line, to save an assistant from printing whole stretches of files.
 * It uses the TypeScript that the project already has, and also reads the scripts inside .html files.
 *   node docs/mockups/code.cjs map  <file> [word]     what is defined, with its lines; with a word, only those
 *   node docs/mockups/code.cjs show <file> <name>...  the text of those definitions and nothing else
 *   node docs/mockups/code.cjs uses <name> <file or folder>...   where a name is used, not in comments or text
 * With an index of docs/mockups and src, kept in .code/ (not in git); only files that changed are read again:
 *   node docs/mockups/code.cjs find <name>            where it is defined
 *   node docs/mockups/code.cjs deps <file> <name>...  its text, and the first line of each thing of ours that it uses
 *   node docs/mockups/code.cjs callers <name> [all]   which definitions use it, in files that can see one of that
 *                                                     name; the others, often another thing, are only counted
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
    // in a plain .ts file <T> is a type, not the start of a tag
    /\.[cm]?ts$/.test(file)
      ? ts.ScriptKind.TS
      : /\.tsx$/.test(file)
        ? ts.ScriptKind.TSX
        : ts.ScriptKind.JSX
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

// ---------------------------------------------------------------- the index
const root = path.resolve(__dirname, "../.."),
  store = path.join(__dirname, ".code"),
  FORM = 5; // a new number when what is kept changes
/** the names a definition uses that are not its own: plain ones, and those after a dot */
function wants(n) {
  const own = new Set(),
    plain = new Set(),
    dotted = new Set();
  const visit = (k) => {
    if (ts.isIdentifier(k)) {
      const p = k.parent;
      if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p) || ts.isFunctionLike(p) || ts.isClassLike(p)) && p.name === k) own.add(k.text); // prettier-ignore
      else if (ts.isPropertyAccessExpression(p) && p.name === k) dotted.add(k.text); // prettier-ignore
      else if (!((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isMethodDeclaration(p)) && p.name === k)) plain.add(k.text); // prettier-ignore
    }
    ts.forEachChild(k, visit);
  };
  visit(n);
  return [[...plain].filter((x) => !own.has(x)), [...dotted]];
}
function readIn(file) {
  const sf = parse(file),
    all = defined(sf),
    from = [],
    at = new Map(all.map((d) => [`${d.from}:${d.to}`, d]));
  const visit = (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) from.push(n.moduleSpecifier.text); // prettier-ignore
    const d = at.get(`${n.getStart(sf, true)}:${n.end}`);
    if (d && !d.uses) d.uses = wants(n);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  // a page sees the scripts it asks for
  if (/\.html?$/.test(file))
    for (const m of fs.readFileSync(file, "utf8").matchAll(/<script[^>]*\bsrc="([^"?:]+)/g)) from.push(m[1].startsWith(".") ? m[1] : `./${m[1]}`); // prettier-ignore
  return {
    from,
    defs: all.map((d) => ({ name: d.name, a: d.a, b: d.b, code: d.code, deep: d.deep, uses: d.uses ?? [[], []], line: sf.text.slice(d.from, d.to).replace(/^\/\*[\s\S]*?\*\/\s*/, "").split("\n")[0].slice(0, 140) })), // prettier-ignore
  };
}
function index() {
  const kept = path.join(store, "index.json");
  let old = {};
  try {
    const d = JSON.parse(fs.readFileSync(kept, "utf8"));
    if (d.form === FORM) old = d.files;
  } catch {
    // none yet, or cut short: made anew
  }
  const now = {};
  let read = 0;
  for (const p of files([
    path.join(root, "docs/mockups"),
    path.join(root, "src"),
  ])) {
    // prettier-ignore
    const name = path.relative(root, p).replaceAll("\\", "/"),
      s = fs.statSync(p),
      mark = `${s.size}:${s.mtimeMs}`;
    if (old[name]?.mark === mark) now[name] = old[name];
    // what a build wrote is not ours to read
    else if (
      /^(\/\/ [^\n]*\n)?"use strict";\nvar \w+ = \(\(\) => \{/.test(
        fs.readFileSync(p, "utf8").slice(0, 300)
      )
    )
      now[name] = { mark, from: [], defs: [] }; // prettier-ignore
    else {
      now[name] = { mark, ...readIn(p) };
      read++;
    }
  }
  if (read || Object.keys(old).length !== Object.keys(now).length) {
    fs.mkdirSync(store, { recursive: true });
    fs.writeFileSync(path.join(store, ".gitignore"), "*\n");
    // written aside and then moved, so that a stop leaves the old one whole
    const aside = `${kept}.${process.pid}`;
    fs.writeFileSync(aside, JSON.stringify({ form: FORM, files: now }));
    fs.renameSync(aside, kept);
  }
  if (process.env.CODE_SAY) console.error(`${read} of ${Object.keys(now).length} files read`); // prettier-ignore
  return now;
}
/** the files whose names a file can see: itself, what it imports, and beside a page or plain script its folder */
function sees(all, file) {
  const dir = path.posix.dirname(file),
    out = [file];
  for (const f of all[file].from)
    for (const base of f.startsWith(".") ? [path.posix.join(dir, f)] : f.startsWith("#") ? [f.slice(1), `src/${f.slice(1)}`] : [f, `src/${f}`]) // prettier-ignore
      for (const end of ["", ".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx"]) // prettier-ignore
        if (all[base + end]) out.push(base + end);
  if (!all[file].from.length)
    out.push(...Object.keys(all).filter((f) => f !== file && path.posix.dirname(f) === dir && !/check-|\.test\./.test(f))); // prettier-ignore
  return [...new Set(out)];
}
const last = (n) => n.slice(n.lastIndexOf(".") + 1),
  inside = (file) => path.relative(root, path.resolve(file)).replaceAll("\\", "/"); // prettier-ignore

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
} else if (what === "find") {
  for (const [f, { defs }] of Object.entries(index()))
    for (const d of defs)
      if (d.name === rest[0] || last(d.name) === rest[0]) console.log(`${f}:${d.a}-${d.b} ${d.name}  ${d.line}`); // prettier-ignore
} else if (what === "callers") {
  const all = index(),
    has = new Set(Object.keys(all).filter((f) => all[f].defs.some((d) => last(d.name) === rest[0]))); // prettier-ignore
  const show = [];
  let others = 0;
  for (const [f, { defs }] of Object.entries(all)) {
    const hits = defs.filter((d) => last(d.name) !== rest[0] && d.uses.some((u) => u.includes(rest[0]))), // prettier-ignore
      // the innermost only: what holds it uses it too
      own = hits.filter((d) => !hits.some((o) => o !== d && o.a >= d.a && o.b <= d.b && o.deep > d.deep)); // prettier-ignore
    if (!own.length) continue;
    if (rest[1] !== "all" && has.size && !sees(all, f).some((g) => has.has(g)))
      others += own.length; // prettier-ignore
    else show.push(...own.map((d) => `${f}:${d.a}-${d.b} ${d.name}`));
  }
  // a common word is used everywhere: the first forty say enough
  const some = rest[1] === "all" ? show : show.slice(0, 40);
  if (some.length) console.log(some.join("\n"));
  if (some.length < show.length) console.log(`and ${show.length - some.length} more that may mean it`); // prettier-ignore
  if (others) console.log(`and ${others} in files that see no ${rest[0]} of ours (callers ${rest[0]} all)`); // prettier-ignore
} else if (what === "deps") {
  const [file, ...names] = rest,
    all = index(),
    here = inside(file);
  if (!all[here]) {
    console.log(`${here} is not in the index`);
    process.exit(1);
  }
  const text = script(file).split("\n"),
    near = sees(all, here),
    told = new Set();
  let none = 0;
  for (const name of names) {
    const hits = all[here].defs.filter((d) => d.name === name || d.name.endsWith(`.${name}`)); // prettier-ignore
    if (!hits.length) {
      none++;
      console.log(`no ${name} in ${here}: try map ${file} ${name}`);
    }
    for (const d of hits) {
      console.log(`// ${here}:${d.a} ${d.name}\n${text.slice(d.a - 1, d.b).join("\n")}`); // prettier-ignore
      const [plain, dotted] = d.uses;
      for (const [list, whole] of [[plain, true], [dotted, false]]) // prettier-ignore
        for (const u of list) {
          for (const f of near) {
            const found = all[f].defs.filter(
              (o) =>
                last(o.name) === u &&
                !(f === here && o.a >= d.a && o.b <= d.b) &&
                // a plain name is at the top, or beside or round this one; one after a dot belongs to something
                (whole
                  ? o.deep === 0 || (f === here && d.name.startsWith(o.name.slice(0, -u.length))) // prettier-ignore
                  : o.deep > 0 && o.code)
            );
            // a name after a dot that several things have says nothing
            if (!found.length || (!whole && found.length > 1)) continue;
            const o = found[0],
              key = `${f}:${o.a} ${o.name}`;
            if (!told.has(key)) told.add(key), console.log(`//   uses ${key}: ${o.line}`); // prettier-ignore
            break;
          }
        }
    }
  }
  if (none) process.exitCode = 1;
} else
  console.log(
    fs.readFileSync(__filename, "utf8").split("*/")[0].replace("/*\n", "")
  );
