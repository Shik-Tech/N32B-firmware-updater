# AGENTS.md — N32B-firmware-updater

Repo rules for agents. Global rules and shared skills (lifecycle, review, issues, MCP, safety)
apply and are not restated here. Precedence: nested `AGENTS.md` > this file > host > global.

## Overview

**N32B Firmware Updater** (`n32b-firmware-updater`) is an Electron desktop app (React 19 + MUI,
Create React App renderer, Electron Forge packaging) for flashing firmware onto **N32B V2 and V3**
MIDI controllers (ATmega32u4, AVR109 / Caterina bootloader) over USB serial. Users download it
from the website (shik.tech/support/manuals-firmware) for Windows and macOS.

| Path | Role |
|------|------|
| `public/main.js`, `public/preload.js` | Electron main process and preload bridge |
| `src/App.js` | The whole UI: device pick, firmware pick, flash, progress |
| `src/avr-flasher.js`, `src/avr109-chip.js` | Our AVR109 flasher (1200-baud reset, upload port, page writes) |
| `src/commands.js` | SysEx commands to the N32B (firmware version read, …) |
| `src/firmwares.js` | Firmware list per device: name, version, hex file, description |
| `hexs/v2/`, `hexs/v3/` | Firmware images, shipped as an Electron `extraResource` |
| `forge.config.js` | Packaging, makers, signing, notarization, GitHub publisher |
| `.github/workflows/build.yml` | Build and publish (§ CI and releases) |

### Rules map

| Area | File / skill | Read when |
|------|--------------|-----------|
| Build, verify, PR gates | § Commands, § Verification matrix, § PR flow | Before pushing |
| Release, website links | § Branches and releases | Any release, CI or packaging change |
| Lifecycle, reviews, issues, epics, plans, docs | shared skills (`implement-issue`, `review`, `fix-review`, `create-issue`, `create-epic`, `plan-feature`, `write-docs`, …) | Per the global skills index; parameters in § Issue conventions |

## Toolchain

| Package | Purpose |
|---------|---------|
| Node.js **22**, pinned in `.nvmrc` / `.node-version` / `.tool-versions` | CRA 5 build, Electron Forge 7 (CI: `actions/setup-node`, from `.node-version`) |
| Yarn 1 (classic) | Lockfile is `yarn.lock` (CI: `yarn install --frozen-lockfile`). Use `yarn`, not npm; `package-lock.json` is stale |
| Xcode command-line tools | macOS packaging, `codesign`, notarization (Mac only) |

Use the pinned Node: `. ~/.nvm/nvm.sh && nvm use` on the Mac (reads `.nvmrc`), `mise install` on
the VM (reads `.tool-versions`). Keep the three pins equal.

**Packages:** `dependencies` holds only what the main process loads at runtime (`serialport`,
`intel-hex`, `electron-squirrel-startup`). Forge packs every dependency into the app, so UI and
build packages (React, MUI, `react-scripts`, …) go in `devDependencies`: webpack compiles them
into `build/`. A new main-process `require` needs its package in `dependencies` (#11).

## Commands

| Command | Purpose |
|---------|---------|
| `yarn install --frozen-lockfile` | Install dependencies (fails if `yarn.lock` would change) |
| `yarn build` | Renderer production bundle → `build/` (also runs CRA's ESLint) |
| `yarn electron:dev` | Dev app (CRA dev server + Electron); needs a desktop |
| `yarn electron:package` | Build + unsigned app for the host OS/arch → `out/` |
| `yarn electron:make` | Build + installers for the host (dmg on Mac, Squirrel `Setup.exe` on Windows) → `out/make/` |
| `yarn electron:publish` | Upload `out/make` to a **draft** GitHub release `v<version>` (CI only) |

`forge make` builds the **host architecture only** unless `--arch` is passed. Signing and
notarization need the Apple secrets (CI only); a local `make` without them gives an unsigned app.

## Verification matrix

Run every row your diff hits before opening the PR (global § 3).

| Change | Commands |
|--------|----------|
| `src/`, `public/` | `yarn build` (0 errors, no new warnings); `yarn electron:package` on a Mac or Windows host |
| `src/firmwares.js`, `hexs/` | As above, plus: every `value` in `src/firmwares.js` has a file in `hexs/v2/` or `hexs/v3/` for that device, and the new hex flashes a desk N32B (hand test) |
| `forge.config.js`, `package.json` build/deps, `.github/workflows/build.yml` | `yarn electron:make` on the host (add `--arch=<x64\|arm64>` for each Mac arch the change touches); list each arch's output in the PR; then the PR's signed CI build (§ CI and releases) and its artifacts |
| Agent rules or docs only | None; no live rule may point at a deleted file |

## Specs and tests

Spec-first workflow: global rules § 3. Repo specifics:

- The spec is the issue's latest `## Spec (…)` comment: design and an acceptance table.
- **No test harness.** `src/App.test.js` is the stale Create React App placeholder ("learn react")
  and fails; it is not a check. Test gate: `Orchestrator · … · test gate n/a (no harness)` on the
  issue; each spec row says how it is checked (build, packaged app run, hand flash on a desk N32B,
  CI run on the release PR).
- Flashing needs a real N32B on USB: hand test on the Mac desk (global § 3; never on a VM).
- Bug claims follow global § 5; reachable = the website download or the app UI path.

## Branches and releases

Release-branch workflow (global § 6; procedure: shared skill `orchestrate-release`).

| Branch | Holds | PR base |
|--------|-------|---------|
| `master` | Default branch. Released app versions only: **every push builds and publishes a draft release** | — |
| `release/<x.y.z>` | All work for the next app release; cut from `master` | `master`, one release PR |
| child `issue-<num>-<slug>` | One issue | the release branch |

- Agents branch from the current release branch, never `master`. No release branch open → ask the
  maintainer before cutting one.
- **Everything goes through the release branch**, docs and agent rules too: a merge to `master`
  that changes no app still builds and publishes a draft.
- **Hotfix** (urgent customer bug): PR straight to `master` with a PATCH bump, then merge `master`
  into the release branch (§ Versioning: version collision).
- **Release issues:** every issue in a release carries the milestone `<x.y.z>`. When a child PR
  merges into the release branch, the orchestrator closes its issues ("Fixed by #<PR>, merged into
  release/<x.y.z> (<sha>); ships with <x.y.z>.").
- The maintainer decides when to release and merges the release PR (unless they name a PR for the
  orchestrator to merge).
- **Release checklist** (the release PR):
  1. Sync with `master`; check `version` is `<x.y.z>` (§ Versioning).
  2. After the merge, link the `master` CI run on the release PR. CI publishes a **draft** release
     `v<x.y.z>`; check that it has every platform the release ships: Windows `Setup.exe`, and macOS
     for **Intel (x64)** and **Apple Silicon (arm64)** (two dmgs or one universal). Each Mac asset
     name says its processor.
     Missing one is a failed release, not a follow-up (#6: 3.0.5 shipped arm64 only, so Intel
     Macs kept 3.0.4 without the latest firmware).
  3. Download a Mac dmg from the draft and check that it opens without a Gatekeeper warning
     (signed and notarized) and lists the newest firmware for N32B V2 and V3. The full hand test
     already ran on the PR's signed artifacts (§ CI and releases); this is the final check.
  4. The maintainer publishes the draft and updates **every** download link on
     shik.tech/support/manuals-firmware (Windows, Mac per processor) to the new version, with the
     processor named in the link text. Remind them; it is manual today. The page also offers a
     Linux 3.0.3 AppImage that no release updates: keep it labelled outdated (#9) until Linux
     builds return (#10).

### CI and releases

- `.github/workflows/build.yml`, Windows + macOS jobs, signed and notarized on the GitHub runner
  (your Mac is not needed). macOS builds `--arch=x64,arm64` on the one arm64 runner: dmgs
  `N32B-Firmware-Updater-<version>-Intel` and `-Apple-Silicon`. Linux builds are off (#10).
  - **Push to `master`/`main`:** `yarn build`, then `yarn electron:publish` (makes and uploads a
    **draft** release).
  - **PR into `release/**` (same repo) or Actions → Run workflow:** `yarn build`, then
    `electron-forge make`; the installers are run artifacts (14 days). **No release is created.**
    This is the build the maintainer hand tests before merge. Fork PRs and docs/pin-only PRs
    are skipped; a new push cancels the PR's run in progress.
- Secrets (never print or copy): `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Changing CI, signing or secrets needs the
  maintainer's approval (global § 1).
- The publish path (push to `master`) is exercised only after the release merges: the release
  checklist checks the draft's assets. Everything up to publish is exercised by the PR build.

## PR flow

- The global lifecycle applies (global § 3): draft PR → review loop → sync + § Versioning → ready.
  Child PRs target the release branch; only the release PR and hotfixes target `master`.
- **Ready tier** for this repo, on the final head: the § Verification matrix rows the diff hits,
  run locally and listed in the PR with results, plus a green PR build when it runs (product
  changes; skipped for docs/pins). Report done only after they pass.
- Light lane (global § 3): agent rules, docs, dev tooling (`.node-version`, README). Never
  `build.yml`, `forge.config.js`, `package.json` dependencies, `hexs/` or `src/`.

## Versioning

The app version is `package.json` `version` (`MAJOR.MINOR.PATCH`); the app shows it in its UI.
The release tag and name are `v<version>`; asset names carry `<version>` (and, on macOS, the
processor), e.g. `n32b-firmware-updater-3.0.5.Setup.exe`.

- **Bump when the release branch is cut:** the first PR into `release/<x.y.z>` is
  `release-<x.y.z>-bump`, setting `version` to `<x.y.z>`, so every PR test build shows the
  version it will ship. Child PRs do not bump; one that needs a higher digit says so in its PR
  body, and the branch is re-bumped (and renamed) only after the maintainer's OK.
- A hotfix bumps PATCH on `master`. If that equals the open release branch's `version` (e.g.
  hotfix 3.0.6 while `release/3.0.6` is open), the release becomes the next PATCH: rename the branch
  and re-bump it in the same merge of `master` (tell the maintainer). Otherwise keep the release
  branch's `version` when merging `master` into it.
- This is the **app** version, not the firmware versions in `src/firmwares.js`.

| Digit | When |
|-------|------|
| PATCH | New firmware entry, bug fix, build/packaging fix, copy |
| MINOR | New device family, new flashing method, new UI flow |
| MAJOR | Rewrite or breaking change to how users update |

## Cross-cutting triggers

| If the change… | Then, in the same PR |
|----------------|----------------------|
| Adds a firmware version | Hex in `hexs/v2/` and/or `hexs/v3/`, entry at the top of that device's list in `src/firmwares.js` with a customer-language `description`; the release PR's notes name it. The hex comes from the N32B firmware release (maintainer supplies it); the Web-Editor in-app updater (`public/firmwares/`) has its own copy: ask the maintainer whether it needs the same version |
| Changes packaging, arch or asset names | § Branches and releases release checklist; the website link text |
| Changes CI, signing or notarization | Maintainer approval (global § 1); § CI and releases |
| Is user-visible | README (when it describes it) and the release notes on the GitHub release |
| Changes agent rules | This file; no service-specific agent folder |

## Issue conventions

| Item | Value |
|------|-------|
| Repo | `Shik-Tech/N32B-firmware-updater` |
| Types → labels | `Bug` → `bug`; `Feature` → `enhancement`; `Task` (no label) |
| Priority (org field) | `P0` → `Urgent`; `P1` → `High`; `P2` → `Medium` or `Low` |
| Effort (org field) | `Low` / `Medium` / `High` |
| Milestones | One per release, titled `<x.y.z>` |
| Assignees | Only when the user names one |
| Body extras | Device (N32B V2 / V3), OS and processor (Windows, macOS Intel / Apple Silicon), app and firmware versions |
| Plans | `docs/features/NNNN_PLAN.md`, next free number from `0001` |

## Agent environment

- No long-running process. A headless VM can run `yarn install` and `yarn build` only; packaging
  for macOS, signing and flashing need the Mac (or CI). Report what could not run as untested.
- Desk N32B (shared with the maintainer): flash only the PR's build of the app; afterwards
  reflash the latest released firmware.
- `build/`, `out/`, `node_modules/` are gitignored. `yarn electron:dev` needs a display.
