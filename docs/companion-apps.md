# Apps that pair well with AeroTizen

These are free, open-source projects that we use alongside AeroTizen and find really
useful. They're made and maintained by other people, so all the credit goes to them.
If one of them helps you, consider starring the project or saying thanks there.

> **Please read first.** These apps are not part of AeroTizen. We don't build, host or
> review their code, and AeroTizen doesn't depend on them. We only link to their
> official releases. Install them at your own risk, download them only from the links
> below, and check the file against the checksum we list. If something goes wrong with
> one of them, please report it to that project rather than here.

Each section says which version we tested, on which TV, and when. Newer versions will
usually work too, but we haven't checked them.

## TizenTube: YouTube without ads

[TizenTube](https://github.com/reisxd/TizenTube) by reisxd is a YouTube app for
Samsung TVs that blocks video ads and can skip sponsored segments with
[SponsorBlock](https://sponsor.ajay.app). It also has playback speed control and
[DeArrow](https://dearrow.ajay.app) support for clearer titles. License: GPL-3.0.

**Tested:** TizenTube 2.1.1 (`TizenTubeCobalt.wgt`) on a 2024 DU7200 (Tizen 9.0),
December 2026.

TizenTube asks for partner-level privileges, so it needs partner certificates. AeroTizen
can create them for you, and they're kept separately from the ones the launcher uses.

1. Download `TizenTubeCobalt.wgt` from the
   [TizenTube 2.1.1 release](https://github.com/reisxd/TizenTube/releases/tag/v2.1.1).
2. Check the file. Its SHA-256 should be
   `d5ebcf5b61e907912d5200b033f0d366717cb952c9f543a6332d36bef771b3b5`.
3. Create partner certificates once. This opens Samsung's sign-in in your browser:

   ```bash
   ./aerotizen --tv TV_IP certs --partner
   ```

4. Install it:

   ```bash
   ./aerotizen --tv TV_IP install ./TizenTubeCobalt.wgt --partner
   ```

Use `--partner` for every TizenTube update too, otherwise the TV refuses it.

**Good to know:**

- Press the **green** button on the remote inside TizenTube to open its settings and
  check that ad blocking is on.
- On the first launch it may still show an ad while it sets itself up. Close it and
  open it again.
- TizenTube runs a small helper in the background. If it shows "A network error has
  occurred" after the TV restarts, that helper didn't start. Closing and reopening
  TizenTube usually brings it back.
- Questions or problems with TizenTube itself go to
  [its issue tracker](https://github.com/reisxd/TizenTube/issues).

## Moonlight: stream games from your PC

[Moonlight for Tizen](https://github.com/brightcraft/moonlight-tizen) by brightcraft
streams games, or your whole desktop, from your PC to the TV with low latency. It
works with [Sunshine](https://github.com/LizardByte/Sunshine) on the PC and with
NVIDIA GameStream. It's a Tizen port of
[Moonlight](https://github.com/moonlight-stream), and it's actively maintained.
License: GPL-3.0.

The Moonlight app in the Samsung store is a different build, and in our tests it worked
much less well than this one.

**Tested:** moonlight-tizen 1.20.0 (`Moonlight.wgt`) on a 2024 DU7200 (Tizen 9.0) with
Sunshine on a PC with an RTX 3080, December 2026.

1. Set up [Sunshine](https://github.com/LizardByte/Sunshine) on your PC.
2. Download `Moonlight.wgt` from the
   [moonlight-tizen 1.20.0 release](https://github.com/brightcraft/moonlight-tizen/releases/tag/v1.20.0).
3. Check the file. Its SHA-256 should be
   `1792975033be111c5f958b06dd659fc3f5a212d821df457a34a67ae2cb4febc4`.
4. Install it. Moonlight works with the normal certificates:

   ```bash
   ./aerotizen --tv TV_IP install ./Moonlight.wgt
   ```

5. Open it from AeroTizen and pick your PC. Moonlight shows a PIN; enter it in
   Sunshine's web page on the PC to pair them.

**Good to know:**

- A wired connection makes the biggest difference. If the TV can use Ethernet, use it.
  If the PC is on Wi-Fi, keep it close to the router or on 5 GHz.
- Start with 1080p at 60 fps, then raise the resolution and bitrate if it stays smooth.
- Any controller that works with your Samsung TV should work, ideally a Bluetooth one
  like the PS4 controller or a Bluetooth Xbox One controller (model 1708 or later; older
  Xbox One controllers have no Bluetooth). We tested an Xbox Series X|S controller and a
  GameSir G7 Pro, both over Bluetooth.
- See the project's [wiki](https://github.com/brightcraft/moonlight-tizen/wiki) for
  controllers and other settings, and its
  [issue tracker](https://github.com/brightcraft/moonlight-tizen/issues) for problems.

## Ad-blocking DNS

This one isn't an app. Pointing the TV at an ad-blocking DNS server stops ads and
tracking in Samsung's own menus and in most other apps. It won't block YouTube's video
ads, which is what TizenTube is for. The steps are in
[Block ad servers with DNS](settings.md#6-block-ad-servers-with-dns), with
[blocklists](../dns/) if you run Pi-hole, AdGuard Home or NextDNS.

## Suggest an app

Know an open-source Tizen app that pairs well with AeroTizen? Open an issue with a
link, what it does, and the TV you tested it on.
