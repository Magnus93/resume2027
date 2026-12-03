# CV – Magnus Gustafsson

My CV in Swedish and English, written in Markdown and built to HTML and PDF with a small Deno script.

## Structure

```
cv/
  RESUME.md            the CV in Swedish
  RESUME.en.md         the CV in English (keep in sync with RESUME.md)
  FARDIGHETER.md       master list of skills to pick from when tailoring the CV
  style.css            layout for screen and print (A4)
  magnus_portrait.jpg
build.ts               Markdown → HTML (+ PDF via headless Chromium)
wrangler.jsonc         Cloudflare config: serves output/public at cv.magnusg.net
.env.example           template for the private contact details and references
output/
  public/              the website, served at cv.magnusg.net
  private/             the same with contact details and references (gitignored)
private/               letter drafts and other personal notes (gitignored)
```

## Build

Requires [Deno](https://deno.com). Making the PDF also requires Chromium or Chrome.

```sh
deno task build     # output/public/, HTML only
deno task pdf       # output/public/, HTML + PDF (run before committing)
deno task private   # output/private/, with contact details and references
```

Every task builds both languages into the same layout:

```
output/public/
  _redirects                     / → /en/
  style.css, magnus_portrait.jpg copied from cv/
  en/index.html, en/Magnus-Gustafsson-CV.pdf
  sv/index.html, sv/Magnus-Gustafsson-CV.pdf
```

On screen, each page links to the other language and to its own PDF. The links
are hidden when printing.

Add `--lang=sv` or `--lang=en` to build just one:

```sh
deno task pdf --lang=en
```

## Public and private versions

The public CV has no email or phone number, and says "Referenser lämnas på
begäran." / "References available on request." The private version, the one to
hand out, adds both from `.env`:

- `CONTACT_EMAIL`, `CONTACT_PHONE`: my own email and phone, shown first in the header
- `REFERENCE_<n>`: the references, replacing "on request"

Add `_EN` or `_SV` to use a value in one language only, for example
`CONTACT_PHONE_EN="+46 …"` or `REFERENCE_EN_1="… at …"`. Without one, the
plain value is used in both languages.

```sh
cp .env.example .env   # then fill in contact details and references
deno task private
```

To keep several sets of references, put each in its own `.env.<name>` file and
build with `deno task private --env=.env.<name>`. The `.env` files, `private/`
and `output/private/` are all gitignored, so names and phone numbers
never end up in git.

## Writing the CV

`cv/RESUME.md` and `cv/RESUME.en.md` follow a few conventions that `build.ts` turns into the layout:

| Markdown                     | Becomes                                     |
| ---------------------------- | ------------------------------------------- |
| `# Name`                     | name in the header                          |
| `**Role**` / `**City**`      | subtitle, joined with " · "                 |
| `![alt](image)`              | round portrait                              |
| `- contact` (in the header)  | contact link (email, phone or URL)          |
| plain paragraph (header)     | summary                                     |
| `### Title, Organisation`    | entry (" – " also works as the separator)   |
| first line after `###`       | date and place, right-aligned               |
| `*italic line*`              | short description of the company or project |
| `` `Tag` `Tag` ``            | row of tags                                 |
| `- **Label:** value`         | definition list (e.g. skills)               |

## Hosting

`output/public/` is committed and served as static files by Cloudflare Workers at
`cv.magnusg.net`, configured in `wrangler.jsonc`. There is no build step on
Cloudflare: build locally with `deno task pdf`, then commit and push.

- Path: `/`
- Build command: none
- Deploy command: `npx wrangler deploy`
