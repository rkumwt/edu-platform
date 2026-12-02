// Client-side behaviour for the build guide: folder trees, file views (diff, side by side,
// full file), copy buttons, folded unchanged lines and "Expand all files".

const STATUS = {
  A: ["added", "Added"],
  M: ["modified", "Modified"],
  D: ["deleted", "Deleted"],
  R: ["renamed", "Renamed"],
};

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
};

// ---------- folder trees ----------

// Build { dirs: Map<name, node>, files: [] } from paths, then merge folders that only hold
// one folder ("apps" > "api" > "src" becomes "apps/api/src") so the tree stays shallow.
function buildTree(items) {
  const root = { dirs: new Map(), files: [] };
  for (const item of items) {
    const parts = item.path.split("/");
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (!node.dirs.has(part)) node.dirs.set(part, { dirs: new Map(), files: [] });
      node = node.dirs.get(part);
    }
    node.files.push(item);
  }
  const squash = (node) => {
    for (const [name, child] of [...node.dirs]) {
      let label = name;
      let cur = child;
      while (cur.files.length === 0 && cur.dirs.size === 1) {
        const [[n, c]] = cur.dirs;
        label += "/" + n;
        cur = c;
      }
      node.dirs.delete(name);
      node.dirs.set(label, cur);
      squash(cur);
    }
  };
  squash(root);
  return root;
}

const countFiles = (node) =>
  node.files.length + [...node.dirs.values()].reduce((n, d) => n + countFiles(d), 0);

function renderTree(node, leaf) {
  const box = el("div", { class: "tree-level" });
  const dirs = [...node.dirs].sort(([a], [b]) => a.localeCompare(b));
  for (const [name, child] of dirs) {
    const summary = el(
      "summary",
      {},
      el("span", { class: "folder", text: name + "/" }),
      el("span", { class: "count", text: String(countFiles(child)) }),
    );
    box.append(el("details", { class: "dir", open: "" }, summary, renderTree(child, leaf)));
  }
  const files = [...node.files].sort((a, b) => a.path.localeCompare(b.path));
  for (const item of files) box.append(leaf(item));
  return box;
}

// Each commit's file list can be shown as a tree (the file rows are moved into folders) or as
// the original flat list. The choice is remembered.
function setView(view) {
  try {
    localStorage.setItem("learn-view", view);
  } catch {}
  document.querySelectorAll("section.commit").forEach((section) => {
    const box = section.querySelector(".files");
    if (!box.originalRows) box.originalRows = [...box.querySelectorAll(":scope details.file")];
    const rows = box.originalRows;
    box.textContent = "";
    if (view === "tree") {
      box.classList.add("tree");
      box.append(
        renderTree(
          buildTree(rows.map((row) => ({ path: row.dataset.path, row }))),
          (item) => item.row,
        ),
      );
    } else {
      box.classList.remove("tree");
      box.append(...rows);
    }
    section
      .querySelectorAll("[data-view]")
      .forEach((b) => b.classList.toggle("on", b.dataset.view === view));
  });
}

document
  .querySelectorAll("[data-view]")
  .forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
let savedView = "tree";
try {
  savedView = localStorage.getItem("learn-view") ?? "tree";
} catch {}
if (document.querySelector("section.commit")) setView(savedView);

// Phase overview: every file the phase touched, with links to the commits that changed it.
const phaseTree = document.querySelector("[data-phase-tree]");
if (phaseTree) {
  const byPath = new Map();
  document.querySelectorAll("section.commit").forEach((section) => {
    section.querySelectorAll("details.file").forEach((row) => {
      const path = row.dataset.path;
      if (!byPath.has(path)) byPath.set(path, { path, touches: [] });
      byPath.get(path).touches.push({
        n: section.dataset.n,
        subject: section.dataset.subject,
        status: row.dataset.status,
        id: row.id,
      });
    });
  });
  const leaf = ({ path, touches }) => {
    const last = touches.at(-1).status;
    const first = touches[0].status;
    const final = last === "D" ? "D" : first === "A" ? "A" : first === "R" ? "R" : "M";
    const [cls, label] = STATUS[final];
    const chips = touches.map((t) =>
      el("a", {
        href: "#" + t.id,
        class: "chip",
        title: `Commit ${t.n}: ${t.subject} (${STATUS[t.status]?.[1] ?? t.status})`,
        text: `${t.n}`,
      }),
    );
    return el(
      "div",
      { class: "leaf" },
      el("span", { class: `badge ${cls}`, text: label }),
      el("code", { text: path.split("/").pop() }),
      el("span", { class: "chips" }, ...chips),
    );
  };
  const files = [...byPath.values()];
  phaseTree.append(
    el("p", { class: "meta", text: `${files.length} files` }),
    renderTree(buildTree(files), leaf),
  );
}

// ---------- opening a file from a link ----------

function openTarget() {
  const target = location.hash && document.getElementById(location.hash.slice(1));
  if (!target) return;
  for (let node = target; node; node = node.parentElement)
    if (node.tagName === "DETAILS") node.open = true;
  target.scrollIntoView();
}
window.addEventListener("hashchange", openTarget);
openTarget();

// ---------- file views ----------

// The diff holds the whole file (full context), so both versions can be rebuilt from it.
const diffLines = (pre) =>
  [...pre.querySelectorAll("span.a, span.d, span.c")].map((span) => ({
    kind: span.className,
    text: span.textContent.slice(1),
  }));
const version = (pre, which) =>
  diffLines(pre)
    .filter((l) => l.kind === "c" || l.kind === (which === "new" ? "a" : "d"))
    .map((l) => l.text)
    .join("\n") + "\n";

function fullFile(pre) {
  const out = el("pre", { class: "full" });
  for (const text of version(pre, "new").slice(0, -1).split("\n"))
    out.append(el("span", { text: text || " " }));
  return out;
}

function sideBySide(pre) {
  const lines = diffLines(pre);
  const rows = [];
  let oldNo = 1;
  let newNo = 1;
  for (let i = 0; i < lines.length;) {
    if (lines[i].kind === "c") {
      rows.push({ kind: "c", o: [oldNo++, lines[i].text], n: [newNo++, lines[i].text] });
      i++;
      continue;
    }
    const dels = [];
    const adds = [];
    while (i < lines.length && lines[i].kind === "d") dels.push(lines[i++].text);
    while (i < lines.length && lines[i].kind === "a") adds.push(lines[i++].text);
    for (let k = 0; k < Math.max(dels.length, adds.length); k++)
      rows.push({
        kind: "x",
        o: k < dels.length ? [oldNo++, dels[k]] : null,
        n: k < adds.length ? [newNo++, adds[k]] : null,
      });
  }
  const near = rows.map(() => false);
  rows.forEach((r, i) => {
    if (r.kind === "x")
      for (let j = Math.max(0, i - 3); j <= Math.min(rows.length - 1, i + 3); j++) near[j] = true;
  });
  const cell = (side, cls) => [
    el("td", { class: "no", text: side ? String(side[0]) : "" }),
    el("td", { class: "code " + (side ? cls : "empty"), text: side ? side[1] || " " : "" }),
  ];
  const tr = (r) =>
    el("tr", {}, ...cell(r.o, r.kind === "x" ? "d" : ""), ...cell(r.n, r.kind === "x" ? "a" : ""));
  const table = el("table", { class: "split" });
  // Line-number columns stay narrow; the two code columns share the rest.
  table.append(
    el(
      "colgroup",
      {},
      el("col", { class: "no" }),
      el("col"),
      el("col", { class: "no" }),
      el("col"),
    ),
  );
  table.append(
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("th", { colspan: "2", text: "Before" }),
        el("th", { colspan: "2", text: "After" }),
      ),
    ),
  );
  for (let i = 0; i < rows.length;) {
    if (!near[i]) {
      let j = i;
      while (j < rows.length && !near[j]) j++;
      if (j - i >= 4) {
        const hidden = el("tbody", { hidden: "" }, ...rows.slice(i, j).map(tr));
        const toggle = el(
          "tr",
          { class: "fold-row" },
          el("td", { colspan: "4", text: `⋯ ${j - i} unchanged lines (click to show)` }),
        );
        toggle.addEventListener("click", () => {
          hidden.hidden = false;
          toggle.remove();
        });
        table.append(el("tbody", {}, toggle), hidden);
      } else table.append(el("tbody", {}, ...rows.slice(i, j).map(tr)));
      i = j;
    } else {
      let j = i;
      while (j < rows.length && near[j]) j++;
      table.append(el("tbody", {}, ...rows.slice(i, j).map(tr)));
      i = j;
    }
  }
  return el("div", { class: "split-wrap" }, table);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = el("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

document.addEventListener("click", async (event) => {
  const fold = event.target.closest("pre.diff .fold:not(.open)");
  if (fold) return fold.classList.add("open");

  const button = event.target.closest(".file-tools button");
  if (!button) return;
  const file = button.closest("details.file");
  const pre = file.querySelector("pre.diff");
  const alt = file.querySelector(".alt");

  if (button.dataset.copy) {
    await copyText(version(pre, button.dataset.copy));
    const label = button.textContent;
    button.textContent = "Copied ✓";
    setTimeout(() => (button.textContent = label), 1500);
    return;
  }
  const mode = button.dataset.mode;
  file.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", b === button));
  pre.hidden = mode !== "diff";
  alt.textContent = "";
  if (mode === "split") alt.append(sideBySide(pre));
  if (mode === "file") alt.append(fullFile(pre));
});

// "Expand all files" per commit.
document.querySelectorAll("[data-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const open = button.textContent.startsWith("Expand");
    button
      .closest("section")
      .querySelectorAll("details.file, details.dir")
      .forEach((d) => (d.open = open || d.classList.contains("dir")));
    button.textContent = open ? "Collapse all files" : "Expand all files";
  });
});
