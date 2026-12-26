const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { translateEnglish } = require("./helpers/translate_english.cjs");
const { createSamsungContinueWatchingProvider } = loadTypeScript(
  "launcher/src/platform/tizen/createSamsungContinueWatchingProvider.ts",
);
const prefix = "http://samsung.com/tv/metadata/";
const source = { id: "video", name: "Video", storeIds: ["123"] };
const item = { sourceId: "video", title: "Episode", payload: '{"route":"episode://1","unicode":"é"}' };
const plain = (value) => JSON.parse(JSON.stringify(value));

function harness(options = {}) {
  const requests = [],
    launches = [],
    watches = [],
    toasts = [],
    metadataReads = [];
  const metadata = new Map();
  const runtime = {
    config: { HIDDEN_APPS: /service|hidden/ },
    catalog: { storeIds: (id) => (id === "video" ? options.storeIds || source.storeIds : []) },
    tiles: { shortName: (name) => name.replace(/ - .*/, "") },
    homewatch: { watch: (id) => watches.push(id) },
    tizen: {
      application: {
        getAppMetaData(id) {
          metadataReads.push(id);
          const value = metadata.get(id);
          if (value instanceof Error) throw value;
          return value || [];
        },
        launchAppControl(control, id, done, failed) {
          launches.push({ control: plain(control), id, failed });
        },
      },
      ApplicationControl: function (operation, uri, mime, category, data) {
        Object.assign(this, { operation, data });
      },
      ApplicationControlData: function (key, values) {
        Object.assign(this, { key, value: values });
      },
    },
    translate: translateEnglish,
    toast: (message) => toasts.push(message),
  };
  class Request {
    constructor() {
      requests.push(this);
    }
    open(method, url, async) {
      Object.assign(this, { method, url, async });
    }
    setRequestHeader(key, value) {
      this.header = [key, value];
    }
    send() {
      this.sent = true;
    }
    abort() {
      this.aborted = true;
      if (!options.silentAbort) this.onabort?.();
      if (options.abortThrows) throw new Error("abort failed");
    }
  }
  const provider = createSamsungContinueWatchingProvider({
    catalog: runtime.catalog,
    runtime,
    createRequest: () => new Request(),
    now: () => 1000,
  });
  return {
    provider,
    runtime,
    requests,
    launches,
    watches,
    toasts,
    metadata,
    metadataReads,
    respond(index, text, status = 200) {
      const request = requests[index];
      Object.assign(request, { status, responseText: text });
      request.onload();
    },
  };
}

test(`hidden companion metadata, exact identities, preferred foreground app and status match`, () => {
  const h = harness();
  h.metadata.set("hidden.service", [{ key: prefix + "use.continue_watching", value: "bg_service" }]);
  h.metadata.set("unmapped", [{ key: prefix + "app_support_continue_watching", value: "true" }]);
  h.metadata.set("preview", [{ key: prefix + "use.preview", value: "true" }]);
  h.metadata.set("denied", new Error("metadata denied"));
  const inventory = Object.freeze(
    [
      { id: "alias", packageId: "shared", name: "Alias" },
      { id: "hidden.service", packageId: "shared", show: false },
      { id: "video", packageId: "shared", name: "Video - offers", iconPath: "icon.png" },
      { id: "unmapped", packageId: "unknown", name: "Video" },
      { id: "preview", name: "Preview" },
      { id: "denied", name: "Denied" },
    ].map(Object.freeze),
  );
  const discovered = h.provider.discover(inventory);
  assert.deepEqual(plain(discovered), [
    { ...source, icon: "icon.png", status: "Not selected" },
    { id: "unmapped", name: "Video", icon: "", storeIds: [], status: "App ID unavailable" },
  ]);
  let failed;
  h.provider.read(discovered[1], (error) => {
    failed = error;
  });
  assert.equal(failed, true);
  assert.equal(h.requests.length, 0, "a source without store IDs never sends a feed request");
  assert.deepEqual(
    h.metadataReads,
    ["alias", "hidden.service", "unmapped", "preview", "denied"],
    "reading stops at the first supported app in a package",
  );
});

test("repeat discovery reads only new, removed-and-returned or previously denied apps", () => {
  const h = harness();
  const supported = [{ key: prefix + "app_support_continue_watching", value: "true" }];
  const video = { id: "video", name: "Video" };
  const background = { id: "background", packageId: "system", name: "Background", show: false };
  const denied = { id: "denied", name: "Denied" };
  h.metadata.set("video", supported);
  h.metadata.set("denied", new Error("metadata denied"));
  const ids = (inventory) => {
    h.metadataReads.length = 0;
    return h.provider.discover(inventory).map(({ id }) => id);
  };
  assert.deepEqual(ids([video, background, denied]), ["video"]);
  assert.deepEqual(h.metadataReads, ["video", "denied"], "packages without a visible app are never read");

  h.metadata.set("denied", supported);
  assert.deepEqual(ids([video, background, denied]), ["video", "denied"]);
  assert.deepEqual(h.metadataReads, ["denied"], "a denied read is tried again");

  assert.deepEqual(ids([denied]), ["denied"]);
  assert.deepEqual(h.metadataReads, []);
  h.metadata.set("video", []);
  assert.deepEqual(ids([video, denied]), ["denied"]);
  assert.deepEqual(h.metadataReads, ["video"], "a reinstalled app is read again");
});

test("an app update or reinstall is read again on the next discovery", () => {
  const h = harness();
  const supported = [{ key: prefix + "app_support_continue_watching", value: "true" }];
  const discover = (version, installTimeMs) => {
    h.metadataReads.length = 0;
    return h.provider.discover([{ id: "video", name: "Video", version, installTimeMs }]).map(({ id }) => id);
  };
  assert.deepEqual(discover("1"), []);
  h.metadata.set("video", supported);
  assert.deepEqual(discover("1"), []);
  assert.deepEqual(h.metadataReads, [], "an unchanged version keeps its result");
  assert.deepEqual(discover("2"), ["video"], "an update can add support");
  assert.deepEqual(h.metadataReads, ["video"]);
  assert.deepEqual(discover("2"), ["video"]);
  assert.deepEqual(h.metadataReads, []);

  h.metadata.set("video", new Error("metadata denied"));
  assert.deepEqual(discover("3", 3_000), [], "a denied read does not fall back to the old version");
  h.metadata.set("video", []);
  assert.deepEqual(discover("3", 3_000), [], "an update can remove support");
  assert.deepEqual(h.metadataReads, ["video"]);

  h.metadata.set("video", supported);
  assert.deepEqual(discover("3", 4_000), ["video"], "a same-version reinstall can add support");
  assert.deepEqual(h.metadataReads, ["video"]);
  assert.deepEqual(discover("3", 4_000), ["video"]);
  assert.deepEqual(h.metadataReads, [], "an unchanged install time keeps its result");
});

test("known support settles a package before a denied companion is read again", () => {
  const h = harness();
  const inventory = [
    { id: "hidden.service", packageId: "shared", show: false },
    { id: "video", packageId: "shared", name: "Video" },
  ];
  h.metadata.set("hidden.service", new Error("metadata denied"));
  h.metadata.set("video", [{ key: prefix + "app_support_continue_watching", value: "true" }]);
  const ids = () => h.provider.discover(inventory).map(({ id }) => id);
  assert.deepEqual(ids(), ["video"]);
  assert.deepEqual(h.metadataReads, ["hidden.service", "video"]);
  assert.deepEqual(ids(), ["video"]);
  assert.deepEqual(h.metadataReads, ["hidden.service", "video"], "repeat discovery makes no metadata call");
});

test(`every request keeps the URL, app_id header, timeout and unique cache buster`, () => {
  const h = harness(),
    replies = [];
  h.provider.read(source, (...reply) => replies.push(reply));
  h.provider.read({ ...source, storeIds: ["456"] }, () => {});
  h.provider.read(source, () => {});
  const urls = h.requests.map((request) => {
    assert.equal(request.method, "GET");
    assert.equal(request.async, true);
    assert.equal(request.timeout, 5000);
    assert.equal(request.sent, true);
    const url = new URL(request.url);
    assert.equal(url.origin, "http://localhost:9013");
    assert.equal(url.searchParams.get("module"), "EBHelper");
    assert.equal(url.searchParams.get("func"), "GetItems");
    return url.searchParams.get("_aerotizen");
  });
  assert.deepEqual(urls, ["123-1000-1", "456-1000-2", "123-1000-3"]);
  assert.deepEqual(
    h.requests.map((request) => request.header),
    [
      ["app_id", "123"],
      ["app_id", "456"],
      ["app_id", "123"],
    ],
  );
  const data = [{ content_id: "episode", payload: item.payload }];
  h.respond(0, JSON.stringify(data));
  h.requests[0].onerror();
  assert.deepEqual(plain(replies), [[false, data]], "a request settles only once");
});

// Seen on a 2025 Neo QLED (Tizen 9, Brazil): Spotify reports another store ID than the catalogue's
// first one, and EBHelper answers an unknown app_id with an empty list rather than an error (#402).
test("an empty feed falls through to alternate store IDs in order, and items or errors stop the search", () => {
  const h = harness({ storeIds: ["123", "456", "789"] });
  const inventory = [{ id: "video", name: "Video" }];
  h.metadata.set("video", [{ key: prefix + "app_support_continue_watching", value: "true" }]);
  const [discovered] = plain(h.provider.discover(inventory));
  assert.deepEqual(discovered.storeIds, ["123", "456", "789"]);

  const replies = [];
  const data = [{ app_id: "456", content_id: "episode", payload: item.payload }];
  h.provider.read(discovered, (...reply) => replies.push(reply));
  h.respond(0, "[]");
  h.respond(1, JSON.stringify(data));
  assert.deepEqual(
    h.requests.map((request) => request.header[1]),
    ["123", "456"],
    "the next ID is not read once one has items",
  );
  assert.deepEqual(plain(replies), [[false, data]]);

  h.provider.read(discovered, (...reply) => replies.push(reply));
  h.respond(2, "[]", 500);
  assert.equal(h.requests.length, 3, "a failed read is reported for retry instead of trying another ID");
  assert.equal(replies.at(-1)[0], true);

  h.provider.read(discovered, (...reply) => replies.push(reply));
  h.respond(3, "[]");
  h.respond(4, "[]");
  h.respond(5, "[]");
  assert.equal(h.requests.length, 6);
  assert.deepEqual(plain(replies.at(-1)), [false, []]);

  h.provider.read(discovered, (...reply) => replies.push(reply));
  h.respond(6, "[]");
  h.provider.cancel();
  assert.equal(h.requests.length, 8);
  assert.equal(h.requests[7].aborted, true);
  assert.equal(replies.at(-1)[0], true, "cancelling an alternate read settles the original reply once");
  assert.equal(replies.length, 4);
});

test("a null feed counts as empty and falls through to the next store ID", () => {
  const h = harness({ storeIds: ["123", "456"] });
  h.metadata.set("video", [{ key: prefix + "app_support_continue_watching", value: "true" }]);
  const [discovered] = plain(h.provider.discover([{ id: "video", name: "Video" }]));
  const replies = [];
  const data = [{ app_id: "456", content_id: "episode", payload: item.payload }];
  h.provider.read(discovered, (...reply) => replies.push(reply));
  h.respond(0, "null\n");
  h.respond(1, JSON.stringify(data));
  assert.deepEqual(plain(replies), [[false, data]]);

  h.provider.read(discovered, (...reply) => replies.push(reply));
  h.respond(2, "null");
  h.respond(3, "null");
  assert.deepEqual(plain(replies.at(-1)), [false, []], "a null feed on the last ID is an empty feed, not an error");
});

test(`HTTP, malformed, oversized and timeout failures remain isolated`, () => {
  const h = harness(),
    results = [];
  for (const [text, status] of [
    ["[]", 500],
    ["not json", 200],
    ["{}", 200],
    ["x".repeat(2000001), 200],
  ]) {
    h.provider.read(source, (error) => results.push(error));
    h.respond(h.requests.length - 1, text, status);
  }
  h.provider.read(source, (error) => results.push(error));
  h.requests.at(-1).ontimeout();
  h.requests.at(-1).onerror();
  assert.deepEqual(results, [true, true, true, true, true]);
  h.provider.read(source, (error, data) => results.push([error, data]));
  h.respond(h.requests.length - 1, "[]");
  assert.deepEqual(plain(results.at(-1)), [false, []]);
});

test(`native launch preserves payload and watcher fallback`, () => {
  const h = harness();
  h.provider.open(item);
  assert.deepEqual(h.watches, [item.sourceId]);
  assert.deepEqual(h.launches[0].control, {
    operation: "http://tizen.org/appcontrol/operation/view",
    data: [{ key: "PAYLOAD", value: [JSON.stringify({ values: item.payload })] }],
  });
  assert.equal(h.launches[0].id, item.sourceId);
  h.launches[0].failed({ cancelled: true });
  assert.deepEqual(h.toasts, []);
  h.launches[0].failed({ name: "Denied" });
  assert.deepEqual(h.toasts, ["Could not open Episode"]);
});

test("cancellation settles silent or throwing aborts and rejects late delivery without disabling future reads", () => {
  const h = harness({ silentAbort: true, abortThrows: true }),
    replies = [];
  h.provider.read(source, (error) => replies.push(error));
  h.provider.read(source, (error) => replies.push(error));
  h.provider.cancel();
  h.provider.cancel();
  assert.ok(h.requests.every((request) => request.aborted));
  h.respond(0, "[]");
  h.respond(1, "[]");
  assert.deepEqual(replies, [true, true]);
  h.provider.read(source, (error) => replies.push(error));
  h.respond(2, "[]");
  assert.deepEqual(replies, [true, true, false]);
});

test("feed cancellation during an acknowledged native handoff still permits the launch", () => {
  const h = harness();
  let ready;
  h.runtime.homewatch.prepareAppLaunch = (_, done) => {
    ready = done;
  };
  h.provider.open(item);
  h.provider.cancel();
  assert.equal(h.launches.length, 0);
  ready();
  ready();
  assert.equal(h.launches.length, 1);
  assert.deepEqual(h.watches, []);
});

test("disposal cancels transport and suppresses later metadata reads, handoffs and failures", () => {
  const h = harness();
  let ready;
  h.runtime.homewatch.prepareAppLaunch = (_, done) => {
    ready = done;
  };
  h.provider.read(source, () => {});
  h.provider.open(item);
  h.provider.dispose();
  h.provider.dispose();
  ready();
  h.respond(0, "[]");
  h.provider.open(item);
  assert.deepEqual(h.provider.discover([{ id: "video", name: "Video" }]), []);
  h.provider.read(source, (error) => assert.equal(error, true));
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].aborted, true);
  assert.equal(h.launches.length, 0);
  assert.equal(h.metadataReads.length, 0);
  assert.deepEqual(h.toasts, []);
});
