import { act, fireEvent, screen } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import type { DeviceInfo } from "../../../contracts/deviceInfo";
import { createNavigation } from "../../../shared/navigation/createNavigation";
import { createStore } from "../../../shared/state/createStore";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import type { SettingsDrawerState } from "../../layout/categories";

import { TvInfoSettings } from "./TvInfoSettings";

const IP_ADDRESS = "192.0.2.10";
const MAC_ADDRESS = "02:00:00:00:00:10";
const READING: DeviceInfo = {
  name: '65" Crystal UHD',
  model: "UN65DU7200FXZA",
  tizenVersion: "9.0",
  buildDate: "2026-05-14",
  cpuArch: "armv7",
  cpuMHz: 1350,
  memory: { total: 1654726656, available: 686587904 },
  panelResolution: { width: 3840, height: 2160 },
  connection: "ethernet",
  ipAddress: IP_ADDRESS,
  macAddress: MAC_ADDRESS,
};

const environment = vi.hoisted((): { current: unknown } => ({ current: {} }));
vi.mock("../../hooks/useSettingsEnvironment", () => ({ useSettingsEnvironment: () => environment.current }));

const setup = (category: SettingsDrawerState["category"] = "tv") => {
  const reads: { done: (info: DeviceInfo) => void; cancel: ReturnType<typeof vi.fn> }[] = [];
  const drawer = createStore<SettingsDrawerState>({ category, expanded: true });
  environment.current = {
    drawer,
    navigation: createNavigation(() => undefined),
    services: {
      readDeviceInfo(done: (info: DeviceInfo) => void) {
        const cancel = vi.fn();
        reads.push({ done, cancel });
        return cancel;
      },
    },
  };
  const reply = (info: DeviceInfo) => act(() => reads[reads.length - 1].done(info));
  return { reads, drawer, reply };
};

const row = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling;

test("reads only while its pane is current and shows the reading status until the first answer", () => {
  const { reads, drawer } = setup("about");
  const view = renderWithEnglish(<TvInfoSettings active />);
  expect(reads).toHaveLength(0);
  void act(() => drawer.set({ category: "tv", expanded: false }));
  expect(reads).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toBe("Reading TV details…");
  void act(() => drawer.set({ category: "about", expanded: false }));
  expect(reads[0].cancel).toHaveBeenCalledTimes(1);
  void act(() => drawer.set({ category: "tv", expanded: true }));
  view.rerender(<TvInfoSettings active={false} />);
  expect(reads).toHaveLength(2);
  expect(reads[1].cancel).toHaveBeenCalledTimes(1);
});

test("renders formatted facts, omits missing rows and marks empty groups", async () => {
  const { reply } = setup();
  renderWithEnglish(<TvInfoSettings active />);
  await reply(READING);
  expect(row("Name")?.textContent).toBe('65" Crystal UHD');
  expect(row("Processor")?.textContent).toBe("ARMv7 · 1.35 GHz");
  expect(row("Memory")?.textContent).toBe("0.7 GB free of 1.7 GB");
  expect(row("Panel resolution")?.textContent).toBe("3840 × 2160 (4K)");
  expect(row("Connection")?.textContent).toBe("Ethernet");
  expect(screen.queryByText("Model code")).toBeNull();
  expect(screen.queryByText("Storage")).toBeNull();
  expect(screen.queryByText("IPv6 address")).toBeNull();
  expect(screen.queryByText("Wi-Fi name")).toBeNull();
  expect(screen.queryByText("Not available")).toBeNull();

  await reply({ ...READING, storage: { total: 4e9, available: 1e9 } });
  expect(row("Storage")?.textContent).toBe("1.0 GB free of 4.0 GB");
  expect(row("Name")?.textContent).toBe('65" Crystal UHD');
});

test("an empty reading reports each group as not available without an address button", async () => {
  const { reply } = setup();
  renderWithEnglish(<TvInfoSettings active />);
  await reply({});
  expect(screen.getAllByText("Not available")).toHaveLength(4);
  expect(screen.queryByRole("button")).toBeNull();
});

test("network addresses stay hidden until the viewer shows them", async () => {
  const { reply } = setup();
  const view = renderWithEnglish(<TvInfoSettings active />);
  await reply(READING);
  const network = view.container.querySelector('[data-tv-info-group="network"]') as HTMLElement;
  expect(network.textContent).not.toContain(IP_ADDRESS);
  expect(network.textContent).not.toContain(MAC_ADDRESS);
  expect(row("IP address")?.getAttribute("aria-label")).toBe("Hidden");

  fireEvent.click(screen.getByRole("button", { name: "Show addresses" }));
  expect(row("IP address")?.textContent).toBe(IP_ADDRESS);
  expect(row("MAC address")?.textContent).toBe(MAC_ADDRESS);

  fireEvent.click(screen.getByRole("button", { name: "Hide addresses" }));
  expect(network.textContent).not.toContain(IP_ADDRESS);
});

test("addresses are hidden again on every visit", async () => {
  const { drawer, reply } = setup();
  const view = renderWithEnglish(<TvInfoSettings active />);
  await reply(READING);
  const leaveAndReturn: (() => void)[] = [
    // Back to the category list.
    () => {
      void act(() => drawer.set({ category: "tv", expanded: false }));
      void act(() => drawer.set({ category: "tv", expanded: true }));
    },
    // Another category.
    () => {
      void act(() => drawer.set({ category: "about", expanded: true }));
      void act(() => drawer.set({ category: "tv", expanded: true }));
    },
    // Closing Settings.
    () => {
      view.rerender(<TvInfoSettings active={false} />);
      view.rerender(<TvInfoSettings active />);
    },
  ];
  for (const visit of leaveAndReturn) {
    fireEvent.click(screen.getByRole("button", { name: "Show addresses" }));
    expect(row("IP address")?.textContent).toBe(IP_ADDRESS);
    visit();
    await reply(READING);
    expect(row("IP address")?.textContent).not.toBe(IP_ADDRESS);
    expect(screen.getByRole("button", { name: "Show addresses" })).not.toBeNull();
  }
});

test("a new offline reading drops the addresses from the previous visit", async () => {
  const { drawer, reads, reply } = setup();
  renderWithEnglish(<TvInfoSettings active />);
  await reply(READING);
  void act(() => drawer.set({ category: "about", expanded: true }));
  void act(() => drawer.set({ category: "tv", expanded: true }));
  expect(reads).toHaveLength(2);
  await reply({ model: READING.model, connection: "none" });
  expect(row("Connection")?.textContent).toBe("Offline");
  expect(screen.queryByText("IP address")).toBeNull();
  expect(screen.queryByText("MAC address")).toBeNull();
});

test("reopening from the category list reads again and drops the earlier network rows first", async () => {
  const { drawer, reads, reply } = setup();
  renderWithEnglish(<TvInfoSettings active />);
  await reply(READING);
  void act(() => drawer.set({ category: "tv", expanded: false }));
  const before = reads.length;
  void act(() => drawer.set({ category: "tv", expanded: true }));
  expect(reads).toHaveLength(before + 1);
  expect(reads[before - 1].cancel).toHaveBeenCalledTimes(1);
  expect(row("Model")?.textContent).toBe(READING.model);
  expect(screen.queryByText("Connection")).toBeNull();
  expect(screen.queryByText("IP address")).toBeNull();

  await reply({ model: READING.model, connection: "none" });
  expect(row("Connection")?.textContent).toBe("Offline");
  expect(screen.queryByText("IP address")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

test("unmounting cancels the pending read", () => {
  const { reads } = setup();
  const view = renderWithEnglish(<TvInfoSettings active />);
  view.unmount();
  expect(reads[0].cancel).toHaveBeenCalledTimes(1);
});
