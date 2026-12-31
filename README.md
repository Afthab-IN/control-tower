# Control Tower

A compliance command center that maps one control library to SOC 2, HIPAA, ISO 27001 and NIST CSF, and computes readiness from real evidence instead of checkboxes.

**Live demo:** https://afthab-control-tower.vercel.app

![SIGNAL control readiness forecast with live control trajectories and framework comparison](docs/screenshots/overview.png)

Cedarline Health is a fictional outpatient group: 9 clinics and 162 staff, covered by HIPAA. It is preparing for a SOC 2 Type II audit and an ISO/IEC 27001:2022 gap assessment. Control Tower is the tool its compliance lead uses every day. All people, vendors and data in it are invented.

## The problem

Small healthcare organisations usually run compliance from spreadsheets. One sheet per framework, a shared drive full of screenshots, and a status column someone typed "Done" into last spring. Three things go wrong:

1. **The same work is tracked four times.** A quarterly access review satisfies HIPAA, SOC 2, ISO 27001 and NIST CSF, but it lives in four trackers that drift apart.
2. **Status is an opinion.** "Implemented" means whatever the last editor thought. Evidence quietly expires and nobody notices until the auditor asks.
3. **Audits are a scramble.** Requests arrive by email, answers go back by email, and there is no record of who changed what.

## What it does

**SIGNAL** opens with the interactive control-health forecast. Drag the timeline to compare the assessment with the next 90 days, inspect individual trajectories, and investigate the attention queue. Inventory mode provides a touch-friendly alternative. The original operational overview remains available from the outlook.

- **One control library, four frameworks.** 78 controls (for example `CL-AC-03 Quarterly user access reviews`) each mapped to HIPAA Security Rule specifications, SOC 2 Trust Services Criteria, ISO/IEC 27001:2022 Annex A and NIST CSF 2.0 categories. A crosswalk page shows every mapping and which controls carry the most weight.
- **Evidence locker.** Each item has a type (screenshot, config export, policy, log sample, ticket), owner, collection date, refresh frequency and optional hard expiry. Files can be attached (PDF, PNG, JPEG, text, CSV, JSON; 2 MB per file, 25 MB total) and are stored in the browser.
- **Computed control status.** Implemented, Partial, Not implemented or Not applicable is calculated from evidence freshness and the latest test result. Every status shows the reasons behind it. Nobody can set it by hand.
- **Control testing.** Record the procedure, sample, result, exceptions, tester and date. Segregation of duties is enforced: you cannot test a control you own.
- **Framework readiness.** A score per framework, drill-down by group (CC1 to CC9, 164.308 to 164.316, A.5 to A.8, GV to RC) and by requirement, plus a gap list ranked by risk exposure, breadth and effort.
- **Risk register.** 5 x 5 heat map with inherent, target and current residual views. Click a cell to filter the list. Current residual is computed from how well the linked controls are actually working.
- **Audit mode with three roles.** Compliance Admin, Control Owner and External Auditor. The auditor is read-only but can raise PBC ("provided by client") requests and comment. Owners answer with evidence, and only the auditor can accept or return a response.
- **Tamper-evident activity log.** Every write is appended to a SHA-256 hash chain. "Verify integrity" recomputes the chain and pinpoints the first altered entry. A built-in demo lets you tamper with the log and watch verification catch it.
- **Live sync between tabs.** Open the auditor view in a second tab. Requests, responses and evidence changes appear in the other tab immediately.
- **Calendar.** Upcoming evidence refreshes, expiries, control re-tests, risk reviews and request due dates, with an iCalendar (.ics) export.
- **Time travel.** "View as of" jumps 30, 60 or 90 days ahead to show what lapses next quarter if nobody acts.
- **Auditor-ready report.** A print layout (save as PDF) with an executive summary, readiness per framework, the full control matrix, exceptions, open requests and scoping decisions. The control matrix also exports as CSV, and the activity log as JSON.

## Screenshots

| HIPAA readiness drill-down                                                                            | Risk register heat map                                                    |
| :---------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| ![HIPAA Security Rule readiness by safeguard and specification](docs/screenshots/hipaa-readiness.png) | ![Risk register with 5 by 5 heat map](docs/screenshots/risk-register.png) |

![Activity log after the tamper demo, pinpointing the altered entry](docs/screenshots/activity-log.png)

## How it works

Everything runs in the browser. There is no server and no account. The app seeds a realistic dataset on first visit, stores it in IndexedDB, and computes every score from it on each change.

```mermaid
flowchart LR
  UI["React pages<br/>(role-aware)"] ==>|"repo.addEvidence(session, ...)"| Repo
  subgraph Data layer
    Repo["Repository<br/>permission check, validation"] ==> TX["One IndexedDB transaction:<br/>write record + append log entry"]
    TX ==> DB[(IndexedDB via Dexie)]
  end
  Repo ==>|"BroadcastChannel"| Tabs["Other open tabs"]
  DB ==> Domain
  subgraph Domain ["Pure domain modules (unit tested)"]
    Status["status.ts<br/>freshness and control status"] ==> Ready["readiness.ts<br/>framework scores"]
    Status ==> Risk["risk.ts<br/>current residual"]
    Ready ==> Gaps["gaps.ts<br/>priority"]
    Risk ==> Gaps
    Perm["permissions.ts"]
    Chain["hashchain.ts<br/>SHA-256 via Web Crypto"]
  end
  Domain ==> UI
```

### The rules

**Evidence freshness.** An item is _fresh_ until 14 days before its refresh date, then _due soon_, then _stale_ once the refresh date passes. It is _expired_ at its hard expiry date, or 30 days after the refresh date when no expiry is set.

**Control status.**

| Status          | When                                                                                                                |
| :-------------- | :------------------------------------------------------------------------------------------------------------------ |
| Implemented     | All linked evidence is valid, and the latest test is within the control's cadence and passed with no exceptions.    |
| Partial         | Anything is lapsing: stale or expired evidence, an overdue or missing test, or a test with exceptions or a failure. |
| Not implemented | No evidence, or every linked item has expired.                                                                      |
| Not applicable  | Scoped out with a written justification and excluded from every score.                                              |

**Readiness.** A requirement scores the mean of its mapped, applicable controls (Implemented 1, Partial 0.5, Not implemented 0). A requirement with no mapped control scores 0 and is reported as a gap. Requirements scoped out (the HIPAA clearinghouse specification, ISO controls excluded in the Statement of Applicability) are left out. A HIPAA _addressable_ specification can be met by a documented alternative measure, which 45 CFR 164.306(d)(3) allows; _required_ specifications cannot. The framework score is the rounded mean.

**Risk.** Score = likelihood x impact. Bands: 1 to 4 low, 5 to 9 moderate, 10 to 16 high, 20 to 25 critical; appetite is 9. The target residual assumes the linked controls work. The current residual slides back toward the inherent rating in proportion to how far those controls fall short, so a failed control test raises risk on the heat map.

**Gap priority.** `exposure x (1 + requirements supported / 10) / effort`, where exposure is the highest current residual risk linked to the control and effort is 1 for refreshing evidence, 2 for fixing a test, 3 for building the control.

**Permissions.** Every write goes through `can(session, action)` in `src/domain/permissions.ts`, called inside the repository, not just in the UI. Owners can only change evidence on controls they own. The auditor cannot write program data. Admins cannot test their own controls. Only the auditor can accept a request response.

**Hash chain.** Each log entry stores the previous entry's hash and a SHA-256 hash of its own canonical fields (fixed key order). Verification walks the chain and reports the first failure: content modified, broken link or sequence gap. The write and its log entry are committed in one transaction, with a sequence check and retry so two tabs writing at once cannot fork the chain.

### Project layout

```
src/
  domain/   pure logic: catalog, status, readiness, risk, gaps, permissions, hashchain, timeline, csv, files
  data/     seed dataset (78 controls, 98 evidence items, 14 risks, 10 requests), Dexie schema, repository, tab sync
  app/      React context, shell, hooks
  pages/    one file per screen, lazy loaded
  ui/       shared components and forms
e2e/        Playwright smoke tests and the README screenshot script
```

## Framework mapping

Framework catalogs are in `src/domain/catalog.ts`:

| Framework                                                          | Catalog                                                                                                  | In this dataset                                                                                                                                                      |
| :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HIPAA Security Rule (45 CFR 164.308, .310, .312, .316)             | 46 implementation specifications and standards, each marked Required or Addressable                      | 44 of 45 in-scope specifications have a mapped control; 164.312(c)(2) is met by a documented alternative; 164.308(a)(4)(ii)(A) is out of scope (not a clearinghouse) |
| SOC 2 Trust Services Criteria (2017, revised points of focus 2022) | CC1.1 to CC9.2, A1.1 to A1.3, C1.1 and C1.2 (38 criteria; Processing Integrity and Privacy not in scope) | All 38 mapped                                                                                                                                                        |
| ISO/IEC 27001:2022 Annex A                                         | All 93 controls, A.5.1 to A.8.34, using the 2022 numbering                                               | 88 of 90 in-scope controls mapped; A.8.4, A.8.25 and A.8.28 excluded in the SoA (no in-house development); A.5.32 and A.7.12 left as visible gaps                    |
| NIST CSF 2.0                                                       | 22 categories across Govern, Identify, Protect, Detect, Respond, Recover                                 | All 22 mapped                                                                                                                                                        |

A sample of the crosswalk:

| Control                                     | HIPAA                                    | SOC 2               | ISO 27001:2022 | CSF 2.0      |
| :------------------------------------------ | :--------------------------------------- | :------------------ | :------------- | :----------- |
| CL-AC-03 Quarterly user access reviews      | 164.308(a)(4)(ii)(C) (A)                 | CC6.2, CC6.3        | A.5.18         | PR.AA        |
| CL-AC-05 Multi-factor authentication        | 164.312(d) (R)                           | CC6.1, CC6.6        | A.8.5, A.5.17  | PR.AA        |
| CL-CR-01 Encryption at rest                 | 164.312(a)(2)(iv) (A)                    | CC6.1, CC6.7        | A.8.24, A.8.1  | PR.DS        |
| CL-LM-02 Information system activity review | 164.308(a)(1)(ii)(D) (R), 164.312(b) (R) | CC7.2, CC7.3, CC4.1 | A.8.16         | DE.AE, DE.CM |
| CL-IR-01 Incident response plan             | 164.308(a)(6)(ii) (R)                    | CC7.3, CC7.4        | A.5.24, A.5.26 | RS.MA, RS.MI |
| CL-BC-02 Restore testing                    | 164.308(a)(7)(ii)(D) (A)                 | A1.3                | A.8.13, A.5.30 | RC.RP        |
| CL-VM-01 Business associate agreements      | 164.308(b)(3) (R)                        | CC9.2               | A.5.19, A.5.20 | GV.SC        |
| CL-HR-01 Background screening before access | 164.308(a)(3)(ii)(B) (A)                 | CC1.4               | A.6.1          | GV.RR        |

(R) Required, (A) Addressable. Mappings are a reasonable professional reading of each framework, of the kind a compliance lead would defend to an auditor. They are not an official crosswalk from AICPA, HHS, ISO or NIST.

## Run it locally

Requires Node 22 and pnpm.

```bash
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 pnpm install
pnpm dev            # http://localhost:5401
```

Other scripts:

```bash
pnpm build          # typecheck and production build into dist/
pnpm preview        # serve dist/ on port 5401 with the production security headers
pnpm lint           # ESLint, zero warnings allowed
pnpm typecheck      # TypeScript strict mode
pnpm test           # Vitest unit and repository tests
pnpm test:e2e       # Playwright smoke tests against the production build (uses installed Google Chrome)
pnpm screenshots    # regenerate docs/screenshots at 1440x900
```

Things to try:

1. Open `CL-AC-03`, refresh its expired evidence, and watch its status and the SOC 2 score change.
2. Set "View as of" to +90 days to see what lapses next quarter.
3. Use "Open auditor view in a new tab" in the side menu, raise a request there, and watch it arrive in the first tab.
4. On the activity log, open "Demonstrate tamper detection", alter an entry, then verify.
5. "Reset demo data" (side menu, Compliance Admin) restores the original dataset.

## Tests

- **Unit tests (Vitest), `src/**/*.test.ts`: 99 tests in 11 files.**
  - `status`: freshness boundaries, every status rule, Not applicable handling.
  - `readiness`: requirement and framework scores, uncovered requirements, out-of-scope exclusions, addressable decisions applying only to addressable specifications.
  - `risk`: scoring, bands, current residual against control effectiveness, validation, heat map.
  - `gaps`: effort and priority ordering.
  - `permissions`: each role against each action, ownership and segregation of duties.
  - `hashchain`: canonical hashing, verification, and detection of edits, re-hashed forgeries, deletions and truncation.
  - `catalog`: catalog sizes, unique ids, Required/Addressable marks, and that every SOC 2 criterion and CSF category is covered.
  - `csv`, `files`, `timeline`: quoting and formula-injection guard, upload validation, calendar events and iCalendar export.
  - `data/repo`: the repository against an in-memory IndexedDB. Permission errors are thrown at the data layer, refused writes leave no log entry, the PBC workflow runs end to end, attachments respect the size cap, and tampering is detected after real writes.
- **End-to-end (Playwright), `e2e/smoke.spec.ts`: 10 smoke tests** against the production build, served with the same security headers as production. They cover the overview, fixing a control and watching the score rise, the read-only auditor raising a request, live sync between two tabs, tamper detection, heat map filtering, a file attachment round trip, the report and CSV export, mobile navigation, and a pass through every page asserting no console errors or CSP violations.

## Security notes

- **No data leaves the browser.** No backend, no analytics, no third-party requests, no cookies. Data and attached files live in this browser's IndexedDB. Clearing site data or "Reset demo data" removes them.
- **Strict headers** (see `vercel.json`):
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; ... object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. No inline scripts or styles and no `unsafe-eval`.
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`
  - `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`
  - `Permissions-Policy` disabling camera, microphone, geolocation, payment, USB and similar features.
- **Uploads are checked** for type and size before storage, and file names are sanitised when stored.
- **CSV export guards against formula injection**: cells starting with `=`, `+`, `-`, `@`, tab or carriage return are prefixed so spreadsheet apps treat them as text.
- **Fonts are self-hosted** (IBM Plex Sans and Plex Mono via Fontsource). No font CDN.
- **Honest limits.** The role switcher is a demo of how permissions behave, not authentication: anyone with the page can pick any role. The hash chain proves the log was not edited after the fact by someone who cannot also rewrite every later hash; in a real deployment the head hash would be anchored somewhere outside the browser (a signed timestamp or a write-once store).

## Built by

Built by [Syed Afthab](https://afthab-in.github.io/).

MIT licensed. See [LICENSE](LICENSE).
