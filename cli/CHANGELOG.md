# Changelog

## [3.4.0](https://github.com/helalaou/aerotizen/compare/cli-v3.3.0...cli-v3.4.0) (2026-12-24)


### Features

* **launcher:** add a setting to turn off automatic return ([#479](https://github.com/helalaou/aerotizen/issues/479)) ([cf5aafb](https://github.com/helalaou/aerotizen/commit/cf5aafb9a0a25bee062891f97db7c2aee66f7a5f))
* use lowercase aerotizen branding and add the Settings wordmark ([#547](https://github.com/helalaou/aerotizen/issues/547)) ([7da86c7](https://github.com/helalaou/aerotizen/commit/7da86c7e61836cdcb89f3078354e5dae4a34e3fc))


### Bug Fixes

* **launcher:** keep the watcher running on Tizen 10 ([#477](https://github.com/helalaou/aerotizen/issues/477)) ([5d4fe24](https://github.com/helalaou/aerotizen/commit/5d4fe241aad55b326c95762019f785e9692e23ac))

## [3.3.0](https://github.com/helalaou/aerotizen/compare/cli-v3.2.3...cli-v3.3.0) (2026-12-22)


### Features

* **cli:** add partner certificates for apps that need them ([#435](https://github.com/helalaou/aerotizen/issues/435)) ([fb24c0b](https://github.com/helalaou/aerotizen/commit/fb24c0bffa9bb95e4664c0bb251b4b26e9f663d2))


### Bug Fixes

* **cli:** read only the device ID from getduid ([#458](https://github.com/helalaou/aerotizen/issues/458)) ([ec21e24](https://github.com/helalaou/aerotizen/commit/ec21e24d1d067ee13557506c64549f065503169b))
* **cli:** reject debloat numbers outside the list ([#471](https://github.com/helalaou/aerotizen/issues/471)) ([5d9102d](https://github.com/helalaou/aerotizen/commit/5d9102dbcfb02ea39420084f53bc900ec2e45a53))
* **cli:** suggest checking the firewall when the TV can't connect back ([#438](https://github.com/helalaou/aerotizen/issues/438)) ([e84a0c5](https://github.com/helalaou/aerotizen/commit/e84a0c5716304bde3257ecd6114e8b8fc786fb0d))

## [3.2.3](https://github.com/helalaou/aerotizen/compare/cli-v3.2.2...cli-v3.2.3) (2026-12-10)


### Bug Fixes

* **cli:** record SDB evidence after SDK timeouts ([#411](https://github.com/helalaou/aerotizen/issues/411)) ([f0767f0](https://github.com/helalaou/aerotizen/commit/f0767f0239c8bb111d28a6fe6ae5acbe79d71320))

## [3.2.2](https://github.com/helalaou/aerotizen/compare/cli-v3.2.1...cli-v3.2.2) (2026-12-04)


### Bug Fixes

* **launcher:** run the watcher only in the service instance that owns its port ([#393](https://github.com/helalaou/aerotizen/issues/393)) ([e104ca4](https://github.com/helalaou/aerotizen/commit/e104ca4ea722103b132eac023bdb6213e800b837))

## [3.2.1](https://github.com/helalaou/aerotizen/compare/cli-v3.2.0...cli-v3.2.1) (2026-11-26)


### Bug Fixes

* **cli:** name settings that block uninstall ([#367](https://github.com/helalaou/aerotizen/issues/367)) ([63feef5](https://github.com/helalaou/aerotizen/commit/63feef5573d32d29c50e4308836f6f374737c303))

## [3.2.0](https://github.com/helalaou/aerotizen/compare/cli-v3.1.1...cli-v3.2.0) (2026-11-25)


### Features

* add Native Home diagnostics and setup traces ([#364](https://github.com/helalaou/aerotizen/issues/364)) ([666d11b](https://github.com/helalaou/aerotizen/commit/666d11b32298ed382e4eab9d7ceac1f6e7034442))
* diagnose Native Home launcher eligibility ([#366](https://github.com/helalaou/aerotizen/issues/366)) ([3cf896b](https://github.com/helalaou/aerotizen/commit/3cf896b6cc1f286af47c42b3b8b295f3721c3bf8))

## [3.1.1](https://github.com/helalaou/aerotizen/compare/cli-v3.1.0...cli-v3.1.1) (2026-11-22)


### Bug Fixes

* **cli:** use SDB model when HTTP metadata is blank ([#304](https://github.com/helalaou/aerotizen/issues/304)) ([bd8f7bf](https://github.com/helalaou/aerotizen/commit/bd8f7bf699c09f24196b46a3600f4463b22a3a6a))
* **launcher:** report IP Control failures in support logs ([#306](https://github.com/helalaou/aerotizen/issues/306)) ([6be4ca8](https://github.com/helalaou/aerotizen/commit/6be4ca82a727b58241a751c6fce9fc619ff89103))

## [3.1.0](https://github.com/helalaou/aerotizen/compare/cli-v3.0.1...cli-v3.1.0) (2026-11-18)


### Features

* **cli:** read current Home settings through the paired helper ([#281](https://github.com/helalaou/aerotizen/issues/281)) ([a1c0df7](https://github.com/helalaou/aerotizen/commit/a1c0df7bc094e11b0c788fff885d712a4ebc17af))
* **cli:** remap or disable remote app buttons ([#276](https://github.com/helalaou/aerotizen/issues/276)) ([0e7277e](https://github.com/helalaou/aerotizen/commit/0e7277e1e19c2b0efb2b0b3e101a4ce147a1ea9d))
* **cli:** rename remote app buttons ([#297](https://github.com/helalaou/aerotizen/issues/297)) ([46a58aa](https://github.com/helalaou/aerotizen/commit/46a58aa361e250c2208e0b2d2c306fff35f595d8))

## [3.0.1](https://github.com/helalaou/aerotizen/compare/cli-v3.0.0...cli-v3.0.1) (2026-11-12)


### Bug Fixes

* **cli:** start launcher before applying Native Home ([#203](https://github.com/helalaou/aerotizen/issues/203)) ([c789c96](https://github.com/helalaou/aerotizen/commit/c789c96998f4c76a1dfba261ac38064e5f30ec75))
* **launcher:** offer Samsung viewer for HDMI playback ([#127](https://github.com/helalaou/aerotizen/issues/127)) ([9863286](https://github.com/helalaou/aerotizen/commit/9863286bdd7ae26e2e2676e66a52c8d62b9fea60))
* **launcher:** recover watcher startup and Home return on Tizen 10 ([#193](https://github.com/helalaou/aerotizen/issues/193)) ([fc773a8](https://github.com/helalaou/aerotizen/commit/fc773a8ee361d16ff0b3cf2aecc610ca09350056))
* **root:** preserve root access after remote power wake ([#199](https://github.com/helalaou/aerotizen/issues/199)) ([c6a6b65](https://github.com/helalaou/aerotizen/commit/c6a6b65a8af4f0cca92668bd3d0ca25e7324dea4))

## [3.0.0](https://github.com/helalaou/aerotizen/compare/cli-v2.6.0...cli-v3.0.0) (2026-11-07)


### ⚠ BREAKING CHANGES

* **cli:** configure Home and startup with one command ([#147](https://github.com/helalaou/aerotizen/issues/147))

### Features

* add Stremio Continue Watching on rooted TVs ([#141](https://github.com/helalaou/aerotizen/issues/141)) ([0d188b7](https://github.com/helalaou/aerotizen/commit/0d188b782b3ee1e2478ca7da07f75ed701548316))
* distinguish TV dev builds and the root helper ([#155](https://github.com/helalaou/aerotizen/issues/155)) ([4ab3560](https://github.com/helalaou/aerotizen/commit/4ab356039a55a4c51c967364be3d430df10e419c))
* **launcher:** note that the language setting only changes aerotizen ([#156](https://github.com/helalaou/aerotizen/issues/156)) ([1e0a5aa](https://github.com/helalaou/aerotizen/commit/1e0a5aa2f1e42201fc9fc92999355296031a65c6))


### Bug Fixes

* **cli:** configure Home and startup with one command ([#147](https://github.com/helalaou/aerotizen/issues/147)) ([d3d6d13](https://github.com/helalaou/aerotizen/commit/d3d6d1394e325f244a9869fc24e4c5219959ee40))
* **cli:** recover Native Home automatic startup ([#181](https://github.com/helalaou/aerotizen/issues/181)) ([df0c3a5](https://github.com/helalaou/aerotizen/commit/df0c3a54a7f58179e53e2429a1b9dc37061e2620))
* **release:** isolate CLI package and preserve root installs ([#98](https://github.com/helalaou/aerotizen/issues/98)) ([bd4e5dc](https://github.com/helalaou/aerotizen/commit/bd4e5dc589254560060507df186d22d824772894))

## [2.6.0](https://github.com/helalaou/aerotizen/compare/cli-v2.5.0...cli-v2.6.0) (2026-11-03)


### Features

* **cli:** add launcher and standalone CLI updates ([#92](https://github.com/helalaou/aerotizen/issues/92)) ([a26dfae](https://github.com/helalaou/aerotizen/commit/a26dfaed51c3a693e0069904da75dc398af3a63d))
* **cli:** add read-only Home runtime probe ([#95](https://github.com/helalaou/aerotizen/issues/95)) ([c731ac5](https://github.com/helalaou/aerotizen/commit/c731ac59bc928d08a32de8e4edc0e992379c7220))
* **cli:** add untethered root setup and authenticated TV access ([#85](https://github.com/helalaou/aerotizen/issues/85)) ([c282d25](https://github.com/helalaou/aerotizen/commit/c282d2516c4f174810f87bf67adb127547d42b38))
* **diagnostics:** add CLI and TV diagnostic reports ([#78](https://github.com/helalaou/aerotizen/issues/78)) ([5ce548b](https://github.com/helalaou/aerotizen/commit/5ce548b3acec07a54d8c38ea38503d5d13e0dde7))


### Bug Fixes

* **cli:** assign startup IDs during native boot setup ([#100](https://github.com/helalaou/aerotizen/issues/100)) ([56292a1](https://github.com/helalaou/aerotizen/commit/56292a1e34851303801cfa3740814e20b917efda))
* **cli:** check TV runtime before native Home helpers ([#94](https://github.com/helalaou/aerotizen/issues/94)) ([d577046](https://github.com/helalaou/aerotizen/commit/d577046d969e094cf90eb9bdcf88178febcfda0d))
* **release:** exclude documentation from CLI release detection ([#97](https://github.com/helalaou/aerotizen/issues/97)) ([a07be4b](https://github.com/helalaou/aerotizen/commit/a07be4bd6e3163e2d5d54f52a63232a4983980ec))


### Documentation

* add the DU7179 and The Serif to the tested TVs ([#104](https://github.com/helalaou/aerotizen/issues/104)) ([79ba919](https://github.com/helalaou/aerotizen/commit/79ba9198d63002fbfa5ad620a6abfedebd33cdc5))
* add the QN990C to the tested TVs ([#111](https://github.com/helalaou/aerotizen/issues/111)) ([6c7a185](https://github.com/helalaou/aerotizen/commit/6c7a1851bfa2f21fafad0fed1ddfbed1a0b225c3))
* add the U8000F to the tested TVs ([#89](https://github.com/helalaou/aerotizen/issues/89)) ([6457422](https://github.com/helalaou/aerotizen/commit/64574228cee973095af590cd9ff387467e84d3b7))
* ask for screenshots on UI pull requests ([#96](https://github.com/helalaou/aerotizen/issues/96)) ([62d616f](https://github.com/helalaou/aerotizen/commit/62d616f1fed54b6c9192703551acc06c748ca595))
* update contributors ([#109](https://github.com/helalaou/aerotizen/issues/109)) ([24e1451](https://github.com/helalaou/aerotizen/commit/24e14519bc527df31e14583ab1cd4ede4e74845d))

## [2.5.0](https://github.com/helalaou/aerotizen/compare/cli-v2.4.0...cli-v2.5.0) (2026-10-29)


### Features

* **launcher:** add opt-in Continue Watching ([#62](https://github.com/helalaou/aerotizen/issues/62)) ([5314580](https://github.com/helalaou/aerotizen/commit/5314580d943cc91a25ff41da287fbbd0646f4f00))
* **launcher:** add optional dynamic weather wallpapers ([#35](https://github.com/helalaou/aerotizen/issues/35)) ([c4b649b](https://github.com/helalaou/aerotizen/commit/c4b649b4fa22a43e19842f0f6d52acdfa69cc1d3))


### Bug Fixes

* **cli:** allow launcher boot backup changes during Home apply ([#79](https://github.com/helalaou/aerotizen/issues/79)) ([66ef53c](https://github.com/helalaou/aerotizen/commit/66ef53c5298df353c43efcabf57fe3c23a6ec564))
* **release:** include local weather wallpapers and provenance in WGT ([#74](https://github.com/helalaou/aerotizen/issues/74)) ([d4ea6d2](https://github.com/helalaou/aerotizen/commit/d4ea6d27357cc68fc22f7bfe77cb24285e6d3527))
* **weather:** refresh cached forecasts missing current solar data ([#72](https://github.com/helalaou/aerotizen/issues/72)) ([47a5911](https://github.com/helalaou/aerotizen/commit/47a5911b15a785eee67bc886b2f6474f46aaaff4))


### Documentation

* add newly reported TVs to the tested list ([#86](https://github.com/helalaou/aerotizen/issues/86)) ([b87cf6d](https://github.com/helalaou/aerotizen/commit/b87cf6d9a4613c1a24b104b983955af24a674261))
* update contributors ([#87](https://github.com/helalaou/aerotizen/issues/87)) ([a2dae26](https://github.com/helalaou/aerotizen/commit/a2dae26873cf823b9d4cbe1606b77f6de8f43e46))

## [2.4.0](https://github.com/helalaou/aerotizen/compare/cli-v2.3.0...cli-v2.4.0) (2026-10-27)


### Features

* **cli:** add PC-managed native Home and boot recovery ([#49](https://github.com/helalaou/aerotizen/issues/49)) ([30343c9](https://github.com/helalaou/aerotizen/commit/30343c9d8a77910fc8081b2f253ccb2e5d7d3857))
* **launcher:** preserve native Samsung and Cobalt handoffs ([#64](https://github.com/helalaou/aerotizen/issues/64)) ([7be8a27](https://github.com/helalaou/aerotizen/commit/7be8a2767d213e6f09d9e75b42d646a9a999147b))


### Bug Fixes

* **cli:** uninstall by app ID, add an uninstall command, and fix the inspect race ([#58](https://github.com/helalaou/aerotizen/issues/58)) ([e23b6c6](https://github.com/helalaou/aerotizen/commit/e23b6c669031bcc8763d31d6d841b3ff7f30b03f))


### Documentation

* add the CU7000 and Frame LS03A, plus Developer Mode and autorun tips ([#53](https://github.com/helalaou/aerotizen/issues/53)) ([9bfee5c](https://github.com/helalaou/aerotizen/commit/9bfee5c8feebf1621a9b0d35a0fda7bdc9fc8cd1))
* add the Q7F, AU7172 and AU8000 to the tested TVs ([#66](https://github.com/helalaou/aerotizen/issues/66)) ([5caee78](https://github.com/helalaou/aerotizen/commit/5caee7885f0b828b114279b6916236ac789702ca))
* add the S95B OLED to the tested TVs ([#45](https://github.com/helalaou/aerotizen/issues/45)) ([029b2a9](https://github.com/helalaou/aerotizen/commit/029b2a97d00e63c25328ddc151da32d4476e06ff))
* keep the README contributor list up to date automatically ([#54](https://github.com/helalaou/aerotizen/issues/54)) ([fe85480](https://github.com/helalaou/aerotizen/commit/fe85480521fbefe4f2a6d43064011f273e845439))
* list every contributor by name and photo in the README ([#41](https://github.com/helalaou/aerotizen/issues/41)) ([a14c631](https://github.com/helalaou/aerotizen/commit/a14c631a6694cafc439a98ab5cb64627461480a3))
* refresh README screenshots from a real TV ([#55](https://github.com/helalaou/aerotizen/issues/55)) ([29ed9a8](https://github.com/helalaou/aerotizen/commit/29ed9a839a79a6a964128fcda04a92e9b224225b))

## [2.3.0](https://github.com/helalaou/aerotizen/compare/cli-v2.2.0...cli-v2.3.0) (2026-10-25)


### Features

* **launcher:** migrate Settings to Preact and TypeScript ([#36](https://github.com/helalaou/aerotizen/issues/36)) ([27c0919](https://github.com/helalaou/aerotizen/commit/27c09193035955a1e39c5da71619743655ae22f4))

## [2.2.0](https://github.com/helalaou/aerotizen/compare/cli-v2.1.0...cli-v2.2.0) (2026-10-23)


### Features

* release CLI and launcher independently ([#23](https://github.com/helalaou/aerotizen/issues/23)) ([c73293b](https://github.com/helalaou/aerotizen/commit/c73293b3ceb8a8721fa85e95adaba8136fab22ec))

## CLI changelog

CLI releases use `cli-vX.Y.Z` tags. Release Please adds new entries here.
For the earlier combined release history, see [CHANGELOG.md](../CHANGELOG.md).
