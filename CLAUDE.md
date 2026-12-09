# planmap: Cerro Almagre (fictional development), lot availability on Cloudflare Workers + D1

Portfolio piece 3 of Grafica's full stack set (Commission 2282, plan row 15.3 in gestion).

- **Read first:** README.md (architecture, trade-offs, how each check is known to work).
- **Fictional on purpose.** No real development, client, person, plan or price. No e-mail address anywhere: the desk
  signs in by user name, and the enquiry form takes "phone or e-mail" as free text. Nothing is copied from a real map.
- **One source per fact.** Lots and seed: `src/data/plan.ts` (then `npm run seed:gen`; a test fails on drift).
  Sales rules: `src/shared/transitions.ts`, read by the Worker and by the admin page. Colours: `src/shared/tokens.ts`,
  every pair measured by a test. Copy: `src/shared/i18n.ts`, English and Spanish, typed against each other.
- **Copy rules** (gestion standard DS35): no em dash, en dash or guillemet where a visitor can read. Two tests hold it.
- **No inline script or style, ever.** The Content-Security-Policy allows neither; page data goes in the JSON block.
- **Every write** to a lot goes through `changeStatus` or `changePrice` in `src/worker/db.ts`: the version check and
  the audit row are one D1 batch. The audit log is append-only by trigger; do not add a path around it.
- **Before claiming green:** `npm run build && npm run typecheck && npm run lint && npm run test:unit`, then
  `npm run redgreen` (exit 0: 9 reds caught) and `npx playwright test`. A green without its red does not count.
- **Secrets:** there are none. No Worker secret, no API key. The demo password is public by design
  (`src/shared/demo.ts`) and exists only while `DEMO_MODE` is "true". `.env*` and `.dev.vars` are ignored.
- **The preview stays noindex** (header, meta, `robots.txt`, `public/_headers`) until the owner says otherwise.
- **Commits:** the pre-commit hook runs gitleaks (`git config core.hooksPath .githooks` once per clone).
