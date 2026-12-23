---
published: false
---

# ergunkodesh.org

Read `SITE.md` (what each page is for, where facts come from) and `DESIGN.md` (how it looks) before changing the home page.

- This repo is public, and GitHub Pages publishes `main` as it is. A push to `main` is a release and needs Jason's yes.
- `sed/` is generated from SEDDashboard-v2. Never edit it here.
- `404.html` also returns SED Dashboard addresses to the app. Keep the redirect limited to `/sed`; when it covered every path, a mistyped address reloaded forever.
- `/prayer-video/` is unlisted. Do not link to it, and read its README first.
- `/preview/anchorfallschurch/` and `/preview/bethmessiah/` are unlisted design previews of the two church websites. Keep them `noindex`, and do not link to them. EK 6 adds to their message lists with `_tools/build-feed.mjs`. Every Mac that does it is set up with `_tools/mac-checklist.md`.
- Folders that start with an underscore are not published. Neither are Markdown files with `published: false`.

## Checks

    PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node _checks/run.mjs [part of a check's name]

Runs in Chromium and WebKit against a local copy that behaves like GitHub Pages. Nothing is sent to the live forms. Run it before every push, then look at the page: `node _checks/serve.mjs 8080`.

After changing `_tools/share.html` or `favicon.svg`, run `node _tools/images.mjs` the same way.
