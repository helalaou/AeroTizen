# Launcher component ownership

Home and Settings share preferences, status data and small utilities. Each screen
owns its controls and navigation state. Promote a component to `shared/` when both
screens need the same behavior, rather than because they have a similar shape.

| Component                                                            | Responsibility                                                                  | Data and commands                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `backgrounds/BackgroundSceneView`                                    | Render decorative gradients, waves and particle canvas                          | Background bridge provides scenes and speed. The app mounts and disposes it. |
| `backgrounds/BackgroundLayer`                                        | Render the fixed wallpaper container and its visibility                         | Background snapshots; document background and shared text contrast hooks     |
| `home/components/Home`                                               | Compose the screen and refresh focus when its inventory or layout changes       | Shared settings/inventory and Home controller                                |
| `HomeHeader`                                                         | Shortcuts, page tabs and status placement                                       | Home navigation and shared status stores                                     |
| `HomeGreeting`                                                       | Greeting, day's weather and next sunrise or sunset on the Cinema home screen    | Status clock and weather, the clock formatter and translated text            |
| `FocusCaption`                                                       | Name of the programme, app or input in focus, with its details                  | Home state, inventory and input presentation                                 |
| `PageClock`                                                          | Custom clock and weather inside a layout page                                   | Status clock and weather, clock settings                                     |
| `ProgrammeBackdrop`                                                  | Picture of the focused programme behind a layout page                           | Continue Watching backdrop lookup                                            |
| `ContinueScroller`                                                   | Continue Watching as a sideways row inside a layout page                        | Home state offsets and the Continue Watching refs                            |
| `HeaderFocusIndicator`                                               | Measure a registered shortcut/tab and render its focus position                 | Explicit `shortcuts` or `tabs` group                                         |
| `AppGrid`                                                            | Render one keyed page of apps, preserving artwork while another page is active  | Ordered IDs, app records, layout settings and visibility                     |
| `AppCard`, `FireplaceCard`                                           | Launchable Home app and fireplace presentation                                  | Existing app commands through `HomeControl`                                  |
| `ContinueWatchingRow`, `ContinueWatchingCard`                        | Feed section and item presentation                                              | Immutable feed items; live launch records stay in the service                |
| `ContinueWatchingSourceBadge`                                        | Source badge in the card corner                                                 | Feed source identity and shared app artwork                                  |
| `HorizontalScroller`                                                 | Shared clipping, track movement and offset limits for horizontal app/feed rows  | Each row owns its offset; the Home controller reveals the selected card      |
| `InputDock`, `InputCard`                                             | Input collection and one input's label, artwork and connection state            | Existing input service capabilities and commands                             |
| `shared/components/AppFallback`                                      | Shared app-name placeholder for Home and Settings                               | App presentation, image lifetime and visibility                              |
| `shared/components/AppArtworkContent`                                | Shared full-size artwork and compact package-icon/name layout                   | Image request lifetime and app identity lookup                               |
| `shared/components/AppCard`                                          | Shared app frame, artwork lifetime, selection badge and layout variants         | Each screen supplies its navigation control and activation                   |
| `shared/components/StoreCard`                                        | Shared store frame, focus ring, icon, labels and size variants                  | Translation state; each screen supplies its navigation control and command   |
| `AppActionsMenu`, `ReorderControls`                                  | App actions and move/drop controls                                              | Home action commands; menu selection, focus and input are local              |
| `status/Clock`                                                       | One time/date view with compact, vertical, horizontal, minimal and bold layouts | Shared time snapshot and formatter; no timer                                 |
| `WeatherStatus`, `NetworkStatus`                                     | Render status data                                                              | Shared snapshots; no requests or DOM scraping                                |
| `settings/SettingsRoot`                                              | Open/closed shell and lazy content lifetime                                     | Settings view state                                                          |
| `SettingsContent`                                                    | Assemble sections and bind screen navigation                                    | Shared preferences and Settings inventory/actions                            |
| `layout/SettingsDrawer`                                              | Category sidebar and active pane, shared by both themes                         | Drawer state and registered pane refs                                        |
| `SettingsCategory`, `SettingsHelp`                                   | Sidebar rows, update notice and remote help                                     | Explicit row props and translations                                          |
| `SettingsFocusIndicator`                                             | Measure registered Settings controls and render the focus position              | Sidebar/content container refs                                               |
| `AppearanceSettings`, `ClockSettings`, `InputSettings`               | Appearance/card choices, clock choices and Live TV/HDMI controls respectively   | Section-specific settings and named actions                                  |
| `HomeAppsSettings`, `AppOption`, `FireplaceOption`, `AppStoreOption` | Home membership and app-store options                                           | Selection state; they do not launch Home tiles                               |
| `ChoiceGroup`, `ChoiceOption`                                        | A labelled choice group and one selectable option                               | Value, options and selection callback                                        |
| `SelectionIndicator`                                                 | Decorative selected-choice check with a consistent contrast badge               | Parent control owns selection and `aria-pressed`                             |
| `SettingsControl`                                                    | Register a Settings control and render focus/activation                         | Settings navigation context                                                  |
| `SettingsField`                                                      | Align a setting label and help beside its controls and optional inline editor   | Presentation only; controls keep their navigation and actions                |
| `SettingsToggle`                                                     | One labelled on/off switch with visible state and remote focus                  | Checked/disabled state and a change callback                                 |
| `WallpaperSwatch`, `SettingsSlider`, `SettingsTextInput`             | Wallpaper choices, numeric sliders and location input                           | Explicit values, state and callbacks; no platform requests                   |
| `SettingsHint`                                                       | Shared Settings help and status copy                                            | Text, semantic attributes and optional spacing override                      |
| `TvInfoSettings`                                                     | About this TV facts, usage bars and the masked network addresses                | Device readings through `services.readDeviceInfo` while its pane is current  |
| `BluetoothSettings`, `BluetoothDeviceField`                          | Paired and nearby Bluetooth devices, device actions and local names             | `services.bluetooth` snapshots and commands; names through Settings actions  |

Styled components use a component-named directory, such as
`AppGrid/AppGrid.tsx` and `AppGrid/AppGrid.module.css`. Private helpers stay there;
small components with no companion files can remain flat. Apply this pattern as
components are migrated, and import their named file directly.

`SettingsPanel` owns the shared drawer and picker surface: border, radius, shadow,
background, text colour and font. Each consumer owns its position, size and spacing.
`SettingsHeading` owns panel and section titles, optional kickers and descriptions.
Panel titles share one size; section titles use the smaller variant. The colour and
gradient dialogs use the same description style and link their instructions with
`aria-describedby`. `SettingsSection` supplies section spacing and content.

Settings uses `SettingsField` to align labels and descriptions beside controls.
Choice and action groups use three equal columns; toggles contain only
their On/Off state and switch. App and wallpaper collections retain their grids.
The wallpaper speed slider has an inline layout; picker sliders keep their labels.

`shared/components/AppCard` owns the app/Fireplace frame, artwork lifetime and optional
selection badge. Its Home variant keeps launchable apps at full brightness; Settings
favourite/source variants retain selection dimming and disabled states. `HomeAppCard`
supplies Home focus, movement and reorder controls. The Home `AppCard`, `FireplaceCard`,
`AppOption` and `FireplaceOption` wrappers provide screen data and activation. All apps
shows Home membership with a check and accessible description; Home hides that check.
Settings toggles selection on OK and has no hold menu. `SelectionIndicator` lives in
`shared/components` so app cards and Settings choices use the same badge.
`StoreCard` owns the complete store appearance: surface, corners, focus ring,
icon, translated labels and spacing. Its large and small variants set dimensions
for All apps and Settings. `AppStoreCard` and `AppStoreOption` supply their screen's
navigation control through `renderControl`; they do not add card styles.

`HomeControl` and `SettingsControl` remain separate because they use different
navigation contracts. Neither starts platform services. Shared navigation, hooks and
contracts cannot import screens; ESLint enforces that dependency direction.

Feature `presentation/` modules select input, network and weather states from data.
Static maps define labels and icons; named helpers express rules with a priority or
range. Components render the selected state. Settings choices use `{ value, label }`
objects, and fixed options live outside the component. Data snapshots use read-only
contracts. Navigation replaces position objects and app order arrays when they change.
Private geometry buffers and DOM ref registries remain local to navigation.

`shared/homeLayout.ts` defines layout IDs, settings choices, section order, app
arrangement, vertical scroll mode, whether its first screen and the sections below
it are separate screens, and whether the layout looks up backdrops for Continue
Watching. Home rendering and remote navigation read the same ordered groups,
including sections below the first screen. A layout with separate screens
returns to the Continue Watching card that was left. A layout whose registry entry
sets `clock: "pageWhenCustom"` shows a custom clock inside its page, and the header
then keeps its compact height.
`home/layouts` supplies the rendering and CSS for each layout. Shared cards
receive presentation options and keep their focus and launch behaviour.
`InputCard` owns the shapes a layout can ask for with `variant`: `pill` and `inline`. `ContinueWatchingCard` takes
`details`: `below` the artwork, `overlay` on it, or `bare` (the picture alone, with its progress, at the size the layout
gives the card). Each shape lives in the card's own CSS.

A layout that places its items on the screen rather than in rows supplies a `Page`
instead of `Sections`. Home gives it the apps, inputs, Continue Watching items and
settings, and the page fills the height under the header. Its registry entry sets
`navigation: "nearest"`, so an arrow moves to the nearest item in that direction
(`home/state/layoutNavigation.ts`). The page marks each block of items with
`data-layout-block`; blocks whose heights overlap form a band, and Left and Right stay
in their band. `appsBesideInputs` makes the first row of apps and the inputs one band
for navigation. `rememberMoves` sends the opposite Up or Down arrow back along the
last moves, up to eight, and repeating a move just undone goes forward again.

## Preference ownership

`services/createSettingsService.ts` owns preferences, immutable snapshots and persistence.
Defaults and saved-data validation live in `services/preferences/`. The service uses
injected storage and locale defaults, with no Preact or TV API dependency. It reads and
writes only `aerotizen.settings.v1` and validates the current fields on load and update.
Old storage keys and fields are ignored; missing or invalid values use defaults.
First-launch `home: null` remains distinct from an intentionally empty `home: []`.

The entry point loads preferences before mounting views. Home and Settings receive
the same service directly. TV services also use `getSnapshot()`, `subscribe()` and
`update()`; there is no mutable settings facade or separate save step.
View teardown releases view subscriptions. The runtime preference service survives
development hot reload so existing TV-service subscriptions remain active.

## Boot and remote keys

`launcherConfig.ts` defines the launcher configuration. The shared runtime setup
captures the Tizen SDK and preserves platform overrides registered before boot.
The local preview uses its own copy of the configuration for sample defaults.

The shared TypeScript entry mounts the views before it starts boot. `startLauncherBoot`
restores cached app labels and waits two animation frames and for page load before
starting discovery. It also owns app inventory reports and coalesces app-control and
visibility events when the TV returns to the launcher. The boot controller and services
survive development hot reload. The early diagnostics bundle records startup marks.

`bindLauncherKeys` owns one keydown/keyup listener pair, plus cancellation on
window blur and hidden visibility. It has no feature branches. The shared input
dispatcher normalizes device codes into actions and holds each press, repeat and
release in the scope that received its keydown. Confirm and Back act once per press
in UI scopes; native editors retain browser repeat behaviour.
Closing, hiding or replacing a scope cancels its pending input; releases never move
to the newly exposed screen. Activation subscriptions cancel pending input before
another key event, including Home's long-press timer.

`createLauncherInputScopes` adapts Fireplace and input playback, then receives the
Settings and Home input scopes in that priority order. Screen-owned scopes keep
existing commands while controls adopt scoped actions. Services retain device calls
and cancellation. The shared dispatcher and scope registry do not import features.

`InputScopeContext` and `useInputScope` give a view a child scope with cleanup on
unmount. Unhandled actions bubble to the parent; a modal stops them before the
screen behind it. Native text entry keeps browser defaults and IME composition.
The dispatcher releases activation subscriptions when the app unbinds input.

The Settings colour picker is the first nested modal scope. It owns a separate
navigation registry and entry focus for solid colours and gradients. Its sliders
register focused child scopes and own Left/Right adjustment and held-key acceleration.
Other directions and Back bubble to the picker. The Settings drawer retains its own
selection and resumes focus when the modal leaves; it has no picker key rules or
picker focus-key table. Pointer controls use the same actions as remote controls.

`SettingsSlider` owns the shared slider markup, styles, pointer arrows and scoped input.
All sliders adjust with Left/Right as soon as they receive focus; other keys bubble
to their parent navigation. Colour controls enable held-key acceleration. Background
speed uses fixed steps and applies each change immediately through the settings action.
The consumers supply their labels, ranges, units, track colours and adjustment actions.
Focus loss, hiding or input cancellation resets acceleration. The Settings drawer
owns navigation between controls.

`SettingsTextInput` owns the shared field markup, draft, focus and native input scope.
Each field subscribes to its own focus/blur events. Typing, caret keys, Space repeats
and IME composition retain browser defaults. Enter or IME Done finishes editing and
runs the supplied submit action; Back or IME Cancel finishes without submitting.
Blur commits through an optional feature action, including existing input-name saves.
Weather supplies query changes and search submission. Its editor scope consumes Back
once native editing has ended, cancels pending searches and returns focus to Change.
The app router receives Settings' scope without inspecting DOM input tags.

Home owns its root input scope and the hold timer that opens app actions.
`AppActionsMenu` owns a modal child scope, local selection and native menu focus.
Arrow keys move within the menu; Confirm calls the selected Home action and Back
closes the menu. Tab closes it and restores app focus. The menu keeps Home grid
input suspended while open. Opening, closing or replacing its scope cancels held
input, so the opening hold cannot choose an action and a menu confirmation cannot
also drop a move. Home retains Add/Remove/Move commands and reorder handling.

## Diagnostics ownership

`buildInfo.ts` supplies the typed local-preview placeholder at `js/build-info.js`.
The package builder generates that same path with the version, content hash and
Git stamp for both the browser and CommonJS service. Build identity excludes
the generated stamp itself.

`diagnostics/early.ts` builds the classic `launcher-diagnostics.js` entry in the page
head. It starts diagnostics and startup tracing before the main UI bundle loads.
`createDiagnostics` owns the bounded event buffer and asynchronous persistence.
`createDiagnosticsPrivacy` filters every saved or delivered record using the JSON
schema, which the CLI parity test checks against its export rules.
`openDiagnosticsStorage` owns IndexedDB access and idle migration of old logs.
`installUiDiagnostics` owns page events, deferred delivery and bounded retries.

The same typed logger and privacy rules build into `service/diagnostics.js` as
ES5-compatible CommonJS for HomeWatcher. Typed owners in `diagnostics/service/`
handle environment context and asynchronous filesystem storage. The `context.ts`
and `storage.ts` entries retain the existing CommonJS factories and filenames,
with filesystem access confined to the service bundles. Vite serves the early
classic bundle locally and reloads the page when diagnostics source changes. UI hot reload retains this
page-level owner and its listeners.

## App inventory ownership

`src/dev/` owns browser-only sample apps, input devices and viewing progress.
The sample programmes use MetaHub images and the shared Cinemeta artwork lookup.
The Vite entry installs the full preview without a query flag.
Production composition accepts optional typed platform overrides but imports no
preview data. Missing native APIs preserve cached apps and report unavailable
discovery; they do not create fictional inventory. Both TV build modes reject
development modules in their rendered bundle. Browser tests inject preview adapters
explicitly, and boundary tests run without them against the real TV bundles.

`shared/apps/` owns the readonly JSON catalogue, indexed app/store lookups, title
formatting, artwork priority and package-icon classification. Home and Settings
import the pure presentation helpers. App launch and feed adapters import name
formatting and receive catalogue lookups as explicit dependencies. The watcher
service also receives its preloaded lookup directly. There are no runtime catalogue,
artwork or tile-presentation globals.

`services/createAppsService.ts` owns the installed-app inventory, visible app records,
watcher IDs and the existing `aerotizen.apps.v1` label cache. Home, Settings and Continue
Watching read one immutable app snapshot. Unchanged discovery retains the snapshot and
array identities; a changed app retains the other app records. Views do not copy app data.
`subscribeDiscovery()` reports each successful discovery to Continue Watching, including
unchanged inventories: an appcontrol return can carry new playback data without a visibility
event or an app-list change. This completion signal does not invalidate app snapshots.

Cached labels render before package discovery. A failed, malformed or superseded read
does not clear the current inventory or change saved favourites. An unknown favourite
retains its ID label until discovery succeeds. Defaults remain separate from an empty
saved Home list and are selected only after successful discovery, as before.

`platform/tizen/createAppsPlatform.ts` owns Tizen package queries, metadata and launch
commands, with the existing Home handoff bridge. It preserves HbbTV routing, the older
YouTube visibility workaround, Tizen 10 watch preparation, repeated-tap suppression,
app-store fallback, Fireplace playback and correlated diagnostics. Browser preview IDs
and names remain stable. The service receives this adapter, the catalogue, config and
storage; it has no DOM or TV API dependency.

Hot reload retains the app service used by Continue Watching. Disposal cancels discovery
delivery and rejects late handoff and launch callbacks.

## Input ownership

`services/createInputsService.ts` owns immutable source and playback snapshots. Home
reads the service's stable visible-source array; Settings derives its editable port list
from the same source records. Preference subscriptions update visibility directly, so
settings actions do not issue manual input refreshes. Unchanged discovery preserves
snapshots, arrays and individual source records.

`platform/tizen/createInputsPlatform.ts` owns VIDEOSOURCE queries, the cable watch,
native viewer handoffs and TV-window calls. Native source objects stay private to the
adapter and are resolved by source identity when launching; view snapshots contain
only copied source data. Discovery retains the existing connected-first, TV-last order,
standby recognition, per-port visibility settings and connected-record preference.

The service owns one five-second foreground polling fallback, one native cable watch,
Home/visibility listeners and the eight-second pending-playback timeout. Starting it
twice does not duplicate work. It survives hot reload; disposal removes subscriptions
and timers, cancels pending delivery and rejects late source/playback callbacks.
HDMI selection refreshes cable state before opening the Samsung viewer. Failed handoffs
show an error without opening an embedded HDMI window. Live TV retains its embedded
fallback when the native viewer API is unavailable; Back, native Home and resume
retain their existing recovery behaviour for embedded playback.
Hide disconnected is the default visibility rule. Its per-port Always show exceptions
appear only while that rule is enabled, and switching it off retains the exceptions.

`inputs/InputPlaybackView.tsx` selects only the playback state through the shared
external-store hook. Its layout effect synchronizes the external TV video surface
with shell transparency and the background bridge; the service never changes DOM.
Components own markup and focus. Playback commands run through service event handlers,
and source polling does not rerender the playback view.

Input service tests assert source and playback snapshots. Browser tests exercise the
current input cards, Settings controls and playback lifecycle.

## Native navigation ownership

`platform/tizen/createNativeNavigation.ts` owns Samsung Home and TV viewer commands,
Native Home routing validation and watcher handoff preparation. App composition creates
one adapter before app and input services and publishes its existing command bridge.
Preact views invoke commands through those services; the adapter does not render markup.
`services/createHomeWatcherService.ts` owns watcher readiness, shared startup attempts,
bounded request recovery, inventory replay and transition cancellation. It receives
the catalogue lookup, clock, timers and platform explicitly. The service stays alive
through development hot reload; disposal cancels pending HTTP and module loading,
clears readiness timers and removes its visibility listener.

`platform/tizen/createHomeWatcherPlatform.ts` owns HTTP/JSON transport, platform
version reads, AppControl service startup, the on-demand `wrt:service` module and
the original Samsung Home escape. Service requests retain their 1500 ms timeout;
readiness and inventory probes retain 750 ms, a 200 ms retry delay and the 30-second
startup deadline. Tizen 9 keeps AppControl first with the existing delayed fallback;
Tizen 10 starts with `wrt:service`. HTTP protocol, app-ID and Home mode checks establish
readiness, and inventory is restored before a recovered handoff resumes. No view starts polling.
The background runtime builds from `launcher/src/service/` into ES5 CommonJS in
`dist/launcher/service/`. Its `index.ts` retains the Tizen `onStart`, `onRequest`
and `onExit` exports. `createArtMode` owns the lazy loopback WebSocket transport,
correlated status queries, bounded buffers and cancellation. `createHomeMode`
owns routing receipts and transitions; `openHomeStore` keeps atomic rename and
file/directory fsync before acknowledging a handoff. Node types are confined to
the service TypeScript project, and the package keeps its existing entry paths.

The Art Mode, watcher and Home storage cases run against current typed source. After
a build, `npm run test:service` runs those cases and IP Control checks against the
current generated ES5 modules, including with modern service globals absent.
HomeWatcher client tests exercise the typed service directly, including startup,
handoffs, disposal and idle request counts. Diagnostics and presentation tests use
explicit expected results instead of executing old JavaScript implementations.

Each handoff reads the routing file again, with the existing 4096-byte limit and
500 ms deadline. Confirmed Native Home bypasses the watcher handshake; other modes
wait for its acknowledgement. Fallback HTTP retains its 1500 ms deadline, and viewer
acceptance retains the 2100 ms focus check. The adapter adds no polling or routing cache.
Protocol identities, paths, limits and deadlines are named constants. Routing and error
validation use pure helpers. Read-only Tizen filesystem types are shared with Stremio.

Hot reload retains the same adapter and pending handoffs. Permanent disposal aborts
its fallback requests, clears timers, removes listeners and suppresses late callbacks.
Handoff tests exercise the current typed adapter, including routing, watcher
acknowledgements, native viewer commands and disposal.

## Missing HDMI inputs

The input service merges learned IP Control ports with native input snapshots. Native records
have priority; learned ports stay visible across refreshes and use the Samsung viewer.
The Tizen message-port adapter waits for HomeWatcher readiness before it sends a request.
It owns reply listeners and deadlines; input-service disposal releases pending work and retries.
The service survives view hot reload with the other input state.

The typed background IP Control module pairs and reads the active source only when Settings
requests discovery. It stores the token and learned ports in a separate private file.
Native navigation acknowledges the watcher handoff before selecting the source, then opens
the viewer through its existing cancellation and focus checks. Normal HDMI playback remains
controlled by the saved playback preference. The default development demo simulates a missing
HDMI 5 input through the development adapters.

## Clock ownership

`services/createClockService.ts` owns time snapshots, formatting and the width cache.
Home reads the shared clock directly. The clock starts at boot, ticks every 10 seconds,
and refreshes on resume. Hot reload retains the service and its timer. Weather and
Continue Watching receive the same ticks to check expiry and system time corrections.

`platform/tizen/createClockPlatform.ts` supplies TV date/time patterns and browser
locales. Format choices stay in the preference service. The clock reads live time.
Formatters are shared within each tick and cleared on the next tick or resume so
time-zone changes still take effect. Hidden time/date fields do no formatting.
Time and date visibility have separate switches. Switching either off retains its
format. The shared date-visibility rule also respects the saved `none` date format.
The visible compact clock checks its exact full-day width in cancellable batches
capped at 60 measurements with a 4 ms time budget. It uses the existing minimum width until the
scan completes and shares the exact cached result with synchronous callers.
Home controls select their own focus state; a focus move does not render the
entire Home tree or its status widgets.
Settings controls also subscribe to their own selected state. App and feed cards
retain their rendered content while their scroller offset changes.

## Weather ownership

`services/createWeatherService.ts` owns immutable weather snapshots, the saved forecast cache,
location search and one 20-minute refresh timer. Home reads the service directly; weather photos
subscribe to the same owner. Settings changes update visibility, location and temperature units
without manual UI callbacks. The service subscribes to the shared clock for cache expiry and
system time changes; views add no timers or requests.

`platform/tizen/createWeatherPlatform.ts` owns the cancellable XMLHttpRequest transport and its
eight-second timeout. The service validates external data and ignores cancelled or superseded
responses. Matching cache readings remain usable for two hours, including unit conversion while
offline. The widget and photo wallpaper are separate consumers; automatic requests stop only when
both are disabled. Explicit location searches remain available while they are disabled.

The entry point retains the service through development hot reload. Starting it twice keeps one
refresh timer and one settings/clock subscription. Disposal cancels forecasts and searches,
stops the timer and releases its subscriptions. Service tests assert weather snapshots
directly; component and browser tests cover the rendered status.

Weather Settings uses `SettingsToggle` for Home visibility and location-name visibility.
Turning Home weather off hides its remaining controls without changing their saved values.
The location editor closes and cancels pending searches when Home weather is turned off.
Its shared location summary reads the resolved city from the weather service.
Change location expands the field's editor while keeping the other settings visible,
without starting a search. The summary stays beside Change/Cancel, and the editor
uses the full pane width. Enter or IME Done submits;
matching pending submissions share one request. Results receive remote focus. Selecting a
location, cancelling, leaving the pane or closing Settings clears the editor and cancels
pending delivery. Back first leaves the on-screen keyboard, then closes the editor.
The search uses the existing service and adds no polling timer.

## Update ownership

`handover/` runs before the rest of the page. It opens a launcher version stored on the
TV, and goes back to the installed one if the stored version doesn't show Home.
`services/launcherInstall/` checks and unpacks a release. The Tizen adapters in
`platform/tizen/createLauncherInstallPlatform.ts` and `createUpdateStorage.ts` download
and store it. `createLauncherUpdates` starts an install and publishes its progress.

## Network ownership

`services/createNetworkService.ts` owns live network state. Views read its snapshots
directly through `useStore`; `createStatusStores` does not copy network state or
subscribe to it. Settings changes update indicator visibility without a TV query.
Unchanged readings retain snapshot identity and do not notify consumers.

Boot starts the service after the first frame. One 60-second interval and one platform
subscription are shared across views and retained during development hot reload.
`dispose()` cancels pending delivery and releases the interval, platform watch,
settings subscription and consumers.

`platform/tizen/createNetworkPlatform.ts` owns Samsung/Tizen calls and browser
online/offline events. It preserves Samsung signal-level and standard Tizen fallbacks,
including unavailable readings. Native watch IDs are released through the
[SystemInfo API](https://developer.samsung.com/smarttv/develop/api-references/tizen-web-device-api-references/systeminfo-api.html).
Cancelled discovery cannot start a later Wi-Fi query or publish a stale reading.

## Device information ownership

`platform/tizen/createDeviceInfoPlatform.ts` owns the About this TV reading. It reads
SystemInfo capabilities, memory and the Samsung firmware version synchronously, then
merges storage, network properties and the TV's loopback REST API as they answer. Each
network reply replaces all network fields, so nothing from another connection remains.
The REST request has a three-second timeout and runs only on the TV. Each answer is
validated; missing, malformed or `Unknown` values are omitted, and failures never throw.
Cancelling stops later readings and aborts the request. The reader has no timer or cache.
The firmware version needs the Samsung `productinfo` privilege in `config.xml`; without
it the row is omitted. The development preview supplies a sample reading through
`PlatformOverrides.deviceInfo`; the compiled launcher in a browser shows empty groups.

`TvInfoSettings` reads through `services.readDeviceInfo` only while Settings is open on
its category, and cancels when the category changes, Settings closes or the pane unmounts.
Network addresses render masked until the viewer selects Show addresses; this choice
is view state, is not saved and resets when the expanded pane closes. Opening
the pane always starts a new reading and drops the earlier network rows first. The serial number is not available to apps and is not shown.

## Bluetooth ownership

`platform/tizen/createBluetoothPlatform.ts` owns the `tizen.bluetooth` calls. It reads
the default adapter, its power state, bonded devices, discovery, bonding and removal.
Every method returns a typed result and never throws: a missing API or privilege reads
as unavailable, native errors and synchronous throws as failures, and callbacks that
never arrive as timeouts (40 seconds for bonding, 10 seconds otherwise). A search
restarts native discovery until its 20-second window closes, and retries a restart the
adapter refuses. Bonding stops a running search and waits up to 2 seconds for it to
end. Native calls get each address as the adapter spelled it; everything else uses the
upper-case colon form. A name that only repeats the address reads as the address. The
connection flag is read as `isConnected` or the older `isACLConnected`. `config.xml` requests the `bluetooth` and `bluetooth.admin`
privileges.

`shared/bluetooth/bluetoothDevices.ts` holds the pure rules: address normalization,
the device kind from its class of device or a controller name, unnamed devices whose
name is their address, and list order. Paired devices sort by kind, controllers first,
then name; connection state is left out so rows stay put while devices connect. Found
devices keep the order the search found them, named ones first.

`services/createBluetoothService.ts` owns the snapshot for Settings. `watch()` lists
bonded devices and polls them every three seconds; the last watcher to stop clears the
interval and ends a search; the next visit starts with no search results. A list read that
started before a pair or unpair finished is dropped and read again, and reports from a
search that was stopped or replaced are ignored. A search cannot start while a bonding
runs. Found devices exclude paired ones, and unchanged lists keep their identity.
`BluetoothSettings` watches only while Settings is open on its category. Each device is
a Settings field with its name and kind on the left and its button on the right; **Add
a device** stays at the top. **Manage** opens a paired device's actions; Back closes a
removal prompt, then the actions. Devices that share a name also show their address.

Tizen cannot rename a remote device. Local names live in the `bluetoothNames`
preference, keyed by upper-case MAC address, and appear only in AeroTizen.
Removing a device also deletes its name. The development preview supplies a sample
adapter through `PlatformOverrides.bluetooth`; elsewhere a browser has no Bluetooth API
and the pane says Bluetooth is unavailable.

## Continue Watching ownership

`services/createContinueWatchingService.ts` owns feed selection, bounded source records,
immutable snapshots and retry timers. Home and Settings read its item/source arrays without
copying them. Unchanged records retain their identity, including while status changes, so
feed refreshes do not reload card artwork. Normalization validates provider records, retains
zero-progress episodes and sorts by viewing activity, with a maximum of thirty visible items.

App composition creates both typed providers when it creates the feed service, with
Stremio first. Providers do not register on a global array.
They retain discovery, transport, request cancellation and native launch commands. The first
provider to claim an app keeps it, including while its readiness check is pending. The service
receives these adapters, preferences, app inventory, the shared clock, visibility, wall time,
monotonic time and timers as dependencies; it does not query the DOM or Tizen APIs.

Startup retries share one five-minute monotonic deadline across refreshes and clock corrections.
Settled feeds do not poll. Returning to the launcher refreshes feeds; hiding it or changing
selection cancels pending reads and retries. Shared clock ticks revalidate saved timestamps
after a system-time correction without another request. Hot reload retains the service and
its subscriptions. `dispose()` cancels requests and timers, releases app/preference/clock and
visibility subscriptions, and rejects late replies.

`platform/tizen/createSamsungContinueWatchingProvider.ts` owns Samsung metadata discovery,
the existing five-second XHR transport and app-control launch payloads. Package identities,
hidden companion metadata, response limits and per-source/per-retry cache-busting URLs stay
unchanged. The shared service still owns retries; the provider adds no polling or view state.
Hot reload retains the feed service and its provider. Cancelling feed requests during a
valid native handoff does not cancel that launch. Permanent service disposal also disposes
the Samsung provider, aborts transport and suppresses late handoff and failure callbacks.
Provider tests exercise the current typed factory and its protocol boundaries.

`platform/tizen/createStremioContinueWatchingProvider.ts` owns the optional authenticated
root-reader connection. Named constants retain the protocol identities, credential path,
deadlines and response limits. Pure helpers validate protocol data and add landscape artwork
without changing input records. Credentials stay private to the provider; streams are closed
even after cancellation or timeout. Capability checks still gate selection, and item reads
require that check to succeed. Missing or stale credentials can be prepared once per check.
The existing app service opens Stremio normally. Feed cancellation clears credentials and
aborts reads; permanent disposal also blocks future work. Provider tests exercise the
current typed factory, including authorization, cancellation and malformed replies.

## DOM and style ownership

The Settings focus indicator measures after the view has committed. Resize and structural
change observers keep it attached when a focused control moves without changing its key.
Layout changes snap the content ring into place; moves between equally sized controls keep
the shared focus animation. Measurements are coalesced into a requested frame and stop
when the layout is idle. Observers and pending frames are released on teardown.

Only `src/index.ts` discovers the Home, Settings, wallpaper, Fireplace and toast mount hosts. Preact renders the
toast. Its mount owns the dismissal timer and exposes the existing toast commands. Components register their own
nodes with refs. Home scroll and carousel offsets are state; Preact renders the
transforms and scrolled class. Settings enters a category through registered controls
inside that pane, rather than a document/CSS query. Native focus, geometry reads and
Settings scroll-container movement remain explicit layout operations.

Modules use local classes such as `digits`, `horizontal` and `temperature`.
Background artwork, weather photos, Fireplace, toast and interface icons also use
local module classes. `BackgroundLayer` renders the public `bg` container, its fixed
canvas geometry and its `hidden` state inside the empty `background-root` mount.
Suspension unmounts animated scenes so their renderers release native resources.
The background controller publishes snapshots without accessing the DOM. Stage renders
its generated halftone image and tile size through JSX styles.

Document properties remain outside the Preact mount roots: language/direction, theme,
performance mode, Settings/native visibility and root background transparency.
Their existing owners synchronize these page hooks explicitly. Focus, scroll-container
movement, geometry reads, canvas drawing and native service script loading remain
browser or platform operations.
Version/model names are absent from active view styles.
Existing semantic IDs such as `editor`, `grid`, `rows`, `weather` and `time`, and remote
`data-key` values, remain stable for integration and test tools. Persisted preference
keys and values also remain compatible.

| Stylesheet                                                                                       | Owner                                                                         |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `theme-<id>.css`                                                                                 | One theme's variable values                                                   |
| `fonts.css`                                                                                      | Font faces of the theme fonts                                                 |
| `motion.css`                                                                                     | Shared UI durations and reduced-motion policy                                 |
| `settings/components/*/*.module.css`                                                             | Shared Settings focus, choices, group layout and headings                     |
| `shared/components/SelectionIndicator/SelectionIndicator.module.css`                             | Shared selected-choice check and contrast badge                               |
| `settings/SettingsRoot/SettingsRoot.module.css`                                                  | Settings overlay and preview visibility                                       |
| `settings/layout/SettingsDrawer/SettingsDrawer.module.css`                                       | Drawer frame, headings, sidebar and active pane layout                        |
| `settings/layout/SettingsCategory/SettingsCategory.module.css`                                   | Category and Samsung Home rows, current state and update notice               |
| `settings/layout/SettingsHelp/SettingsHelp.module.css`                                           | Sidebar remote help                                                           |
| `settings/layout/SettingsFocusIndicator/SettingsFocusIndicator.module.css`                       | Measured Settings focus plate and motion preference                           |
| `settings/components/SettingsTextInput/SettingsTextInput.module.css`                             | Shared text-field layout and focus states                                     |
| `settings/sections/**/*.module.css`                                                              | Section layouts, app options, wallpaper controls, weather search and About    |
| `shared/components/AppFallback/AppFallback.module.css`                                           | Shared name geometry with explicit Home, favourite, source and badge variants |
| `base.css`                                                                                       | Page sizing, fonts, hidden state and native/preview visibility                |
| `backgrounds/*/*.module.css`                                                                     | Blob, wave, WebGL canvas and weather-photo presentation                       |
| `backgrounds/BackgroundLayer/BackgroundLayer.module.css`                                         | Fixed wallpaper container geometry                                            |
| `home/components/Home/Home.module.css`                                                           | Home viewport, fades, page reveals, section spacing and content clearance     |
| `home/components/HomeHeader/HomeHeader.module.css`                                               | Header layout, shortcuts, tabs, clock position and expanded clock clearance   |
| `home/components/HomeGreeting/HomeGreeting.module.css`                                           | Greeting and weather lines and their share of the free space                  |
| `home/components/FocusCaption/FocusCaption.module.css`                                           | Caption type and progress, light accent over the picture                      |
| `home/components/PageClock/PageClock.module.css`                                                 | Placement of the clock inside a layout page                                   |
| `home/components/ProgrammeBackdrop/ProgrammeBackdrop.module.css`                                 | Layer of the programme picture behind a layout page                           |
| `home/layouts/DiptychLayout/DiptychLayout.module.css`                                            | Diptych columns, programme and app tracks, input grid                         |
| `home/components/HeaderFocusIndicator/HeaderFocusIndicator.module.css`                           | Measured shortcut/tab focus plates and shared motion durations                |
| `status/Clock/Clock.module.css`                                                                  | Compact, vertical, horizontal, minimal and bold time/date layouts             |
| `status/HeaderStatus/HeaderStatus.module.css`                                                    | Compact/expanded status placement                                             |
| `status/WeatherStatus/WeatherStatus.module.css`, `status/NetworkStatus/NetworkStatus.module.css` | Weather and network presentation, with explicit layout/state props            |
| `home/components/AppGrid/AppGrid.module.css`                                                     | App sizes, columns and clock clearance                                        |
| `shared/components/AppCard/AppCard.module.css`                                                   | Shared app/Fireplace frame, layout variants and focus/selection/moving states |
| `shared/components/AppArtworkContent/AppArtworkContent.module.css`                               | Shared image geometry and compact package-icon layout                         |
| `shared/components/StoreCard/StoreCard.module.css`                                               | Shared store surface, corners, focus ring, icon, labels and size variants     |
| `home/components/FireplaceCard/FireplaceCard.module.css`                                         | Fireplace card artwork                                                        |
| `home/components/HomeControl/HomeControl.module.css`                                             | Home control focus reset                                                      |
| `home/components/HomeSectionHeading/HomeSectionHeading.module.css`                               | Shared Home section headings                                                  |
| `home/components/ContinueWatchingRow/ContinueWatchingRow.module.css`                             | Continue Watching track spacing                                               |
| `home/components/ContinueWatchingCard/ContinueWatchingCard.module.css`                           | Card focus, artwork, titles and progress                                      |
| `home/components/ContinueWatchingSourceBadge/ContinueWatchingSourceBadge.module.css`             | Source badge appearance and corner placement                                  |
| `home/components/HorizontalScroller/HorizontalScroller.module.css`                               | Shared horizontal viewport, track layout and motion                           |
| `home/components/InputDock/InputDock.module.css`                                                 | Input collection spacing and compact dock layout                              |
| `home/components/InputCard/InputCard.module.css`                                                 | Input frame, icon, labels, status badge and focus/state paint                 |
| `home/components/AppActionsMenu/AppActionsMenu.module.css`                                       | App actions and menu selection                                                |
| `home/components/ReorderControls/ReorderControls.module.css`                                     | Reorder arrows and local motion                                               |
| `shared/icons/Icon/Icon.module.css`                                                              | Shared interface icon sizing                                                  |
| `fireplace/FireplaceView/FireplaceView.module.css`                                               | Fireplace frame, canvas, hearth and volume notice                             |
| `app/Toast/Toast.module.css`                                                                     | Transient message layout and stacking                                         |
| `app/UpdateNotice/UpdateNotice.module.css`                                                       | Notice after an update from the TV: versions and confirm button               |

Module paths in this table are relative to `launcher/src/`; global sheets are in
`launcher/css/`. Generated module class names are private. Runtime and test hooks
use semantic IDs, roles, `data-key`, `data-focused`, `data-settings-focus` and
`data-selection-indicator`. Drawer tests use `data-settings-drawer` part names,
`data-expanded` and the help/title/update-notice data hooks. Active controls expose only `data-focused`; the old global focus alias has been
removed.
Header/status tests use `data-home-header`, `data-header-tabs`, `data-header-focus`,
`data-clock-part` and `data-weather-part`. Shell visibility uses the public
`data-home-header` and `data-home-content` hooks, rather than private module classes.
Home layout/card tests use `data-home-viewport`, `data-home-mask`, `data-home-page`,
`data-columns`, `data-moving`, `data-reorder-arrow` and `data-app-actions-focus`.
See the runtime boundary in the
[style rules](styles.md) for the remaining public body classes.

Each component has one style owner. Theme differences use tokens from the `theme-<id>.css` files;
layout and state rules stay with the component. Browser tests assert current view
contracts rather than compare against the retired JavaScript renderer. See
[style rules](styles.md) for the cascade, CSS checks and Chromium 63 constraints.

See [interface icons](icons.md) for named imports, accessibility, custom artwork and
third-party notices.

## Background boundary

App composition mounts and disposes the background views. The background bridge
publishes scene selection, speed and suspension. `BackgroundLayer` renders visibility
and synchronizes document colour and contrast. Boot, Settings
and embedded inputs keep their existing commands and preferences.

The weather photo controller shares the weather code table with the status view.
It owns the image request, the solar phase timer and visibility handling.
`WeatherPhotoView` subscribes to the loaded photo, and the background mount
switches between the photo and the selected wallpaper.

Preact owns the scene markup. The canvas component starts the particle loop when
it mounts and stops it on unmount. Scene changes replace the previous view, and
weather photos suspend it.

Starfield, Nebula, Snow, Fireflies and Rain use WebGL 1. Each scene submits
its particles in one batch. Canvas 2D creates glow textures once at startup
for the sprite effects. Rain draws its streaks directly in the shader.

Solid backgrounds show the saved custom colour first, followed by nineteen presets.
Gradients also start with a custom tile. The pencil sits beside each Custom label
and marks the editable choice. Both editors keep drafts in Settings view state and
preview through the background mount. The TypeScript preference service owns the
custom colour and gradient defaults, validation and persistence. Editors read its
current snapshot and save through its update API. The gradient editor shares the colour controls
and adds two colour stops and a direction. OK selects a stop before editing its colour.
Apply persists the choice; Cancel, Back, closing Settings and teardown restore the saved
wallpaper or weather photo. Left/Right starts at one degree or one percent per press,
then accelerates while held. Key release, focus changes and blur restore fine control.
Up/Down moves between controls and Apply/Cancel. Bright backgrounds select contrasting
floating Home text without changing the chosen background or tab theme.

The wallpaper pane checks for WebGL when it opens. A failed setup or lost
context hides the WebGL choices and leaves the saved wallpaper's static
base in place. The preference is retained for the next launch. CSS wallpapers
and weather photos remain available.

Background tests use `data-background-wave`, `data-background-blob` and
`data-weather-photo`. Icon direction is an explicit `mirrorInRtl` prop.

The Fireplace view renders the overlay and volume notice from a shared state
snapshot. Its canvas ref starts the TypeScript animation when the overlay opens.
The Fireplace bridge starts audio on launch and stops it on close. Native YouTube
launch and remote key routing use the same bridge as before.
