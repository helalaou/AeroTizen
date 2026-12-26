const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { createDeviceInfoPlatform } = loadTypeScript("launcher/src/platform/tizen/createDeviceInfoPlatform.ts");

const CAPABILITIES = {
  "http://tizen.org/system/model_name": "UN65DU7200FXZA",
  "http://tizen.org/system/manufacturer": "Samsung",
  "http://tizen.org/feature/platform.version": "9.0",
  "http://tizen.org/system/build.string": "TIZEN-TRUNK2025-TEST",
  "http://tizen.org/system/build.date": "20260514_082859",
  "http://tizen.org/feature/platform.core.cpu.arch": "armv7",
  "http://tizen.org/feature/platform.core.cpu.frequency": 1350,
};
const STORAGE = {
  units: [
    { type: "USB_HOST", capacity: 64e9, availableCapacity: 60e9 },
    { type: "INTERNAL", capacity: 4125884416, availableCapacity: 1235865600 },
  ],
};
const ETHERNET = {
  cable: "ATTACHED",
  status: "CONNECTED",
  ipAddress: "192.0.2.10",
  ipv6Address: "2001:db8::10",
  macAddress: "02:00:00:00:00:10",
};
const WIFI_OFF = { status: "OFF", ssid: "", ipAddress: "", ipv6Address: "", macAddress: "02:00:00:00:00:20" };
const DEVICE_API = {
  device: {
    name: "65&quot; Crystal UHD &amp; more",
    model: "24_KSUE_UB_T09",
    modelName: "QE00TEST",
    resolution: "3840x2160",
    countryCode: "us",
    firmwareVersion: "Unknown",
  },
};

// Records native requests so each test decides when, and whether, the TV answers.
const createHost = ({ capabilities = CAPABILITIES, firmware = () => "T-KSUAKUC-1420.4", ...overrides } = {}) => {
  const properties = [];
  const requests = [];
  class FakeRequest {
    constructor() {
      this.aborted = 0;
      requests.push(this);
    }
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    send() {
      this.sent = true;
    }
    abort() {
      this.aborted++;
    }
    reply(status, body) {
      this.status = status;
      this.responseText = typeof body === "string" ? body : JSON.stringify(body);
      this.onload();
    }
  }
  const host = {
    tizen: {
      systeminfo: {
        getCapability(key) {
          if (!(key in capabilities)) {
            throw new Error("NotSupportedError");
          }
          return capabilities[key];
        },
        getTotalMemory: () => 1654726656,
        getAvailableMemory: () => 686587904,
        getPropertyValue(name, done, failed) {
          properties.push({ name, done, failed });
        },
      },
    },
    webapis: { productinfo: { getFirmware: firmware } },
    XMLHttpRequest: FakeRequest,
    ...overrides,
  };
  const answer = (name, value) => properties.find((property) => property.name === name).done(value);
  return { host, properties, requests, answer };
};

const read = (host) => {
  const readings = [];
  const cancel = createDeviceInfoPlatform(host).read((info) => readings.push(info));
  return { readings, cancel, latest: () => readings[readings.length - 1] };
};

test("publishes synchronous facts first, then merges storage, network and the local TV API", () => {
  const { host, properties, requests, answer } = createHost();
  const { readings, latest } = read(host);
  assert.deepEqual(readings, [
    {
      manufacturer: "Samsung",
      model: "UN65DU7200FXZA",
      firmware: "T-KSUAKUC-1420.4",
      tizenVersion: "9.0",
      build: "TIZEN-TRUNK2025-TEST",
      buildDate: "2026-05-14",
      cpuArch: "armv7",
      cpuMHz: 1350,
      memory: { total: 1654726656, available: 686587904 },
    },
  ]);
  assert.deepEqual(
    properties.map((property) => property.name),
    ["STORAGE", "NETWORK", "ETHERNET_NETWORK", "WIFI_NETWORK"],
  );
  assert.equal(requests.length, 1);
  assert.deepEqual(
    [requests[0].method, requests[0].url, requests[0].timeout],
    ["GET", "http://127.0.0.1:8001/api/v2/", 3000],
  );
  assert.equal(requests[0].sent, true);

  answer("STORAGE", STORAGE);
  answer("NETWORK", { networkType: "ETHERNET" });
  answer("ETHERNET_NETWORK", ETHERNET);
  answer("WIFI_NETWORK", WIFI_OFF);
  requests[0].reply(200, DEVICE_API);
  assert.deepEqual(latest(), {
    ...readings[0],
    storage: { total: 4125884416, available: 1235865600 },
    connection: "ethernet",
    ipAddress: "192.0.2.10",
    ipv6Address: "2001:db8::10",
    macAddress: "02:00:00:00:00:10",
    // Escaped TV names are decoded; native model and firmware readings take priority.
    name: '65" Crystal UHD & more',
    modelCode: "24_KSUE_UB_T09",
    panelResolution: { width: 3840, height: 2160 },
    country: "US",
  });
});

test("an active Wi-Fi connection supplies its own name and addresses; Unknown firmware is omitted", () => {
  const { host, requests, answer } = createHost({
    firmware: () => {
      throw new Error("SecurityError");
    },
  });
  const { latest } = read(host);
  answer("ETHERNET_NETWORK", { ...ETHERNET, status: "DISCONNECTED", ipAddress: "", ipv6Address: "" });
  answer("NETWORK", { networkType: "WIFI" });
  // Until Wi-Fi answers, the Ethernet adapter's MAC is the best available identity.
  assert.equal(latest().macAddress, ETHERNET.macAddress);
  answer("WIFI_NETWORK", {
    status: "ON",
    ssid: "Home",
    ipAddress: "192.0.2.30",
    ipv6Address: "",
    macAddress: "02:00:00:00:00:30",
    signalStrength: 0.8,
  });
  requests[0].reply(200, DEVICE_API);
  const info = latest();
  assert.equal(info.connection, "wifi");
  assert.equal(info.wifiName, "Home");
  assert.equal(info.ipAddress, "192.0.2.30");
  assert.equal(info.macAddress, "02:00:00:00:00:30");
  assert.equal("ipv6Address" in info, false);
  assert.equal("firmware" in info, false);
  assert.equal(info.model, "UN65DU7200FXZA");
});

test("a changed connection replaces every network field, whichever reply comes first", () => {
  const wifi = { status: "ON", ssid: "Home", ipAddress: "192.0.2.30", macAddress: "02:00:00:00:00:30" };
  const replies = [
    ["ETHERNET_NETWORK", ETHERNET],
    ["NETWORK", { networkType: "WIFI" }],
    ["WIFI_NETWORK", wifi],
  ];
  for (const order of [replies, [...replies].reverse()]) {
    const { host, answer } = createHost({ capabilities: {}, firmware: () => undefined });
    const { latest } = read(host);
    order.forEach(([name, value]) => answer(name, value));
    const { connection, wifiName, ipAddress, ipv6Address, macAddress } = latest();
    assert.deepEqual(
      { connection, wifiName, ipAddress, ipv6Address, macAddress },
      {
        connection: "wifi",
        wifiName: "Home",
        ipAddress: "192.0.2.30",
        ipv6Address: undefined,
        macAddress: "02:00:00:00:00:30",
      },
    );
  }
});

test("going offline during a read removes addresses that already arrived", () => {
  const { host, answer } = createHost();
  const { latest } = read(host);
  answer("ETHERNET_NETWORK", ETHERNET);
  assert.equal(latest().ipAddress, ETHERNET.ipAddress);
  answer("NETWORK", { networkType: "NONE" });
  assert.equal(latest().connection, "none");
  assert.equal("ipAddress" in latest(), false);
  assert.equal("ipv6Address" in latest(), false);
  assert.equal(latest().model, "UN65DU7200FXZA", "other facts stay");
});

test("missing native APIs give one empty reading and skip the local TV request", () => {
  for (const host of [{}, { tizen: null, XMLHttpRequest: class {} }, { tizen: {} }]) {
    const { readings } = read(host);
    assert.deepEqual(readings, [{}]);
  }
  const { host, requests } = createHost({ tizen: undefined });
  assert.deepEqual(read(host).readings, [{ firmware: "T-KSUAKUC-1420.4" }]);
  assert.equal(requests.length, 0, "browser previews have no local TV API");
});

test("throwing native APIs and transports never escape the reader", () => {
  const fail = () => {
    throw new Error("SecurityError");
  };
  const { readings } = read({
    tizen: {
      systeminfo: { getCapability: fail, getTotalMemory: fail, getAvailableMemory: fail, getPropertyValue: fail },
    },
    webapis: { productinfo: { getFirmware: fail } },
    XMLHttpRequest: class {
      constructor() {
        fail();
      }
    },
  });
  assert.deepEqual(readings, [{}]);
});

test("partial and malformed replies keep only valid fields", () => {
  const { host, properties, requests, answer } = createHost({
    capabilities: {
      "http://tizen.org/feature/platform.core.cpu.frequency": "1350",
      "http://tizen.org/system/build.date": "2026-13-40",
      "http://tizen.org/system/model_name": "  ",
      "http://tizen.org/feature/platform.core.cpu.arch": 7,
    },
  });
  host.tizen.systeminfo.getAvailableMemory = () => 2e9;
  const { readings, latest } = read(host);
  assert.deepEqual(readings[0], { cpuMHz: 1350, firmware: "T-KSUAKUC-1420.4" });

  answer("STORAGE", { units: [{ type: "INTERNAL", capacity: "big", availableCapacity: 1 }] });
  properties.find((property) => property.name === "NETWORK").failed();
  answer("ETHERNET_NETWORK", null);
  answer("WIFI_NETWORK", "not a record");
  requests[0].reply(200, { device: { name: 7, resolution: "huge", countryCode: "USA", model: "Unknown" } });
  assert.deepEqual(latest(), readings[0]);

  const offline = createHost();
  const reader = read(offline.host);
  offline.answer("NETWORK", { networkType: "NONE" });
  offline.answer("ETHERNET_NETWORK", { ...ETHERNET, status: "DISCONNECTED" });
  offline.requests[0].reply(503, DEVICE_API);
  offline.requests[0].onerror();
  const info = reader.latest();
  assert.equal(info.connection, "none");
  assert.equal("ipAddress" in info, false, "a disconnected TV shows no stale address");
  assert.equal(info.macAddress, ETHERNET.macAddress);
  assert.equal("name" in info, false);
});

test("cancelling aborts the pending request and suppresses late answers", () => {
  const { host, requests, answer } = createHost();
  const { readings, cancel } = read(host);
  answer("STORAGE", STORAGE);
  assert.equal(readings.length, 2);
  cancel();
  cancel();
  assert.equal(requests[0].aborted, 1);
  answer("NETWORK", { networkType: "ETHERNET" });
  answer("ETHERNET_NETWORK", ETHERNET);
  requests[0].reply(200, DEVICE_API);
  requests[0].ontimeout();
  assert.equal(readings.length, 2);

  const finished = createHost();
  const done = read(finished.host);
  finished.requests[0].ontimeout();
  done.cancel();
  assert.equal(finished.requests[0].aborted, 0, "a settled request is not aborted");
});
