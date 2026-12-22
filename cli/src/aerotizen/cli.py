"""aerotizen: clean up a Samsung Tizen TV from your computer.

  aerotizen discover            find TVs on your network
  aerotizen status              model, Developer Mode, sdb capabilities
  aerotizen apps                list installed packages, classified
  aerotizen apps --json         list installed apps with their Tizen IDs
  aerotizen debloat             pick packages to remove, then remove them
  aerotizen debloat --remove PKGID[,PKGID...] [--yes]
  aerotizen certs               sign in to Samsung, create signing certs for this TV
  aerotizen certs --partner     create partner-level certs for apps that need them
  aerotizen install launcher    download, sign, and install the latest launcher
  aerotizen install PATH        sign + install a local app folder or .wgt
  aerotizen install PATH --partner  sign with the partner certs instead
  aerotizen update launcher     update the installed launcher to the latest stable release
  aerotizen update launcher --check  compare versions without installing
  aerotizen update cli --check  compare CLI versions and show the release download link
  aerotizen update cli          replace the standalone CLI with a newer release
  aerotizen uninstall launcher  remove the launcher (or: uninstall APPID for another app you installed)
  aerotizen key KEY_VOLUP [n]   press a remote button
  aerotizen buttons list        discover app buttons and show saved shortcuts
  aerotizen buttons status      show learned app buttons and their actions
  aerotizen launch APPID        open an app and check that it came up
  aerotizen inspect launcher    restart the launcher with Chrome DevTools
  aerotizen inspect APPID       inspect another app (--port defaults to 9222)
  aerotizen home status         read native Home state as the SDK user
  aerotizen home diagnose       review Home failures and recent setup steps
  aerotizen home probe          inventory runtime files without .NET or Home changes
  aerotizen home backup         save an immutable local Home baseline
  aerotizen home apply          preview native Home assignment (--yes writes)
  aerotizen home restore        preview baseline restore (--yes writes)
  aerotizen root setup          preview untethered root setup (--yes installs)
  aerotizen root status         check the paired root helper
  aerotizen root upgrade        upgrade the paired root helper (--yes installs)
  aerotizen root remove         preview root helper removal (--yes removes)

Add --tv IP to target a specific TV (otherwise the first one found is used).
"""

import argparse
import datetime
import json
import os
import re
import shutil
import sys
import time
import xml.etree.ElementTree as ET
import zipfile
from collections import OrderedDict
from pathlib import Path
from tempfile import TemporaryDirectory

from aerotizen import __version__, buttons, catalog, diagnostics, discover, remote
from aerotizen.device import DeviceSession
from aerotizen.sdb import SdbError, uninstall_failure_line

STATE_DIR = remote.CONFIG_DIR


def pick_tv(args):
    if args.tv:
        return args.tv
    tvs = discover.discover()
    if not tvs:
        sys.exit("No Samsung TV found. Pass --tv <ip>.")
    return tvs[0]["ip"]


def snapshot(host, text):
    os.makedirs(STATE_DIR, exist_ok=True)
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    path = os.path.join(STATE_DIR, f"{host}-applist-{stamp}.txt")
    with open(path, "w") as f:
        f.write(text)
    return path


def packages(applist_text):
    """Group apps into packages: {pkgid: {"apps": [...], "class": ...}}."""
    pkgs = OrderedDict()
    for app in catalog.parse_applist(applist_text):
        pkgs.setdefault(app["pkgid"], {"apps": []})["apps"].append(app)
    for _pkgid, pkg in pkgs.items():
        classes = [catalog.classify(a) for a in pkg["apps"]]
        # A package goes as a unit, so one protected app protects the whole package.
        pkg["class"] = (
            "protected" if "protected" in classes else "bloat" if "bloat" in classes else "optional"
        )
        pkg["name"] = min((a["name"] for a in pkg["apps"]), key=len)
    return pkgs


def require_sdb(host):
    try:
        return DeviceSession(host).connect()
    except SdbError as e:
        d = remote.info(host)
        sys.exit(
            f"sdb: {e}\nTV reports developerMode={d.get('developerMode')} "
            f"developerIP={d.get('developerIP')}. See README > Developer Mode."
        )


def cmd_discover(args):
    for tv in discover.discover():
        print(json.dumps(tv))


def cmd_status(args):
    host = pick_tv(args)
    d = remote.info(host)
    print(f"{d['name'].replace('&quot;', chr(34))}  {d.get('modelName')}  {host}")
    print(
        f"power={d.get('PowerState')} developerMode={d.get('developerMode')} "
        f"developerIP={d.get('developerIP')}"
    )
    if d.get("developerMode") == "1":
        with require_sdb(host) as s:
            print("sdb banner:", s.banner)
            for k, v in s.capability().items():
                print(f"  {k:<24} {v}")


def cmd_apps(args):
    host = pick_tv(args)
    with require_sdb(host) as s:
        text = s.applist()
    if args.json:
        apps = sorted(catalog.parse_applist(text), key=lambda app: (app["name"].casefold(), app["appid"]))
        print(json.dumps({"apps": [{"app_id": app["appid"], "name": app["name"]} for app in apps]}, indent=2))
        return
    print("snapshot:", snapshot(host, text))
    pkgs = packages(text)
    if args.raw:
        print(text)
        return
    for cls in ("bloat", "optional", "protected"):
        group = [(p, v) for p, v in pkgs.items() if v["class"] == cls]
        if cls == "protected" and not args.all:
            print(f"\n[protected] {len(group)} platform packages hidden (use --all)")
            continue
        print(f"\n[{cls}] {len(group)}")
        for pkgid, v in group:
            extra = f" (+{len(v['apps']) - 1} more)" if len(v["apps"]) > 1 else ""
            print(f"  {pkgid:<28} {v['name']}{extra}")


def cmd_debloat(args):
    host = pick_tv(args)
    with require_sdb(host) as s:
        _debloat(args, host, s)


def _debloat(args, host, s):
    before = s.applist()
    print("snapshot:", snapshot(host, before))
    pkgs = packages(before)
    candidates = [(p, v) for p, v in pkgs.items() if v["class"] != "protected"]

    if args.remove:
        chosen = [p.strip() for p in args.remove.split(",") if p.strip()]
    else:
        print("\nRemovable packages:")
        for i, (pkgid, v) in enumerate(candidates, 1):
            print(f"  {i:>2}. [{v['class']:<8}] {v['name']:<36} {pkgid}")
        answer = input(
            "\nNumbers to remove (e.g. 1 3 5), 'bloat' for all bloat, or Enter to cancel: "
        ).strip()
        if not answer:
            return
        if answer == "bloat":
            chosen = [p for p, v in candidates if v["class"] == "bloat"]
        else:
            numbers = [int(n) for n in answer.replace(",", " ").split()]
            # A negative index would pick from the end of the list, so 0 removed the last package.
            if not all(1 <= n <= len(candidates) for n in numbers):
                sys.exit(f"Choose package numbers from 1 to {len(candidates)}.")
            chosen = [candidates[n - 1][0] for n in numbers]

    for pkgid in chosen:
        if pkgid not in pkgs:
            sys.exit(f"{pkgid} is not installed.")
        if pkgs[pkgid]["class"] == "protected":
            sys.exit(f"{pkgid} is a protected platform package; refusing.")
    print("\nWill remove:")
    for pkgid in chosen:
        print(f"  {pkgs[pkgid]['name']:<36} {pkgid}")
    if not args.yes and input("Proceed? [y/N] ").strip().lower() != "y":
        return

    current, refused = before, []
    for pkgid in chosen:
        out = s.uninstall(pkgs[pkgid]["apps"][0]["appid"]).strip()
        after = s.applist()
        gone = pkgid not in packages(after)
        print(f"{'removed' if gone else 'STILL PRESENT'}  {pkgs[pkgid]['name']} ({pkgid})")
        if not gone:
            reason = uninstall_failure_line(out) or out[-120:]
            print("   TV said:", reason or "(nothing)")
            refused.append(pkgs[pkgid]["name"])
        current = after
    print("snapshot:", snapshot(host, current))
    if refused:
        # Tizen 6+ retail firmware only lets sdb remove developer-installed apps.
        print(
            "\nThis firmware won't let sdb remove store/preloaded apps. Delete them on the TV instead:\n"
            "  Home > Apps > Settings (gear, top right) > select the app > Delete\n"
            "  Apps: " + ", ".join(refused)
        )


def cert_dir_for(duid, partner=False):
    return os.path.join(STATE_DIR, "certs-partner" if partner else "certs", duid)


def certs_command(host, partner=False):
    return f"aerotizen --tv {host} certs" + (" --partner" if partner else "")


def cmd_certs(args):
    from aerotizen import certs

    host = pick_tv(args)
    with require_sdb(host) as s:
        duid = s.duid()
    partner = getattr(args, "partner", False)
    kind = "Partner certificates" if partner else "Certificates"
    out = cert_dir_for(duid, partner)
    if os.path.exists(os.path.join(out, "distributor.p12")) and not args.force:
        print(f"{kind} for {duid} already exist in {out} (use --force to recreate).")
        return
    certs.create_profile(duid, out, privilege="partner" if partner else "public")
    print(f"{kind} for TV {duid} saved to {out}")


def app_metadata_of(src):
    """Read the application ID and widget version before opening a TV connection."""
    path = Path(src)
    if path.is_dir():
        xml = (path / "config.xml").read_bytes()
    elif path.is_file() and path.suffix.lower() == ".wgt":
        with zipfile.ZipFile(path) as archive:
            xml = archive.read("config.xml")
    else:
        raise ValueError(f"Not an app folder or .wgt file: {src}")
    root = ET.fromstring(xml)
    application = root.find("{http://tizen.org/ns/widgets}application")
    app_id = application.get("id", "") if application is not None else ""
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", app_id):
        raise ValueError("config.xml has no valid <tizen:application id=...>")
    return app_id, root.get("version")


def verify_install(app_id, version, output, applist):
    """Require the exact app and reject an old installation after an install error."""
    statuses = []
    for line in output.splitlines():
        # IDs and filenames can contain words such as "Error" without describing a failure.
        if re.fullmatch(rf"\s*install\s+{re.escape(app_id)}\s*", line):
            continue
        if re.fullmatch(r"\s*package_path\s+\S+\s*", line):
            continue
        statuses.append(re.sub(r"app_id\[[A-Za-z0-9_.-]+\]", "", line))
    if re.search(r"\b(?:fail(?:ed|ure)?|error|denied|cannot)\b|\bcan\s+not\b", "\n".join(statuses), re.I):
        raise ValueError("The TV reported an installation error. See its reply above.")
    installed = next((app for app in catalog.parse_applist(applist) if app["appid"] == app_id), None)
    if installed is None:
        raise ValueError(f"The TV does not list {app_id} as installed.")
    installed_version = installed.get("version")
    if version and installed_version:
        if installed_version != version:
            raise ValueError(f"The TV reports version {installed_version}; expected {version}.")
        print(f"\nInstalled: {app_id} (version {installed_version} verified)")
        return installed_version
    # Captured vd_appinstall reply from a Samsung Frame; progress alone is not confirmation.
    completed = re.search(rf"app_id\[{re.escape(app_id)}\]\s+install completed\b", output, re.I)
    if not completed:
        raise ValueError("The TV did not confirm installation; the installed version is unverified.")
    print(f"\nTV confirmed installation: {app_id}. Installed version is unverified.")


def _install_signed(session, src, temporary, host, partner=False):
    """Update in place with the saved signing profile and verify the TV's reply."""
    cdir = cert_dir_for(session.duid(), partner)
    if not os.path.exists(os.path.join(cdir, "distributor.p12")):
        kind = "partner certificates" if partner else "certificates"
        sys.exit(f"No {kind} for this TV yet. Run: {certs_command(host, partner)}")
    return install_signed_package(session, src, temporary, cdir)


def install_signed_package(session, src, temporary, cdir):
    """Use the standard Samsung developer install command with a local signing profile."""
    from aerotizen import signer

    app_id, version = app_metadata_of(src)
    tool_path = session.capability().get("sdk_toolpath", "/home/owner/share/tmp/sdk_tools")
    if not re.fullmatch(r"(?:/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+/?", tool_path):
        raise ValueError("The TV reported an invalid SDK tools path.")
    tool_path = tool_path.rstrip("/")
    signed = Path(temporary) / f"{app_id.split('.')[0]}-signed.wgt"
    signer.sign_wgt(src, signed, cdir)
    with open(os.path.join(cdir, "device-profile.xml"), "rb") as f:
        session.push(f.read(), f"{tool_path}/device-profile.xml")
    output = session.install(app_id, signed.read_bytes(), tool_path)
    print(output.strip())
    return verify_install(app_id, version, output, session.applist())


def cmd_install(args):
    from aerotizen import releases

    if args.src != "launcher" and (args.release_version is not None or args.release_repo is not None):
        sys.exit("--version and --release-repo apply only to 'install launcher'.")
    try:
        with TemporaryDirectory(prefix="aerotizen-install-") as temporary:
            src = args.src
            if src == "launcher":
                downloaded = releases.download_launcher(
                    Path(temporary),
                    version=args.release_version,
                    repository=args.release_repo or releases.DEFAULT_REPOSITORY,
                )
                src = downloaded.path
                print(f"Downloaded launcher {downloaded.version}.")
            app_metadata_of(src)
            host = pick_tv(args)
            with require_sdb(host) as s:
                _install_signed(s, src, temporary, host, getattr(args, "partner", False))
    except (OSError, ValueError, zipfile.BadZipFile, ET.ParseError, KeyError, SdbError) as exc:
        sys.exit(f"Install failed: {exc}")


def cmd_update_cli(args):
    from aerotizen import releases

    try:
        release = releases.resolve_cli(repository=args.release_repo or releases.DEFAULT_REPOSITORY)
        print(f"Installed CLI: {__version__}")
        print(f"Latest stable CLI: {release.version}")
        current_key, latest_key = releases.version_key(__version__), releases.version_key(release.version)
        if current_key == latest_key:
            print("The CLI is up to date.")
        elif current_key > latest_key:
            print("The installed CLI is newer than the latest stable release.")
        else:
            print("A CLI update is available.")
            if release.download_url:
                print(f"Download: {release.download_url}")
                if args.check:
                    print("Run 'aerotizen update cli' to install this release.")
            else:
                print("No matching CLI archive is available for this platform.")
            print(f"Release: {release.release_url}")
            if not args.check:
                from aerotizen import self_update

                result = self_update.install(
                    release, repository=args.release_repo or releases.DEFAULT_REPOSITORY
                )
                if result.receipt:
                    print(
                        "CLI update staged. It will finish after this process exits. "
                        f"Result: {result.receipt}"
                    )
                else:
                    print(f"Updated CLI to {release.version}. Previous executable: {result.backup}")
    except (OSError, ValueError) as exc:
        action = "check " if args.check else ""
        sys.exit(f"CLI update {action}failed: {exc}")


def cmd_update(args):
    from aerotizen import releases

    if args.target == "cli":
        cmd_update_cli(args)
        return
    try:
        release = releases.resolve_launcher(repository=args.release_repo or releases.DEFAULT_REPOSITORY)
        host = pick_tv(args)
        with require_sdb(host) as session:
            installed = [
                app for app in catalog.parse_applist(session.applist()) if app["appid"] == releases.APP_ID
            ]
            if not installed:
                sys.exit("The launcher is not installed. Run: aerotizen install launcher")
            if len(installed) != 1 or installed[0]["pkgid"] != releases.PACKAGE_ID:
                raise ValueError("The TV reported an unexpected launcher package identity.")
            current = installed[0].get("version")
            try:
                current_key = releases.version_key(current)
            except releases.ReleaseError:
                current_key = None
            print(f"Installed launcher: {current or 'version unavailable'}")
            print(f"Latest stable launcher: {release.version}")
            print(f"Minimum CLI version: {release.min_cli_version} (current: {__version__})")
            latest_key = releases.version_key(release.version)
            if current_key is not None and current_key > latest_key:
                print("The installed launcher is newer than this release. No changes made.")
                return
            if current_key == latest_key:
                print("The launcher is up to date. No changes made.")
                return
            if current_key is None:
                print("The TV does not report a comparable version; an update cannot be confirmed.")
            elif current_key < latest_key:
                print("A launcher update is available.")
            if args.check:
                return
            if current_key is None:
                sys.exit("To install without a version comparison, run: aerotizen install launcher")
            with TemporaryDirectory(prefix="aerotizen-update-") as temporary:
                downloaded = release.download(Path(temporary))
                print(f"Downloaded launcher {downloaded.version}.")
                _install_signed(session, downloaded.path, temporary, host)
    except (OSError, ValueError, zipfile.BadZipFile, ET.ParseError, KeyError, SdbError) as exc:
        sys.exit(f"Update failed: {exc}")


def cmd_uninstall(args):
    from aerotizen import releases

    app_id = releases.APP_ID if args.appid == "launcher" else args.appid
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", app_id):
        sys.exit("Expected 'launcher' or an application ID (letters, digits, _, . or -).")
    with require_sdb(pick_tv(args)) as s:
        installed = {a["appid"]: a for a in catalog.parse_applist(s.applist())}
        if app_id not in installed:
            sys.exit(f"{app_id} is not installed.")
        name = installed[app_id]["name"]
        launcher_package = installed[app_id]["pkgid"] == releases.PACKAGE_ID
        note = " Its settings on the TV are removed too." if launcher_package else ""
        if not args.yes and input(f"Uninstall {name} ({app_id})?{note} [y/N] ").strip().lower() != "y":
            return
        if launcher_package:
            from aerotizen import home

            try:
                status = home.read_status(s, None, {})
            except (OSError, SdbError, ValueError) as exc:
                sys.exit(f"Cannot verify native Home assignments; uninstall stopped: {exc}")
            if not status["complete"]:
                sys.exit("Cannot verify all native Home assignments; uninstall stopped.")
            current_home = status["home"]
            assignments = (
                (home.MAIN_OPERATION_KEY, current_home["main_operation"]),
                *current_home["settings"].items(),
            )
            blockers = [
                key
                for key, item in assignments
                if item["type"] == "string" and item["value"].split(".", 1)[0] == releases.PACKAGE_ID
            ]
            if blockers:
                message = f"Uninstall stopped. AeroTizen is still assigned to {', '.join(blockers)}."
                device = status["device"]
                identity = device["identity_sha256"]
                path = home.default_backup_path(identity, state_dir=STATE_DIR)
                try:
                    backup, _ = home.load_backup(path, identity)
                    valid_backup = home.backup_matches_device(backup, device)
                except home.HomeError:
                    valid_backup = False
                if valid_backup:
                    sys.exit(
                        f"{message} Run 'aerotizen home restore --yes'. "
                        "Then fully restart the TV and retry uninstall."
                    )
                sys.exit(
                    f"{message} No valid original Home backup for this TV and firmware was found "
                    "in the default location."
                )
        out = s.uninstall(app_id).strip()
        if app_id in {a["appid"] for a in catalog.parse_applist(s.applist())}:
            reason = uninstall_failure_line(out) or out[-120:]
            sys.exit(f"{name} is still installed. TV said: {reason or '(nothing)'}")
        print(f"Uninstalled {name} ({app_id}).")


def cmd_key(args):
    with remote.Remote(pick_tv(args)) as r:
        r.key(args.key, args.times)


def cmd_buttons(args):
    try:
        result = buttons.run(args, pick_tv(args), STATE_DIR)
        buttons.report(result, as_json=args.json)
        if result.get("error"):
            raise SystemExit(1)
    except (OSError, SdbError, ValueError, KeyError) as exc:
        sys.exit(f"App buttons: {exc}")


def wait_on_screen(host, app_id, seconds=12.0):
    """Poll the TV until app_id reports visible; returns the last status (None if unknown)."""
    deadline, status = time.monotonic() + seconds, None
    while True:
        status = remote.app_status(host, app_id) or status
        if (status and status.get("visible")) or time.monotonic() >= deadline:
            return status
        time.sleep(0.5)


def cmd_launch(args):
    host = pick_tv(args)
    diagnostics.event("app.launch_requested", app_id=args.appid)
    accepted, reply = remote.rest_launch(host, args.appid)
    print(f"REST launch: {reply}")
    if not accepted:
        # Older firmware may only take launches over the remote channel.
        try:
            with remote.Remote(host) as r:
                answer = r.launch(args.appid)
            print(f"remote-channel launch: {'no reply' if answer is None else answer}")
            accepted = answer in (200, "200")  # TVs that reply send 200 on success, an error code otherwise
        except Exception as e:
            print(f"remote-channel launch failed: {e}")
    diagnostics.event("app.launch_result", app_id=args.appid, accepted=accepted)
    status = wait_on_screen(host, args.appid)
    diagnostics.event(
        "app.visibility",
        app_id=args.appid,
        status="confirmed" if status and status.get("visible") else "unconfirmed",
    )
    if status is None:
        print(f"{args.appid}: the TV doesn't report this app's state. Check the screen.")
        if not accepted:
            sys.exit("The TV did not confirm the launch.")
        return
    print(f"{args.appid}: running={status.get('running')} visible={status.get('visible')}")
    if status.get("visible"):
        return
    if accepted and status.get("running"):
        # Some apps (YouTube, Prime Video) never report themselves on screen.
        print("The TV accepted the launch, but doesn't report the app as on screen. Check the screen.")
        return
    sys.exit(f"{args.appid} did not come to the screen.")


def cmd_inspect(args):
    from aerotizen import inspect_app, releases

    app_id = releases.APP_ID if args.appid == "launcher" else args.appid
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", app_id):
        sys.exit("Expected 'launcher' or an application ID (letters, digits, _, . or -).")
    if not 1 <= args.port <= 65535:
        sys.exit("--port must be between 1 and 65535.")
    try:
        inspect_app.run(pick_tv(args), app_id, args.port)
    except KeyboardInterrupt:
        print("\nInspector stopped.")
    except (OSError, SdbError) as exc:
        sys.exit(f"Inspect failed: {exc}")


def cmd_home_probe(args):
    from aerotizen import home_probe

    try:
        output = args.output.expanduser()
        if os.path.lexists(output):
            raise ValueError("Report already exists; choose another --output path.")
        if not output.parent.is_dir():
            raise ValueError("The report's parent folder must already exist.")
        host = pick_tv(args)
        with require_sdb(host) as session:
            report = home_probe.collect(session)
        home_probe.save_report(report, output)
        if args.json:
            print(json.dumps(report, indent=2))
        else:
            print(f"Saved read-only Home probe: {output}")
            print("Review the report before sharing it. File presence does not prove Native Home support.")
    except (OSError, SdbError, ValueError) as error:
        sys.exit(f"Home probe failed: {error}")


def _print_home_eligibility(eligibility):
    if eligibility["state"] != "checked":
        print("Native Home eligibility: unavailable")
        return
    registered = {True: "yes", False: "no", None: "unavailable"}[eligibility["launcher_registered"]]
    outcome = eligibility["boot_check"]
    boot = {
        "not_run": "not run",
        "library_unavailable": "library unavailable",
        "entrypoint_unavailable": "function unavailable",
        "returned": f"returned {eligibility['boot_check_value']}",
    }
    print("Native Home eligibility")
    print(f"  Launcher registered: {registered}")
    print(f"  Package directory visible: {'yes' if eligibility['package_directory_visible'] else 'no'}")
    print(f"  Firmware boot check: {boot[outcome]}")


def cmd_home_diagnose(args):
    report = diagnostics.home_diagnostic_report(STATE_DIR, args.tv)
    if args.json:
        print(json.dumps(report, indent=2))
        return
    tv = report["tv"]
    if tv["state"] == "connected":
        print(f"TV connection: {tv['connection'].replace('_', ' ')}")
        if model := tv.get("model"):
            print(f"TV model: {model}")
        if tizen := tv.get("tizen"):
            print(f"Tizen version: {tizen}")
        if arch := tv.get("arch"):
            print(f"TV architecture: {arch}")
        print(f"Home control mode: {tv.get('routing_mode') or 'unavailable'}")
        print(f"Original Home backup: {tv['backup']}")
        if settings := tv.get("home_settings"):
            print(f"Current Home settings: {settings['state'].replace('_', ' ')}")
            if unavailable := settings.get("unavailable_fields"):
                print(f"  Unavailable: {', '.join(unavailable)}")
        if eligibility := tv.get("launcher_eligibility"):
            _print_home_eligibility(eligibility)
    elif args.tv:
        print(f"TV check: {tv['state'].replace('_', ' ')}")

    scope = "this TV" if args.tv else "this computer"
    if attempt := report["latest_saved_attempt"]:
        action = attempt["command"]["action"]
        state = (attempt["state"] or "unavailable").replace("_", " ")
        when = f" ({attempt['created_at']})" if attempt["created_at"] else ""
        print(f"Last saved Home attempt for {scope}: {action}, {state}{when}")
        if stage := attempt.get("host_failure_stage"):
            print(f"  Failed step on this computer: {stage.replace('_', ' ')}")
        native = attempt["native_result"] or {}
        if code := native.get("Error") or attempt.get("error_code"):
            print(f"  Error code: {code}")
        if native.get("StartupSettingsRestored"):
            print("  The TV kept Native Home and restored the original startup settings.")
        for step in native.get("Steps", []):
            indent = "  " * (1 + step.get("Depth", 0))
            detail = f" ({step['Setting']})" if "Setting" in step else ""
            elapsed = f" · {step['DurationMs']} ms" if "DurationMs" in step else ""
            differing = f" · Differed: {', '.join(step['Differences'])}" if step.get("Differences") else ""
            print(f"{indent}{step['Step'].replace('_', ' ')}{detail}: {step['Outcome']}{elapsed}{differing}")
    elif not args.tv or tv["state"] == "connected":
        print(f"No saved Home attempt for {scope}.")

    if failed := report["latest_home_error_on_computer"]:
        when = f" ({failed['at']})" if failed["at"] else ""
        print(f"Most recent Home error on this computer: {failed['action']} · {failed['error_code']}{when}")
        for key, error in failed["unavailable_settings"].items():
            native_code = f" ({error['native_code']})" if "native_code" in error else ""
            print(f"  {key}: {error['code']}{native_code}")


def _report_paired_home_status(status, as_json):
    if as_json:
        print(json.dumps(status, indent=2))
        return

    def value(item):
        if item is None:
            return "Unavailable"
        if type(item) is bool:
            return "On" if item else "Off"
        return item or "Not set"

    button, startup = status["home_button"], status["startup"]
    print("Home button")
    print(f"  Assigned app = {value(button['assigned_app'])}")
    print(f"  Configured Home app = {value(button['configured_app'])}")
    print("Startup")
    print(f"  Startup app = {value(startup['app'])}")
    print(f"  Backup startup app = {value(startup['backup_app'])}")
    print(f"  Smart Hub autostart = {value(startup['smart_hub_autostart'])}")
    print("AeroTizen routing")
    print(f"  Mode = {value(status['aerotizen_routing_mode'])}")
    if status["native_settings_source"] is None:
        print("The paired TV helper did not report native Home settings.", file=sys.stderr)


def cmd_home(args):
    from aerotizen import home, home_control
    from aerotizen.root import SamsungTvRoot

    try:
        if args.home_command == "status" and getattr(args, "paired", False):
            from aerotizen import home_status

            with require_sdb(pick_tv(args)) as session:
                status = home_status.read_paired(session)
            _report_paired_home_status(status, args.json)
            return
        writing = args.home_command in ("apply", "restore")
        if getattr(args, "boot", False):
            print("The --boot option is deprecated. Home apply includes startup setup.", file=sys.stderr)
        if writing and not args.yes:
            plan = home_control.preview(args.home_command, args.backup)
            if args.json:
                print(json.dumps(plan, indent=2))
            else:
                print(f"Home {args.home_command}: preview only. No TV connection or changes.")
                print(f"Target: {plan['target']}; watcher: {plan['watcher_after']}.")
                print(plan["startup"])
                print("Use --yes only when ready to change Home on the TV.")
            return
        provider = None
        if not writing and getattr(args, "root", False):
            executable = args.root_tool or shutil.which("samsung-tv-root")
            sdb = args.sdb or os.environ.get("SDB") or shutil.which("sdb")
            if not executable or not sdb:
                sys.exit("Pass --root-tool PATH and --sdb PATH, or put the verified tools on PATH.")
            provider = SamsungTvRoot(executable, sdb)
        if writing:
            home_control.load_helper()
        home.load_helper()
        host = pick_tv(args)
        with require_sdb(host) as session:
            info = home.device_info(session, host, backup=getattr(args, "backup", None), state_dir=STATE_DIR)
            if writing:
                status = home_control.change(
                    session,
                    info,
                    args.home_command,
                    backup=args.backup,
                    state_dir=STATE_DIR,
                )
            else:
                status = home.read_status(session, provider, info)
                if args.home_command == "backup":
                    status["backup"] = home.save_backup(status, output=args.output, state_dir=STATE_DIR)
        if args.json:
            print(json.dumps(status, indent=2))
        elif writing:
            if status.get("startup_settings_restored") is True:
                print("Home applied. Startup settings restored.")
            else:
                print(f"Home {args.home_command} completed and read back.")
                if status.get("startup_settings_restored") is False:
                    print("Both startup IDs point to AeroTizen. Smart Hub autostart is on.")
            print(f"Original backup: {status['backup']}")
            print(f"Transaction receipt: {status['receipt']}")
            print("Home-button behavior and boot behavior still need separate physical tests.")
        elif args.home_command == "backup":
            backup = status["backup"]
            print(f"{'Saved' if backup['created'] else 'Kept existing'} Home baseline: {backup['path']}")
            print(
                f"matches current={backup['matches_current']} firmware matches={backup['firmware_matches']}"
            )
        else:
            print(f"{status['device']['model']}  native Home mode={status['home']['mode']}")
            settings = status["home"]["settings"]
            bindings = {
                "main operation": status["home"]["main_operation"],
                home.HOME_KEY: settings[home.HOME_KEY],
            }
            startup = {key: settings[key] for key in (*home.STARTUP_KEYS, home.AUTOSTART_KEY)}
            other = {
                key: item for key, item in settings.items() if key not in bindings and key not in startup
            }
            for label, values in (
                ("Home bindings", bindings),
                ("Startup settings", startup),
                ("Other settings", other),
            ):
                print(label)
                for key, item in values.items():
                    value = item["value"] if item["status"] == "ok" else f"unavailable ({item['error']})"
                    if key == home.AUTOSTART_KEY and value in (0, 1):
                        value = f"{'on' if value else 'off'} ({value})"
                    print(f"  {key}: {value}")
            print(f"watcher: {status['watcher']['state']}")
            diagnostic = status["watcher"].get("error")
            if diagnostic:
                detail = diagnostic.get("socket_error") or diagnostic.get("http_status")
                suffix = f" ({detail})" if detail else ""
                print(f"service query: {diagnostic['code']}{suffix}: {diagnostic['message']}")
        if not writing and not status["complete"]:
            sys.exit("Some native Home values are unavailable; a complete backup cannot be made.")
    except (OSError, SdbError, ValueError, KeyError) as exc:
        sys.exit(f"Home {args.home_command} failed: {exc}")


def cmd_logs(args):
    try:
        if args.logs_command == "open":
            diagnostics.open_logs(STATE_DIR)
            return
        output = args.output or Path(f"aerotizen-diagnostics-{datetime.datetime.now():%Y%m%d-%H%M%S}.zip")
        if getattr(args, "include_home", False) and not args.tv:
            sys.exit("Use --tv TV_IP with --include-home.")
        path, tv_state = diagnostics.export_logs(
            STATE_DIR, output, args.tv, include_home=getattr(args, "include_home", False)
        )
        print(f"Diagnostic report: {path}")
        print(f"TV logs: {tv_state}. Recovery backups and credentials are excluded.")
    except (OSError, ValueError) as error:
        sys.exit(f"Diagnostic logs failed: {error}")


def cmd_root(args):
    from aerotizen import root_control, root_state

    try:
        host = pick_tv(args)
        path = args.receipt or root_state.selected_path(host, STATE_DIR)
        if args.root_command != "status" and not args.yes:
            receipt = root_state.load(path) if Path(path).exists() else None
            plan = root_control.preview(args.root_command, host, receipt=receipt)
            if args.json:
                print(json.dumps(plan, indent=2))
            else:
                print(f"Root {args.root_command}: preview only. No TV changes.")
                print(f"Dedicated package: {plan['app_id']}. Home and Art settings stay unchanged.")
                if receipt:
                    print(f"Saved PC recovery address: {receipt['original_pc_host']}")
                print(f"Use --yes to perform root {args.root_command}.")
            return
        if args.root_command == "status":
            result = root_control.status(host, receipt_path=path, wait=args.wait, state_dir=STATE_DIR)
        else:
            operation = {
                "setup": root_control.setup,
                "upgrade": root_control.upgrade,
                "remove": root_control.remove,
            }[args.root_command]
            options = {
                "state_dir": STATE_DIR,
                "receipt_path": path,
                "runtime": args.runtime_file,
                "release": args.root_release,
            }
            if args.root_command == "setup":
                options["wait"] = args.wait
            result = operation(host, **options)
        if args.json:
            print(json.dumps(result, indent=2))
        else:
            print(
                f"Root helper: {result.get('phase', 'unknown')}; "
                f"root available: {result.get('root_available', False)}"
            )
            if result.get("setup_complete"):
                print("Untethered root verified for this boot. The computer can be switched off.")
            if result.get("upgrade_complete"):
                print("Root helper upgrade verified with the saved pairing.")
            if result.get("removed"):
                print("Root helper and its startup registration are removed.")
            if result.get("next_step"):
                print(result["next_step"])
            if result.get("error"):
                print("Details: " + result["error"])
            print("Private recovery record: " + str(path))
        if (
            args.root_command == "status"
            and result.get("phase") not in ("not_configured", "removed")
            and not result.get("root_available")
        ):
            raise SystemExit(1)
    except (OSError, SdbError, ValueError, KeyError) as exc:
        sys.exit(f"Root {args.root_command} failed: {exc}")


def bounded_wait(value):
    try:
        seconds = float(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("Use seconds from 0 to 600") from exc
    if not 0 <= seconds <= 600:
        raise argparse.ArgumentTypeError("Use seconds from 0 to 600")
    return seconds


def main():
    parser = argparse.ArgumentParser(
        prog="aerotizen", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--tv", help="TV IP address")
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("discover").set_defaults(fn=cmd_discover)
    sub.add_parser("status").set_defaults(fn=cmd_status)
    p = sub.add_parser("apps")
    p.add_argument("--all", action="store_true")
    formats = p.add_mutually_exclusive_group()
    formats.add_argument("--raw", action="store_true", help="print the TV's original app list")
    formats.add_argument("--json", action="store_true", help="list apps and Tizen IDs as JSON")
    p.set_defaults(fn=cmd_apps)
    p = sub.add_parser("debloat")
    p.add_argument("--remove")
    p.add_argument("--yes", action="store_true")
    p.set_defaults(fn=cmd_debloat)
    p = sub.add_parser("certs")
    p.add_argument("--force", action="store_true")
    p.add_argument(
        "--partner", action="store_true", help="create partner-level certificates (kept separately)"
    )
    p.set_defaults(fn=cmd_certs)
    p = sub.add_parser("install")
    p.add_argument("src", help="'launcher' for a release, or a local app folder (./launcher) or .wgt file")
    p.add_argument("--version", dest="release_version", metavar="X.Y.Z", help="install this launcher version")
    p.add_argument(
        "--release-repo", metavar="OWNER/REPO", help="download launcher releases from this repository"
    )
    p.add_argument(
        "--partner", action="store_true", help="sign with the partner certificates from 'certs --partner'"
    )
    p.set_defaults(fn=cmd_install)
    p = sub.add_parser("update", help="update the launcher or standalone CLI")
    p.add_argument("target", choices=["launcher", "cli"])
    p.add_argument(
        "--check", action="store_true", help="compare versions without downloading or installing the app"
    )
    p.add_argument("--release-repo", metavar="OWNER/REPO", help="use releases from this repository")
    p.set_defaults(fn=cmd_update)
    p = sub.add_parser("uninstall", help="remove the launcher or another app you installed")
    p.add_argument("appid", help="'launcher' or an application ID")
    p.add_argument("--yes", action="store_true", help="don't ask for confirmation")
    p.set_defaults(fn=cmd_uninstall)
    p = sub.add_parser("key")
    p.add_argument("key")
    p.add_argument("times", nargs="?", type=int, default=1)
    p.set_defaults(fn=cmd_key)
    buttons.configure_parser(
        sub.add_parser("buttons", help="remap or disable physical app buttons"), cmd_buttons
    )
    p = sub.add_parser("launch")
    p.add_argument("appid")
    p.set_defaults(fn=cmd_launch)
    p = sub.add_parser("inspect", help="restart an app with its web inspector")
    p.add_argument("appid", help="'launcher' or an application ID")
    p.add_argument("--port", type=int, default=9222, help="local inspector port (default: 9222)")
    p.set_defaults(fn=cmd_inspect)
    p = sub.add_parser("home", help="probe, inspect, back up, assign or restore native Home")
    commands = p.add_subparsers(dest="home_command", required=True)
    command = commands.add_parser("probe", help="read-only runtime inventory; does not require .NET")
    command.add_argument(
        "--output", type=Path, default=Path("home-probe.json"), help="new local report; never overwritten"
    )
    command.add_argument("--json", action="store_true", help="also print the report as JSON")
    command.set_defaults(fn=cmd_home_probe)
    command = commands.add_parser("diagnose", help="review local Home history; add --tv for live checks")
    command.add_argument("--json", action="store_true", help="print the diagnostic report as JSON")
    command.set_defaults(fn=cmd_home_diagnose)
    for name in ("status", "backup", "apply", "restore"):
        command = commands.add_parser(name)
        if name in ("status", "backup"):
            root_options = command
            if name == "status":
                root_options = command.add_mutually_exclusive_group()
                root_options.add_argument(
                    "--paired", action="store_true", help="read current settings using the paired TV helper"
                )
            root_options.add_argument(
                "--root", action="store_true", help="use temporary root instead of the default SDK user"
            )
            command.add_argument("--root-tool", type=Path, help="verified samsung-tv-root v0.0.12 executable")
            command.add_argument("--sdb", type=Path, help="Samsung SDB executable for --root")
        elif name in ("apply", "restore"):
            command.add_argument(
                "--yes", action="store_true", help="allow Home writes; default is an offline preview"
            )
            command.add_argument(
                "--backup", type=Path, help="original Home backup (default: this TV's immutable baseline)"
            )
        command.add_argument("--json", action="store_true", help="print machine-readable state")
        if name == "backup":
            command.add_argument(
                "--output", type=Path, help="new backup path; existing files are never replaced"
            )
        if name == "apply":
            command.add_argument("--boot", action="store_true", help=argparse.SUPPRESS)
        command.set_defaults(fn=cmd_home)
    p = sub.add_parser("logs", help="open local logs or export a redacted diagnostic report")
    commands = p.add_subparsers(dest="logs_command", required=True)
    commands.add_parser("open", help="open the local log folder").set_defaults(fn=cmd_logs)
    p = commands.add_parser("export", help="export PC logs; add --tv IP to also fetch TV logs")
    p.add_argument("--output", type=Path, help="new ZIP path; existing files are never overwritten")
    p.add_argument(
        "--include-home",
        action="store_true",
        help="also collect a read-only SDK Home snapshot (may take up to 35 seconds)",
    )
    p.set_defaults(fn=cmd_logs)
    p = sub.add_parser("root", help="set up, check, upgrade or remove untethered root")
    commands = p.add_subparsers(dest="root_command", required=True)
    for name in ("setup", "status", "upgrade", "remove"):
        command = commands.add_parser(name)
        command.add_argument(
            "--receipt", type=Path, help="private root recovery receipt (default: this TV's saved receipt)"
        )
        command.add_argument(
            "--json", action="store_true", help="show public status; pairing secrets are omitted"
        )
        if name in ("setup", "status"):
            command.add_argument(
                "--wait",
                type=bounded_wait,
                default=0,
                metavar="SECONDS",
                help="wait up to 600 seconds for the root helper",
            )
        if name != "status":
            command.add_argument(
                "--yes", action="store_true", help="perform the operation; default is a preview"
            )
            command.add_argument("--runtime-file", type=Path, help=argparse.SUPPRESS)
            command.add_argument(
                "--root-release", type=Path, help="use a local verified samsung-tv-root v0.0.12 release"
            )
        command.set_defaults(fn=cmd_root)
    args = parser.parse_args()
    diagnostics.run_logged(args, args.fn, STATE_DIR)


if __name__ == "__main__":
    main()
