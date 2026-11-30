/**
 * Builds output/resume.html (and optionally output/resume.pdf) from cv/RESUME.md.
 * Only generated files go in output/; the HTML links to style.css and the portrait in cv/.
 *
 *   deno task build    → output/resume.html                (public: for the website)
 *   deno task pdf      → output/resume.html + resume.pdf   (public)
 *   deno task private  → output/resume-private.html + .pdf (with contact details and references, to hand out)
 *   deno task private --env=.env.fintech             (use another set of references)
 *
 * The private build reads .env (or the file given with --env=), see .env.example:
 *   CONTACT_EMAIL, CONTACT_PHONE → added first in the header's contact list
 *   REFERENCE_<n>="..."  → replaces the body of the "## Referenser" section
 * The .env files and output/ are gitignored, so names and phone numbers never
 * end up in the public files or in git.
 *
 * cv/RESUME.md conventions:
 *   Header (everything before the first "## "):
 *     # Name
 *     **Role**  / **City**          → bold lines joined with " · "
 *     ![alt](image)                 → portrait
 *     - contact                     → contact list (email, phone, or URL)
 *     plain paragraph               → summary
 *   Sections ("## Title"):
 *     ### Title, Organisation       → entry ("–" also works as a separator)
 *     first line after ###          → date/place, shown on the right (", " becomes " · ")
 *     *italic line*                 → description of the company or project
 *     - bullet                      → bullet list
 *     `Tag` `Tag`                   → tag row
 *     - **Label:** value            → definition list (section without ### entries)
 *     raw HTML                      → passed through (e.g. screen-only / print-only)
 */
// @ts-types="npm:@types/markdown-it@14"
import MarkdownIt from "npm:markdown-it@14";

const PRIVATE = Deno.args.includes("--private");
const SOURCE = "cv/RESUME.md";
const ENV_FILE = Deno.args.find((a) => a.startsWith("--env="))?.slice("--env=".length) ?? ".env";
const OUT_DIR = "output";
const OUTPUT = `${OUT_DIR}/${PRIVATE ? "resume-private.html" : "resume.html"}`;
const PDF = `${OUT_DIR}/${PRIVATE ? "resume-private.pdf" : "resume.pdf"}`;
const ROOT = "../cv/"; // from output/ to the source files

const md = new MarkdownIt({ html: true, linkify: false, typographer: false });
const inline = (s: string) => md.renderInline(s.trim());
const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- Header ----------

const emailLink = (email: string) => `<a href="mailto:${escape(email)}">${escape(email)}</a>`;

function phoneLink(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  const intl = digits.startsWith("+") ? digits : "+46" + digits.replace(/^0/, ""); // Swedish number
  return `<a href="tel:${intl}">${escape(phone)}</a>`;
}

function urlLink(url: string): string {
  const href = /^https?:\/\//.test(url) ? url : `https://${url}`;
  const label = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `<a href="${escape(href)}">${escape(label)}</a>`;
}

/** A contact line in RESUME.md: email, phone, or URL. */
function contactLink(text: string): string {
  const t = text.trim();
  if (/^\S+@\S+\.\S+$/.test(t)) return emailLink(t);
  if (/^\+?[\d\s-]{7,}$/.test(t)) return phoneLink(t);
  return urlLink(t);
}

/** privateLinks: ready-made <a> elements, shown first in the contact list. */
function renderHeader(lines: string[], privateLinks: string[] = []): string {
  let name = "";
  const roles: string[] = [];
  let portrait = "";
  const links: string[] = [...privateLinks];
  const summary: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (!line || line === "---") continue;
    if ((m = line.match(/^# (.+)$/))) name = m[1].trim();
    else if ((m = line.match(/^\*\*(.+)\*\*$/))) roles.push(m[1].trim());
    else if ((m = line.match(/^!\[(.*)\]\((.+)\)$/))) {
      portrait = `<img class="portrait" src="${escape(ROOT + m[2].replace(/^\.\//, ""))}" alt="${escape(m[1])}">`;
    } else if ((m = line.match(/^- (.+)$/))) links.push(contactLink(m[1]));
    else summary.push(line);
  }

  return `  <header>
    <div>
      <h1>${escape(name)}</h1>
      <p class="role">${roles.map(inline).join(" · ")}</p>
      <ul class="contact">
${links.map((l) => `        <li>${l}</li>`).join("\n")}
      </ul>
    </div>
    ${portrait}
  </header>
${summary.length ? `\n  <p class="summary">\n    ${inline(summary.join(" "))}\n  </p>\n` : ""}`;
}

// ---------- Entries ----------

type Block =
  | { kind: "about"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "tags"; tags: string[] }
  | { kind: "para"; text: string };

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let list: string[] | null = null;
  let para: string[] | null = null;
  const flush = () => {
    if (list) blocks.push({ kind: "list", items: list });
    if (para) blocks.push({ kind: "para", text: para.join(" ") });
    list = null;
    para = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (!line) {
      flush();
    } else if ((m = line.match(/^- (.+)$/))) {
      if (para) flush();
      (list ??= []).push(m[1]);
    } else if (/^(`[^`]+`\s*)+$/.test(line)) {
      flush();
      blocks.push({ kind: "tags", tags: [...line.matchAll(/`([^`]+)`/g)].map((t) => t[1]) });
    } else if (/^\*[^*].*[^*]\*$/.test(line)) {
      flush();
      blocks.push({ kind: "about", text: line.slice(1, -1) });
    } else {
      if (list) flush();
      (para ??= []).push(line);
    }
  }
  flush();
  return blocks;
}

function renderBlocks(blocks: Block[], indent: string): string {
  return blocks
    .map((b) => {
      switch (b.kind) {
        case "about":
          return `${indent}<p class="about">${inline(b.text)}</p>`;
        case "list":
          return `${indent}<ul>\n${b.items.map((i) => `${indent}  <li>${inline(i)}</li>`).join("\n")}\n${indent}</ul>`;
        case "tags":
          return `${indent}<ul class="tags">\n${indent}  ${b.tags.map((t) => `<li>${escape(t)}</li>`).join("")}\n${indent}</ul>`;
        case "para":
          return `${indent}<p>${inline(b.text)}</p>`;
      }
    })
    .join("\n");
}

function splitTitle(title: string): [string, string] {
  const m = title.match(/^(.+?)(?:, | – )(.+)$/);
  return m ? [m[1], m[2]] : [title, ""];
}

function renderEntry(lines: string[]): { html: string; hasDetail: boolean } {
  const [title, ...rest] = lines;
  const [role, org] = splitTitle(title);
  const firstContent = rest.findIndex((l) => l.trim() !== "");
  const metaLine = firstContent >= 0 ? rest[firstContent].trim() : "";
  const blocks = parseBlocks(rest.slice(firstContent + 1));
  const hasDetail = blocks.some((b) => b.kind === "tags" || b.kind === "about");

  const html = `    <article class="entry">
      <div class="entry-head">
        <h3>${inline(role)}${org ? ` <span class="org">· ${inline(org)}</span>` : ""}</h3>
        <span class="meta">${inline(metaLine.replace(/, /g, " · "))}</span>
      </div>
${renderBlocks(blocks, "      ")}
    </article>`;
  return { html, hasDetail };
}

// ---------- Sections ----------

function renderSection(title: string, lines: string[]): string {
  const entryStarts = lines.flatMap((l, i) => (l.startsWith("### ") ? [i] : []));

  if (entryStarts.length === 0) {
    const body = lines.join("\n").trim();
    const defs = [...body.matchAll(/^- \*\*(.+?):\*\*\s*(.+)$/gm)];
    const isDefList = defs.length > 0 && body.split("\n").every((l) => /^- \*\*.+?:\*\*/.test(l) || !l.trim());
    const inner = isDefList
      ? `    <dl class="skills">\n${defs.map((d) => `      <dt>${inline(d[1])}</dt><dd>${inline(d[2])}</dd>`).join("\n")}\n    </dl>`
      : md.render(body).trim().split("\n").map((l) => "    " + l).join("\n");
    const cls = title.toLowerCase().startsWith("referens") ? ` class="reference"` : "";
    return `  <section${cls}>\n    <h2>${inline(title)}</h2>\n${inner}\n  </section>`;
  }

  const entries = entryStarts.map((start, i) =>
    renderEntry(lines.slice(start, entryStarts[i + 1] ?? lines.length).map((l, j) => (j === 0 ? l.slice(4) : l)))
  );
  const compact = entries.every((e) => !e.hasDetail);
  return `  <section${compact ? ` class="compact"` : ""}>
    <h2>${inline(title)}</h2>

${entries.map((e) => e.html).join("\n\n")}
  </section>`;
}

// ---------- Document ----------

type Private = { links: string[]; references: string };

function build(source: string, priv?: Private): string {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const firstSection = lines.findIndex((l) => l.startsWith("## "));
  const header = renderHeader(lines.slice(0, firstSection), priv?.links);
  const name = (lines.find((l) => l.startsWith("# ")) ?? "# CV").slice(2).trim();

  const sections: string[] = [];
  let i = firstSection;
  while (i < lines.length && i >= 0) {
    const next = lines.findIndex((l, j) => j > i && l.startsWith("## "));
    const end = next === -1 ? lines.length : next;
    const title = lines[i].slice(3).trim();
    const body = priv && title.toLowerCase().startsWith("referens")
      ? priv.references.split("\n")
      : lines.slice(i + 1, end);
    sections.push(renderSection(title, body));
    i = next === -1 ? lines.length : next;
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)} – CV</title>
<link rel="stylesheet" href="${ROOT}style.css">
</head>
<body>
<main class="page">

${header}
${sections.join("\n\n")}

</main>
</body>
</html>
`;
}

// ---------- PDF ----------

async function printPdf(htmlPath: string, pdfPath: string) {
  const candidates = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable"];
  for (const bin of candidates) {
    try {
      const { success } = await new Deno.Command(bin, {
        args: [
          "--headless",
          "--disable-gpu",
          "--no-pdf-header-footer",
          `--print-to-pdf=${pdfPath}`,
          `file://${htmlPath}`,
        ],
        stdout: "null",
        stderr: "null",
      }).output();
      if (success) return console.log(`Wrote ${PDF} (via ${bin})`);
    } catch (e) {
      if (!(e instanceof Deno.errors.NotFound)) throw e;
    }
  }
  console.error("Could not create the PDF: no working Chromium/Chrome found.");
  Deno.exit(1);
}

const unquote = (v: string) => v.trim().replace(/^(["'])(.*)\1$/, "$2");

/** The value of KEY="..." in env-file text, if set. */
function value(env: string, key: string): string | undefined {
  const m = env.match(new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, "m"));
  return m && unquote(m[1]) ? unquote(m[1]) : undefined;
}

/** The PREFIX_<n>="..." values in env-file text, in numeric order. */
function numbered(env: string, prefix: string): string[] {
  return [...env.matchAll(new RegExp(`^\\s*${prefix}_(\\d+)\\s*=\\s*(.*)$`, "gm"))]
    .map((m) => ({ n: Number(m[1]), text: unquote(m[2]) }))
    .sort((a, b) => a.n - b.n)
    .map((r) => r.text);
}

async function readPrivate(path: string): Promise<Private> {
  const env = await Deno.readTextFile(path);
  const email = value(env, "CONTACT_EMAIL");
  const phone = value(env, "CONTACT_PHONE");
  const references = numbered(env, "REFERENCE");
  if (references.length === 0) {
    console.error(`No REFERENCE_<n> lines in ${path} (see .env.example).`);
    Deno.exit(1);
  }
  return {
    links: [...(email ? [emailLink(email)] : []), ...(phone ? [phoneLink(phone)] : [])],
    references: references.join("\n\n"),
  };
}

const priv = PRIVATE ? await readPrivate(ENV_FILE) : undefined;
const html = build(await Deno.readTextFile(SOURCE), priv);
await Deno.mkdir(OUT_DIR, { recursive: true });
await Deno.writeTextFile(OUTPUT, html);
console.log(`Wrote ${OUTPUT}`);

if (Deno.args.includes("--pdf") || PRIVATE) {
  await printPdf(await Deno.realPath(OUTPUT), `${Deno.cwd()}/${PDF}`);
}
