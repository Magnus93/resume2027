# CV – Magnus Gustafsson

My CV, written in Markdown and built to HTML and PDF with a small Deno script.

## Structure

```
cv/
  RESUME.md            the CV (single source for HTML and PDF)
  FARDIGHETER.md       master list of skills to pick from when tailoring the CV
  style.css            layout for screen and print (A4)
  magnus_portrait.jpg
build.ts               Markdown → HTML (+ PDF via headless Chromium)
.env.example           template for the private contact details and references
output/                generated files (gitignored)
private/               letter drafts and other personal notes (gitignored)
```

## Build

Requires [Deno](https://deno.com). Making the PDF also requires Chromium or Chrome.

```sh
deno task build     # output/resume.html
deno task pdf       # output/resume.html + resume.pdf
deno task private   # output/resume-private.html + .pdf, with contact details and references
```

## Public and private versions

The public CV has no email or phone number, and says "Referenser lämnas på
begäran." The private version, the one to hand out, adds both from `.env`:

- `CONTACT_EMAIL`, `CONTACT_PHONE`: my own email and phone, shown first in the header
- `REFERENCE_<n>`: the references, replacing "Referenser lämnas på begäran."

```sh
cp .env.example .env   # then fill in contact details and references
deno task private
```

To keep several sets of references, put each in its own `.env.<name>` file and
build with `deno task private --env=.env.<name>`. The `.env` files, `private/`
and `output/` are all gitignored, so names and phone numbers never end up in git.

## Writing the CV

`cv/RESUME.md` follows a few conventions that `build.ts` turns into the layout:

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
