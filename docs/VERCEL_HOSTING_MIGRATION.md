# Vercel production integration — TONART Studio

**Status: repair prepared locally on `fix/vercel-public-project-git-deploy`; not merged or released.** The current canonical frontend project is already Vercel `tonart-studio-public`; Cloudflare Pages is a protected preview. Cloudflare Worker `tonecos-catalogo-api`, D1 and R2 remain the single catalog/data authority.

## Verified split configuration (2026-12-07)

- `tonart-studio-public` is the intended production project and currently serves `tonartstudio.com.br` and `www.tonartstudio.com.br`. Its successful production deployment was made manually, but the project is not Git-linked (`repo=null`). Production was previously READY on an older commit; do not assume it tracks GitHub `main`.
- `tonart-studio` is separately Git-linked to `tonecosstudio/tonecosstudio`, but its latest build failed and it does not own the production domains.
- Do not create a third project, switch DNS, or detach the live domains before a successful Git-originated deployment is proven.

## Repository changes prepared

- `vercel.json` enables Git deployment for the canonical repository instead of retaining the old preventive disable flag.
- Build remains `npm run build` with output `dist` and the existing install command; no unrelated dependency changes.
- The global `X-Robots-Tag: noindex, nofollow, noarchive` header remains in place along with `robots.txt` (`Disallow: /`) and HTML `noindex,nofollow`. During an explicitly approved indexing release, remove the global header in the same release change and enable the explicit flag; until then all three protections remain active.
- SEO release requires explicit `TONECOS_PUBLIC_INDEXING_RELEASE=true`, Vercel production, Git ref `main`, `VITE_PUBLIC_CATALOG_MVP=true`, `VITE_PREVIEW_READ_ONLY=true`, and exact canonical origin `https://tonartstudio.com.br`. Local and preview builds stay noindex with no sitemap. This branch does not set the release flag or authorize indexation.

## Required Vercel-side repair

The Vercel connector cannot reconnect an existing unlinked project through `update_project`; the dashboard Git Settings action is needed for the existing canonical project. Reconnect `tonart-studio-public` to GitHub `tonecosstudio/tonecosstudio`, production branch `main`, and retain its current build settings. Do not use `create_git_project` to create another project. The separately linked `tonart-studio` must remain untouched until the canonical project has a verified Git deployment and rollback path.

After a Git deployment succeeds on `tonart-studio-public`, compare the commit, output, runtime catalog proxy and protected preview. Then consolidate domains so only the canonical Git-linked project owns `tonartstudio.com.br` and `www.tonartstudio.com.br`; move domains only as a controlled cutover, without DNS edits unless Vercel explicitly requires and verifies them. Confirm production HTTP 200, canonical/HTTPS, assets, and rollback before considering the hosting pipeline complete.

## Tests and release boundaries

The branch build passed `npm run build` with exit code 0 (Vite 2m50s; architecture tests 11/11; build/security/SEO/proxy tests 67/67). After formatting, the focused SEO suite passed 4/4 again and `git diff --check` completed without whitespace errors. The complete release:verify pipeline was not run because this change is limited to deployment/SEO configuration.

The live domain and current deployment were not changed. No DNS/domain changes, production promotion, secret retrieval, catalog writes, Worker deploy, D1/R2 mutation, or indexing release occurred.