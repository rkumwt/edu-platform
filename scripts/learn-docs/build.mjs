#!/usr/bin/env node
// Builds the commit-by-commit learning docs in docs/learn/ from git history.
//
//   node scripts/learn-docs/build.mjs
//
// Each phase = one feature branch merged into main. For every commit the page
// shows the hand-written explanation (content/notes.mjs), every file touched
// with a description derived from the code itself, and the full diff.
// No dependencies: only git and Node.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMMITS, PHASES } from "./content/notes.mjs";
import { EXERCISES } from "./content/exercises.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../..");
const out = join(repo, "docs/learn");

const git = (...args) =>
  execFileSync("git", args, { cwd: repo, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });

// Files whose diff is noise for a reader (still listed, never printed).
const HIDE_DIFF = [
  /pnpm-lock\.yaml$/,
  /\/generated\//,
  /^docs\/learn\//,
  /\.(png|ico|jpg|webp|woff2?)$/,
];
const MAX_DIFF_LINES = 6000;
// Unchanged lines shown around each change; longer unchanged runs are folded.
const CONTEXT = 3;

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Tiny markdown: paragraphs, nested bullets, **bold**, `code`, [links](url). */
function md(text) {
  const inline = (s) =>
    esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  const lines = text.replace(/\r/g, "").split("\n");
  let html = "";
  const stack = [];
  let para = [];
  const flush = () => {
    if (para.length) html += `<p>${inline(para.join(" "))}</p>`;
    para = [];
  };
  const close = (depth) => {
    while (stack.length > depth) html += stack.pop() === "ul" ? "</li></ul>" : "";
  };
  let fence = null;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (fence === null) {
        close(0);
        flush();
        fence = [];
      } else {
        html += `<pre class="code">${esc(fence.join("\n"))}</pre>`;
        fence = null;
      }
      continue;
    }
    if (fence !== null) {
      fence.push(line);
      continue;
    }
    const m = line.match(/^(\s*)[-*] (.*)$/);
    if (m) {
      flush();
      const depth = Math.floor(m[1].length / 2) + 1;
      if (stack.length < depth) {
        while (stack.length < depth) {
          html += "<ul><li>";
          stack.push("ul");
        }
      } else {
        close(depth);
        html += "</li><li>";
      }
      html += inline(m[2]);
    } else if (/^\s*$/.test(line)) {
      close(0);
      flush();
    } else if (stack.length) {
      html += " " + inline(line.trim());
    } else {
      para.push(line.trim());
    }
  }
  close(0);
  flush();
  return html;
}

// ---------- phases from the merge commits on main ----------

function phases() {
  const merges = git("log", "--first-parent", "--merges", "--reverse", "--format=%H|%s", "main")
    .trim()
    .split("\n")
    .map((l) => l.split("|"));
  const list = merges.map(([hash, subject]) => {
    const branch = subject.match(/'([^']+)'/)?.[1] ?? subject;
    const num = Number(branch.match(/feat\/(\d+)/)?.[1]);
    const commits = git("rev-list", "--reverse", "--no-merges", `${hash}^1..${hash}^2`)
      .trim()
      .split("\n")
      .filter(Boolean);
    return { num, branch, merge: hash, commits };
  });
  // Commits made straight on main before the first merge (the initial commit).
  const root = git("rev-list", "--reverse", "--no-merges", "--first-parent", `${merges[0][0]}^1`)
    .trim()
    .split("\n")
    .filter(Boolean);
  list[0].commits = [...root, ...list[0].commits];
  return list.sort((a, b) => a.num - b.num);
}

// ---------- per-commit data ----------

function commitInfo(hash) {
  const [short, date, subject, ...body] = git(
    "show",
    "-s",
    "--format=%h%n%ad%n%s%n%b",
    "--date=short",
    hash,
  ).split("\n");
  const numstat = git("show", "--format=", "--numstat", "-M", hash)
    .trim()
    .split("\n")
    .filter(Boolean);
  const status = git("show", "--format=", "--name-status", "-M", hash)
    .trim()
    .split("\n")
    .filter(Boolean);
  // Full context: each diff carries the whole file, so the page can rebuild the old and new versions
  // (side by side view, full file, copy buttons) without storing them twice.
  const patch = git("show", "--format=", "-M", "--patch", "--no-color", "-U100000", hash);
  const diffs = splitPatch(patch);
  const files = status.map((line, i) => {
    const parts = line.split("\t");
    const code = parts[0][0];
    const path = parts.at(-1);
    const from = code === "R" ? parts[1] : null;
    const [add, del] = numstat[i]?.split("\t") ?? ["0", "0"];
    return { code, path, from, add, del, diff: diffs.get(path) ?? "" };
  });
  return { hash, short, date, subject, body: body.join("\n").trim(), files };
}

function splitPatch(patch) {
  const map = new Map();
  for (const chunk of patch.split(/^(?=diff --git )/m)) {
    const m = chunk.match(/^diff --git a\/.+? b\/(.+)$/m);
    if (m) map.set(m[1], chunk);
  }
  return map;
}

// ---------- describing a file from its own code ----------

function fileContent(hash, path) {
  try {
    return git("show", `${hash}:${path}`);
  } catch {
    return "";
  }
}

function firstDocComment(src) {
  // Prefer the doc comment right above an export (or its decorators).
  const blocks = [...src.matchAll(/\/\*\*([\s\S]*?)\*\/\s*(\S{0,7})/g)];
  const block =
    blocks.find((b) => b[2].startsWith("export") || b[2].startsWith("@")) ??
    blocks.find((b) => b[1].length > 60);
  let text = "";
  if (block) text = block[1].replace(/^\s*\* ?/gm, "").trim();
  else {
    const lines = src.split("\n");
    const top = [];
    for (const l of lines) {
      if (/^\s*(\/\/|#)(?!!)/.test(l) && !/eslint|@ts-|prettier-ignore/.test(l))
        top.push(l.replace(/^\s*(\/\/|#)\s?/, ""));
      else if (top.length || /^\s*$/.test(l) || /^#!/.test(l)) {
        if (top.length) break;
      } else break;
    }
    text = top.join(" ");
  }
  text = text
    .replace(/\s+/g, " ")
    .replace(/@\w+.*$/, "")
    .trim();
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g);
  return (sentences ? sentences.slice(0, 2).join("") : text).trim().slice(0, 320);
}

function role(path) {
  const rules = [
    [/\.e2e-spec\.ts$/, "End-to-end test (boots the whole API against the test database)"],
    [/\.spec\.tsx?$|\.test\.tsx?$/, "Unit test"],
    [/tests\/e2e\/.*\.spec\.ts$/, "Playwright browser test"],
    [/\.controller\.ts$/, "NestJS controller: HTTP routes, validation and permissions"],
    [/\.service\.ts$/, "NestJS service: business logic"],
    [/\.module\.ts$/, "NestJS module: wires providers, controllers and imports together"],
    [/\.guard\.ts$/, "NestJS guard: decides whether a request may continue"],
    [/\.processor\.ts$/, "BullMQ worker: runs queued background jobs"],
    [/\.strategy\.ts$/, "Passport strategy (authentication mechanism)"],
    [/\.decorator\.ts$/, "Custom decorator"],
    [/\.filter\.ts$/, "Exception filter: turns errors into API responses"],
    [/\.interceptor\.ts$/, "Interceptor: wraps every request/response"],
    [/\.seeder\.ts$/, "Seeder: inserts initial data (pnpm db:seed)"],
    [/migration\.sql$/, "Prisma migration: SQL applied by migrate dev/deploy"],
    [/\.prisma$/, "Prisma schema: database models"],
    [/app\/.*\/page\.tsx$|app\/page\.tsx$/, "Next.js page (a URL in the app)"],
    [/app\/.*layout\.tsx$/, "Next.js layout (wraps pages below it)"],
    [/app\/.*route\.ts$/, "Next.js route handler (server endpoint)"],
    [/(loading|error|not-found)\.tsx$/, "Next.js special file (loading / error UI)"],
    [/messages\/(en|hi)\.json$/, "Translation strings (next-intl)"],
    [/components\/.*\.tsx$/, "React component"],
    [/package\.json$/, "Package manifest: scripts and dependencies"],
    [/Dockerfile$/, "Docker image build recipe"],
    [/docker-compose.*\.ya?ml$/, "Docker Compose services"],
    [/\.env.*example$/, "Example environment variables (copy to a real .env)"],
    [/tsconfig.*\.json$/, "TypeScript compiler settings"],
    [/eslint|prettier/, "Lint / formatting config"],
    [/\.md$/, "Documentation"],
    [/\.sh$/, "Shell script"],
  ];
  return rules.find(([re]) => re.test(path))?.[1] ?? "";
}

function addedLines(diff) {
  return diff
    .split("\n")
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .map((l) => l.slice(1));
}

function describe(hash, file) {
  const bits = [];
  const r = role(file.path);
  if (r) bits.push(r + ".");
  if (file.code === "D") return { auto: bits.join(" ") + " Deleted in this commit.", facts: [] };
  const src = /\.(png|ico|jpg|webp|woff2?)$/.test(file.path) ? "" : fileContent(hash, file.path);
  const doc = /\.(ts|tsx|mjs|js|prisma|sh|ya?ml|sql)$|Dockerfile$/.test(file.path)
    ? firstDocComment(src)
    : "";
  if (doc) bits.push(file.code === "A" ? doc : `File purpose: ${doc}`);
  const added = addedLines(file.diff);
  const facts = [];
  const take = (re, fmt, max = 10) => {
    const found = [];
    for (const l of added) {
      const m = l.match(re);
      if (m && !found.includes(fmt(m))) found.push(fmt(m));
    }
    return found.slice(0, max);
  };
  if (/\.(ts|tsx|mjs)$/.test(file.path)) {
    const ctrl = src.match(/@(?:Controller|AdminController)\(\s*"([^"]*)"/)?.[1];
    const routes = take(/@(Get|Post|Put|Patch|Delete)\(\s*(?:"([^"]*)")?/, (m) =>
      `${m[1].toUpperCase()} /${[ctrl, m[2]].filter(Boolean).join("/")}`.replace(/\/+/g, "/"),
    );
    if (routes.length) facts.push(["Routes", routes]);
    const exp = take(
      /^export\s+(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(function|class|const|interface|type|enum)\s+(\w+)/,
      (m) => `${m[2]}`,
      14,
    );
    if (exp.length) facts.push([file.code === "A" ? "Exports" : "New exports", exp]);
    const KW = /^(if|for|while|switch|catch|return|function|constructor|super|await|new|else)$/;
    const methods = take(
      /^\s{2,}(?:(?:public|private|protected|static|readonly|async|get|set)\s+)*(\w+)\s*(?:<[^>]*>)?\(.*\)\s*(?::\s*[^={]+)?\{\s*$/,
      (m) => m[1],
      12,
    ).filter((n) => !KW.test(n));
    if (methods.length)
      facts.push([file.code === "A" ? "Methods" : "Added or changed methods", methods]);
    if (file.code !== "A") {
      const notes = [];
      let cur = [];
      for (const l of added) {
        const m = l.match(/^\s*(?:\/\/|\*|\/\*\*)\s?(.*?)\s*(?:\*\/)?$/);
        if (m && !/eslint|@ts-/.test(l)) cur.push(m[1]);
        else if (cur.length) (notes.push(cur.join(" ").trim()), (cur = []));
      }
      if (cur.length) notes.push(cur.join(" ").trim());
      const useful = notes.filter((n) => n.length > 25).slice(0, 4);
      if (useful.length)
        facts.push(["Comments added in this change", useful.map((n) => n.slice(0, 220))]);
    }
    const tests = take(/^\s*(?:it|test)\(\s*["'`](.+?)["'`]/, (m) => m[1], 8);
    if (tests.length) facts.push(["Tests", tests]);
  }
  if (file.path.endsWith(".prisma")) {
    const models = take(/^(model|enum)\s+(\w+)/, (m) => `${m[1]} ${m[2]}`);
    if (models.length) facts.push(["Models", models]);
  }
  if (file.path.endsWith(".sql")) {
    const t = take(
      /^(CREATE TABLE|ALTER TABLE|CREATE (?:UNIQUE )?INDEX|CREATE TYPE|CREATE SEQUENCE)\s+"?([\w]+)"?/,
      (m) => `${m[1]} ${m[2]}`,
      14,
    );
    if (t.length) facts.push(["SQL", t]);
  }
  if (file.path.endsWith("package.json")) {
    const deps = take(
      /^\s+"((?:@[\w.-]+\/)?[\w.-]+)":\s*"(?:\^|~|workspace:|\d)/,
      (m) => m[1],
      30,
    ).filter(
      (d) => !["name", "version", "type", "private", "main", "types", "default"].includes(d),
    );
    if (deps.length) facts.push(["Added / changed entries", deps]);
  }
  if (/messages\/\w+\.json$/.test(file.path)) {
    const keys = take(/^  "(\w+)": \{/, (m) => m[1]);
    if (keys.length) facts.push(["Message groups", keys]);
  }
  if (/\.env.*example$/.test(file.path)) {
    const vars = take(/^([A-Z0-9_]+)=/, (m) => m[1], 30);
    if (vars.length) facts.push(["Variables", vars]);
  }
  if (file.path.endsWith(".md")) {
    const h = take(/^#{1,3} (.+)$/, (m) => m[1], 8);
    if (h.length) facts.push(["Sections", h]);
  }
  return { auto: bits.join(" "), facts };
}

// ---------- rendering ----------

const STATUS = {
  A: ["added", "Added"],
  M: ["modified", "Modified"],
  D: ["deleted", "Deleted"],
  R: ["renamed", "Renamed"],
};

function renderDiff(file) {
  if (HIDE_DIFF.some((re) => re.test(file.path)))
    return `<p class="muted">Diff not shown (generated or binary file).</p>`;
  const lines = file.diff.split("\n");
  const start = lines.findIndex((l) => l.startsWith("@@"));
  if (start < 0) return `<p class="muted">No textual change (rename or mode change only).</p>`;
  let body = lines.slice(start + 1);
  if (body.at(-1) === "") body.pop();
  let note = "";
  const truncated = body.length > MAX_DIFF_LINES;
  if (truncated) {
    note = `<p class="muted">Showing the first ${MAX_DIFF_LINES} of ${body.length} lines, so the full file and copy buttons are off. Full version: <code>git show ${file.hash}:${esc(file.path)}</code></p>`;
    body = body.slice(0, MAX_DIFF_LINES);
  }
  const kind = (l) => (l[0] === "+" ? "a" : l[0] === "-" ? "d" : l[0] === "\\" ? "n" : "c");
  const kinds = body.map(kind);
  const near = kinds.map(() => false);
  kinds.forEach((k, i) => {
    if (k !== "a" && k !== "d") return;
    for (let j = Math.max(0, i - CONTEXT); j <= Math.min(body.length - 1, i + CONTEXT); j++)
      near[j] = true;
  });
  const line = (i) => `<span class="${kinds[i]}">${esc(body[i]) || " "}</span>`;
  let html = "";
  for (let i = 0; i < body.length;) {
    if (kinds[i] === "c" && !near[i]) {
      let j = i;
      while (j < body.length && kinds[j] === "c" && !near[j]) j++;
      const run = body
        .slice(i, j)
        .map((_, k) => line(i + k))
        .join("");
      html += j - i >= 4 ? `<span class="fold" data-n="${j - i}">${run}</span>` : run;
      i = j;
    } else html += line(i++);
  }
  const can = (on, attrs, label) => (on ? `<button ${attrs}>${label}</button>` : "");
  const changed = file.code === "M" || file.code === "R";
  const tools = `<div class="file-tools">${can(true, 'data-mode="diff" class="on"', "Diff")}${can(changed, 'data-mode="split"', "Side by side")}${can(file.code !== "D", 'data-mode="file"', "Full file")}<span class="gap"></span>${can(!truncated && file.code !== "D", 'data-copy="new"', "Copy file")}${can(!truncated && file.code !== "A", 'data-copy="old"', file.code === "D" ? "Copy deleted file" : "Copy previous version")}</div>`;
  return `${tools}${note}<pre class="diff">${html}</pre><div class="alt"></div>`;
}

function renderCommit(c, idx) {
  const note = COMMITS[c.short] ?? {};
  const counts = { A: 0, M: 0, D: 0, R: 0 };
  c.files.forEach((f) => counts[f.code] !== undefined && counts[f.code]++);
  const rows = c.files
    .map((f, i) => {
      f.hash = c.short;
      const [cls, label] = STATUS[f.code] ?? ["modified", f.code];
      const d = describe(c.hash, f);
      const manual = note.files?.[f.path];
      const facts = d.facts
        .map(([k, v]) =>
          k.startsWith("Comments")
            ? `<div class="fact"><b>${k}:</b><ul>${v.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`
            : `<div class="fact"><b>${k}:</b> ${v.map((x) => `<code>${esc(x)}</code>`).join(" ")}</div>`,
        )
        .join("");
      const slash = f.path.lastIndexOf("/") + 1;
      return `<details class="file" id="f-${c.short}-${i}" data-path="${esc(f.path)}" data-status="${f.code}"><summary><span class="badge ${cls}">${label}</span> <code class="path"><span class="dir">${esc(f.path.slice(0, slash))}</span>${esc(f.path.slice(slash))}</code>${
        f.from ? ` <span class="muted">← ${esc(f.from)}</span>` : ""
      } <span class="stat"><span class="plus">+${f.add}</span> <span class="minus">−${f.del}</span></span></summary>
<div class="explain">${manual ? `<p class="manual">${md(manual)}</p>` : ""}${d.auto ? `<p>${esc(d.auto)}</p>` : ""}${facts}</div>
${renderDiff(f)}</details>`;
    })
    .join("\n");
  return `<section class="commit" id="c-${c.short}" data-n="${idx}" data-subject="${esc(c.subject)}">
<h3><span class="num">${idx}</span> ${esc(c.subject)}</h3>
<p class="meta"><code>${c.short}</code> · ${c.date} · ${counts.A} added, ${counts.M} modified${counts.R ? `, ${counts.R} renamed` : ""}${counts.D ? `, ${counts.D} deleted` : ""} · <code>git show ${c.short}</code></p>
${note.why ? `<div class="why">${md(note.why)}</div>` : ""}
${c.body ? `<blockquote>${md(c.body)}</blockquote>` : ""}
${note.concepts ? `<div class="concepts"><b>Concepts to learn</b>${md(note.concepts.map((x) => "- " + x).join("\n"))}</div>` : ""}
<div class="files-head"><b>Files</b><span class="view-switch"><button data-view="tree">Folder tree</button><button data-view="list">List</button></span></div>
<div class="files">${rows}</div>
<p class="expand"><button data-toggle>Expand all files</button></p>
</section>`;
}

function progressSection(num) {
  const text = readFileSync(join(repo, "docs/PROGRESS.md"), "utf8");
  const re = new RegExp(`^## Phase ${num}:[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m");
  return text.match(re)?.[1].trim() ?? "";
}

function layout(title, nav, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · RPSC Exam Prep build guide</title><link rel="stylesheet" href="style.css"></head>
<body><nav class="side">${nav}</nav><main>${body}</main><script src="app.js"></script></body></html>`;
}

function navHtml(all, current) {
  const item = (href, label, key) =>
    `<a href="${href}"${key === current ? ' class="on"' : ""}>${esc(label)}</a>`;
  return `<a class="brand" href="index.html">Build guide</a>
${item("index.html", "Overview", "index")}
${item("setup.html", "Set up from scratch", "setup")}
<div class="group">Phases</div>
${all.map((p) => item(`phase-${String(p.num).padStart(2, "0")}.html`, `${p.num}. ${PHASES[p.num]?.title ?? p.branch}`, p.num)).join("\n")}
<div class="group">Practice</div>
${item("exercises.html", "Exercises + solutions", "exercises")}`;
}

// Pull a symbol's source (function/class/const) from the current tree, for exercise solutions.
function symbolSource(path, name) {
  const src = readFileSync(join(repo, path), "utf8");
  const lines = src.split("\n");
  let i;
  if (name.includes(".")) {
    // Class.method: find the class, then the method inside it.
    const [cls, method] = name.split(".");
    const c = lines.findIndex((l) => new RegExp(`class\\s+${cls}\\b`).test(l));
    const m = new RegExp(
      `^\\s+(?:(?:public|private|protected|static|async)\\s+)*${method}\\s*[(<]`,
    );
    i = c < 0 ? -1 : lines.findIndex((l, j) => j > c && m.test(l));
  } else {
    const re = new RegExp(
      `^(export\\s+)?(default\\s+)?(async\\s+)?(function|class|const|interface|type)\\s+${name}\\b`,
    );
    i = lines.findIndex((l) => re.test(l));
  }
  if (i < 0) throw new Error(`symbol ${name} not found in ${path}`);
  const decl = i;
  while (i > 0 && /^\s*(\*|\/\*\*|\/\/|@)/.test(lines[i - 1])) i--;
  let depth = 0;
  let seen = false;
  for (let j = decl; j < lines.length; j++) {
    for (const ch of lines[j].replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "")) {
      if (ch === "{" || ch === "(" || ch === "[") (depth++, (seen = true));
      if (ch === "}" || ch === ")" || ch === "]") depth--;
    }
    if (seen && depth <= 0 && (/[};)\]]\s*;?\s*$/.test(lines[j]) || /;\s*$/.test(lines[j])))
      return lines.slice(i, j + 1).join("\n");
  }
  return lines.slice(i, i + 40).join("\n");
}

function renderExercises(all) {
  const body = EXERCISES.map((group) => {
    const items = group.items
      .map((ex, i) => {
        const code = (ex.solutionCode ?? [])
          .map((s) => {
            const src = s.symbol ? symbolSource(s.path, s.symbol) : s.code;
            return `<p class="muted">${s.symbol ? `From <code>${esc(s.path)}</code>` : esc(s.caption ?? "")}</p><pre class="code">${esc(src)}</pre>`;
          })
          .join("");
        return `<article class="exercise" id="${group.id}-${i + 1}">
<h3>${group.phase}.${i + 1} ${esc(ex.title)}</h3>
<div class="task">${md(ex.task)}</div>
${ex.hints ? `<details><summary>Hints</summary>${md(ex.hints.map((h) => "- " + h).join("\n"))}</details>` : ""}
<details class="solution"><summary>Solution</summary>${md(ex.solution)}${code}</details>
</article>`;
      })
      .join("\n");
    return `<section><h2 id="${group.id}">${esc(group.title)}</h2>${group.intro ? md(group.intro) : ""}${items}</section>`;
  }).join("\n");
  const intro = `<h1>Exercises with solutions</h1>
<p>Rebuild the important pieces by hand, in the same order as the phases. Each exercise says what to build and how to check it. Try it first, then open <em>Hints</em>, and only then <em>Solution</em>, which explains the approach and shows the real code from this repository.</p>
<p>Work on a throwaway branch (<code>git switch -c practice</code>), delete or rename the real file you are rebuilding, write your own version, then run the tests named in the exercise. Compare with the solution, then <code>git restore</code> the original.</p>`;
  return layout("Exercises", navHtml(all, "exercises"), intro + body);
}

// ---------- main ----------

const all = phases();
mkdirSync(out, { recursive: true });
copyFileSync(join(here, "assets/style.css"), join(out, "style.css"));
copyFileSync(join(here, "assets/app.js"), join(out, "app.js"));

let total = 0;
const index = [];
for (const p of all) {
  const meta = PHASES[p.num] ?? { title: p.branch, intro: "" };
  const commits = p.commits.map(commitInfo);
  total += commits.length;
  const progress = progressSection(p.num);
  const toc = commits
    .map(
      (c, i) =>
        `<li><a href="#c-${c.short}">${i + 1}. ${esc(c.subject)}</a> <span class="muted">(${c.files.length} files)</span></li>`,
    )
    .join("");
  const body = `<h1>Phase ${p.num}: ${esc(meta.title)}</h1>
<p class="meta">Branch <code>${esc(p.branch)}</code> · ${commits.length} commits · merged in <code>${p.merge.slice(0, 7)}</code></p>
${meta.intro ? `<div class="why">${md(meta.intro)}</div>` : ""}
${progress ? `<details class="progress"><summary>What this phase delivered (from docs/PROGRESS.md)</summary>${md(progress)}</details>` : ""}
<h2>Files in this phase</h2>
<p class="muted">Every file this phase touched, as a folder tree. The badge is the file's state at the end of the phase; the numbers link to each commit that changed it.</p>
<div class="phase-tree" data-phase-tree></div>
<h2>Commits in order</h2><ol class="toc">${toc}</ol>
${commits.map((c, i) => renderCommit(c, i + 1)).join("\n")}`;
  const file = `phase-${String(p.num).padStart(2, "0")}.html`;
  writeFileSync(join(out, file), layout(`Phase ${p.num}`, navHtml(all, p.num), body));
  index.push({ p, meta, file, commits });
}

const overview = readFileSync(join(here, "content/index.html"), "utf8").replace(
  "{{PHASES}}",
  `<table class="phases"><thead><tr><th>Phase</th><th>What gets built</th><th>Commits</th></tr></thead><tbody>${index
    .map(
      ({ p, meta, file, commits }) =>
        `<tr><td><a href="${file}">${p.num}. ${esc(meta.title)}</a></td><td>${esc(meta.summary ?? "")}</td><td>${commits.length}</td></tr>`,
    )
    .join("")}</tbody></table>`,
);
writeFileSync(join(out, "index.html"), layout("Overview", navHtml(all, "index"), overview));
writeFileSync(
  join(out, "setup.html"),
  layout(
    "Set up from scratch",
    navHtml(all, "setup"),
    readFileSync(join(here, "content/setup.html"), "utf8"),
  ),
);
writeFileSync(join(out, "exercises.html"), renderExercises(all));

const missing = index.flatMap(({ commits }) =>
  commits.filter((c) => !COMMITS[c.short]?.why).map((c) => c.short),
);
console.log(
  `docs/learn: ${all.length} phases, ${total} commits${missing.length ? `; commits without notes: ${missing.join(" ")}` : ""}`,
);
