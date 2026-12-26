# Home button and startup

Both Home options run on the TV after setup and work without root.

| Option                         | What happens when you press Home                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| **Watcher (default)**          | The background service detects a return to Samsung Home and reopens aerotizen.                                  |
| **Native Home (experimental)** | The TV routes Home directly to aerotizen and the watcher stops. Startup support depends on the TV and firmware. |

## Watcher limits

- Return works from Samsung Home and Netflix on tested TVs. YouTube, Prime Video,
  Stremio, Spotify and HbbTV apps can leave the TV on Samsung Home because they
  do not report visibility. Use **Back** or open aerotizen from the Samsung app row.
- On 2021 TVs (Tizen 6.0), Samsung Home opens as a bar over the app. The bar appears for a few
  seconds before aerotizen returns.
- The watcher pauses in Live TV and YouTube. On the tested Frame, Native Home
  returned from both.
- The watcher waits while Art Mode is active or if the TV does not report its Art
  Mode or power state. Watcher cold boot is unverified on the tested 2024 Frame.
- Some Tizen 10 TVs stop the watcher in the background and start it again. It then picks up
  where it left off instead of opening aerotizen over your app. Home may show Samsung Home
  for a few seconds if you press it while the watcher is restarting.

### Turn off automatic return

If aerotizen covers AirPlay, a browser or another screen, turn off **Settings →
Appearance → Return to aerotizen automatically**. aerotizen still opens when the TV turns
on, but the watcher no longer brings it back over other screens. The Home button then opens
Samsung Home, unless your TV already sends it to aerotizen. The service forgets this choice
if the TV restarts it, until aerotizen is opened again.

## Native Home setup

Install the CLI and launcher from the [Quick Start](../README.md#quick-start).
Check your model in the [TV reports](tv-compatibility.md). Run `aerotizen --version`
to identify your CLI. If you run from the extracted folder, use `./aerotizen` on
macOS or Linux, or `.\aerotizen.exe` in PowerShell. Replace `TV_IP` with the TV address.

### Network access

If a firewall filters traffic between your computer and TV, allow these connections.

- **Computer to TV, TCP 26101** for SDB.
- **Computer to TV, TCP 8001** for Samsung's HTTP API. The first Home backup
  needs live model metadata. If the API is unavailable later, Home commands can
  use model and platform metadata from a valid original backup for that TV. The
  CLI still checks device identity, firmware, CPU and native values over SDB.
- **TV to computer, TCP callback** for Home commands that use the SDK transport,
  including `home probe`. The computer's OS assigns the port when the command
  runs. Restrict any temporary firewall exception to the TV and computer, and
  remove it when you finish.

### Before first launch

Before you open aerotizen, save the original Home and startup settings:

```sh
aerotizen --tv TV_IP home status
aerotizen --tv TV_IP home backup
```

Keep any existing valid original backup. On some TVs, opening aerotizen changes
only `db/appfw/booting_appid_backup` to `DclHome001.Home`. Apply accepts that
specific difference from the saved original. A new backup requires original values.
See [backup behaviour](home-read-only.md#backup-behavior).

The CLI saves `original-home.json` in `~/.config/aerotizen/backups/<TV identity>/`.
Keep the **whole folder**, including the `transactions/` directory. Later backups
keep the original file and report if the current settings differ.

### Apply Native Home

Preview the change, then apply it. If the installed launcher's control service is
unavailable, `home apply --yes` opens aerotizen once and waits for its service:

```sh
aerotizen home apply
aerotizen --tv TV_IP home apply --yes
```

The CLI validates the original backup and device before launch, then checks the
device and service again before changing Home. It uses HTTP launch first, with
the existing SDB connection as a fallback. The service must return the compatible
persistent control protocol; an accepted launch request alone is insufficient.
The readiness wait has a 15-second budget, with each TV query retaining its own
transport timeout. A failed launch, incompatible service, or startup timeout
stops before Home changes and reports how to retry manually. Progress goes to
stderr so `--json` output remains valid JSON.

Automatic startup is limited to `home apply --yes`. Preview, status, and backup
remain passive. For restore with an installed launcher, open aerotizen first if
its control service is unavailable.

CLI 3.0.0 sets both Home bindings and tries to assign both startup app IDs. When
both IDs match, it enables Smart Hub autostart. If startup setup fails, it keeps
the Home bindings only if it can verify the original startup settings. Check the
result in the CLI.

For the old `--boot` workflow, see the [CLI 2.6.0 instructions](https://github.com/helalaou/aerotizen/blob/cli-v2.6.0/README.md#choose-how-home-works).

### Verify on the TV

Disconnect TV or One Connect power for 60 seconds, then restart. Check which app
opens. Press Home from YouTube, Prime Video and Samsung Home. On the tested Frame,
aerotizen took about 30 seconds to appear with native startup enabled. Home from
Art Mode opened Samsung's Art page first. A second Home press opened aerotizen.
Samsung Home remains available in aerotizen Settings.

## Restore and transfer to another PC

Restore before uninstalling aerotizen. The CLI uses your saved Home and startup
settings and re-enables the watcher if aerotizen is installed:

```sh
aerotizen home restore                                  # offline preview
aerotizen --tv TV_IP home restore --yes
```

Disconnect TV or One Connect power for 60 seconds. Reconnect it and check that
Home opens Samsung Home. Keep the backup on the PC after uninstall.

### Recovery and backup transfer

The CLI checks the TV's native application registry, including both launcher and
service registrations. If installed, restore uses the persistent watcher handoff.
If both are absent, the SDK helper restores directly without contacting the
removed service. It needs no root or launcher reinstall. A service timeout is
not proof of uninstall: unknown installation state or an installed app with an
unavailable control service stops restore before writes.

Both paths keep the device, firmware, original checksum and current-value checks.
If uninstall removed the active service transaction, changed autostart requires
a matching boot apply request from the PC's saved receipts. No defaults are guessed.
The native writer rechecks installation before each setter during this recovery.
Local tests cover absent-app restore, partial failures, retries, copied folders
and a concurrent reinstall. Physical recovery after uninstall is not yet TV-tested.

For another authorised PC, copy the complete folder containing `original-home.json`
and `transactions/`. Install the updated CLI and allow that PC's IP in the TV's
Developer Mode settings, then use the copied baseline:

```sh
aerotizen home restore --backup /path/to/copied-folder/original-home.json
aerotizen --tv TV_IP home restore --backup /path/to/copied-folder/original-home.json --yes
```

Receipts are read and written beside the selected baseline, including on the new
PC. That folder must be writable. The original device and firmware checks remain
in force. Restore re-enables the watcher if aerotizen remains installed; no watcher
is needed after uninstall. Restart the TV fully so Art reloads its original target.
Keep the PC backup after uninstall; it is independent of app storage on the TV.

If a restore fails or its reply is lost, inspect `home status` before retrying.
When the service is left on hold, the CLI validates its saved restore requests
back to the original boot apply. Each request must contain the same baseline
bytes and checksum. Missing, invalid, cyclic or excessively long chains refuse
boot recovery before the native writer runs. Preserve all receipts when copying
or backing up this folder.

The small persistent handoff state on the TV is still needed to keep the watcher
disabled across restarts. It is separate from the PC's recovery backup. There is
no app-private backup upload or download command in this flow.

## Compatibility and testing on another TV

Apply and restore check for an SDK UID 901 connection, a 32-bit ARM Tizen runtime,
complete Home and startup values, and the required native functions. Apply also
checks the launcher and its control service. A failed compatibility check stops
before any Home writes or watcher handoff. The backup must match the TV, firmware,
OS and architecture. The CLI saves the write request and baseline under
`transactions/` before it writes. A failed write or verification attempts rollback.
Keep the whole backup folder and check `home status` if a change fails. If the
Home helper cannot start, use the [read-only runtime probe](home-runtime-probe.md).

The [Frame comparison](home-profile-isolation-tv-20261026.json) covers Home return
from YouTube, Prime Video and Samsung Home. Samsung Home checks waited 10 seconds.
The test also found that changing the Art return target caused a Samsung loading
spinner. Current builds keep the original Art target and accept backups from the
earlier build. See the [Night Mode comparison](home-pc-roundtrip-tv-20261025.json)
and the [65-inch S90C report](home-s90c-tv-20261027.json) for the conditions tested.

For development tests, use the CLI and signed launcher from the same checkout.
Build the native helpers as described in [development setup](../CONTRIBUTING.md#development-setup).
Record the CLI commit, launcher build, TV model, firmware, Home return, startup and
restore results. Remove private paths and device IDs before you share a report.

## Service query diagnostics

`home status` reports a service error in both text and JSON output. JSON stores it under
`watcher.error`, with a `code` and `message`, plus `http_status` or `socket_error` when known.
Codes distinguish `timeout`, `connection_error`, `http_error`, `invalid_response` and
`query_error`. The query remains read-only, uses one bounded 1500 ms request, and does not
start the service, retry a write or change Home settings.

`watcher.reachable: false` means a service response was not confirmed. It does not establish
that aerotizen was removed. A service returning an HTTP error or malformed response is
reported as reachable with an error. Installation is still checked separately, and native
changes still require the compatible control protocol. Do not bypass these guards.

The S90C contributor found the service unreachable at about 107 seconds of uptime and
reachable in persistent native mode with the matching transaction at about 197 seconds.
The cause is unresolved. These diagnostics help distinguish failure types.
