import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsSection } from "../../components/SettingsSection/SettingsSection";

import { BluetoothDeviceActions } from "./BluetoothDeviceActions";
import { BluetoothDeviceRow } from "./BluetoothDeviceRow";
import styles from "./BluetoothSettings.module.css";
import type { BluetoothPane } from "./useBluetoothSettings";
import { BLUETOOTH_FOCUS } from "./useBluetoothSettings";

export const BluetoothPairedDevices = ({ pane }: { pane: BluetoothPane }) => {
  const { t } = useTranslation();
  let empty: MessageKey | null = null;
  if (!pane.pairedLoaded) {
    empty = "settings.bluetooth.loading";
  } else if (!pane.paired.length) {
    empty = "settings.bluetooth.noPaired";
  }
  return (
    <SettingsSection title={t("settings.bluetooth.paired")}>
      {empty ? (
        <SettingsHint class={styles.message} role="status">
          {t(empty)}
        </SettingsHint>
      ) : (
        <div class={styles.list} data-bluetooth-paired>
          {pane.paired.map((device) => {
            const expanded = pane.selected?.address === device.address;
            return (
              <div key={device.address}>
                <BluetoothDeviceRow
                  device={device}
                  focusKey={BLUETOOTH_FOCUS.device(device.address)}
                  name={pane.names[device.address]}
                  status={t(device.connected ? "settings.bluetooth.connected" : "settings.bluetooth.pairedStatus")}
                  expanded={expanded}
                  onSelect={() => pane.toggleDevice(device)}
                />
                {expanded && <BluetoothDeviceActions pane={pane} device={device} />}
              </div>
            );
          })}
        </div>
      )}
    </SettingsSection>
  );
};
