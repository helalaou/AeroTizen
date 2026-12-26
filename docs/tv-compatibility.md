# TV compatibility

**The launcher requires Tizen 5.0 or later.** It targets Chromium 63, the web
engine on Tizen 5.0 TVs. Tizen 4.0 uses Chromium 56 and falls below this target.
[Samsung web engine specifications](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html).

The table lists results for the TV, firmware and aerotizen versions tested. Use
the full model code from your TV to find a match. For current setup steps, see
[Native Home setup](home-pc-flow.md#native-home-setup).

**✅ Works** · **❌ Failed** · **— Unknown** (results are missing or unclear)

The [Native Home and Watcher](home-pc-flow.md) columns cover setup and Home
button return in each mode. Startup from standby uses the remote with power
still connected. Cold boot starts after the TV or One Connect box has been
unplugged. Startup results apply to the setup in the linked report.

| TV | Year | Tizen | Launcher opens | Native Home | Watcher | Startup from standby | Cold boot | Notes |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| Samsung 75" Micro RGB R95H (TMR75R95HATXXC) | 2026 | Tizen 10.0 | ✅ | ❌ | ❌ | — | — | Firmware `T-RSMHDEUC-0100`, CLI 3.2.3 and launcher 3.7.0 with `allow.bgservice` added, which kept the Watcher running. The owner still ended up on Samsung Home, and aerotizen did not open after a restart (power button held). Home commands failed with an SDK query transport error ([#480](https://github.com/helalaou/aerotizen/issues/480)). |
| Samsung 55" Crystal UHD U8000H (UA55U8000HKXXM) | 2026 | Tizen 10.0 | ✅ | — | ❌ | — | — | Watcher did not return from Samsung Home on launcher 3.3.2 ([#319](https://github.com/helalaou/aerotizen/issues/319)). |
| Samsung 55" Crystal UHD U8000F (UE55U8000FKXXU) | 2026 | Tizen 9.0 | — | — | — | — | — | — |
| Samsung 43" Crystal UHD U8000H (UN43U8000HDXZA) | 2026 | Unknown | ✅ | ❌ | ❌ | ❌ | ❌ | Report gave no firmware or versions ([#372](https://github.com/helalaou/aerotizen/issues/372)). |
| Samsung 43" Crystal UHD U8000F (UE43U8000FKXXU) | 2026 | Tizen 9.0 | ✅ | ❌ | — | — | — | Home backup failed on CLI 3.0.0 and launcher 2.7.0 because the TV returned a blank model name. CLI 3.2.2 adds an SDB model fallback; retest is pending ([#213](https://github.com/helalaou/aerotizen/issues/213)). |
| Samsung 43" Mini LED (UA43M2EHAULXL) | 2026 | Tizen 10.0 | ✅ | — | ❌ | — | — | The TV stopped the Watcher in the background, so app launches failed at times on CLI 3.2.2 and launcher 3.5.0. A local `allow.bgservice` config change kept it running ([#401](https://github.com/helalaou/aerotizen/issues/401)). |
| Samsung 75" QLED Q7F (QE75Q7FAAUXXH) | 2025 | Tizen 9.0 | — | — | — | — | — | — |
| Samsung 55" Crystal UHD U8092F (UE55U8092FUXXH) | 2025 | Tizen 9.0 | ✅ | ❌ | — | — | — | Native Home setup rolled back in the original test ([#69](https://github.com/helalaou/aerotizen/issues/69)). |
| Samsung 48" OLED S93F (QE48S93FAEXXU) | 2025 | Tizen 9.0 | ✅ | ✅ | — | — | — | Startup worked, with the power method unclear. Firmware 1301, CLI 3.2.2, launcher 3.5.1 ([#413](https://github.com/helalaou/aerotizen/issues/413)). |
| Samsung 55" OLED S95F (TQ55S95FATXXC) | 2025 | Tizen 9.0 | ✅ | ✅ | — | — | ✅ | Tested with CLI 2.6.0 ([#159](https://github.com/helalaou/aerotizen/issues/159)). |
| Samsung 50" Crystal UHD U8100F (UA50U8100FULXL) | 2025 | Tizen 10.0 | ✅ | ❌ | ✅ | — | — | Home returned to aerotizen on CLI 3.0.1 and launcher 3.1.0, but each app launch was covered by the launcher about 1 second later. `home probe` and `home backup` got no reply ([#258](https://github.com/helalaou/aerotizen/issues/258)). |
| Samsung 65" OLED S84F (QN65S84FAEXZA) | 2025 | Tizen 10.0 | ✅ | ❌ | ✅ | — | — | Firmware `T-PTMFAKUC-0100`, CLI 3.2.3 and launcher 3.7.0. YouTube and Netflix stayed open, and Home returned to aerotizen in about 2–4 seconds after showing Samsung Home. After a cold restart (power button held), aerotizen did not open by itself. On CLI 3.0.1, `home status` failed with an SDK query transport error ([#258](https://github.com/helalaou/aerotizen/issues/258)). |
| Samsung 55" The Frame LS03F (TQ55LS03FAUXXC) | 2025 | Tizen 10.0 | ✅ | — | ✅ | — | — | Apps bounced back on launcher 3.4.0. On CLI 3.2.2 and launcher 3.5.0, Netflix, YouTube and Jellyfin stayed open and Home returned to aerotizen. One bounce happened right after power-on ([#258](https://github.com/helalaou/aerotizen/issues/258)). |
| Samsung 50" Neo QLED QN90F (QE50QN90FATXXN) | 2025 | Tizen 10.0 | ✅ | ❌ | ✅ | — | — | Firmware 2104.0, CLI 3.2.3 and launcher 3.7.0. `home backup` and `home probe` failed with an SDK query transport error. Watcher returned from Disney+ in about 4 seconds, and one of two tests from TizenTube stayed on Samsung Home. `uninstall launcher` stopped on the same error, so the launcher was removed in Apps → Settings ([#450](https://github.com/helalaou/aerotizen/issues/450)). |
| Samsung 75" Crystal UHD U8600F (UN75U8600FGXZD) | 2025 | Tizen 10.0 | ✅ | — | ✅ | — | — | Tested on launcher 3.5.1 (local build) and CLI 3.0.0. Home return took about 2 seconds, and `home status` failed with an SDK query error. With `allow.bgservice` added, aerotizen opened after a full restart ([#409](https://github.com/helalaou/aerotizen/issues/409), [#401](https://github.com/helalaou/aerotizen/issues/401)). |
| Samsung 75" QLED Q70D (QA75Q70DAUXZN) | 2024 | Tizen 9.0 | ✅ | ✅ | ✅ | — | ✅ | Tested with CLI 2.6.0. Watcher return failed from YouTube and Prime Video ([#162](https://github.com/helalaou/aerotizen/issues/162)). |
| Samsung 65" Crystal UHD DU7200 (UN65DU7200FXZA) | 2024 | Tizen 9.0 | ✅ | ✅ | ✅ | ✅ | ✅ | Maintainer's TV, tested on launcher 3.7.0. |
| Samsung 55" Crystal UHD DU7170 (UE55DU7170UXXN) | 2024 | Tizen 9.0 | ✅ | ✅ | ✅ | ✅ | ✅ | [#447](https://github.com/helalaou/aerotizen/issues/447) |
| Samsung 85" Crystal UHD DU7179 (GU85DU7179UXZG) | 2024 | Tizen 8.0 | ✅ | ✅ | — | — | — | Startup worked, with the power method unclear. Steam Link on HDMI showed a black screen on launcher 2.5.0 ([#103](https://github.com/helalaou/aerotizen/issues/103)). |
| Samsung 65" The Frame LS03D (QE65LS03DAUXXU) | 2024 | Tizen 9.0 | ✅ | ✅ | ✅ | — | ✅ | [Frame tests](home-pc-flow.md#compatibility-and-testing-on-another-tv). Cold boot passed with Native Home and startup enabled. |
| Samsung 55" Neo QLED QN85D (QN55QN85DBGXZD) | 2024 | Tizen 9.0 | ✅ | ✅ | — | — | — | Startup worked after about 30 seconds on a black screen. Watcher failed to return from TizenTube ([#423](https://github.com/helalaou/aerotizen/pull/423)). |
| Samsung 50" QLED Q60D (QN50Q60DAGXZD) | 2024 | Tizen 9.0 | ✅ | ✅ | — | — | — | Startup worked. The power method is unknown ([#423](https://github.com/helalaou/aerotizen/pull/423)). |
| Samsung 70" QLED QE1D (QN70QE1DAFXZA) | 2024 | Tizen 9.0 | ✅ | — | ❌ | — | — | Apps stayed open on CLI 3.2.2 and launcher 3.5.0. Home from an app usually stayed on Samsung Home, and holding Back returned to aerotizen ([#258](https://github.com/helalaou/aerotizen/issues/258)). |
| Samsung 65" OLED S95D (QE65S95DATXXN) | 2024 | Tizen 9.0 | ✅ | — | ❌ | — | — | Watcher reopened aerotizen over apps and HDMI on CLI 3.1.1 and launcher 3.4.0. Uninstall was blocked until the TV was unplugged for a minute. A retest on 3.5.0 was requested ([#365](https://github.com/helalaou/aerotizen/issues/365)). |
| Samsung 98" Neo QLED 8K QN990C (QA98QN990CUXZN) | 2023 | Unknown | — | — | — | — | — | — |
| Samsung 70" Crystal UHD CU7000 (UN70CU7000DXZA) | 2023 | Tizen 9.0 | — | — | — | — | — | — |
| Samsung 65" Crystal UHD CU7000 (UN65CU7000DXZA) | 2023 | Tizen 9.0 | ✅ | ✅ | ❌ | — | — | Watcher failed on launcher 2.4.0 soon after install. A restart before the test was unconfirmed ([#82](https://github.com/helalaou/aerotizen/issues/82)). |
| Samsung 43" Crystal UHD CU7025 (TU43CU7025KXXC) | 2023 | Tizen 9.0 | ✅ | ✅ | — | — | — | Firmware `T-KSU2ECDEUC-0090`, CLI 3.3.0 and launcher 3.7.0. `home status` reads back native mode for Home and startup ([#482](https://github.com/helalaou/aerotizen/issues/482)). |
| Samsung 75" Crystal UHD CU7100 (UE75CU7100KXXU) | 2023 | Tizen 9.0 | ✅ | ✅ | ✅ | — | — | [#429](https://github.com/helalaou/aerotizen/issues/429) |
| Samsung 65" Crystal UHD CU7172 (UE65CU7172UXXH) | 2023 | Tizen 9.0 | ✅ | ✅ | — | — | — | — |
| Samsung 75" Crystal UHD CU7650 (UA75CU7650KXXL) | 2023 | Tizen 9.0 | ✅ | ❌ | ✅ | — | — | Native Home backup and root setup failed on CLI 3.0.1 and launcher 3.1.0. SDB recovered after a power cycle ([#270](https://github.com/helalaou/aerotizen/issues/270)). |
| Samsung 55" QLED Q60C (GQ55Q60CAUXZG) | 2023 | Tizen 8.0 | ✅ | ✅ | ✅ | ✅ | ✅ | [#453](https://github.com/helalaou/aerotizen/issues/453) |
| Samsung 55" QLED Q65C (QN55Q65CAGXZD) | 2023 | Tizen 9.0 | ✅ | ✅ | — | — | ✅ | Native Home setup used CLI 3.0.0. The report lists CLI 3.2.2 and launcher 3.5.1 with local Continue Watching changes ([#410](https://github.com/helalaou/aerotizen/issues/410)). |
| Samsung 65" OLED S90C (QE65S90CATXZT) | 2023 | Tizen 7.0 / 9.0 | ✅ | ✅ | — | — | ✅ | [Native Home, startup and restore tested on Tizen 9](home-s90c-tv-20261027.json). |
| Samsung 55" OLED S90C (TQ55S90CATXXC) | 2023 | Tizen 9.0 | ✅ | ✅ | — | ✅ | — | Tested with CLI and launcher 2.6.0 ([#118](https://github.com/helalaou/aerotizen/issues/118)). |
| Samsung The Freestyle 2nd Gen projector (SP-LFF3CLAXXXU) | 2023 | Tizen 8.0 | ✅ | ✅ | — | ✅ | ✅ | Tested with CLI 3.2.0 and launcher 3.4.0. Native Home returned from Netflix and YouTube ([#379](https://github.com/helalaou/aerotizen/issues/379)). |
| Samsung 65" OLED S90C (GQ65S90CATXZG) | 2023 | Tizen 9.0 | ✅ | ✅ | ❌ | — | — | Native Home works after a clean reinstall with a newer CLI. In the first test on CLI 3.2.1 and launcher 3.4.0, the Watcher returned every app to aerotizen within about 1 second ([#389](https://github.com/helalaou/aerotizen/issues/389)). |
| Samsung 55" BU8000 (UE55BU8000KXXC) | 2022 | Tizen 6.5 | ✅ | ✅ | — | — | ✅ | Home return varied by HDMI device in the test ([#192](https://github.com/helalaou/aerotizen/issues/192)). |
| Samsung 50" Crystal UHD BU8000 (UN50BU8000GXZD) | 2022 | Tizen 6.5 | — | ❌ | — | — | — | Firmware 1722.0, CLI 3.2.3 and launcher 3.7.0. The launcher installed. `home backup` failed with an SDK query transport error, also after a 60-second power cycle. The Watcher was not tested ([#446](https://github.com/helalaou/aerotizen/issues/446)). |
| Samsung 75" QLED Q60B (QE75Q60BAUXXC) | 2022 | Tizen 6.5 | — | — | — | — | — | — |
| Samsung 55" QLED Q60B (QE55Q60BAUXZT) | 2022 | Tizen 6.5 | ✅ | ✅ | — | — | ✅ | Tested with CLI and launcher 2.6.0 ([#115](https://github.com/helalaou/aerotizen/issues/115)). |
| Samsung 50" QLED Q60B (QE50Q60BAUXXC) | 2022 | Tizen 6.5 | ✅ | ✅ | — | ✅ | ✅ | Startup tested with Native Home. Home did nothing during HDMI playback with Samsung viewer on launcher 3.1.0 ([#259](https://github.com/helalaou/aerotizen/issues/259)). |
| Samsung 55" OLED S95B (QE55S95BATXXC) | 2022 | Tizen 6.5 | ✅ | — | ✅ | ✅ | ❌ | With Watcher, cold boot opened Samsung Home. aerotizen sometimes opened later ([#31](https://github.com/helalaou/aerotizen/issues/31), [#47](https://github.com/helalaou/aerotizen/issues/47)). |
| Samsung 55" QLED Q80B (QE55Q80BATXXC) | 2022 | Unknown | ✅ | — | ✅ | — | — | Watcher returned from Samsung Home. Native Home still needs a TV retest after the setup fix ([#76](https://github.com/helalaou/aerotizen/issues/76)). |
| Samsung 50" The Serif LS01B (QE50LS01BAUXXH) | 2022 | Tizen 6.5 | ✅ | ✅ | — | — | — | — |
| Samsung 55" The Frame LS03B (QE55LS03BGUXXN) | 2022 | Tizen 6.5 | ✅ | ✅ | ✅ | ✅ | ✅ | Tested with a modified local launcher 3.4.0 build. Both startup tests used Native Home. Watcher return failed from YouTube ([#382](https://github.com/helalaou/aerotizen/issues/382)). |
| Samsung 65" QLED Q80B (GQ65Q80BATXZG) | 2022 | Tizen 6.5 | ✅ | ❌ | ✅ | — | ❌ | CLI 3.2.3 and launcher 3.6.0. `home status`, `probe` and `backup` failed with an SDK query transport error. Watcher returned after Home, and aerotizen did not start after a full power cycle ([#426](https://github.com/helalaou/aerotizen/issues/426), [#427](https://github.com/helalaou/aerotizen/issues/427)). |
| Samsung 85" QLED Q80B (QN85Q80BAFXZA) | 2022 | Tizen 6.5 | ✅ | ✅ | — | — | — | Tested with CLI 2.5.0 and launcher 3.2.0. An Apple TV on HDMI switched but did not wake, and it showed Samsung's "Check Device Power" page ([#274](https://github.com/helalaou/aerotizen/issues/274)). |
| Samsung 65" Neo QLED QN85B (GQ65QN85BATXZG) | 2022 | Tizen 6.5 | ✅ | ❌ | ✅ | — | — | Firmware REL-202611061542, CLI 3.2.3 and launcher 3.7.0. `home probe` failed with an SDK query transport error, and Native Home showed as unavailable. Watcher returned to aerotizen after Home, with Samsung Home visible for several seconds first. Startup results in the report are unclear ([#449](https://github.com/helalaou/aerotizen/issues/449)). |
| Samsung 50" Neo QLED QN90B (QN50QN90BAGXZD) | 2022 | Tizen 6.5 | ✅ | ❌ | ✅ | — | — | Firmware 1722.1 (REL-202611061542), CLI 3.2.3 and launcher 3.7.0. `home status` failed with an SDK query transport error, also after the TV was unplugged for 60 seconds. Watcher returned from Netflix but not from YouTube. The remote was slow to respond for a while after power-on ([#454](https://github.com/helalaou/aerotizen/issues/454)). |
| Samsung 32" Smart Monitor M7 M70B (LS32BM700UPXEN) | 2022 | Tizen 6.5 | ✅ | — | — | — | — | Launcher 3.5.1 and CLI 3.2.2, firmware 1740. Home kept opening aerotizen after a firmware update. A short stall after Home with Continue Watching on is tracked in [#418](https://github.com/helalaou/aerotizen/issues/418) ([#419](https://github.com/helalaou/aerotizen/issues/419)). |
| Samsung 32" Smart Monitor M8 (LS32BM80BUUXEN) | 2022 | Tizen 6.5 | ✅ | ✅ | ❌ | — | — | Tested with CLI 3.0.0 and launcher 2.7.0. Watcher alone did not take over Home. After `home apply`, TizenBrew closed right after opening ([#189](https://github.com/helalaou/aerotizen/issues/189)). |
| Samsung 65" The Frame LS03A (QN65LS03AAFXZC) | 2021 | Tizen 6.0 | ✅ | — | ❌ | — | — | [#52](https://github.com/helalaou/aerotizen/issues/52) |
| Samsung 65" Crystal UHD AU7172 (UE65AU7172UXXH) | 2021 | Tizen 6.0 | ✅ | — | — | — | — | Home return failed and startup worked. The Home mode and power method are unclear ([#63](https://github.com/helalaou/aerotizen/issues/63)). |
| Samsung 75" Crystal UHD AU8000 (UN75AU8000FXZA) | 2021 | Tizen 6.0 | ✅ | ❌ | ✅ | — | — | Native Home backup failed. Power-on reopened aerotizen with Autorun Last App on. The power method is unclear ([#65](https://github.com/helalaou/aerotizen/issues/65#issuecomment-7085833155)). |
| Samsung 43" Crystal UHD AU8000 (UN43AU8000FXZC) | 2021 | Tizen 6.0 | ✅ | — | ❌ | — | ❌ | Watcher return failed from YouTube, Disney+ and Netflix ([#61](https://github.com/helalaou/aerotizen/issues/61)). |
| Samsung 65" Crystal UHD AU8000 (UN65AU8000KXZL) | 2021 | Tizen 6.0 | ✅ | ❌ | ❌ | — | — | CLI 3.2.2 and launcher 3.5.0. Native Home backup failed, and Home in Netflix opened Samsung Home instead of aerotizen ([#399](https://github.com/helalaou/aerotizen/issues/399)). |
| Samsung 60" Crystal UHD AU7700 (UN60AU7700GXZD) | 2021 | Tizen 6.0 | ✅ | — | ❌ | ❌ | — | Home from apps opened Samsung Home, and startup opened Samsung Home with Autorun Last App on. CLI 3.2.1 and launcher 3.4.0 ([#371](https://github.com/helalaou/aerotizen/issues/371)). |
| Samsung 70" Crystal UHD AU7105 (UE70AU7105KXXC) | 2021 | Tizen 6.0 | ✅ | ❌ | — | — | — | `home backup` stopped on two failed reads (`main` operation -2, `startup_appid` null). Watcher showed as paused. CLI 3.0.1 ([#239](https://github.com/helalaou/aerotizen/issues/239)). |
| Samsung 82" Crystal UHD TU8070 (UE82TU8070UXZT) | 2020 | Tizen 5.5 | ✅ | — | — | — | — | Manual IP worked ([#124](https://github.com/helalaou/aerotizen/issues/124)). |
| Samsung 70" Crystal UHD TU700D (UN70TU700DBXZA) | 2020 | Tizen 5.5 | ✅ | ❌ | ❌ | — | ❌ | Warm and cold boots returned to the last selected input ([#122](https://github.com/helalaou/aerotizen/issues/122#issuecomment-6649571277)). |
| Samsung 65" Crystal UHD TU7179 (GU65TU7179UXZG) | 2020 | Tizen 5.5 | ✅ | ❌ | — | — | — | Native Home setup was blocked when the helper failed to start ([#84](https://github.com/helalaou/aerotizen/issues/84)). |
| Samsung 32" The Frame LS03T (QE32LS03TCUXZT) | 2020 | Tizen 5.5 | ✅ | ❌ | — | — | — | Native Home query failed ([#75](https://github.com/helalaou/aerotizen/issues/75)). |
| Samsung 50" Crystal UHD TU7000 (UN50TU7000FXZA) | 2020 | Tizen 5.5 | ✅ | ❌ | ❌ | ❌ | ❌ | Tested with CLI 3.2.3 and launcher 3.6.0. Home returns to Samsung Home, and `home apply` was not run ([#433](https://github.com/helalaou/aerotizen/issues/433)). |
| Samsung 75" QLED Q8DT (QN75Q8DTAFXZA) | 2020 | Tizen 5.5 | ✅ | ❌ | ❌ | — | — | Firmware T-NKMAKUC-REL-202607031800, CLI 3.2.3 and launcher 3.7.0. Netflix and Prime Video failed to open from aerotizen with `launch_denied`, while YouTube opened. Watcher did not return from YouTube. `home status` reported that `/usr/bin/dotnet` is missing on the TV ([#452](https://github.com/helalaou/aerotizen/issues/452)). |
| Samsung 65" UHD RU8000 (UE65RU8000UXZT) | 2019 | Tizen 5.0 | ✅ | — | — | — | — | Manual IP worked ([#123](https://github.com/helalaou/aerotizen/issues/123)). |
| Samsung 65" UHD RU7400 (UE65RU7400UXXU) | 2019 | Tizen 5.0 | ✅ | ❌ | ❌ | — | — | CLI 3.2.2 and launcher 3.5.0. Home backup, probe and root setup failed with an SDK query transport error. On this TV Home draws an overlay bar, so the Watcher has nothing to detect. Exit returns to aerotizen ([#405](https://github.com/helalaou/aerotizen/issues/405)). |
| Samsung 49" UHD RU7100 (UN49RU7100GXZD) | 2019 | Tizen 5.0 | — | — | — | — | — | CLI 2.6.0 failed the SDB handshake, so the launcher could not be installed. Samsung's own SDB connected ([#163](https://github.com/helalaou/aerotizen/issues/163)). |
| Samsung 43" F6000 (LS43F6000FGXZD) | — | Tizen 8.0 | ✅ | ❌ | — | — | — | CLI 3.0.0 and launcher 2.7.0, firmware T-RSSFDUABC-REL-202506190233. `home apply --yes` reported the service unavailable while the Watcher was reachable. Retest on a newer CLI is pending ([#262](https://github.com/helalaou/aerotizen/issues/262)). |

[Report a TV model](https://github.com/helalaou/aerotizen/issues/new?template=model_report.yml).
Include the full model code, firmware, CLI and launcher versions. Select an outcome
for each check and list the apps or inputs you used to test the Home button.

## Third-party reports

- Native Home worked on Samsung QN65Q7FDAFXZA (Tizen 9.0.0, firmware
  `T-RSLFAKUC-0090-REL-202608061938`) with a modified Calm Home build
  ([#316](https://github.com/helalaou/aerotizen/issues/316)).
- Native Home was not eligible on a licensed Tizen OS TV, K55UST (Tizen 8.0, firmware
  `T-24RSSFUCVTUABC-REL-202611021927`). `home backup` and `home status` worked, but
  `home apply --yes` reported that aerotizen is not eligible. The Watcher started only through
  `wrt:service` with a local launcher 3.4.0 patch. CLI 3.1.1
  ([#351](https://github.com/helalaou/aerotizen/issues/351)).

## TV limits

- Samsung's **Autorun Samsung TV Plus** and **Autorun Last App** options can open
  another app first. See [Samsung settings](settings.md) to find these options.
- On Tizen 6 and newer, use **Apps → Settings** on the TV to delete store and
  preinstalled apps where Samsung permits it. System apps such as TV Plus and
  Gaming Hub can only be disabled.
- The TV draws app interfaces at 1920 × 1080 and upscales them on 4K panels. Video
  can play at 4K.
- Samsung controls its own menus. See [Samsung settings](settings.md) and
  [DNS blocklists](../dns/) for options to reduce ads and tracking.
