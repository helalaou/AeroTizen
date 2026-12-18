import type { LucideIcon } from "lucide-preact";
import { Bluetooth, Gamepad2, Headphones, Keyboard, Laptop, Mouse, Smartphone, Tv } from "lucide-preact";

import type { BluetoothDevice, BluetoothDeviceKind } from "../../../contracts/bluetooth";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { SettingsControl } from "../../components/SettingsControl/SettingsControl";

import styles from "./BluetoothSettings.module.css";

const KIND_PRESENTATION: Readonly<
  Record<BluetoothDeviceKind, { readonly icon: LucideIcon; readonly label: MessageKey }>
> = {
  controller: { icon: Gamepad2, label: "settings.bluetooth.kind.controller" },
  audio: { icon: Headphones, label: "settings.bluetooth.kind.audio" },
  keyboard: { icon: Keyboard, label: "settings.bluetooth.kind.keyboard" },
  mouse: { icon: Mouse, label: "settings.bluetooth.kind.mouse" },
  phone: { icon: Smartphone, label: "settings.bluetooth.kind.phone" },
  computer: { icon: Laptop, label: "settings.bluetooth.kind.computer" },
  tv: { icon: Tv, label: "settings.bluetooth.kind.tv" },
  other: { icon: Bluetooth, label: "settings.bluetooth.kind.other" },
};

interface Props {
  busy?: boolean;
  device: BluetoothDevice;
  expanded?: boolean;
  focusKey: string;
  // A local name replaces the reported one, which then appears underneath.
  name?: string;
  onSelect(): void;
  status?: string;
}

export const BluetoothDeviceRow = ({ busy, device, expanded, focusKey, name, onSelect, status }: Props) => {
  const { t } = useTranslation();
  const kind = KIND_PRESENTATION[device.kind];
  const title = name || device.name;
  return (
    <SettingsControl
      class={styles.row}
      focusKey={focusKey}
      role="button"
      aria-label={[title, t(kind.label), status].filter(Boolean).join(", ")}
      aria-busy={busy}
      aria-expanded={expanded}
      data-bluetooth-device={device.address}
      data-bluetooth-kind={device.kind}
      onClick={onSelect}
    >
      <Icon class={styles.kind} icon={kind.icon} />
      <span class={styles.names}>
        <bdi class={styles.name}>{title}</bdi>
        {name && <bdi class={styles.original}>{device.name}</bdi>}
      </span>
      {status && (
        <span class={styles.state} data-connected={device.connected ? "true" : undefined}>
          {status}
        </span>
      )}
    </SettingsControl>
  );
};
