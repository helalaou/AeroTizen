import type { LucideIcon } from "lucide-preact";
import { Bluetooth, Gamepad2, Headphones, Keyboard, Laptop, Mouse, Smartphone, Tv } from "lucide-preact";
import type { ComponentChildren } from "preact";

import type { BluetoothDevice, BluetoothDeviceKind } from "../../../contracts/bluetooth";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { SettingsField } from "../../components/SettingsField/SettingsField";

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
  // The action button on the right, as in the other Settings sections.
  children: ComponentChildren;
  details?: ComponentChildren;
  device: BluetoothDevice;
  // Names other devices in the list share, or reported names replaced by a local one.
  notes?: readonly string[];
  status?: string;
  title: string;
}

// One device as a Settings row: its name and kind on the left, its action on the right.
export const BluetoothDeviceField = ({ children, details, device, notes = [], status, title }: Props) => {
  const { t } = useTranslation();
  const kind = KIND_PRESENTATION[device.kind];
  return (
    <div class={styles.device} data-bluetooth-device={device.address} data-bluetooth-kind={device.kind}>
      <SettingsField
        title={title}
        description={
          <span class={styles.summary}>
            <Icon class={styles.kind} icon={kind.icon} />
            <span class={styles.facts}>
              <span>{t(kind.label)}</span>
              {status && (
                <span data-bluetooth-status data-connected={device.connected ? "true" : undefined}>
                  {status}
                </span>
              )}
              {notes.map((note) => (
                <bdi key={note}>{note}</bdi>
              ))}
            </span>
          </span>
        }
        detailsHidden={details === undefined}
        details={details}
        fullWidthDetails
      >
        {children}
      </SettingsField>
    </div>
  );
};
