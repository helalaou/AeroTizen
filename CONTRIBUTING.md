# Contributing

Thanks for taking a look. The most useful contribution is trying aerotizen on your TV and
opening a "Tested on my TV" issue: every model and firmware year behaves a bit differently, and
only a handful of models have been tested so far.

## Development setup

```bash
git clone https://github.com/helalaou/aerotizen
cd aerotizen
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"     # the aerotizen CLI + pytest + ruff
npm ci                      # launcher build, lint and formatting tools
```

Use the .NET 6 SDK to build the native Home query, Home control, and root runtime helpers.

```bash
python cli/tools/build_home_query.py
python cli/tools/build_home_control.py
python cli/tools/build_root_runtime.py
```

Build these helpers before running the full Python suite or building a standalone CLI. CI
uses SDK 6.0.428. Standalone CLI releases include all three payloads, so users do not need
a .NET SDK. Home commands use the SDK user by default and offer temporary root for
read-only operations. See [inspection](docs/home-read-only.md) and
[setup and recovery](docs/home-pc-flow.md). The policy test harness runs on the
host without loading any Tizen library. Set `AEROTIZEN_DOTNET` if the SDK is not on
`PATH`. Tests use mocks or localhost servers; they do not contact a real TV.

Checks (CI runs the same):

```bash
ruff check . && ruff format --check .
pytest
npm run format:check # checks frontend source, tests and tooling without writing
npm run lint        # ESLint and Stylelint; each rejects warnings
npm run typecheck  # strict TypeScript checks for the UI, background service and Vite config
npm run build      # type checks, then compiled Home and Settings in dist/launcher
npm test           # launcher tests: tests/*.test.cjs, run in a Node sandbox
npm run test:service # after build: tests against the current packaged ES5 service
npm run test:components # Preact component tests in launcher/src
npx playwright install chromium # once per Playwright version; CI also installs OS dependencies
npm run test:browser # current Home and Settings, with managed local servers
```

### Mirror a physical TV for local testing

On a Mac with `uv` and the .NET 6 SDK, wake the TV and check that its [paired root bridge](docs/root-cli.md)
is online. Run this command from the repository root.

```bash
uv run tools/tv_mirror.py --tv TV_IP
```

The command builds a temporary capture helper and opens `http://127.0.0.1:8765/` on the Mac. The
video-only preview runs for three minutes by default. Set `--seconds` to change the duration or press
Ctrl+C to stop. The preview stays on the Mac and the TV and Mac must be on the same trusted network.
The capture path has been verified on the 2024 Samsung Frame QE65LS03DAUXXU running Tizen 9.

### Development checks

Changes limited to `README.md`, `CONTRIBUTING.md`, and `docs/` skip the test suites.
CI still checks README contributor markers and contributor guide formatting when
those files change. Desktop-only changes also skip the component suites: `desktop/`,
the `desktop_` Python modules, `build_desktop_` tools, `test_desktop_` tests, and the
desktop's `local_package.py`. Desktop checks run locally until desktop CI is enabled.
Mixed changes still select checks for the CLI, launcher or shared files they change.
Store data that tests read in `tests/fixtures/`.

Put component tests next to the source file, for example `ChoiceOption.test.tsx`.
Use Preact Testing Library to check what the user sees or can activate. Use
Playwright for critical user journeys that need a real browser: startup, remote
navigation, saving settings and native TV handoffs.

Keep service rules, validation, timers and cancellation in Node unit tests. Use
component tests for view state and input handling that does not require browser
layout. The browser suite covers startup in each shipped entry, app launch and
favourites, Settings persistence and text input, weather search, Continue Watching,
HDMI and Live TV, Samsung Home, watcher startup and recovery, Fireplace and wallpaper
editors. It also keeps a compatibility smoke test with newer APIs disabled, Performance
mode, startup error capture and two header layout checks: Classic in English and Glass
in Arabic. It does not test every theme, locale, clock layout, animation or spacing value.

Test shared behaviour once in the compiled launcher. Add a browser case only when a
critical journey or browser-specific integration is missing. Use Node and component
tests for edge cases, state combinations and repeated key events. Prefer one complete
journey over separate browser tests for each intermediate state. Use reduced motion
for geometry checks. Catalogue parity, HTML shell copy and translation placeholders
are checked without starting a browser.

Use named `test.step` blocks when several checks share one user flow and setup.
Keep independent flows in separate tests so they can run in parallel and a failure
does not hide unrelated results. Each test gets fresh browser storage and context.
The compiled launcher is the main integration target; keep development, TV development
and demo entry checks for their distinct startup and build behaviour.

Playwright prints per-file timings and writes `test-results/browser-file-timings.json`.
CI also adds the table to the job summary and uploads the JSON on success or failure.
CI runs the complete browser suite in one job with three workers. Launcher source
checks run alongside that job. The required `launcher` check waits for both jobs.
Keep CI unsharded while the critical suite is fast; use measured runtime to justify
additional jobs. Local `npm run test:browser` also runs the complete suite.
File times sum test execution across workers and retries; the report records suite
wall time separately. Failure screenshots and traces remain enabled.

For a local performance audit, serve a compiled build and run
`node tools/benchmark-launcher.mjs --url http://localhost:8000/ --cpu 4 --output /tmp/launcher-performance.json`.
The audit measures synthetic arrow-key handling, time to two animation frames,
style/layout work, startup readiness, retained heap and idle main-thread work.
It compares animated/static wallpaper, hidden status widgets and Performance mode.
Use the same browser, CPU throttle and sample count for before/after builds.
Desktop CPU throttling does not reproduce TV hardware or physical remote latency.
On slower TVs, **Settings → Appearance → Performance mode** stops wallpaper motion
and UI transitions. Time, date and weather visibility remain separate settings.

Use Node.js 22.12 or newer, or Node 20.19+ within the 20.x series, as required by Vite.
CI uses the latest Node 20.x. The watcher tests use mock clocks and network replies to cover the Art Mode protocol, status checks,
relaunch cancellation and app visibility, without contacting a TV.

Run `npm run format` to apply the shared Prettier rules before committing frontend
changes. Formatting covers launcher JavaScript, TypeScript, TSX, CSS, HTML and JSON;
JavaScript tests and HTML fixtures; root frontend configuration; the launcher build script; this guide;
and the CI workflow. ESLint covers launcher code, tests and frontend tooling.
Stylelint checks global and component-module launcher CSS for errors and duplicate rules. Run either
check alone with `npm run lint:js` or `npm run lint:css`. The TypeScript checks also
reject unused locals and parameters. CI rejects formatting
differences, lint warnings and errors, and type errors.

Build and test output are excluded from formatting. Diagnostics imports its privacy
schema from plain JSON, with CLI parity checked by the Python tests. The app catalogue
is plain JSON imported into the typed bundle. [launcher-browser.json](launcher-browser.json)
sets the launcher target for Vite and the ESLint browser API rule. The rule checks
known browser APIs and JavaScript built-ins in TV frontend source. Use a documented
exception only when the newer API has a tested fallback. CI also checks authored and
packaged CSS, checks compiled UI scripts for ES2018 syntax, and exercises the
packaged launcher in Playwright with selected newer APIs disabled. Physical TVs
still need device testing. Background service modules retain ES5 compatibility.

Prettier uses double quotes, semicolons, a 120-column print width, two-space indentation,
LF line endings, parenthesised arrow parameters and trailing commas wherever supported.
Legacy ES5 scripts limit trailing commas to objects and arrays. Python-readable JSON
uses quoted property names and no trailing commas.

TypeScript uses the recommended type-aware ESLint checks, unused-import detection,
import/export sorting and natural interface-member sorting. Import groups preserve
side-effect import order. Runtime objects and class members retain their order. The
typed rules use the launcher project; Vite uses its Node-specific TypeScript configuration.
The existing zero-warning CI gate also applies to rules configured as warnings.
Modern frontend code also requires `const` where a binding does not change, one binding
per declaration, no nested ternaries and no parameter reassignment or property writes.
App composition may publish and restore the legacy runtime's UI bridges. Legacy ES5 scripts
keep their compatibility rules. Use named option objects and static lookup maps for
presentation data. Keep view snapshots read-only; make new arrays or objects when
changing preferences. Mutable timers, DOM registries and private layout buffers have
explicit owners.
Across the repository, name protocol values, limits, durations and identifiers as constants.
Prefer pure functions for validation and transformations, with I/O and mutable state in
explicit owners. Reuse shared rules where useful, without combining unrelated behavior.
These rules are recorded in [AGENTS.md](AGENTS.md) for future changes.
Shared contracts, services, platform adapters and shared utilities cannot import
screens or app composition; ESLint enforces this dependency rule.

## Launcher translations

New to translating aerotizen? Start with the [translation guide](docs/translations.md).
Every translation needs a check by at least one native speaker. AI drafts are fine as long
as a native speaker reads them through. The rest of this section covers the technical details.

The [English catalogue](launcher/src/shared/i18n/en.json) defines the keys for
launcher text, including accessibility labels, placeholders, status, and error
messages. To add a language, copy the file and translate the values. Keep the keys
and placeholder names such as `{{name}}`. Register the file and the language's
native name in [catalogues.ts](launcher/src/shared/i18n/catalogues.ts) using a
canonical BCP 47 tag. Registered catalogues ship in the offline TV package.

Use `useTranslation()` in Preact views and `A.translate()` at legacy display
points. Translate full phrases and pass their variable parts as placeholders.
Fixed product and technical names live in
[fixedNames.ts](launcher/src/shared/fixedNames.ts). Use these constants directly
for standalone names. In translated phrases, use placeholders such as `{{appName}}`,
`{{samsung}}`, or `{{hdmi}}`; the shared translator supplies their values. Keep
placeholder names unchanged. Fixed-name placeholders may differ between languages
when the wording differs; placeholders for values supplied by callers must match.
Keep terms with local forms, such as Ethernet, in the catalogues. Hardware port IDs,
diagnostics, and text supplied by apps, the TV, or users keep their original values.

TypeScript derives valid translation keys from the English catalogue. ESLint
checks legacy keys and UI literals, and the Node suite checks catalogue parity
and placeholders. The Node suite also checks the production HTML shell for
untranslated copy. Browser smoke tests check language selection, offline fallback
and representative right-to-left layout. Add translation edge cases to the fast tests.

## Project layout

| Path                              | What                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------- |
| `cli/src/aerotizen/`              | Python CLI: sdb client, certificates, package signing, debloat                                  |
| `cli/pyproject.toml`              | CLI package metadata; root pip installs use this same definition                                |
| `cli/native/`, `cli/tools/`       | Native Home helpers, root runtime, and CLI build tools                                          |
| `launcher/`                       | Production HTML, runtime files and frontend source                                              |
| `launcher/src/index.ts`           | Shared Home and Settings bundle entry                                                           |
| `launcher/src/app/`               | Application assembly, shared preference ownership and UI teardown                               |
| `launcher/src/contracts/`         | Screen-independent preferences, app/input/feed types and bridge protocols                       |
| `launcher/src/backgrounds/`       | Wallpaper scenes, background bridge and canvas animation                                        |
| `launcher/src/status/`            | Shared status views and hooks; one Clock with compact and expanded layouts                      |
| `launcher/src/services/`          | TypeScript preferences, apps, inputs, clock, network, weather and Continue Watching services    |
| `launcher/src/platform/tizen/`    | Typed boundary for the existing TV and browser services                                         |
| `launcher/src/dev.ts`             | Development entry that loads the same views before boot                                         |
| `launcher/src/settings/`          | TypeScript/TSX Settings components, state, actions and service adapters                         |
| `launcher/src/settings/sections/` | Settings sections with their own controls and hooks                                             |
| `launcher/src/shared/`            | Store subscriptions, ref-based navigation and reusable lifecycle hooks                          |
| `launcher/src/shared/icons/`      | SVG icon components, one per TSX file                                                           |
| `tests/browser/`                  | Playwright regression checks at the TV's 1920×1080 viewport                                     |
| `vite.config.mts`                 | Official Preact preset, dev server and TV bundle settings                                       |
| `dist/launcher/`                  | Generated TV runtime with shared launcher-ui.js; no Node needed on TV                           |
| `launcher/src/launcherConfig.ts`  | Launcher behaviour and storage identities                                                       |
| `launcher/src/shared/apps/`       | Readonly app identities, indexed lookups, artwork sources and presentation helpers              |
| `launcher/src/service/`           | Typed background service that reclaims the screen from Samsung Home                             |
| `tests/`                          | pytest suite (`test_*.py`, a fake TV covers the sdb protocol) and launcher tests (`*.test.cjs`) |
| `dns/`, `docs/`                   | Ad/telemetry blocklists and the settings guide                                                  |

The entry point creates one TypeScript preference service and passes it to Home, Settings
and the clock. It owns defaults, saved-data validation and persistence.
TV services use the same snapshot and update API as the UI. The service survives development
hot reload so those services retain their subscriptions. Feature mount functions return
bridges and disposers. Composition owns visibility handling and releases its subscriptions
when tearing down the views. Input discovery publishes data through `inputs.refresh()`;
production services do not render input tiles or replace a renderer at startup.
The input service owns source snapshots, playback state and the foreground cable refresh.
Home and Settings share its records. A Preact playback view synchronizes the native video
surface with shell visibility; the service has no DOM dependency. The Tizen adapter keeps
native source objects private. Hot reload retains one service and its device listeners.
The app service owns immutable inventory and cached labels. Home, Settings and Continue
Watching share its snapshot directly. Tizen discovery and launch handoffs stay in the
app platform adapter. The service survives hot reload and rejects replies after disposal.
Composition creates both typed feed providers with Continue Watching and injects
Stremio first. Feed cancellation and permanent disposal are
separate: hiding the launcher during a valid app handoff must not suppress the launch.
Composition creates one typed native-navigation adapter before the app and input services.
It owns Native Home routing reads, watcher handoff commands and native viewer focus checks.
The typed HomeWatcher service owns startup, readiness, inventory replay and bounded
request recovery. Its Tizen adapter owns HTTP and native service launch operations.
Hot reload keeps both services and pending handoffs; permanent disposal releases their
timers, requests, module loading and listeners. The catalogue is injected directly.
Clock, weather and network services publish immutable snapshots. Views read these
services directly. The weather service subscribes to the shared clock for cache expiry checks.
The network service owns one poller and platform watch, reacts to preference changes,
and publishes only changed readings. Its disposer releases timers and subscriptions.
The weather service owns its refresh timer, cache, cancellable requests and preference subscription.
Views add no polling timers or forecast requests.
Continue Watching owns immutable feed snapshots and bounded retries. Home and Settings share
its arrays directly; Samsung and Stremio adapters retain transport and launching. The service
survives hot reload, and its disposer releases requests, timers and subscriptions.
`Clock` owns time/date presentation and uses layout variants. `WeatherStatus` and
`NetworkStatus` own their markup. Component CSS has one owner; each theme's paint
is defined in its `launcher/css/theme-<id>.css`. Semantic IDs remain stable for service and
test integration. See [style rules](docs/styles.md) for the cascade and CSS checks.

## Working on the launcher

- Run `npm run dev`, then open http://localhost:8019 at 1920×1080. The server also
  prints a network URL for another device. Vite supplies hot updates for Home and Settings
  components and the shared TypeScript runtime. The plain URL opens the full browser
  preview with sample apps, inputs and simulated Continue Watching progress for real titles.
  Cards use MetaHub artwork. Select Cinema in Appearance or turn on Cover art under
  Apps → Continue Watching to try the Cinemeta lookup. The preview uses one
  settings store; existing local preferences take priority. A fresh browser context uses Glass,
  Medium app cards, the Scroll app layout, six Home favourites and Continue Watching on.
  In Settings → Inputs, Find and add input simulates discovery of a missing HDMI 5 input.
  For README screenshots, use a clean context at 1920×1080.
- Run `npm run build` for the compiled runtime in `dist/launcher/`.
  Releases package this directory. The explicit production HTML mounts Home and
  Settings from one `js/launcher-ui.js` bundle. Edit the TSX components for view changes.
- Run `npm run build:demo` for a static browser preview in `dist/demo/`. It uses
  the same sample data and defaults as the Vite preview. Serve it with
  `python3 -m http.server 8021 --directory dist`, then open http://localhost:8021/demo/.
  The Live demo workflow publishes this folder to GitHub Pages after each push to
  `main`; manual runs also build `main`. In the repository's **Settings → Pages**,
  select **GitHub Actions** as the source before the first deployment. The public
  URL is https://helalaou.github.io/aerotizen/. Use arrow keys, Enter and Escape as
  the remote. Apps, inputs and Continue Watching show sample content. The demo scales
  its 1920×1080 frame to fit the browser window without changing the TV layout.
- Preview the compiled launcher: `python3 -m http.server -d dist/launcher`, then
  open http://localhost:8000 at 1920×1080. This is the TV runtime: without native APIs,
  it does not generate sample apps or input devices.
- Browser fixtures and their artwork live under `launcher/src/dev/`, imported only
  by the Vite entry, static demo or explicit browser-test setup. Production and TV-dev builds use
  `src/index.ts`; the build rejects rendered modules from `src/dev/`. Browser tests
  inject sample platform adapters through a shared fixture, while native SDK tests
  keep their own adapters. Boundary tests disable those samples and check both TV builds.
  The browser previews also convert legacy WebKit margins to standard logical margins.
- For TV development, run `npm run build:dev`, then `aerotizen install ./dist/launcher-dev`.
  The app name and orange icon badge show the first eight characters of the content
  build ID, for example `aerotizen Dev 12AB34CD`. The build prints the app name.
  It keeps the package ID, so installing it replaces a copy with that same ID.
- Run `aerotizen inspect launcher` to inspect the TV build.
  This restarts the launcher in debug mode and exposes Chrome DevTools at
  http://localhost:9222/json. Press Ctrl+C to stop forwarding.
- Keep legacy scripts ES5-compatible. The compiled UI targets Chromium 63, the 2019
  TV engine, with an ES2018 syntax ceiling. Animate with `transform` only.

Inspection is included in both the Python package and standalone CLI. It uses the
same automatic TV discovery as other commands. To select a TV, use
`aerotizen --tv <tv-ip> inspect launcher`. To inspect another app or choose a local
port, use `aerotizen inspect APPID --port 9223`.
The separate `aerotizen-inspect` Python command has been replaced by `aerotizen inspect`.

`aerotizen install launcher` installs the latest published launcher, even when a
`launcher` directory exists in the current directory. Use `aerotizen install ./dist/launcher`
for a local build without the badge. For a fork's published app, use
`aerotizen install launcher --release-repo OWNER/REPO`.

### Demo URL presets

Use a query string in the Vite preview or the GitHub Pages demo to share a specific view.
For example, open the [Halo and Cinema preset](https://helalaou.github.io/aerotizen/?theme=halo&layout=cinema&coverArt=1&continueWatching=1&continueWatchingApps=all).

| Parameter                 | Values                                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`                   | `classic`, `glass`, `pop`, `frost`, `gloss`, `amethyst`, `mint`, `halo` or `retro`                                                           |
| `layout`                  | `standard` or `cinema`                                                                                                                       |
| `coverArt`                | `1` or `0` to show or hide cover art                                                                                                         |
| `continueWatching`        | `1` or `0` to turn Continue Watching on or off                                                                                               |
| `continueWatchingHeading` | `1` or `0` to show or hide its heading                                                                                                       |
| `continueWatchingApps`    | `all`, an empty value for no apps, or a comma-separated list of `apple-tv`, `disney-plus`, `netflix`, `prime-video`, `stremio` and `youtube` |

The three toggles also accept `true` and `false`. Unknown parameters and invalid values are ignored.
Valid options take priority over saved preferences for that visit. Changes in Settings during a
preset visit are temporary. Open the demo with no preset to return to your saved settings.

## Releases

The CLI and TV launcher have independent versions, release PRs, and GitHub releases.
Use a Conventional Commit title for each pull request. The **Validate PR title** check
runs when a PR is opened, reopened, edited, or updated with new commits. Supported
types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`,
`chore`, and `revert`. Scopes are optional. For example:

```text
feat(launcher): add a settings screen
fix(cli): handle failed launcher downloads
feat(cli)!: change certificate storage
chore(main): release cli 2.2.0
```

Use `!` in the title for a breaking change. Squash-merge each PR and keep its validated
title as the final commit title, so Release Please can select versions and write
release notes. Individual commits on a development branch do not need this format.
Source paths determine which component changes. Use the `desktop` scope for
desktop-only work, including changes it needs in shared code. Release Please
excludes this scope from CLI and launcher releases.

See [Release process](docs/releases.md) for required repository settings, assets,
local package checks, and failed-build recovery. Build outputs belong in release
assets, not in Git.

See [component ownership](docs/component-structure.md) for the Home/Settings responsibility
map, component naming, navigation refs and style owners. Follow the
[interface icon rules](docs/icons.md) for named imports, labels and notices.

## Updating app metadata

Edit `launcher/src/shared/apps/appCatalog.json`. It is bundled through typed imports,
so loading the catalogue does not make an asynchronous request. Keep one record per app:

- `key` identifies the catalogue record; `name` makes it easy to find and review.
- Each variant pairs a verified Tizen `appId` with an ordered list of Samsung `storeIds`.
  Keep IDs as strings. Put the default ID first. Continue Watching tries other IDs
  in order when a feed is empty. Add IDs from TV captures or primary project/store
  metadata; do not guess missing IDs. Keep records sorted by key.
- `sideloaded: true` marks verified sideloaded apps such as TizenBrew and AIOStreams,
  which have an app ID and an empty `storeIds` list. These IDs are accepted during discovery even
  when the package does not match the Samsung store package format.
- `preloaded: true` marks native apps whose discovery and Home watcher use the
  Samsung store ID. Existing Netflix and Prime Video mappings are kept here.
- `legacy.artworkNames` retains exact name matches while more IDs are verified.

Artwork checks verified IDs first. TV-provided store IDs and cache paths take
precedence over catalogue mappings. The installed app icon is the final image
candidate, including for apps outside the catalogue. No app artwork is bundled.

Home, Settings and Continue Watching badges show the app name on a neutral,
theme-based tile until artwork loads. Failed or missing images keep that same
placeholder. Per-app colours, generated gradients and bundled fallback logos are
not part of the production catalogue.
If Samsung artwork is unavailable, a square package icon of at least 304 × 304
pixels fills the tile, and a banner up to 16:9 spans its width. Other package icons appear smaller with the app name
beneath them.
Keep the catalogue as plain JSON. Image files and cache paths do not belong in it.

Run `npm test` and `npm run lint`. Catalogue tests check complete identity pairs,
unique IDs, sorted records, artwork aliases and preloaded watcher mappings.
Presentation tests assert image priority, names and immutable input handling against
the current helpers. Browser tests exercise the current launcher only. Diagnostic tests
assert explicit privacy, metadata and storage contracts. Migration snapshots are no longer
executed or retained.

## Pull requests

- One change per PR, with a short description of what you tested and on which TV.
- New launcher strings and behaviour should work with only the remote (no pointer).
- For UI changes, screenshots or a short video from the TV are really helpful (before and after
  if you can). They make the idea much easier to follow and review. A photo of the screen is fine.
- Don't commit certificates, `.wgt` packages or anything from `~/.config/aerotizen`.
