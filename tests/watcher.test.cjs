"use strict";
// Watcher integration tests. All clocks, Art replies and HTTP requests are local mocks.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const url = require("node:url");
const { EventEmitter } = require("node:events");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { serviceFactory, serviceSource } = require("./helpers/load_service.cjs");
const { createDiagnostics } = loadTypeScript("launcher/src/diagnostics/createDiagnostics.ts");
const { createDiagnosticsPrivacy } = loadTypeScript("launcher/src/diagnostics/createDiagnosticsPrivacy.ts");
const { createDiagnosticsContext } = loadTypeScript("launcher/src/diagnostics/service/createDiagnosticsContext.ts");
const createHomeMode = serviceFactory("home-mode", "launcher/src/service/createHomeMode.ts");
const source = serviceSource("index", "launcher/src/service/index.ts");
const SELF = "DclHome001.Home";

function sessionPreference(session) {
  return {
    exists: () => session.text !== undefined,
    getValue: () => session.text,
    setValue(key, value) {
      session.text = value;
      session.writes = (session.writes || 0) + 1;
    },
  };
}

function harness(options = {}) {
  let clock = 1000000;
  let serial = 0;
  const timers = new Map();
  const requests = [];
  const servers = [];
  const launches = [];
  const artReplies = [];
  const held = new Set();
  const statuses = new Map([[SELF, { running: true, visible: false }]]);
  let capability = options.capability === undefined ? true : options.capability;
  let powerState = "on";
  const replyDelay = options.replyDelay || 0;
  let artOptions;
  let artValue = "unknown";
  const stored = options.stored || new Map();
  let heldStorage;
  let storageRequests = 0;
  const preference = options.noPreference
    ? null
    : {
        exists: (key) => stored.has(key),
        getValue: (key) => stored.get(key),
        setValue(key, value) {
          if (options.failStorage) throw new Error("storage failed");
          stored.set(key, value);
        },
      };
  const art = {
    starts: 0,
    stops: 0,
    start() {
      this.starts += 1;
    },
    stop() {
      this.stops += 1;
      artValue = "unknown";
      artOptions.onChange("unknown", "stopped");
    },
    fresh(callback) {
      artReplies.push({ at: clock, callback });
    },
    getState() {
      return { artMode: artValue };
    },
  };
  function timer(fn, delay, interval) {
    const id = ++serial;
    timers.set(id, { at: clock + delay, fn, interval });
    return id;
  }
  function advance(ms) {
    const end = clock + ms;
    let steps = 0;
    for (;;) {
      let selected;
      for (const [id, entry] of timers) {
        if (entry.at <= end && (!selected || entry.at < selected.entry.at)) selected = { id, entry };
      }
      if (!selected) break;
      assert.ok(++steps < 100000, "timer loop must settle");
      clock = selected.entry.at;
      if (selected.entry.interval) selected.entry.at += selected.entry.interval;
      else timers.delete(selected.id);
      selected.entry.fn();
    }
    clock = end;
  }
  function responseFor(path) {
    if (path === "/api/v2/") {
      if (capability === "http-error") return { status: 503, body: {} };
      if (capability === "malformed") return { status: 200, body: { device: {} } };
      if (capability === "bad-metadata") return { status: 200, body: { device: { PowerState: "invalid" } } };
      if (capability === "legacy") return { status: 200, body: { device: { modelName: "Legacy Samsung TV" } } };
      return {
        status: 200,
        body: {
          device:
            capability === "missing"
              ? { PowerState: powerState }
              : { FrameTVSupport: capability, PowerState: powerState },
        },
      };
    }
    const id = decodeURIComponent(path.slice("/api/v2/applications/".length));
    if (statuses.get(id) === "error") return { status: 500, body: {} };
    return statuses.has(id) ? { status: 200, body: statuses.get(id) } : { status: 404, body: {} };
  }
  function respond(item, response = responseFor(item.options.path)) {
    const res = new EventEmitter();
    res.statusCode = response.status;
    item.callback(res);
    res.emit("data", typeof response.body === "string" ? response.body : JSON.stringify(response.body));
    res.emit("end");
    item.replied = true;
  }
  const http = {
    get(options, callback) {
      const req = new EventEmitter();
      const item = { options, callback, req, replied: false };
      req.destroy = () => {
        item.destroyed = true;
      };
      requests.push(item);
      if (!held.has(options.path)) timer(() => respond(item), replyDelay, 0);
      return req;
    },
    createServer(handler) {
      const server = new EventEmitter();
      server.handler = handler;
      server.listen = (port, host) => {
        server.port = port;
        server.host = host;
        if (options.portInUse) server.emit("error", Object.assign(new Error("in use"), { code: "EADDRINUSE" }));
        else if (options.listensLate) timer(() => server.emit("listening"), 0, 0);
        else server.emit("listening");
      };
      server.close = () => {
        server.closed = true;
      };
      servers.push(server);
      return server;
    },
  };
  const context = {
    module: { exports: {} },
    Symbol: undefined,
    Map: undefined,
    Set: undefined,
    Promise: undefined,
    performance: undefined,
    require(name) {
      if (name === "./protocol") return loadTypeScript("launcher/src/service/protocol.ts");
      if (name === "./watchSession") return loadTypeScript("launcher/src/service/watchSession.ts");
      if (name === "fs")
        return {
          readFileSync(path) {
            assert.equal(path, "/proc/sys/kernel/random/boot_id");
            if (options.boot === null) throw new Error("denied");
            return (options.boot || "boot-1") + "\n";
          },
        };
      if (name === "os") return { uptime: () => options.uptime || 0 };
      if (name === "http") return http;
      if (name === "./diagnostics")
        return {
          createDiagnostics: (kind) => createDiagnostics(kind, { later: (fn, ms) => timer(fn, ms, 0) }),
        };
      if (name === "./diagnostics-context")
        return () =>
          createDiagnosticsContext({
            privacy: createDiagnosticsPrivacy(),
            arch: process.arch,
            read: (done) => done(null, "VERSION_ID=9.0.0\nBUILD_ID=test"),
          });
      if (name === "./diagnostics-store") return (tz, ready) => ready(options.diagnosticsStorage || null);
      if (name === "./ip-control") {
        if (options.ipControlLoadError) throw options.ipControlLoadError;
        return () => {};
      }
      if (name === "./artmode")
        return (config) => {
          artOptions = config;
          return art;
        };
      if (name === "./home-mode") return createHomeMode;
      if (name === "./home-store")
        return (tz, ready) => {
          const request = ++storageRequests;
          heldStorage = () => {
            // Samsung's toURI() on Tizen 5.5 calls Object.values, and storage fails to open without it.
            const opens = vm.runInContext('!!Object.values && Object.values({ a: "b" })[0] === "b"', context);
            ready(opens ? preference : null, !opens || !!options.storageReadFailed, () =>
              sessionPreference(options.session || {}),
            );
          };
          if (options.answersLastStorageRequest) {
            timer(() => request === storageRequests && heldStorage(), 0, 0);
          } else if (!options.holdStorage) heldStorage();
        };
      if (name === "url") return url;
      throw new Error("Unexpected require: " + name);
    },
    Date: { now: () => clock },
    setTimeout: (fn, ms) => timer(fn, ms, 0),
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => timer(fn, ms, ms),
    clearInterval: (id) => timers.delete(id),
    tizen: {
      preference,
      application: {
        launch(id, success) {
          launches.push({ at: clock, id });
          statuses.set(SELF, { running: true, visible: true });
          if (success) success();
        },
        ...(options.contexts && {
          getAppsContext(success) {
            const list = options.contexts.map((entry) => ({ appId: entry.split("#")[0], id: entry.split("#")[1] }));
            timer(() => options.contexts.silent || success(list), options.contexts.delay || 0, 0);
          },
        }),
      },
    },
  };
  context.exports = context.module.exports;
  vm.createContext(context);
  if (options.node4) vm.runInContext("delete Object.values", context);
  vm.runInContext(source, context, { filename: "watcher.js" });
  function control(path = "/", headers) {
    let body;
    servers[0].handler(
      { method: "GET", url: path, headers },
      {
        writeHead() {},
        end(value) {
          body = JSON.parse(value);
        },
      },
    );
    return body;
  }
  function post(body, overrides = {}) {
    const req = new EventEmitter();
    Object.assign(
      req,
      {
        method: "POST",
        url: "/control/home",
        headers: { "content-type": "application/json", "x-aerotizen-home": "1" },
      },
      overrides,
    );
    let code, value;
    servers[0].handler(req, {
      writeHead(status) {
        code = status;
      },
      end(data) {
        value = JSON.parse(data);
      },
    });
    req.emit("data", typeof body === "string" ? body : JSON.stringify(body));
    req.emit("end");
    return { code, value };
  }
  function handoff(mode, token = "a".repeat(32)) {
    const current = control().homeControl;
    return post({
      expected_mode: current.mode,
      expected_transaction: current.transaction,
      expected_baseline_sha256: current.baseline_sha256,
      mode,
      transaction: mode === "watcher" ? null : token,
      baseline_sha256: mode === "watcher" ? null : "b".repeat(64),
    });
  }
  return {
    api: context.module.exports,
    art,
    artReplies,
    requests,
    servers,
    launches,
    statuses,
    advance,
    control,
    post,
    handoff,
    stored,
    state: () => control(),
    setArt(value, reason = "mock reply") {
      artValue = value;
      artOptions.onChange(value, reason);
    },
    answerArt(value) {
      assert.ok(artReplies.length, "a fresh Art query must exist");
      const waiter = artReplies.shift();
      artValue = value;
      artOptions.onChange(value, "matching-reply");
      waiter.callback(value);
    },
    hold(id) {
      held.add("/api/v2/applications/" + encodeURIComponent(id));
    },
    release(id) {
      held.delete("/api/v2/applications/" + encodeURIComponent(id));
    },
    releaseStorage() {
      heldStorage();
    },
    pendingRequest(id) {
      const path = "/api/v2/applications/" + encodeURIComponent(id);
      return requests.find((item) => item.options.path === path && !item.replied);
    },
    respond,
    setCapability(value) {
      capability = value;
    },
    setPowerState(value) {
      powerState = value;
    },
    now: () => clock,
  };
}

function ready(options) {
  const h = harness(options);
  h.api.onStart();
  h.advance(0);
  h.setArt("off");
  return h;
}
function candidate(h) {
  h.advance(4500);
  assert.equal(h.artReplies.length, 1, "stable hidden Home requests a fresh Art read");
  assert.equal(h.launches.length, 0);
}
function passFirst(h) {
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.artReplies.length, 1, "app recheck requires another fresh Art read");
}
const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

test("Home reclaim requires hidden debounce, two fresh off replies and app rechecks", () => {
  const h = ready();
  h.advance(3299);
  assert.equal(h.artReplies.length, 0);
  h.advance(1);
  assert.equal(h.launches.length, 0);
  passFirst(h);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1);
  assert.equal(h.launches[0].id, SELF);
  assert.equal(h.state().guard.launchCalls, 1);
});

test("Art on and unknown prevent startup and normal reclaim", () => {
  for (const value of ["on", "unknown"]) {
    const h = ready();
    h.setArt(value);
    h.advance(12000);
    assert.equal(h.launches.length, 0);
    assert.equal(h.artReplies.length, 0);
    assert.ok(h.state().heartbeats > 30);
  }
});

test("cached off without a matching fresh reply never launches", () => {
  const h = ready();
  candidate(h);
  h.advance(15000);
  assert.equal(h.launches.length, 0);
  assert.ok(h.state().guard.history.some((item) => item.detail === "guard deadline"));
});

test("Art on invalidates either fresh check, including a later stale off callback", () => {
  for (const finalStage of [false, true]) {
    const h = ready();
    candidate(h);
    if (finalStage) passFirst(h);
    h.setArt("on");
    h.answerArt("off");
    h.advance(200);
    assert.equal(h.launches.length, 0);
    assert.equal(h.state().guard.pending, null);
  }
});

test("leave, watch, home and app inventory changes cancel a pending relaunch", () => {
  for (const path of ["/leave", "/watch?id=AppB", "/home", "/apps?ids=AppB"]) {
    const h = ready();
    candidate(h);
    passFirst(h);
    h.control(path);
    h.answerArt("off");
    assert.equal(h.launches.length, 0, path);
    assert.equal(h.state().guard.pending, null, path);
    if (path === "/leave") {
      h.advance(15000);
      assert.equal(h.launches.length, 0);
      assert.equal(h.state().leaving, true);
    }
  }
});

test("final recheck stands aside when an app becomes visible or newly running", () => {
  for (const visible of [true, false]) {
    const h = ready();
    h.statuses.set("AppB", { running: false, visible: false });
    h.control("/apps?ids=AppB");
    candidate(h);
    h.statuses.set("AppB", { running: true, visible });
    h.answerArt("off");
    h.advance(0);
    assert.equal(h.launches.length, 0);
    assert.equal(h.artReplies.length, 0);
    assert.equal(h.state().watched, "AppB");
  }
});

test("Art change while SELF recheck is outstanding invalidates the late response", () => {
  const h = ready();
  candidate(h);
  h.hold(SELF);
  h.answerArt("off");
  const req = h.pendingRequest(SELF);
  assert.ok(req);
  h.setArt("on");
  h.respond(req);
  h.advance(0);
  assert.equal(h.launches.length, 0);
  assert.equal(h.artReplies.length, 0);
});

test("Art exit restarts the hidden time, but doesn't wait for an app the launcher opened", () => {
  const h = ready();
  h.setArt("on");
  h.advance(12000);
  h.setArt("off");
  h.advance(299);
  assert.equal(h.launches.length, 0);
  assert.equal(h.artReplies.length, 0);
  h.advance(601);
  assert.equal(h.artReplies.length, 1);
  passFirst(h);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1);
});

test("malformed or unavailable capability blocks instead of assuming Art is unsupported", () => {
  for (const capability of ["malformed", "bad-metadata", "http-error", null, "yes"]) {
    const h = harness({ capability });
    h.api.onStart();
    h.advance(12000);
    assert.equal(h.launches.length, 0);
    assert.equal(h.art.starts, 0);
    assert.equal(h.state().guard.capability, "unknown");
  }
});

test("non-Frame and valid older APIs skip Art checks without starting its client", () => {
  for (const capability of [false, "false", "missing", "legacy"]) {
    const h = harness({ capability });
    h.api.onStart();
    h.advance(5000);
    assert.equal(h.launches.length, 1);
    assert.equal(h.art.starts, 0);
    assert.equal(h.artReplies.length, 0);
    assert.equal(
      h.state().guard.capability,
      capability === false || capability === "false" ? "non-frame" : "not-advertised",
    );
  }
});

test("both supported Frame flag formats require the Art client and block until a fresh status", () => {
  for (const capability of [true, "true"]) {
    const h = harness({ capability });
    h.api.onStart();
    h.advance(12000);
    assert.equal(h.state().guard.capability, "frame");
    assert.equal(h.art.starts, 1);
    assert.equal(h.launches.length, 0);
  }
});

test("failed app checks and late responses cannot authorize a relaunch", () => {
  const h = ready();
  candidate(h);
  h.hold(SELF);
  h.answerArt("off");
  const req = h.pendingRequest(SELF);
  h.advance(1600);
  assert.equal(h.launches.length, 0);
  h.respond(req);
  h.advance(0);
  assert.equal(h.launches.length, 0);
  assert.equal(h.artReplies.length, 0);
});

test("watch change cancels a scan and an unavailable HbbTV host is not reclaimed", () => {
  const h = ready();
  h.statuses.set("AppA", { running: true, visible: true });
  h.control("/watch?id=AppA");
  h.advance(4500);
  assert.equal(h.state().seen, true);
  h.statuses.set("AppA", { running: true, visible: false });
  h.hold("AppA");
  h.advance(300);
  const req = h.pendingRequest("AppA");
  assert.ok(req);
  h.control("/watch?id=org.tizen.hbbtv");
  h.respond(req);
  h.advance(12000);
  assert.equal(h.launches.length, 0);
  assert.equal(h.state().watched, "org.tizen.hbbtv");
  assert.equal(h.artReplies.length, 0);
});

test("watched app disappearance needs debounce and the same double Art guard", () => {
  const h = ready();
  h.statuses.set("AppA", { running: true, visible: true });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.advance(4500);
  assert.equal(h.state().seen, true);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(300);
  assert.equal(h.artReplies.length, 1, "the first Art read starts at once");
  h.answerArt("off");
  h.advance(49);
  assert.equal(h.artReplies.length, 0, "the last Art read waits for Art Mode to report");
  h.advance(151);
  assert.equal(h.artReplies.length, 1);
  assert.equal(h.launches.length, 0);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1);
});

// A Frame with AppA on screen, opened from the launcher.
function watchingOnFrame() {
  const h = ready();
  h.statuses.set("AppA", { running: true, visible: true });
  h.control("/apps?ids=AppA,AppB");
  h.control("/watch?id=AppA");
  h.advance(4500);
  assert.equal(h.state().seen, true);
  return h;
}

test("a Frame leaves an app alone when it hides for a moment", () => {
  for (const hidden of [50, 150]) {
    const h = watchingOnFrame();
    h.statuses.set("AppA", { running: true, visible: false });
    while (!h.artReplies.length) h.advance(10);
    h.answerArt("off");
    h.advance(hidden);
    h.statuses.set("AppA", { running: true, visible: true });
    for (let step = 0; step < 500; step += 1) {
      h.advance(10);
      if (h.artReplies.length) h.answerArt("off");
    }
    assert.equal(h.launches.length, 0, hidden + " ms");
    assert.equal(h.state().watched, "AppA");
  }
});

test("a late Art Mode reply after Home does not start the wait over", () => {
  const h = watchingOnFrame();
  h.statuses.set("AppA", { running: true, visible: false });
  while (!h.artReplies.length) h.advance(10);
  h.artReplies.shift();
  h.setArt("unknown", "reply-timeout");
  h.advance(300);
  assert.equal(h.launches.length, 0);
  h.setArt("off");
  for (let step = 0; step < 60; step += 1) {
    h.advance(10);
    if (h.artReplies.length) h.answerArt("off");
  }
  assert.equal(h.launches.length, 1, "returns within 600 ms");
});

test("Art Mode reported after the app disappears stops the return to Home", () => {
  for (const delay of [0, 100, 250]) {
    const h = watchingOnFrame();
    h.statuses.set("AppA", { running: true, visible: false });
    while (!h.artReplies.length) h.advance(10);
    h.answerArt("off");
    h.advance(delay);
    h.setArt("on");
    while (h.artReplies.length) h.answerArt("on");
    h.advance(12000);
    assert.equal(h.launches.length, 0, delay + " ms");
  }
});

// Asks which apps the service requests while `run` is running.
function askedDuring(h, run) {
  const before = h.requests.length;
  run();
  return new Set(
    h.requests
      .slice(before)
      .map((item) => item.options.path.split("/").pop())
      .filter((id) => /^App/.test(id)),
  );
}

test("only apps with a process are asked for their status, until the TV lists a new one", () => {
  const contexts = [SELF + "#1", "native.a#2"];
  const h = harness({ contexts, capability: false });
  h.api.onStart();
  h.advance(3000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.control("/apps?ids=AppA,AppB,AppC");
  const all = ["AppA", "AppB", "AppC"];
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], all, "the first inventory asks for every app");
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], all, "an app may not report itself as running yet");
  h.advance(6000);
  assert.deepEqual([...askedDuring(h, () => h.advance(12000))], ["AppA"]);
  contexts.push("native.b#3");
  h.statuses.set("AppB", { running: true, visible: false });
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], all, "a new process");
  h.advance(12000);
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], ["AppA", "AppB"]);
  assert.deepEqual({ ...h.state().running }, { AppA: true, AppB: true, AppC: false });
  contexts.pop();
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], ["AppA", "AppB"], "a process that ended");
  contexts.push("native.b#4");
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], all, "an app that started again");
  h.advance(12000);
  assert.deepEqual([...askedDuring(h, () => h.advance(60000))], all, "every app now and then");
  contexts.shift();
  assert.deepEqual([...askedDuring(h, () => h.advance(6000))], all, "a list that leaves out the launcher");
  contexts.unshift(SELF + "#1");
  h.advance(20000);
  contexts.silent = true;
  assert.deepEqual([...askedDuring(h, () => h.advance(7000))], all, "a list that never comes");
});

test("an app that takes over the screen is left alone when only running apps are asked", () => {
  for (const started of [false, true]) {
    const contexts = [SELF + "#1"];
    const h = harness({ contexts });
    h.api.onStart();
    h.advance(0);
    h.setArt("off");
    h.statuses.set(SELF, { running: true, visible: true });
    h.statuses.set("AppB", { running: !started, visible: false });
    h.control("/apps?ids=AppA,AppB,AppC");
    h.advance(6000);
    h.control("/watch?id=AppA");
    h.statuses.set(SELF, { running: true, visible: false });
    h.statuses.set("AppA", { running: true, visible: true });
    h.advance(12000);
    assert.equal(h.state().seen, true);
    if (started) contexts.push("native.b#2");
    h.statuses.set("AppA", { running: true, visible: false });
    h.statuses.set("AppB", { running: true, visible: true });
    for (let step = 0; step < 300; step += 1) {
      h.advance(10);
      if (h.artReplies.length) h.answerArt("off");
    }
    assert.equal(h.launches.length, 0);
    assert.equal(h.state().watched, "AppB");
  }
});

// A Frame with AppB in the background and AppC closed, long enough on AppA to know that.
function knowingRunningApps(contexts, replyDelay = 13) {
  const h = harness({ contexts, replyDelay });
  h.api.onStart();
  h.advance(0);
  h.setArt("off");
  h.statuses.set(SELF, { running: true, visible: true });
  h.statuses.set("AppB", { running: true, visible: false });
  h.control("/apps?ids=AppA,AppB,AppC");
  h.advance(6000);
  h.control("/watch?id=AppA");
  h.statuses.set(SELF, { running: true, visible: false });
  h.statuses.set("AppA", { running: true, visible: true });
  h.advance(30000);
  assert.equal(h.state().seen, true);
  return h;
}

// Presses Home in AppA and returns when AeroTizen opened, in ms, and which apps were asked.
function homeFromAppA(h) {
  const from = h.now();
  const asked = askedDuring(h, () => {
    h.statuses.set("AppA", { running: true, visible: false });
    for (let step = 0; step < 500 && !h.launches.length; step += 1) {
      if (h.artReplies.length) h.answerArt("off");
      h.advance(10);
    }
  });
  return { after: h.launches.length ? h.launches[0].at - from : null, asked: [...asked].sort() };
}

test("Home stays on Samsung Home when the final Art Mode read has no answer", () => {
  for (const [final, launches] of [
    ["unknown", 0],
    ["on", 0],
    ["off", 1],
  ]) {
    const h = watchingOnFrame();
    h.statuses.set("AppA", { running: true, visible: false });
    while (!h.artReplies.length) h.advance(10);
    h.answerArt("off");
    while (!h.artReplies.length) h.advance(10);
    h.answerArt(final);
    h.advance(50);
    assert.equal(h.launches.length, launches, final);
  }
});

test("an app opened from outside in Art Mode is left alone", () => {
  for (const visible of [true, false]) {
    const h = ready();
    h.control("/apps?ids=AppA,AppB");
    h.advance(6000);
    while (h.artReplies.length) h.answerArt("off");
    h.setArt("on");
    h.advance(12000);
    h.launches.length = 0;
    h.statuses.set(SELF, { running: true, visible: false });
    h.statuses.set("AppB", { running: true, visible });
    h.setArt("off");
    for (let step = 0; step < 300; step += 1) {
      h.advance(10);
      if (h.artReplies.length) h.answerArt("off");
    }
    assert.equal(h.launches.length, 0, visible ? "on screen" : "still starting");
    assert.equal(h.state().watched, "AppB");
  }
});

// The launcher on screen on a Frame, long enough that no app was just opened from it.
function launcherOnFrame() {
  const h = harness();
  h.api.onStart();
  h.advance(0);
  h.setArt("off");
  h.statuses.set(SELF, { running: true, visible: true });
  h.control("/apps?ids=AppA,AppB");
  h.advance(12000);
  assert.equal(h.launches.length, 0);
  return h;
}

test("Home on the launcher itself returns at once, after two Art Mode reads", () => {
  const h = launcherOnFrame();
  h.statuses.set(SELF, { running: true, visible: false });
  const from = h.now();
  let reads = 0;
  for (let step = 0; step < 100 && !h.launches.length; step += 1) {
    h.advance(10);
    if (h.artReplies.length) {
      h.answerArt("off");
      reads += 1;
    }
  }
  assert.equal(h.launches.length, 1);
  assert.equal(reads, 2);
  const after = h.launches[0].at - from;
  assert.ok(after >= 200 && after <= 550, "opens after " + after + " ms");
});

test("Home pressed again just after the launcher returned doesn't wait for an app to open", () => {
  for (const [since, longest] of [
    [2100, 550],
    [1000, 1900], // the launcher opens at most every 2 s
  ]) {
    const h = watchingOnFrame();
    const home = () => {
      const from = h.now();
      h.launches.length = 0;
      for (let step = 0; step < 300 && !h.launches.length; step += 1) {
        h.advance(10);
        if (h.artReplies.length) h.answerArt("off");
      }
      assert.equal(h.launches.length, 1);
      return h.launches[0].at - from;
    };
    h.statuses.set("AppA", { running: true, visible: false });
    home();
    h.control("/home");
    h.advance(since);
    h.statuses.set(SELF, { running: true, visible: false });
    const after = home();
    assert.ok(after <= longest, since + " ms later: opens after " + after + " ms");
  }
});

test("a launcher that hides for a moment, for Art Mode or for an app is left alone", () => {
  for (const reason of ["moment", "art", "app"]) {
    const h = launcherOnFrame();
    h.statuses.set(SELF, { running: true, visible: false });
    if (reason === "app") h.statuses.set("AppB", { running: true, visible: true });
    while (!h.artReplies.length) h.advance(10);
    h.answerArt("off");
    h.advance(100);
    if (reason === "moment") h.statuses.set(SELF, { running: true, visible: true });
    for (let step = 0; step < 200; step += 1) {
      h.advance(10);
      if (h.artReplies.length) h.answerArt(reason === "art" ? "on" : "off");
    }
    assert.equal(h.launches.length, 0, reason);
  }
});

test("a slow or missing process list does not hold Home up", () => {
  const contexts = [SELF + "#1", "native.b#2"];
  const quick = homeFromAppA(knowingRunningApps(contexts));
  assert.deepEqual(quick.asked, ["AppA", "AppB"]);
  assert.ok(quick.after <= 400, "opens after " + quick.after + " ms");
  for (const [setting, value] of [
    ["silent", true],
    ["delay", 700],
  ]) {
    const slow = [SELF + "#1", "native.b#2"];
    const h = knowingRunningApps(slow);
    slow[setting] = value;
    const result = homeFromAppA(h);
    assert.deepEqual(result.asked, ["AppA", "AppB", "AppC"], setting + ": the closed apps are asked instead");
    assert.ok(result.after <= 400, setting + ": opens after " + result.after + " ms");
  }
});

test("Home returns on a Frame that needs 0.9 s for each reply and lists no processes", () => {
  const contexts = [SELF + "#1", "native.b#2"];
  const h = knowingRunningApps(contexts, 900);
  contexts.silent = true;
  const { after } = homeFromAppA(h);
  assert.ok(after && after <= 4500, "opens after " + after + " ms");
});

test("an app that starts while the process list is late is still left alone", () => {
  const contexts = [SELF + "#1", "native.b#2"];
  const h = knowingRunningApps(contexts);
  contexts.delay = 700;
  h.statuses.set("AppC", { running: true, visible: true });
  assert.equal(homeFromAppA(h).after, null);
  assert.equal(h.state().watched, "AppC");
});

test("Home from an app waits for both the first Art Mode reply and the app checks", () => {
  const h = watchingOnFrame();
  h.statuses.set("AppA", { running: true, visible: false });
  while (!h.artReplies.length) h.advance(10);
  h.advance(400);
  assert.equal(h.artReplies.length, 1, "the final read is not asked before the first reply");
  h.answerArt("off");
  h.advance(10);
  assert.equal(h.artReplies.length, 1);
  assert.equal(h.launches.length, 0);
  h.answerArt("off");
  h.advance(10);
  assert.equal(h.launches.length, 1);
});

test("a Frame asks about no other app while the watched app is on screen", () => {
  const h = watchingOnFrame();
  const before = h.requests.length;
  h.advance(1200);
  const asked = h.requests.slice(before).map((item) => item.options.path.split("/").pop());
  assert.ok(asked.filter((id) => id === "AppA").length >= 7, "checks the app about every 150 ms");
  assert.ok(asked.length <= 10, "sends " + asked.length + " requests");
});

test("lifecycle starts once and exit cancels pending authorization", () => {
  const h = ready();
  h.api.onStart();
  assert.equal(h.servers.length, 1);
  assert.equal(h.art.starts, 1);
  candidate(h);
  passFirst(h);
  h.api.onExit();
  h.answerArt("off");
  h.advance(12000);
  assert.equal(h.launches.length, 0);
  assert.equal(h.art.stops, 1);
  assert.equal(h.servers[0].closed, true);
});

test("a buffered Art-on veto after the final off reply prevents commit", () => {
  const h = ready();
  candidate(h);
  passFirst(h);
  h.answerArt("off");
  assert.equal(h.launches.length, 0);
  h.setArt("on");
  h.advance(0);
  assert.equal(h.launches.length, 0);
});

test("missing or standby power status denies a relaunch despite fresh Art off", () => {
  for (const value of [undefined, "standby", "off", "ON"]) {
    const h = ready();
    candidate(h);
    h.setPowerState(value);
    h.answerArt("off");
    h.advance(0);
    assert.equal(h.launches.length, 0);
    assert.equal(h.artReplies.length, 0);
    assert.equal(h.state().guard.lastBlocked, "TV power state unavailable or not on");
  }
});

test("a Frame returns from an app that was left within the grace period", () => {
  const h = ready();
  h.statuses.set("AppA", { running: true, visible: true });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.advance(1200);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(1200);
  assert.equal(h.artReplies.length, 0, "the grace period still holds the return back");
  h.advance(3300);
  passFirst(h);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1);
});

test("a Frame returns from an app that was left before the Art status was known", () => {
  const h = harness();
  h.api.onStart();
  h.statuses.set("AppA", { running: true, visible: true });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.advance(15000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(20000);
  assert.equal(h.artReplies.length + h.launches.length, 0, "nothing opens while the Art status is unknown");
  h.setArt("off");
  h.advance(4500);
  passFirst(h);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1);
});

test("Art round trip preserves a known app with unavailable visibility", () => {
  const h = ready();
  h.statuses.set("Cobalt", { running: true, visible: false });
  h.control("/apps?ids=Cobalt");
  h.control("/watch?id=Cobalt");
  h.advance(5000);
  h.setArt("on");
  h.advance(10000);
  h.setArt("off");
  h.advance(10000);
  assert.equal(h.state().watched, "Cobalt");
  assert.equal(h.launches.length, 0);
  assert.equal(h.artReplies.length, 0);
});

test("non-Frame TVs open the launcher at boot and reclaim Home on the fast path", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(2999);
  assert.equal(h.launches.length, 0, "waits for the boot delay");
  h.advance(1);
  assert.equal(h.launches.length, 1);
  assert.ok(h.state().guard.history.some((item) => item.kind === "launch" && item.detail === "boot"));
  h.advance(5000);
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(900);
  assert.equal(h.launches.length, 2, "hidden launcher comes back within a second");
  assert.equal(h.artReplies.length, 0);
});

test("non-Frame TVs return from a watched app without the Frame debounce", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  h.statuses.set("AppA", { running: true, visible: true });
  h.statuses.set(SELF, { running: true, visible: false });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.advance(600);
  assert.equal(h.state().seen, true);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(1800);
  assert.equal(h.launches.length, 2);
});

// The TV ends the service while an app is open, then starts a new instance of it.
function restartWhileWatching(second = {}, before = {}) {
  const session = {};
  const first = harness({ capability: false, session, ...before });
  first.api.onStart();
  first.advance(3000);
  first.control("/apps?ids=AppA,AppB");
  first.control("/watch?id=AppA");
  first.statuses.set(SELF, { running: true, visible: false });
  first.statuses.set("AppA", { running: true, visible: true });
  first.advance(5000);
  first.api.onExit();
  const h = harness({ capability: false, session, ...before, ...second });
  h.statuses.set(SELF, { running: true, visible: false });
  h.statuses.set("AppA", { running: true, visible: true });
  return { h, session };
}

test("a service the TV restarts does not cover the open app, and Home still returns", () => {
  for (const options of [{}, { boot: null, uptime: 4000 }, { listensLate: true }]) {
    const { h } = restartWhileWatching(options);
    h.api.onStart();
    h.advance(60000);
    assert.equal(h.launches.length, 0);
    assert.equal(h.state().watched, "AppA");
    h.statuses.set("AppA", { running: true, visible: false });
    h.advance(5000);
    assert.equal(h.launches.length, 1);
  }
});

test("Home pressed while the service was down still returns", () => {
  const { h } = restartWhileWatching();
  h.statuses.set("AppA", { running: true, visible: false });
  h.api.onStart();
  h.advance(10000);
  assert.equal(h.launches.length, 1);
});

test("turning the TV on ignores the session saved before it", () => {
  for (const options of [{ boot: "boot-2" }, { boot: null, uptime: 40 }]) {
    const { h } = restartWhileWatching(options);
    h.statuses.set("AppA", { running: false, visible: false });
    h.api.onStart();
    h.advance(4000);
    assert.equal(h.launches.length, 1);
    assert.deepEqual([...h.state().apps], []);
  }
});

test("a second instance started with the TV does not make the first one see a restart", () => {
  const { session } = restartWhileWatching();
  const boot = { capability: "http-error", session, boot: "boot-2" };
  const second = harness({ ...boot, portInUse: true });
  second.api.onStart();
  second.advance(1000);
  const first = harness(boot);
  first.statuses.set(SELF, { running: false, visible: false });
  first.api.onStart();
  first.advance(16000);
  assert.equal(first.launches.length, 1);
});

test("Home returns on a TV that answers only the last storage request", () => {
  const { h } = restartWhileWatching({ answersLastStorageRequest: true });
  h.api.onStart();
  h.advance(5000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 1);
});

test("a restarted service leaves Samsung Home alone after it was chosen in the launcher", () => {
  const session = {};
  const first = harness({ capability: false, session });
  first.api.onStart();
  first.advance(3000);
  first.control("/leave");
  first.api.onExit();
  const h = harness({ capability: false, session });
  h.api.onStart();
  h.advance(60000);
  assert.equal(h.launches.length, 0);
});

test("a launcher that spoke first overrides the saved session", () => {
  const { h } = restartWhileWatching({ holdStorage: true });
  h.api.onStart();
  h.statuses.set(SELF, { running: true, visible: true });
  h.control("/home");
  h.releaseStorage();
  h.advance(20000);
  assert.equal(h.state().watched, null);
  assert.deepEqual([...h.state().apps], ["AppA", "AppB"]);
  assert.equal(h.launches.length, 0);
});

test("the session is written only when it changes, and bad data is ignored", () => {
  const { h, session } = restartWhileWatching();
  h.api.onStart();
  const writes = session.writes;
  h.advance(60000);
  assert.equal(session.writes, writes);
  for (const text of ["{", "null", "[]", '{"boot":"boot-1","apps":[1],"leaving":false,"seen":true,"watched":null}']) {
    const next = harness({ capability: false, session: { text } });
    next.api.onStart();
    next.advance(4000);
    assert.equal(next.launches.length, 1);
  }
});

test("a restarted service still leaves other screens alone while automatic return is off", () => {
  const session = {};
  const first = harness({ capability: false, session });
  first.api.onStart();
  first.advance(3000);
  first.control("/apps?ids=AppA");
  first.control("/watch?id=AppA&return=0");
  first.statuses.set("AppA", { running: true, visible: true });
  first.advance(5000);
  first.api.onExit();
  const h = harness({ capability: false, session });
  h.statuses.set(SELF, { running: true, visible: false });
  h.statuses.set("AppA", { running: true, visible: true });
  h.api.onStart();
  h.advance(5000);
  assert.equal(h.state().automaticReturn, false);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(60000);
  assert.equal(h.launches.length, 0);
});

test("a service restarted in standby still opens aerotizen once the TV is on", () => {
  const session = {};
  const before = sleepWithReturnOff({ session });
  before.api.onExit();
  const h = harness({ capability: false, session });
  h.statuses.set(SELF, { running: true, visible: false });
  h.statuses.set("AppA", { running: true, visible: false });
  h.api.onStart();
  h.advance(20000);
  assert.equal(h.launches.length, 1);
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(120000);
  assert.equal(h.launches.length, 1, "later screens are not covered");
});

test("with automatic return off, aerotizen opens at startup but never covers another screen", () => {
  for (const capability of [false, true]) {
    const h = harness({ capability });
    h.api.onStart();
    h.advance(3000);
    assert.equal(h.launches.length, capability ? 0 : 1, "startup is unchanged");
    h.control("/apps?ids=AppA");
    h.control("/home?return=0");
    if (capability) h.setArt("off");
    // An unknown screen, such as AirPlay, covers the launcher.
    h.statuses.set(SELF, { running: true, visible: false });
    h.advance(30000);
    // An opened app hands over to another one, as a browser shortcut does.
    h.control("/watch?id=AppA&return=0");
    h.statuses.set("AppA", { running: true, visible: true });
    h.advance(5000);
    h.statuses.set("AppA", { running: false, visible: false });
    h.advance(30000);
    assert.equal(h.launches.length, capability ? 0 : 1);
    assert.equal(h.artReplies.length, 0);
    assert.equal(h.state().guard.lastBlocked, "automatic return is off");
  }
});

// The service keeps running through standby on some TVs and is suspended on others.
function sleepWithReturnOff(options = {}) {
  const h = harness({ capability: false, ...options });
  h.api.onStart();
  h.advance(3000);
  h.control("/apps?ids=AppA,AppB");
  h.control("/watch?id=AppA&return=0");
  h.statuses.set(SELF, { running: true, visible: false });
  h.statuses.set("AppA", { running: true, visible: true });
  h.advance(5000);
  h.setPowerState("standby");
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(30000);
  return h;
}

test("with automatic return off, turning the TV on opens aerotizen once", () => {
  const h = sleepWithReturnOff();
  const before = h.launches.length;
  h.setPowerState("on");
  // An app that started in the background is not on screen.
  h.statuses.set("AppB", { running: true, visible: false });
  h.advance(10000);
  assert.equal(h.launches.length, before + 1);
  h.advance(5000);
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(120000);
  assert.equal(h.launches.length, before + 1, "later screens are not covered");
});

test("with automatic return off, an app the TV wakes up to stays open", () => {
  const h = sleepWithReturnOff();
  const before = h.launches.length;
  h.setPowerState("on");
  h.statuses.set("AppB", { running: true, visible: true });
  h.statuses.set("AppA", { running: false, visible: false });
  h.advance(10000);
  h.statuses.set("AppB", { running: false, visible: false });
  h.advance(120000);
  assert.equal(h.launches.length, before);
});

test("with automatic return off, a Frame in Art Mode is left alone while the TV stays on", () => {
  const h = harness({ capability: true });
  h.api.onStart();
  h.advance(3000);
  h.control("/home?return=0");
  h.setArt("on");
  h.advance(120000);
  assert.equal(h.launches.length, 0);
  assert.equal(h.artReplies.length, 0);
});

test("automatic return works again after the launcher turns it back on", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(3000);
  h.control("/home?return=0");
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 1);
  h.control("/home");
  h.advance(5000);
  assert.equal(h.launches.length, 2);
});

test("apps already running when the inventory arrives are not mistaken for a new app", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(3000);
  assert.equal(h.launches.length, 1);
  h.advance(600); // first snapshot runs before the launcher reports its apps
  h.statuses.set("AppB", { running: true, visible: false });
  h.control("/apps?ids=AppB");
  h.advance(2000);
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(900);
  assert.equal(h.launches.length, 2);
  assert.equal(h.state().watched, null);
});

test("a failed app status does not hold up Home on non-Frame TVs", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(3000);
  h.statuses.set("AppB", { running: false, visible: false });
  h.control("/apps?ids=AppB");
  h.advance(3000);
  h.statuses.set("AppB", "error");
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(900);
  assert.equal(h.launches.length, 2);
});

test("an unresolved TV type still opens the launcher after the boot fallback", () => {
  const h = harness({ capability: "http-error" });
  h.api.onStart();
  h.advance(14999);
  assert.equal(h.launches.length, 0);
  h.advance(1);
  assert.equal(h.launches.length, 1);
  assert.equal(h.state().guard.capability, "unknown");
  h.advance(20000);
  assert.equal(h.launches.length, 1, "no reclaim while the type is unknown");
});

function openedBeforeDetection(capability = "http-error") {
  const h = harness({ capability });
  h.api.onStart();
  h.advance(1000);
  h.control("/apps?ids=AppA");
  assert.equal(h.control("/watch?id=AppA").watched, "AppA");
  h.statuses.set("AppA", { running: true, visible: true });
  return h;
}

// Seen on a 2025 Frame (Tizen 10): after a cold boot the launcher opened Netflix, and the fallback
// covered it because the TV type resolved only 28 s after the service started.
test("the boot launch never covers an app opened from the launcher", () => {
  for (const capability of ["http-error", false]) {
    for (const visible of [true, false]) {
      const h = openedBeforeDetection(capability);
      h.statuses.set("AppA", { running: true, visible });
      h.advance(30000);
      assert.equal(h.launches.length, 0);
    }
  }
});

test("Home from an app returns once through the boot fallback while the TV type is unknown", () => {
  for (const pressedAt of [5000, 20000]) {
    const h = openedBeforeDetection();
    h.advance(pressedAt);
    h.statuses.set("AppA", { running: true, visible: false });
    h.advance(1000);
    assert.equal(h.launches.length, 0);
    for (let waited = 0; waited < 10000 && !h.launches.length; waited += 100) h.advance(100);
    assert.equal(h.launches.length, 1);
    h.statuses.set(SELF, { running: true, visible: false });
    h.statuses.set("AppA", { running: false, visible: false });
    h.advance(20000);
    assert.equal(h.launches.length, 1, "no reclaim while the type is unknown");
  }
});

test("the held boot fallback follows a visible app that replaces the watched app", () => {
  const h = openedBeforeDetection();
  h.control("/apps?ids=AppA,AppB");
  h.statuses.set("AppB", { running: false, visible: false });
  h.advance(20000);
  assert.equal(h.state().seen, true);
  assert.equal(h.launches.length, 0);

  h.statuses.set("AppA", { running: true, visible: false });
  h.statuses.set("AppB", { running: true, visible: true });
  h.advance(5000);
  assert.equal(h.launches.length, 0, "the fallback must leave AppB on screen");
  assert.equal(h.state().watched, "AppB");

  h.statuses.set("AppB", { running: true, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 1, "Home from AppB should open the launcher");
});

test("the held boot fallback waits for app status and ignores apps started in the background", () => {
  const h = openedBeforeDetection();
  h.control("/apps?ids=AppA,AppB");
  h.statuses.set("AppB", "error");
  h.advance(20000);
  assert.equal(h.state().seen, true);

  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 0, "an incomplete inventory must leave the fallback waiting");

  h.statuses.set("AppB", { running: true, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 1, "an app running in the background should not block Home");
});

test("the held boot fallback checks for apps that become visible during an inventory scan", () => {
  for (const visibleId of ["AppA", "AppB"]) {
    const h = openedBeforeDetection();
    h.control("/apps?ids=AppB,SlowApp"); // The watched app need not be in the inventory.
    h.statuses.set("AppB", { running: false, visible: false });
    h.statuses.set("SlowApp", { running: false, visible: false });
    h.advance(20000);
    assert.equal(h.state().seen, true);

    h.statuses.set("AppA", { running: true, visible: false });
    h.hold("SlowApp");
    h.advance(2000);
    const pending = h.pendingRequest("SlowApp");
    assert.ok(pending, "the first scan is still waiting for SlowApp");

    h.statuses.set(visibleId, { running: true, visible: true });
    h.release("SlowApp");
    h.respond(pending);
    h.advance(0);
    assert.equal(h.launches.length, 0, "an app is now visible");
    assert.equal(h.state().watched, visibleId);
  }
});

test("the held boot fallback waits for a complete inventory after an unseen app closes", () => {
  const h = openedBeforeDetection();
  h.control("/apps?ids=AppA,AppB,UnavailableApp");
  h.statuses.set("AppA", { running: true, visible: false });
  h.statuses.set("AppB", { running: false, visible: false });
  h.statuses.set("UnavailableApp", "error");
  h.advance(20000);
  assert.equal(h.state().seen, false);

  h.statuses.set("AppA", { running: false, visible: false });
  h.advance(5000);
  assert.equal(h.state().watched, null);
  assert.equal(h.launches.length, 0);

  h.statuses.set("AppB", { running: true, visible: true });
  h.advance(300);
  assert.equal(h.state().watched, "AppB", "a partial scan can still find a visible app");
  assert.equal(h.launches.length, 0);

  h.statuses.set("AppB", { running: true, visible: false });
  h.statuses.set("UnavailableApp", { running: false, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 1);
});

test("Home pressed during the boot delay still returns", () => {
  for (const capability of ["http-error", false]) {
    const h = openedBeforeDetection(capability);
    h.advance(1000);
    h.statuses.set("AppA", { running: true, visible: false });
    h.advance(20000);
    assert.equal(h.launches.length, 1);
  }
});

test("a held boot fallback is dropped once the launcher is back", () => {
  const h = openedBeforeDetection();
  h.advance(20000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.statuses.set(SELF, { running: true, visible: true });
  h.control("/home");
  h.advance(1000);
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(20000);
  assert.equal(h.launches.length, 0);
});

test("a held boot fallback is dropped when the opened app never covers the launcher", () => {
  const h = openedBeforeDetection();
  h.statuses.set("AppA", { running: false, visible: false });
  h.statuses.set(SELF, { running: true, visible: true });
  h.advance(9000);
  h.control("/watch?id=AppA");
  h.advance(11000);
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(20000);
  assert.equal(h.launches.length, 0);
});

test("an app that closes before the TV type is known leaves the boot fallback to run", () => {
  const h = openedBeforeDetection();
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(20000);
  assert.equal(h.launches.length, 0);
  h.statuses.set("AppA", { running: false, visible: false });
  h.advance(5000);
  assert.equal(h.launches.length, 1);
});

test("Home pressed before a Frame is detected returns through the Art guard", () => {
  const h = openedBeforeDetection();
  h.advance(5000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.setCapability(true);
  h.advance(5000);
  h.setArt("off");
  candidate(h);
  passFirst(h);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1);
});

test("a watch refused while the Home mode loads leaves the boot fallback armed", () => {
  const h = harness({ capability: "http-error", holdStorage: true });
  h.api.onStart();
  const refused = h.control("/watch?id=AppA");
  assert.equal(refused.watched, null);
  assert.equal(refused.homeReady, false);
  h.releaseStorage();
  assert.equal(h.state().homeReady, true);
  h.advance(15000);
  assert.equal(h.launches.length, 1);
});

test("Frame TVs leave the boot launch to the guarded watcher", () => {
  const h = harness();
  h.api.onStart();
  h.advance(0);
  h.setArt("on");
  h.advance(20000);
  assert.equal(h.launches.length, 0);
});

// Seen on a 2022 Q60B (Tizen 6.5): a third-party player runs but never reports itself visible.
test("an app that never reports visible holds Home only while it is running", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  assert.equal(h.launches.length, 1);
  h.statuses.set("AppA", { running: true, visible: false });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(20000);
  assert.equal(h.launches.length, 1, "an unseen running app is never interrupted");
  assert.equal(h.state().watched, "AppA");
  h.statuses.set("AppA", { running: false, visible: false }); // closed, e.g. with Back
  h.advance(1200);
  assert.equal(h.launches.length, 1, "a stop must hold before the watch is dropped");
  h.advance(1200);
  assert.equal(h.launches.length, 2);
  assert.ok(
    h.state().guard.history.some((item) => item.kind === "unwatched" && item.detail === "AppA stopped running"),
  );
  assert.equal(h.state().watched, null);
});

test("a watch survives the moment before the opened app covers the launcher", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  h.statuses.set("AppA", { running: true, visible: false }); // already running in the background
  h.control("/apps?ids=AppA");
  h.advance(6000);
  h.control("/watch?id=AppA");
  h.advance(1500); // the launcher is still on screen while AppA comes up
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(20000);
  assert.equal(h.launches.length, 1, "the launcher must not cover the app it just opened");
  assert.equal(h.state().watched, "AppA");
});

test("a watch for an app that never opened clears while the launcher stays on screen", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  h.control("/watch?id=AppA"); // the launch failed, so the launcher never left the screen
  h.advance(9000);
  assert.equal(h.state().watched, "AppA");
  h.advance(1500);
  assert.equal(h.state().watched, null);
});

test("a brief not-running reading does not drop a watched app", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(5000);
  h.statuses.set("AppA", { running: false, visible: false });
  h.advance(600);
  h.statuses.set("AppA", { running: true, visible: false });
  h.advance(10000);
  assert.equal(h.launches.length, 1);
  assert.equal(h.state().watched, "AppA");
});

test("a watched app that never reports running is never covered", () => {
  // Status replies may say running:false for an app that is on screen; only a seen stop counts.
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  h.statuses.set("AppA", { running: false, visible: false });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(30000);
  assert.equal(h.launches.length, 1);
  assert.equal(h.state().watched, "AppA");
});

test("an unseen watched app hands Home over to an app that reports visible", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  h.statuses.set("AppA", { running: true, visible: false });
  h.statuses.set("AppB", { running: false, visible: false });
  h.control("/apps?ids=AppA,AppB");
  h.control("/watch?id=AppA");
  h.statuses.set(SELF, { running: true, visible: false });
  h.advance(5000);
  h.statuses.set("AppB", { running: true, visible: true }); // opened from Samsung Home
  h.advance(2500);
  assert.equal(h.state().watched, "AppB");
  assert.equal(h.state().seen, true);
  assert.equal(h.launches.length, 1);
  h.statuses.set("AppB", { running: true, visible: false }); // Home pressed in AppB
  h.advance(1800);
  assert.equal(h.launches.length, 2);
});

// Seen on a 2025 Frame (Tizen 10): Spotify, Jellyfin and NRK TV run under their app ID but report
// themselves visible only under a store ID.
test("Home returns from an app that is left at once and is visible only under another ID", () => {
  for (const frame of [true, false]) {
    const h = frame ? ready() : harness({ capability: false });
    if (!frame) {
      h.api.onStart();
      h.advance(8000);
    }
    const before = h.launches.length;
    h.statuses.set("AppA", { running: true, visible: false });
    h.statuses.set("111", { running: true, visible: false });
    h.statuses.set("222", { running: true, visible: true });
    h.control("/apps?ids=AppA,111,222");
    assert.equal(h.control("/watch?id=AppA&other_ids=111,222").watched, "AppA");
    h.statuses.set(SELF, { running: true, visible: false });
    h.advance(600);
    assert.equal(h.state().watched, "222");
    assert.equal(h.state().seen, true);
    h.statuses.set("222", { running: true, visible: false }); // Home pressed within a second
    h.advance(4500);
    if (frame) {
      assert.equal(h.artReplies.length, 1, "Art Mode is still checked first");
      passFirst(h);
      h.answerArt("off");
      h.advance(100);
    }
    assert.equal(h.launches.length, before + 1);
  }
});

test("other IDs are read only until the app has had time to open, and belong to one app", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(8000);
  const reads = (id) => h.requests.filter((item) => item.options.path.endsWith("/" + id)).length;
  for (const id of ["AppA", "AppB", "222"]) h.statuses.set(id, { running: true, visible: false });
  h.statuses.set(SELF, { running: true, visible: false });
  h.control("/watch?id=AppA&other_ids=222");
  h.advance(11000);
  const asked = reads("222");
  assert.ok(asked > 0);
  h.advance(3000);
  assert.equal(reads("222"), asked);
  h.control("/watch?id=AppA&other_ids=222");
  h.control("/watch?id=AppB");
  h.advance(3000);
  assert.equal(reads("222"), asked, "a new app does not keep the IDs of the previous one");
  assert.equal(h.state().watched, "AppB");
});

test("Frame TVs keep the Art guard after a watched app closes", () => {
  const h = ready();
  h.statuses.set("AppA", { running: true, visible: false });
  h.control("/apps?ids=AppA");
  h.control("/watch?id=AppA");
  h.advance(12000);
  assert.equal(h.artReplies.length, 0, "an unseen running app is left alone");
  h.statuses.set("AppA", { running: false, visible: false });
  h.advance(4500);
  assert.equal(h.launches.length, 0, "no launch without fresh Art replies");
  assert.equal(h.artReplies.length, 1);
});

test("native mode survives restart with no API polling, Art client or boot launch", () => {
  const h = ready();
  assert.equal(h.handoff("hold").code, 200);
  assert.equal(h.handoff("native").code, 200);
  h.control("/watch?id=AppB");
  h.control("/home");
  const requests = h.requests.length;
  h.advance(60000);
  assert.equal(h.launches.length, 0);
  assert.equal(h.requests.length, requests);
  const restarted = harness({ stored: h.stored, capability: false });
  restarted.api.onStart();
  restarted.advance(60000);
  assert.equal(restarted.state().homeControl.mode, "native");
  assert.equal(restarted.requests.length, 0);
  assert.equal(restarted.launches.length, 0);
  assert.equal(restarted.art.starts, 0);
});

test("a pending handoff survives restart with the watcher suppressed", () => {
  const h = ready();
  h.handoff("hold");
  const restarted = harness({ stored: h.stored, capability: false });
  restarted.api.onStart();
  restarted.control("/home");
  restarted.control("/watch?id=AppB");
  restarted.advance(60000);
  assert.equal(restarted.state().homeControl.mode, "hold");
  assert.equal(restarted.requests.length, 0);
  assert.equal(restarted.launches.length, 0);
});

test("handoff invalidates late Art replies and pending non-Frame boot timers", () => {
  const h = ready();
  candidate(h);
  passFirst(h);
  h.handoff("hold");
  h.answerArt("off");
  h.advance(60000);
  assert.equal(h.launches.length, 0);
  const plain = harness({ capability: false });
  plain.api.onStart();
  plain.advance(0);
  plain.handoff("hold");
  plain.advance(60000);
  assert.equal(plain.launches.length, 0);
});

test("restore reenables normal watching only after a committed hold-to-watcher transition", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(0);
  h.handoff("hold");
  h.handoff("native");
  assert.equal(h.handoff("watcher").code, 409, "native cannot skip the restore hold");
  h.handoff("hold", "c".repeat(32));
  h.handoff("watcher");
  h.advance(3000);
  assert.equal(h.state().homeControl.mode, "watcher");
  assert.equal(h.launches.length, 1);
});

test("mode control rejects browser requests, stale transactions and oversized bodies", () => {
  const h = ready();
  for (const overrides of [
    { method: "GET" },
    { headers: {} },
    {
      headers: {
        origin: "https://example.com",
        "x-aerotizen-home": "1",
        "content-type": "application/json",
      },
    },
  ]) {
    assert.notEqual(h.post({}, overrides).code, 200);
  }
  assert.equal(h.post("x".repeat(4097)).code, 413);
  assert.equal(h.post({ expected_mode: "native", mode: "hold" }).code, 409);
  assert.equal(h.state().homeControl.mode, "watcher");
});

test("missing persistence refuses the handoff; failed persistence blocks all launches", () => {
  const old = harness({ noPreference: true, capability: false });
  old.api.onStart();
  old.advance(0);
  assert.equal(old.handoff("hold").code, 409);
  assert.equal(old.state().homeControl.persistent, false);
  const h = harness({ failStorage: true, capability: false });
  h.api.onStart();
  h.advance(0);
  assert.equal(h.handoff("hold").code, 409);
  assert.equal(h.state().homeControl.mode, "blocked");
  h.advance(60000);
  assert.equal(h.launches.length, 0);
});

test("storage opens on Tizen 5.5, where Node 4 lacks the Object.values that Samsung's code calls", () => {
  const h = harness({ node4: true, capability: false });
  h.api.onStart();
  h.advance(0);
  assert.equal(h.state().homeControl.mode, "watcher");
  assert.equal(h.state().homeControl.persistent, true);
});

test("corrupt saved mode fails closed at service startup", () => {
  const stored = new Map([["aerotizen.home-routing.v1", "{bad json"]]);
  const h = harness({ stored, capability: false });
  h.api.onStart();
  h.advance(60000);
  assert.equal(h.state().homeControl.mode, "blocked");
  assert.equal(h.launches.length, 0);
  assert.equal(h.requests.length, 0);
});

test("startup diagnostics cannot restart native polling or launch an app", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(0);
  h.handoff("hold");
  h.handoff("native");
  const trace = { script_at: 123, marks: [{ name: "home-rendered", ms: 9 }] };
  const before = h.requests.length;
  h.control("/startup?data=" + encodeURIComponent(JSON.stringify(trace)));
  h.control("/startup?data={broken");
  h.advance(60000);
  assert.deepEqual(JSON.parse(JSON.stringify(h.state().startup)), trace);
  assert.equal(h.requests.length, before);
  assert.equal(h.launches.length, 0);
  assert.equal(h.art.starts, 0);
  assert.equal(h.state().homeControl.mode, "native");
});

test("diagnostics enforce read access and batch limits without changing native Home mode", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(0);
  h.handoff("hold");
  h.handoff("native");
  function request(method, url, headers, data) {
    const req = new EventEmitter();
    Object.assign(req, { method, url, headers });
    let code, body;
    h.servers[0].handler(req, {
      writeHead(value) {
        code = value;
      },
      end(value) {
        body = JSON.parse(value);
      },
    });
    if (data !== undefined) req.emit("data", typeof data === "string" ? data : JSON.stringify(data));
    req.emit("end");
    return { code, body };
  }
  const event = {
    id: "ui-event-1",
    at: 12,
    source: "ui",
    event: "ui.appcontrol",
    data: { password: "PRIVATE", action: "home" },
  };
  const before = h.requests.length;
  assert.equal(request("GET", "/diagnostics/logs", {}).code, 403);
  assert.equal(
    request("GET", "/diagnostics/logs", {
      origin: "https://evil.test",
      "x-aerotizen-diagnostics": "1",
    }).code,
    403,
  );
  assert.equal(request("POST", "/diagnostics/events", { origin: "https://evil.test" }, [event]).code, 403);
  assert.equal(request("POST", "/diagnostics/events", { origin: "null" }, [event]).code, 200);
  assert.equal(request("POST", "/diagnostics/events", {}, [Object.assign({}, event, { source: "service" })]).code, 400);
  assert.equal(request("POST", "/diagnostics/events", {}, Array(25).fill(event)).code, 400);
  assert.equal(request("POST", "/diagnostics/events", {}, "x".repeat(16385)).code, 413);
  assert.equal(
    request(
      "POST",
      "/diagnostics/events",
      {},
      {
        schema_version: 1,
        records: [event],
        version: "2.4.0",
        build: { build_id: "a".repeat(64) },
        health: { storage: "failed", discarded: 2 },
        queued: 1,
      },
    ).code,
    200,
  );
  const logs = request("GET", "/diagnostics/logs", { "x-aerotizen-diagnostics": "1" });
  assert.equal(logs.code, 200);
  assert.equal(logs.body.schema_version, 1);
  assert.equal(logs.body.ui.health.discarded, 2);
  assert.equal(logs.body.environment.tizen, "9.0.0");
  assert.ok(logs.body.records.some((item) => item.event === event.event));
  assert.ok(!JSON.stringify(logs.body).includes("PRIVATE"));
  h.advance(60000);
  assert.equal(h.requests.length, before);
  assert.equal(h.launches.length, 0);
  assert.equal(h.art.starts, 0);
  assert.equal(h.state().homeControl.mode, "native");
});

test("pending diagnostic storage does not delay Home requests or native mode control", () => {
  const saves = [],
    completions = [];
  const h = harness({
    capability: false,
    diagnosticsStorage: {
      load: (done) => done(null, null),
      save: (value, done) => {
        saves.push(value);
        completions.push(done);
      },
    },
  });
  h.api.onStart();
  h.advance(0);
  h.handoff("hold");
  h.handoff("native");
  assert.equal(saves.length, 0);
  h.advance(500);
  assert.equal(saves.length, 1);
  const before = h.requests.length;
  assert.equal(h.control("/home").homeControl.mode, "native");
  assert.equal(h.handoff("hold", "c".repeat(32)).code, 200);
  assert.equal(h.handoff("native", "c".repeat(32)).code, 200);
  h.advance(60000);
  assert.equal(saves.length, 1);
  assert.equal(h.requests.length, before);
  assert.equal(h.launches.length, 0);
  assert.equal(h.state().heartbeats, 0);
  let logs;
  h.servers[0].handler(
    { method: "GET", url: "/diagnostics/logs", headers: { "x-aerotizen-diagnostics": "1" } },
    {
      writeHead(status) {
        assert.equal(status, 200);
      },
      end(data) {
        logs = JSON.parse(data);
      },
    },
  );
  assert.ok(logs.records.some((item) => item.event === "service.request" && item.data.action === "home"));
  completions.shift()(null);
  h.advance(500);
  assert.equal(saves.length, 2);
});

test("the watcher starts and exports diagnostics when the optional IP Control module fails to load", () => {
  const h = harness({ capability: false, ipControlLoadError: new ReferenceError("PRIVATE") });
  h.api.onStart();
  h.advance(0);
  assert.equal(h.state().homeControl.mode, "watcher");
  const logs = h.control("/diagnostics/logs", { "x-aerotizen-diagnostics": "1" });
  const failure = logs.records.find(({ event }) => event === "ip_control.start_failed");
  assert.deepEqual(failure.data, { reason: "ip_control_initialization_failed", error: "ReferenceError" });
  h.advance(30000);
  assert.ok(h.state().heartbeats > 0);
});

test("repeated app query fields cannot clear inventory or an active watch", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.control("/apps?ids=active.app,other.app");
  h.control("/watch?id=active.app");
  const before = h.control();
  for (const path of [
    "/watch?id=other.app&id=second.app",
    "/watch?id=other.app&other_ids=1&other_ids=2",
    "/apps?ids=other.app&ids=second.app",
  ]) {
    assert.equal(h.control(path).error, "Invalid app identifiers");
    const after = h.control();
    assert.deepEqual(after.apps, before.apps);
    assert.equal(after.watched, before.watched);
    assert.equal(after.epoch, before.epoch);
    assert.equal(after.watchAt, before.watchAt);
  }
  h.api.onExit();
});

test("a slow app inventory is asked for a few statuses at a time", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  const ids = ["slow.a", "slow.b", "slow.c", "slow.d", "slow.e", "slow.f", "slow.g", "slow.h"];
  ids.forEach((id) => h.statuses.set(id, { running: false, visible: false }));
  h.control("/apps?ids=" + ids.join(","));
  ids.forEach((id) => h.hold(id));
  h.advance(8500);
  h.control();
  assert.equal(h.launches.length, 1, "only the boot launch has happened");
  const statuses = () => h.requests.filter((item) => ids.some((id) => item.options.path.endsWith("/" + id)));
  assert.equal(statuses().length, 4, "at most four status requests in flight");
  h.respond(h.pendingRequest("slow.a"));
  h.respond(h.pendingRequest("slow.b"));
  h.respond(h.pendingRequest("slow.c"));
  h.respond(h.pendingRequest("slow.d"));
  assert.equal(
    statuses()
      .filter((item) => !item.replied)
      .map((item) => decodeURIComponent(item.options.path.split("/").pop())).length,
    4,
    "four unanswered at a time",
  );
  assert.equal(
    statuses().some((item) => item.options.path.endsWith("/slow.e")),
    true,
  );
  h.hold(SELF);
  h.advance(2000);
  const waiting = statuses().filter((item) => !item.replied);
  assert.equal(waiting.length, 4, "no more than four status requests were ever in flight");
  waiting.forEach((item) => h.respond(item));
  h.setArt("off");
  h.advance(1000);
  assert.equal(h.launches.length, 1, "a stalled inventory never launches on a guess");
  h.api.onExit();
});

const INVENTORY_IDS = ["inv.a", "inv.b", "inv.c", "inv.d", "inv.e", "inv.f", "inv.g", "inv.h"];
function inventoryRequests(h) {
  return h.requests.filter((item) => INVENTORY_IDS.some((id) => item.options.path.endsWith("/" + id)));
}
function inFlight(h) {
  return inventoryRequests(h).filter((item) => !item.replied && !item.destroyed);
}
function registerInventory(h) {
  INVENTORY_IDS.forEach((id) => h.statuses.set(id, { running: false, visible: false }));
  h.control("/apps?ids=" + INVENTORY_IDS.join(","));
}
function answerInFlight(h) {
  inFlight(h).forEach((item) => h.respond(item));
  h.advance(0);
}
function guardKinds(h) {
  return h.state().guard.history.map((item) => item.kind);
}

test("Home returns when eight apps each answer in 1.1 s, which is slower than the 2 s status watchdog", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(3000);
  registerInventory(h);
  h.advance(3000);
  assert.equal(h.launches.length, 1);
  INVENTORY_IDS.forEach((id) => h.hold(id));
  h.statuses.set(SELF, { running: true, visible: false });
  for (let i = 0; i < 100 && !inFlight(h).length; i += 1) h.advance(50);
  assert.equal(inFlight(h).length, 4, "the first batch of four is out");
  h.advance(1100);
  answerInFlight(h);
  assert.equal(inFlight(h).length, 4, "the second batch follows the replies");
  h.advance(1100);
  answerInFlight(h);
  assert.equal(h.launches.length, 2, "2.2 s of inventory still finishes in time to return Home");
  const kinds = guardKinds(h);
  assert.ok(!kinds.includes("scan-timeout"));
  assert.ok(!kinds.includes("slow-scan"));
});

test("a Frame relaunch waits for a slow but complete inventory and is blocked by an incomplete one", () => {
  for (const stuck of [false, true]) {
    const h = ready();
    registerInventory(h);
    candidate(h);
    INVENTORY_IDS.forEach((id) => h.hold(id));
    h.answerArt("off");
    h.advance(0);
    assert.equal(inFlight(h).length, 4, "the guard recheck asks four apps at a time");
    h.advance(1100);
    answerInFlight(h);
    assert.equal(inFlight(h).length, 4);
    h.advance(1100);
    if (!stuck) {
      answerInFlight(h);
      assert.equal(h.artReplies.length, 1, "a complete inventory reaches the final Art read");
      h.answerArt("off");
      h.advance(0);
      assert.equal(h.launches.length, 1);
      continue;
    }
    const [unanswered, ...others] = inFlight(h);
    others.forEach((item) => h.respond(item));
    h.advance(0);
    assert.equal(inFlight(h).length, 1, "one app never answers");
    h.advance(900);
    assert.ok(unanswered.destroyed, "the deadline destroys the unanswered request");
    h.advance(10000);
    assert.equal(h.launches.length, 0, "an incomplete inventory blocks the Frame relaunch");
    const history = h.state().guard.history;
    assert.ok(history.some((item) => item.kind === "scan-timeout" && /timed out after 3000 ms/.test(item.detail)));
    assert.ok(history.some((item) => item.detail === "app inventory unavailable"));
  }
});

test("a Frame relaunch finishes when each reply is within its own timeout but the whole recheck takes over 6 s", () => {
  // Art off, eight inactive apps replying in 1.2 s (two batches), two fresh Art replies in 1.9 s.
  const h = ready();
  registerInventory(h);
  candidate(h);
  INVENTORY_IDS.forEach((id) => h.hold(id));
  h.advance(1900);
  h.answerArt("off");
  h.advance(0);
  assert.equal(inFlight(h).length, 4, "the first inventory batch is out");
  h.advance(1200);
  answerInFlight(h);
  assert.equal(inFlight(h).length, 4, "the second inventory batch follows");
  h.advance(1200);
  answerInFlight(h);
  assert.equal(h.artReplies.length, 1, "a complete inventory reaches the final Art read");
  h.advance(1900);
  h.answerArt("off");
  h.advance(0);
  assert.equal(h.launches.length, 1, "6.2 s of slow but valid replies still returns Home");
  assert.ok(!h.state().guard.history.some((item) => item.detail === "guard deadline"));
});

test("a timed-out inventory scan is logged where it happens and stops its requests", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(3000);
  registerInventory(h);
  h.advance(3000);
  INVENTORY_IDS.forEach((id) => h.hold(id));
  h.statuses.set(SELF, { running: true, visible: false });
  for (let i = 0; i < 100 && !inFlight(h).length; i += 1) h.advance(50);
  h.advance(3000);
  const timeouts = h.state().guard.history.filter((item) => item.kind === "scan-timeout");
  assert.equal(timeouts.length, 1);
  assert.match(timeouts[0].detail, /app inventory timed out after 3000 ms, 4 of 8 answered/);
  assert.ok(!guardKinds(h).includes("slow-scan"), "a timed-out scan is not also logged as slow");
  assert.equal(h.launches.length, 2, "a non-Frame TV still returns Home after an incomplete scan");
});

test("a scan is cancelled before busy is released and again when the state changes", () => {
  const h = harness({ capability: false });
  h.api.onStart();
  h.advance(3000);
  registerInventory(h);
  h.advance(3000);
  INVENTORY_IDS.forEach((id) => h.hold(id));
  // The launcher is hidden, the watcher has nothing to follow, and every status request stalls.
  h.statuses.set(SELF, { running: true, visible: false });
  h.statuses.set("slow.watch", { running: true, visible: false });
  let most = 0;
  const started = new Set();
  function sample() {
    const now = inFlight(h);
    now.forEach((item) => started.add(item));
    most = Math.max(most, now.length);
    assert.ok(now.length <= 4, "at most four inventory requests are in flight across both scans");
  }
  for (let i = 0; i < 100 && !inFlight(h).length; i += 1) {
    h.advance(50);
    sample();
  }
  for (let i = 0; i < 160; i += 1) {
    h.advance(100);
    sample();
  }
  assert.equal(most, 4);
  assert.ok(
    h.state().guard.history.filter((item) => item.kind === "scan-timeout").length >= 2,
    "the next poll ran a second scan after the first one timed out",
  );
  assert.ok(
    inventoryRequests(h)
      .filter((item) => !item.replied)
      .every((item) => item.destroyed || inFlight(h).includes(item)),
  );
  // Leave while a scan is open: its queue stops and late replies start nothing new.
  const open = inFlight(h);
  assert.ok(open.length > 0);
  const before = inventoryRequests(h).length;
  h.control("/leave");
  assert.equal(inFlight(h).length, 0, "invalidation destroys the open requests");
  open.forEach((item) => h.respond(item));
  h.advance(10000);
  assert.equal(inventoryRequests(h).length, before, "no inventory request starts after /leave");
});

// Seen on a 2025 Frame (Tizen 10): every other request on a reused socket failed, so the inventory
// was never complete and Home never came back.
test("TV API requests never reuse a connection the TV closes after each reply", () => {
  const h = ready();
  h.control("/apps?ids=AppA,AppB");
  h.advance(10000);
  assert.ok(h.requests.length > 2);
  for (const item of h.requests) {
    assert.equal(item.options.agent, false);
    assert.equal(item.options.headers.Connection, "close");
  }
});

// Seen on a 2025 Frame (Tizen 10): Samsung Home started YouTube in the background on Home.
test("Home from a seen app ignores an app started in the background, not a visible one", () => {
  for (const visible of [false, true]) {
    const h = ready();
    h.statuses.set("AppA", { running: true, visible: true });
    h.statuses.set("Other", { running: false, visible: false });
    h.control("/apps?ids=AppA,Other");
    h.control("/watch?id=AppA");
    h.advance(4500);
    assert.equal(h.state().seen, true);
    h.statuses.set("AppA", { running: true, visible: false });
    h.statuses.set("Other", { running: true, visible });
    h.advance(1800);
    h.answerArt("off");
    h.advance(0);
    if (visible) {
      assert.equal(h.artReplies.length, 0);
      assert.equal(h.state().watched, "Other");
      assert.equal(h.launches.length, 0);
    } else {
      h.answerArt("off");
      h.advance(0);
      assert.equal(h.launches.length, 1);
    }
  }
});

// Seen on a 2025 Frame (Tizen 10): a second instance without the port had no inventory and reopened
// the launcher over every app.
test("a second service instance that cannot own the port never watches", () => {
  const h = ready({ portInUse: true });
  h.control("/apps?ids=AppA");
  h.advance(30000);
  assert.equal(h.launches.length, 0);
  assert.equal(h.artReplies.length, 0);
  assert.equal(h.state().heartbeats, 0);
  assert.equal(h.requests.length, 0, "a duplicate never polls the TV");
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log("PASS " + name);
  } catch (error) {
    failed += 1;
    console.error("FAIL " + name + "\n" + error.stack);
  }
}
console.log(`${tests.length - failed}/${tests.length} watcher integration tests passed`);
if (failed) process.exitCode = 1;
