<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wordmark-dark.svg" />
    <img src="docs/assets/wordmark.svg" alt="aerotizen" width="320" />
  </picture>
</h1>

<p align="center">
  A modern, lightweight, open-source reimplementation of the Samsung Smart TV interface.<br />
  It has an ad-free home screen, Continue Watching, HDMI input access, Bluetooth controls and
  extensive customization, with themes, animated wallpapers, layouts and clocks. It also comes
  with tools for debloating, ad blocking and system optimization. <b>No root required.</b>
</p>

<p align="center">
  <a href="https://github.com/helalaou/aerotizen/actions/workflows/ci.yml"><img src="https://github.com/helalaou/aerotizen/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/helalaou/aerotizen/releases"><img src="https://img.shields.io/github/v/release/helalaou/aerotizen?filter=launcher-v*&amp;label=release" alt="Latest launcher version" /></a>
  <a href="https://github.com/helalaou/aerotizen/graphs/contributors"><img src="https://img.shields.io/github/contributors/helalaou/aerotizen" alt="Number of contributors" /></a>
  <a href="https://github.com/helalaou/aerotizen/stargazers"><img src="https://img.shields.io/github/stars/helalaou/aerotizen?style=flat" alt="Number of stars" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="https://helalaou.github.io/aerotizen/"><b>Try the live demo</b></a> ·
  <a href="#quick-start">Install it</a> ·
  <a href="docs/tv-compatibility.md">Check your TV</a>
</p>

![aerotizen Home in the Retro theme with favourite apps and Continue Watching](docs/screenshots/home.png)

## What it does

- **A new Home.** Your apps and HDMI inputs on one screen, with no ads.
  On many TVs, the Home button and power-on can open it too.
- **Made to be changed.** Pick a theme, a layout and a wallpaper, including animated ones and
  ones that follow the weather. Set the app size, the clock and what shows on Home.
- **Continue Watching.** Shows from the apps you choose, in one row.
- **TV settings close at hand.** Pair, rename and remove Bluetooth devices, name your
  inputs, and see your TV's model, memory and storage.
- **A cleaner TV.** Remove preinstalled apps where the TV allows it, turn off ads and tracking
  with a step-by-step guide, and block more of them with DNS lists.
- **Many languages**, including right-to-left ones.

Everything runs on the TV after setup. The `aerotizen` command-line tool installs it all from
your computer. The live demo runs in your browser with sample apps, and the arrow keys, Enter
and Escape work as the remote.

| Cinema layout | Frost theme, Borealis wallpaper |
| --- | --- |
| ![Cinema layout with a sunset filling the screen behind Continue Watching](docs/screenshots/cinema.jpg) | ![Home in the Frost theme over green northern lights](docs/screenshots/frost-borealis.jpg) |
| **Pop theme, Afterglow wallpaper** | **Amethyst theme in Arabic** |
| ![Home in the Pop theme over a blue and pink glow](docs/screenshots/pop-afterglow.jpg) | ![Home in Arabic with the layout running right to left](docs/screenshots/arabic.jpg) |

_Browser previews with sample apps and programmes._

## Quick Start

The launcher requires a Samsung TV with **Tizen 5.0 or later**. Check the
[TV compatibility table](docs/tv-compatibility.md) for your model's Home and startup results.

You need a Samsung account and a computer on the same network as the TV. The CLI
includes its dependencies. Developer Mode is sufficient for setup.

1. **Download the CLI.** Open [GitHub Releases](https://github.com/helalaou/aerotizen/releases).
   Select the latest stable release whose tag starts with `cli-v`. Extract the archive
   for macOS (Apple silicon or Intel), Windows x64, or Linux x64. Open a terminal in
   the extracted folder.

2. **Find your TV.** Turn it on and run `./aerotizen discover` on macOS or Linux, or
   `.\aerotizen.exe discover` in PowerShell. Note the TV's IP address. If discovery
   finds nothing, look up the IP address in the TV's network settings.

3. **Enable Developer Mode.** On the TV, open **Apps** and enter `12345` with the
   remote or on-screen number pad. On some TVs, enter it in **Apps → App Settings**
   instead. Turn on Developer Mode. Set **Host PC IP** to your
   [computer's local IP address](docs/diagnostics.md#developer-connection) and check all
   four numbers. Disconnect power from the TV or One Connect box for 60 seconds.
   Then reconnect power and turn the TV on.

4. **Check the connection, sign in, and install.** Replace `TV_IP` below with the
   **TV's** IP address. Run the commands in order. Check that `status` shows
   `developerMode=1` and an `sdb banner` before you continue. Complete the Samsung
   sign-in in your browser when `certs` opens it. Keep the certificates for updates.

   macOS or Linux

   ```sh
   ./aerotizen --tv TV_IP status
   ./aerotizen --tv TV_IP certs
   ./aerotizen --tv TV_IP install launcher
   ```

   Windows PowerShell

   ```powershell
   .\aerotizen.exe --tv TV_IP status
   .\aerotizen.exe --tv TV_IP certs
   .\aerotizen.exe --tv TV_IP install launcher
   ```

   The CLI downloads, verifies, signs, and installs the latest stable launcher.

5. **Open aerotizen from Apps on your TV.** To use Native Home, start with the
   [backup step below](#set-up-native-home) before you open aerotizen. The gear
   icon opens Settings.

To test before publication, [install a local build from `main`](docs/manage-installation.md#test-a-local-build).

## Choose how Home works

- **Native Home** is preferred on compatible TVs. The TV sends Home presses directly
  to aerotizen. Setup also tries to open aerotizen at power-on. Native Home is experimental
  and requires the steps below.
- **The watcher** is active by default. Use it if your TV does not support Native Home.
  It reopens aerotizen when it detects a return to Samsung Home. Some apps, including
  YouTube and Prime Video, can leave you on Samsung Home. Use **Back** or open aerotizen
  from the Samsung app row.

Both options run on the TV after setup and work without root.

> **Tizen 10:** Native Home is reported not to work. Use the watcher instead.

### Set up Native Home

Check the [TV reports](docs/tv-compatibility.md). Replace `TV_IP` with your TV's
address. In PowerShell, use `.\aerotizen.exe` in place of `./aerotizen`.

1. **Before opening aerotizen**, run `./aerotizen --tv TV_IP home backup` to save the
   original Home and startup settings. Keep the whole backup folder. If the backup
   fails, use the watcher.
2. Open aerotizen on the TV. Preview the change with `./aerotizen home apply`, then
   run `./aerotizen --tv TV_IP home apply --yes`. The CLI reports whether it set up
   Home and automatic startup.
3. Disconnect power from the TV or One Connect box for 60 seconds. Reconnect power,
   check which app opens, then test the Home button from an app.

See the [Home guide](docs/home-pc-flow.md) for compatibility checks, watcher limits,
and how to restore the original settings before uninstalling aerotizen.

## Guides

- [TV compatibility and limits](docs/tv-compatibility.md)
- [Use the launcher and Continue Watching](docs/launcher.md)
- [Update or remove aerotizen](docs/manage-installation.md)
- [Set up with an AI assistant](docs/ai-setup.md)
- [Troubleshoot and export logs](docs/diagnostics.md)
- [Reduce ads and tracking in Samsung settings](docs/settings.md) and [DNS blocklists](dns/)
- [Apps that pair well with aerotizen](docs/companion-apps.md): TizenTube, Moonlight and ad-blocking DNS
- [Optional root setup and recovery](docs/root-cli.md)
- [Remap or disable remote app buttons](docs/root-cli.md#change-app-buttons-on-the-remote)
- [Translate aerotizen into your language](docs/translations.md)

## Contributing

[Report what works on your TV](https://github.com/helalaou/aerotizen/issues/new?template=model_report.yml)
or see [CONTRIBUTING.md](CONTRIBUTING.md) for development and testing.

aerotizen is built in the open by people who own these TVs and want them to work better.
Issues, reviews and decisions stay public, so anyone can follow along or join in.

If you contribute regularly and your work holds up well, we may invite you to become a
maintainer. Changes to `main` go through a pull request for everyone, maintainers included.

<!-- contributors:start -->

### Maintainers

They manage issues, work on branches in this repo, and review and merge pull requests.

<table>
  <tr>
    <td align="center"><a href="https://github.com/helalaou"><img src="https://github.com/helalaou.png?size=100" width="80" height="80" alt="helalaou"><br><sub>helalaou</sub></a></td>
    <td align="center"><a href="https://github.com/metacurb"><img src="https://github.com/metacurb.png?size=100" width="80" height="80" alt="metacurb"><br><sub>metacurb</sub></a></td>
    <td align="center"><a href="https://github.com/motorgrid-ita"><img src="https://github.com/motorgrid-ita.png?size=100" width="80" height="80" alt="motorgrid-ita"><br><sub>motorgrid-ita</sub></a></td>
    <td align="center"><a href="https://github.com/DmzTheo"><img src="https://github.com/DmzTheo.png?size=100" width="80" height="80" alt="DmzTheo"><br><sub>DmzTheo</sub></a></td>
  </tr>
</table>

### Contributors

They've had at least one pull request merged. Anyone can become one.

<table>
  <tr>
    <td align="center"><a href="https://github.com/oflarcade"><img src="https://github.com/oflarcade.png?size=100" width="64" height="64" alt="oflarcade"><br><sub>oflarcade</sub></a></td>
    <td align="center"><a href="https://github.com/cvvspb"><img src="https://github.com/cvvspb.png?size=100" width="64" height="64" alt="cvvspb"><br><sub>cvvspb</sub></a></td>
    <td align="center"><a href="https://github.com/tjmcleod8"><img src="https://github.com/tjmcleod8.png?size=100" width="64" height="64" alt="tjmcleod8"><br><sub>tjmcleod8</sub></a></td>
    <td align="center"><a href="https://github.com/jamesmcnicholas"><img src="https://github.com/jamesmcnicholas.png?size=100" width="64" height="64" alt="jamesmcnicholas"><br><sub>jamesmcnicholas</sub></a></td>
    <td align="center"><a href="https://github.com/cheack"><img src="https://github.com/cheack.png?size=100" width="64" height="64" alt="cheack"><br><sub>cheack</sub></a></td>
    <td align="center"><a href="https://github.com/gabriel1larocca"><img src="https://github.com/gabriel1larocca.png?size=100" width="64" height="64" alt="gabriel1larocca"><br><sub>gabriel1larocca</sub></a></td>
    <td align="center"><a href="https://github.com/DdotCDotP2015"><img src="https://github.com/DdotCDotP2015.png?size=100" width="64" height="64" alt="DdotCDotP2015"><br><sub>DdotCDotP2015</sub></a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://github.com/twomore"><img src="https://github.com/twomore.png?size=100" width="64" height="64" alt="twomore"><br><sub>twomore</sub></a></td>
    <td align="center"><a href="https://github.com/dbdefault"><img src="https://github.com/dbdefault.png?size=100" width="64" height="64" alt="dbdefault"><br><sub>dbdefault</sub></a></td>
    <td align="center"><a href="https://github.com/sambbaaer"><img src="https://github.com/sambbaaer.png?size=100" width="64" height="64" alt="sambbaaer"><br><sub>sambbaaer</sub></a></td>
    <td align="center"><a href="https://github.com/minecraft8472025"><img src="https://github.com/minecraft8472025.png?size=100" width="64" height="64" alt="minecraft8472025"><br><sub>minecraft8472025</sub></a></td>
    <td align="center"><a href="https://github.com/NyiriOwner"><img src="https://github.com/NyiriOwner.png?size=100" width="64" height="64" alt="NyiriOwner"><br><sub>NyiriOwner</sub></a></td>
    <td align="center"><a href="https://github.com/Estavaringo"><img src="https://github.com/Estavaringo.png?size=100" width="64" height="64" alt="Estavaringo"><br><sub>Estavaringo</sub></a></td>
    <td align="center"><a href="https://github.com/sailingrotevista"><img src="https://github.com/sailingrotevista.png?size=100" width="64" height="64" alt="sailingrotevista"><br><sub>sailingrotevista</sub></a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://github.com/Gomes343"><img src="https://github.com/Gomes343.png?size=100" width="64" height="64" alt="Gomes343"><br><sub>Gomes343</sub></a></td>
    <td align="center"><a href="https://github.com/abaza7"><img src="https://github.com/abaza7.png?size=100" width="64" height="64" alt="abaza7"><br><sub>abaza7</sub></a></td>
    <td align="center"><a href="https://github.com/jaydeep-pipaliya"><img src="https://github.com/jaydeep-pipaliya.png?size=100" width="64" height="64" alt="jaydeep-pipaliya"><br><sub>jaydeep-pipaliya</sub></a></td>
    <td align="center"><a href="https://github.com/reyzzprjkt"><img src="https://github.com/reyzzprjkt.png?size=100" width="64" height="64" alt="reyzzprjkt"><br><sub>reyzzprjkt</sub></a></td>
    <td align="center"><a href="https://github.com/newgame812007-bit"><img src="https://github.com/newgame812007-bit.png?size=100" width="64" height="64" alt="newgame812007-bit"><br><sub>newgame812007-bit</sub></a></td>
    <td align="center"><a href="https://github.com/Fikretsun"><img src="https://github.com/Fikretsun.png?size=100" width="64" height="64" alt="Fikretsun"><br><sub>Fikretsun</sub></a></td>
    <td align="center"><a href="https://github.com/inluxc"><img src="https://github.com/inluxc.png?size=100" width="64" height="64" alt="inluxc"><br><sub>inluxc</sub></a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://github.com/saelyne"><img src="https://github.com/saelyne.png?size=100" width="64" height="64" alt="saelyne"><br><sub>saelyne</sub></a></td>
    <td align="center"><a href="https://github.com/YueJiang-nj"><img src="https://github.com/YueJiang-nj.png?size=100" width="64" height="64" alt="YueJiang-nj"><br><sub>YueJiang-nj</sub></a></td>
  </tr>
</table>

<!-- contributors:end -->

## Credits

- [LTvLauncher](https://github.com/leanbitlab-org/LtvLauncher), which the layout is based on
- [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) and [tizen-sdb](https://github.com/PatrickSt1991/tizen-sdb), for how the developer connection, certificates and signing work
- [samsung-tizen-tv-debloat](https://github.com/ardazeytin/samsung-tizen-tv-debloat), for which packages are safe to remove
- App artwork is read from Samsung's cache on each TV; none is bundled or downloaded. Fallback logos
  are from [Simple Icons](https://simpleicons.org). Artwork and trademarks belong to their owners
- Cinema looks up backdrop artwork through [Cinemeta](https://v3-cinemeta.strem.io/manifest.json), Stremio's catalogue. MetaHub serves the images.
- Weather and location search from [Open-Meteo](https://open-meteo.com), automatic location from [ipapi](https://ipapi.co), with [GeoJS](https://www.geojs.io) and [ipwho.is](https://ipwho.is) as fallbacks

This project isn't affiliated with Samsung. Use it at your own risk.

## License

[MIT](LICENSE)
