# Commission 2291: PlanMap public (MIT licence, pre-public hygiene, planmap.grafica.group)

| Field | Value |
|---|---|
| Session | Claude Code, Fable 5.2, headless, Darwin, working directory `.` (the repository root); 09/12/2026 08:24 to 09:00 CST |
| Commission | 2291, from PM 12.09.04, «C2291 PlanMap public» |
| Rows | `plans/10-growth.md` row 15.3 (portfolio piece 3) |
| Authority | Luis, 09/12 between 08:18 and 08:22, by the question tool: «Public, MIT, grafica.group subdomain (Recommended)», as quoted in the commission |
| Repository | `Grafica-Group/planmap`, PUBLIC since 08:34:16 CST; work commit `7d499b9` on `main`, pushed |
| Address | https://planmap.grafica.group (noindex, nofollow), Worker version `4b9f4012-f926-4989-bac3-805cbb6ebc4d`; https://planmap.luis-gallego.workers.dev still answers |
| Reserved acts | the public flip, done on the word quoted above; nothing deleted, no history rewritten, no other DNS record or Worker touched |

In one line: the repository is public under the MIT licence with a clean gitleaks read of all of its history, and the
same Worker now answers at planmap.grafica.group with noindex, `DEMO_MODE` and the 09:00 UTC reset kept.

## Rollback, written at 08:24:59 CST, before the first change at 08:26:29

State before: repository `Grafica-Group/planmap` PRIVATE, `main` = `origin/main` = `caa8383`; the Worker `planmap`
served only at its workers.dev address; no `planmap` name in the `grafica.group` zone (NXDOMAIN on public DNS).

1. **Custom domain off.** Remove the `routes` entry from `wrangler.jsonc` and run `npx wrangler deploy`; then read
   `https://planmap.grafica.group/` and expect it to stop answering. If the domain is still attached (wrangler does not
   always detach what the file no longer lists), detach it in the Cloudflare dashboard: Workers and Pages, `planmap`,
   Settings, Domains and Routes, the row `planmap.grafica.group`, Delete. That also removes the DNS record Cloudflare
   made for it. The workers.dev address is not touched by either step.
2. **Visibility back to private.**
   `gh repo edit Grafica-Group/planmap --visibility private --accept-visibility-change-consequences`.
   What it cannot undo: any clone or fork made while public.
3. **The files.** `git revert 7d499b9` and push; or `npx wrangler rollback` for the Worker alone (the version before
   this one is `009ee9e6-dfb5-4f1b-bec4-ae02c038a5d0`, per the C2282 report).

Not rehearsed: running the rollback would take down what the commission asks to put up. It is written, not proved.

## Premise, read at 08:24 CST

| Premise | Read | Holds |
|---|---|---|
| C2282's lane has exited | gestion `bin/lanes`: `C2282 ENDED … exit=0 at 07:39:53` | yes |
| planmap `main` equals origin | `git fetch` exit 0; HEAD = `origin/main` = `caa8383`; tree clean | yes |
| No record named `planmap` in the zone | `dig` for A, AAAA, CNAME and TXT: status NXDOMAIN, which covers every record type at the name; the zone's nameservers are Cloudflare's. Second control: `wrangler deploy` attached the custom domain without the override it demands when a record exists | yes |

The zone's record list itself was not read: wrangler has no DNS read, and its stored token was not used by hand.

## What changed (commit `7d499b9`, 8 files, nothing under `src/`)

- `LICENSE`: MIT, «Copyright (c) 2026 Grafica Group». `package.json` and the lockfile's root entry say `MIT`
  (`"private": true` stays: it only stops an accidental `npm publish`).
- `README.md`: the three addresses are now planmap.grafica.group; the licence line reads «The code is under the MIT
  licence (see `LICENSE`). The typefaces keep their own licence, named above.»; one sentence says the Lighthouse
  figures were taken at the workers.dev address, before the custom domain.
- `wrangler.jsonc`: `"routes": [{ "pattern": "planmap.grafica.group", "custom_domain": true }]`; `workers_dev`
  stays `true`, `DEMO_MODE` "true", `SITE_INDEXABLE` "false" and the cron `0 9 * * *` are untouched.
- `CLAUDE.md`, `docs/design-review.md`, one comment in `tests/e2e/quality.spec.ts`: «Luis» became «the owner» (seven
  places), and the design review names the new address.

Deployed with `npx wrangler deploy` alone, not `npm run deploy`: no migration changed, so the remote D1 was not
touched. The Worker builds every link from the request's own origin, so no code change was needed for the new host.

## Pre-public checks, each with its red

| Check | Green | Red provoked in the same run |
|---|---|---|
| gitleaks 8.30.1 over the whole history, all refs | Before the change: 4 of 4 commits, 0 leaks, exit 0; the working directory, exit 0. Before the flip, on the history as published: 5 of 5 commits, 0 leaks, exit 0 | A scratch clone with a decoy shaped like a GitHub token committed and then removed: exit 1, 1 leak, rule `github-pat`. The clone was removed |
| The pre-commit hook on the work commit | «no leaks found», commit accepted | the same rule fired in the scratch clone above; the hook itself was not planted again (C2282 did) |
| No local home path, e-mail address or account id in any blob | 71 blobs over all refs: no `/Users/`, no e-mail address, no 32-hex id | The scanner's three patterns against a planted line: all three matched |
| No real name, address or client data | Read in context, every hit: the first name as owner (changed at HEAD, see above), the workers.dev host, `America/Tegucigalpa` as a time zone, «Clockify» and «Asana» as tool names; phone shapes are all in the fictional 555 01xx range. The three screenshots were opened: page content of the invented development only, no browser frame, no embedded metadata | none of its own: a reading, not a detector. The client list was mine; a name I do not know would pass |
| The GitHub side that turns public | 0 Actions secrets, 0 variables, 0 artefacts, 0 deploy keys, 0 webhooks, 0 environments, 0 releases, 0 issues, 0 pull requests; refs are `main` and `red/planted-failing-test` only | none: counts read from the API |
| `CLAUDE.md` true when public | Read line by line: nothing says private, «Secrets: there are none» holds (0 on GitHub, no Worker secret), the noindex line holds on the new host | not applicable |
| The project's gate after the edits | build, typecheck, lint exit 0; 67 tests passed; Playwright 51 passed, 19 skipped, exit 0 | `npm run redgreen` exit 0: 9 planted faults, 9 caught |
| CI on `7d499b9` | Run 48324183291: success, both jobs, `gh run watch --exit-status` 0 | Run 48311579660 on the planted branch stays the red (C2282) |

Left as it is, on purpose:

- **Commit metadata.** All 5 commits and the planted branch carry the author «Luis Gallego», luis [at] grafica.group.
  The commission allows a rewrite only for a secret; vip-blocks and headless-wp went public the same way.
- **The workers.dev host**, which holds the account's name: still in the history, in the sealed C2282 report and in
  `lighthouse/summary.json` (the record of where the measurement was taken; a host that was not measured would be
  false). It also still answers, as commissioned.
- **The C2282 report**, byte for byte: its sha256 is in gestion's pointer. It says «private», true when written,
  and holds `~/proyectos/planmap`, a tilde path with no user name.
- **The D1 database id** in `wrangler.jsonc`: an identifier, useless without the account's sign-in.

## The address, read live

| Read | Result | Red |
|---|---|---|
| Before the deploy, 08:28 | `curl` exit 6, the host does not resolve | this row is the red |
| `wrangler deploy`, exit 0 | lists `https://planmap.luis-gallego.workers.dev`, `planmap.grafica.group (custom domain)`, `schedule: 0 9 * * *`; bindings `DEMO_MODE` "true", `SITE_INDEXABLE` "false" | |
| DNS, 08:33 | The authoritative server, 1.1.1.1 and 8.8.8.8 all answer 172.67.149.151 and 104.21.29.181 | this Mac's resolver still said NXDOMAIN (see Method failure) |
| `/` and `/es/`, 14:33:53Z, curl pinned to the address above, certificate verified | 200, `x-robots-tag: noindex, nofollow` | `/no-such-page-2291`: 404, same header |
| `robots.txt` | 200, `User-agent: *` / `Disallow: /` | |
| `/api/admin/state` without a session | 401 | `/api/lots`: 200, 60 lots |
| `/admin/sign-in` | 200, both demonstration accounts shown (so `DEMO_MODE` is on), meta robots noindex | |
| Certificate | Google Trust Services, names `planmap.grafica.group` and `*.planmap.grafica.group`, to 09/03/2027; verify result 0 | |
| `http://` | 301 to `https://planmap.grafica.group/` | |
| The HTML's own links | only `https://planmap.grafica.group` and `https://grafica.group`; no workers.dev host | |
| The workers.dev address after the deploy | 200, `x-robots-tag: noindex, nofollow` | |
| `/`, `/es/` and a made-up path with plain resolution, no pin, 08:59:41 | 200, 200, each with `x-robots-tag: noindex, nofollow` | `/no-such-page-2291`: 404; and from 08:28 to 08:59 the same plain read failed here, `curl` exit 6 |
| Playwright's read-only tests against the new address (`E2E_BASE_URL`), 09:00 | 35 passed, 9 skipped, exit 0: the same counts C2282 read at the old address | The run started at 08:54, while this Mac could not resolve the name: the same 35 failed, each with `ERR_NAME_NOT_RESOLVED` |

The 09:00 UTC reset was not watched firing at the new address: the cron is listed by the deploy and unchanged in the
file, and the next firing is tomorrow.

## The repository, read public

| Read | Result | Red |
|---|---|---|
| Signed out, before the flip, 08:34 | `github.com/Grafica-Group/planmap` 404; the API 404 | this row is the red |
| `gh repo edit --visibility public`, 08:34:16 | exit 0 | |
| `gh repo view` | `visibility: PUBLIC`, `isPrivate: false`, licence detected «MIT License» | |
| Signed out, 08:34:25 | the page 200, its HTML names the repository and shows the MIT licence; the API 200, `visibility: public`, `spdx_id: MIT`; `LICENSE` 200 on github.com and on raw.githubusercontent.com | `github.com/Grafica-Group/planmap-no-such-2291`: 404, and its API 404 |

The first signed-out read, seconds after the flip, still said 404 on the page and the API while `LICENSE` said 200;
nine seconds later both said 200. The four CI logs are now readable by anyone, the planted red among them.

## For Luis

1. The author address luis [at] grafica.group and your name are public in the commit history, as in the two
   earlier repositories. Changing that means rewriting history, which this commission did not allow.
2. The demonstration accounts now sit on a grafica.group address: anyone can change a lot until the 09:00 UTC reset.
   Kept as commissioned.
3. The repository's «homepage» field on GitHub is empty. Setting it to https://planmap.grafica.group was outside
   the commission's list; it is one `gh repo edit --homepage` away.
4. Lighthouse was not run again at the new address; the README says where its figures were taken.
5. `records/grafica-website.md` (the zone's register) and row 15.3 were not edited by this session: the PM's tree
   holds uncommitted edits to both. The zone now holds one new name, `planmap`, made by the Workers custom domain.
6. The rollback above is written, not rehearsed.

Method failure: my premise read asked this Mac's resolver for a name I was about to create, and the resolver kept the
NXDOMAIN for its 30 minutes, so my first live read spent five minutes retrying a name the rest of the world could
already resolve and ran into the tool's time limit; the authoritative server should have been asked directly from
the start. My «before» curl at 08:28 then planted a second negative answer in macOS's own host cache, which `dig`
does not read: I took `dig` answering at 08:54 for the end of the wait, a background read and a browser run went out
on it and failed, and the plain read only answered at 08:59. A flush without root changed nothing and I did not use
sudo. Until then the live read rested on curl pinned to the public address. That first read also bundled nine requests with eight retries each, so one cause failed nine times over.
I typed «08:29» as the rollback's time without reading the clock; the file was born at 08:24:59 and the line now
says so. The gitleaks red reported 5 commits scanned in a clone that held 6; I did not find out why (the commit
that only deletes the decoy is my guess) and the red stands on its exit status and rule, not on that count. The
name and client scan is a list of words I chose, read by eye, with no detector behind it. The wrangler deploy was
read through a pipe that masked the account's address; its status was taken from `pipestatus`, not from the pipe.
The first signed-out read after the flip was taken too soon and had to be repeated.

Filed: PARA none - code and report live in the public repository `planmap`, no client file · Drive none - fictional development, nothing to share · Asana none - no act left outside a session, the items above are Luis's · claude.ai none - Claude Code session, no claude.ai project
PARA: none — fictional development and portfolio piece; visibility, licence and address only, no client deliverable to file

Deposit bytes above this line: 13096 · sha256 above this line: 55cbc8932e12e30b635bb00c30871ce4f81f52a63b12b7514f33d63e200b0e6b
