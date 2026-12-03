/**
 * Builds the CV in Swedish (cv/RESUME.md) and English (cv/RESUME.en.md) as a
 * self-contained site: output/public/ is what cv.magnusg.net serves (Cloudflare Workers, see wrangler.jsonc).
 *
 *   output/public/
 *     _redirects                     / → /en/
 *     style.css, magnus_portrait.jpg copied from cv/
 *     en/index.html, en/Magnus-Gustafsson-CV.pdf
 *     sv/index.html, sv/Magnus-Gustafsson-CV.pdf
 *
 *   deno task build    → output/public/  (HTML only)
 *   deno task pdf      → output/public/  (HTML + PDF; run this before committing)
 *   deno task private  → output/private/ (same layout, with contact details and references, to hand out)
 *   deno task pdf --lang=en                          (only one language: sv or en)
 *   deno task private --env=.env.fintech             (use another set of references)
 *
 * Each page links to the other language and to its own PDF (on screen only, not in print).
 *
 * The private build reads .env (or the file given with --env=), see .env.example:
 *   CONTACT_EMAIL, CONTACT_PHONE → added first in the header's contact list
 *   REFERENCE_<n>="..."          → replaces the body of the "## Referenser"/"## References" section
 * Any of these can be given per language with a suffix, e.g. CONTACT_PHONE_EN or
 * REFERENCE_EN_<n>; without one, the plain value is used for every language.
 * The .env files and output/private/ are gitignored, so names and phone numbers
 * never end up in the public files or in git.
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

const SOURCES = { sv: "cv/RESUME.md", en: "cv/RESUME.en.md" } as const;
type Lang = keyof typeof SOURCES;
const DEFAULT_LANG: Lang = "en"; // where / redirects to
const PDF_NAME = "Magnus-Gustafsson-CV.pdf";
const LANG_NAME: Record<Lang, string> = { sv: "Svenska", en: "English" };
const PDF_LABEL: Record<Lang, string> = { sv: "Ladda ner PDF", en: "Download PDF" };

const arg = (name: string) => Deno.args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const PRIVATE = Deno.args.includes("--private");
const PDF = Deno.args.includes("--pdf") || PRIVATE;
const ENV_FILE = arg("env") ?? ".env";
const LANGS = (arg("lang")?.split(",") ?? Object.keys(SOURCES)) as Lang[];
const OUT_DIR = PRIVATE ? "output/private" : "output/public";
const ROOT = "../"; // from OUT_DIR/<lang>/ to the shared files in OUT_DIR
const ASSETS = ["cv/style.css"]; // copied into OUT_DIR; the portrait is added when the header is parsed
const basename = (path: string) => path.split("/").pop()!;

for (const lang of LANGS) {
  if (!(lang in SOURCES)) {
    console.error(`Unknown language "${lang}". Use --lang=${Object.keys(SOURCES).join(" or --lang=")}.`);
    Deno.exit(1);
  }
}

const isReferences = (title: string) => /^referen/i.test(title); // "Referenser" or "References"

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
      const src = `cv/${m[2].replace(/^\.\//, "")}`;
      if (!ASSETS.includes(src)) ASSETS.push(src);
      portrait = `<img class="portrait" src="${escape(ROOT + basename(src))}" alt="${escape(m[1])}">`;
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
    const cls = isReferences(title) ? ` class="reference"` : "";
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

/** Links to the other languages and to this page's PDF. Hidden in print. */
function renderNav(lang: Lang): string {
  const others = (Object.keys(SOURCES) as Lang[]).filter((l) => l !== lang);
  const links = [
    // index.html spelled out so the links also work when opening the files locally
    ...others.map((l) => `<a href="../${l}/index.html" hreflang="${l}" lang="${l}">${LANG_NAME[l]}</a>`),
    `<a href="${PDF_NAME}" download>${PDF_LABEL[lang]}</a>`,
  ];
  return `<nav class="doc-nav screen-only">${links.join(" · ")}</nav>`;
}

/** Cloudflare redirects: the bare domain opens the default language. */
const redirects = `/ /${DEFAULT_LANG}/ 302\n`;

type Private = { links: string[]; references: string };

function build(source: string, lang: Lang, priv?: Private): string {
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
    const body = priv && isReferences(title)
      ? priv.references.split("\n")
      : lines.slice(i + 1, end);
    sections.push(renderSection(title, body));
    i = next === -1 ? lines.length : next;
  }

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)} – CV</title>
<link rel="stylesheet" href="${ROOT}style.css">
</head>
<body>
${renderNav(lang)}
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
      if (success) return console.log(`Wrote ${pdfPath.slice(Deno.cwd().length + 1)} (via ${bin})`);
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

/** Reads the private details for one language: KEY_<LANG> if set, otherwise KEY. */
async function readPrivate(path: string, lang: Lang): Promise<Private> {
  const env = await Deno.readTextFile(path);
  const L = lang.toUpperCase();
  const email = value(env, `CONTACT_EMAIL_${L}`) ?? value(env, "CONTACT_EMAIL");
  const phone = value(env, `CONTACT_PHONE_${L}`) ?? value(env, "CONTACT_PHONE");
  const localRefs = numbered(env, `REFERENCE_${L}`);
  const references = localRefs.length ? localRefs : numbered(env, "REFERENCE");
  if (references.length === 0) {
    console.error(`No REFERENCE_<n> lines in ${path} (see .env.example).`);
    Deno.exit(1);
  }
  return {
    links: [...(email ? [emailLink(email)] : []), ...(phone ? [phoneLink(phone)] : [])],
    references: references.join("\n\n"),
  };
}

// ---------- Main ----------

await Deno.mkdir(OUT_DIR, { recursive: true });
if (!PRIVATE) await Deno.writeTextFile(`${OUT_DIR}/_redirects`, redirects);

for (const lang of LANGS) {
  const dir = `${OUT_DIR}/${lang}`;
  await Deno.mkdir(dir, { recursive: true });
  const priv = PRIVATE ? await readPrivate(ENV_FILE, lang) : undefined;
  await Deno.writeTextFile(`${dir}/index.html`, build(await Deno.readTextFile(SOURCES[lang]), lang, priv));
  console.log(`Wrote ${dir}/index.html`);
  for (const asset of ASSETS) await Deno.copyFile(asset, `${OUT_DIR}/${basename(asset)}`);
  if (PDF) await printPdf(await Deno.realPath(`${dir}/index.html`), `${Deno.cwd()}/${dir}/${PDF_NAME}`);
}
