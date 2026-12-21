import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsSection } from "../../components/SettingsSection/SettingsSection";

import { BluetoothDeviceActions } from "./BluetoothDeviceActions";
import { BluetoothDeviceField } from "./BluetoothDeviceField";
import styles from "./BluetoothSettings.module.css";
import { sharedNames } from "./sharedNames";
import type { BluetoothPane } from "./useBluetoothSettings";
import { BLUETOOTH_ACTIONS_ID, BLUETOOTH_FOCUS } from "./useBluetoothSettings";

export const BluetoothPairedDevices = ({ pane }: { pane: BluetoothPane }) => {
  const { t } = useTranslation();
  let empty: MessageKey | null = null;
  if (!pane.pairedLoaded) {
    empty = "settings.bluetooth.loading";
  } else if (!pane.paired.length) {
    empty = "settings.bluetooth.noPaired";
  }
  const shared = sharedNames(pane.paired, pane.displayName);
  return (
    <SettingsSection title={t("settings.bluetooth.paired")}>
      {empty ? (
        <SettingsHint class={styles.message} role="status">
          {t(empty)}
        </SettingsHint>
      ) : (
        <div data-bluetooth-paired>
          {pane.paired.map((device) => {
            const expanded = pane.selected?.address === device.address;
            const name = pane.displayName(device);
            const notes = [
              ...(name !== device.name ? [device.name] : []),
              ...(shared.has(name) ? [device.address] : []),
            ];
            return (
              <BluetoothDeviceField
                key={device.address}
                device={device}
                title={name}
                status={t(device.connected ? "settings.bluetooth.connected" : "settings.bluetooth.pairedStatus")}
                notes={notes}
                details={expanded ? <BluetoothDeviceActions pane={pane} device={device} /> : undefined}
              >
                <ControlGroup id={"bluetooth-manage:" + device.address}>
                  <ChoiceOption
                    id={BLUETOOTH_FOCUS.device(device.address)}
                    fill
                    ariaLabel={t("settings.bluetooth.manageLabel", { device: name })}
                    controls={expanded ? BLUETOOTH_ACTIONS_ID : undefined}
                    expanded={expanded}
                    onSelect={() => pane.toggleDevice(device)}
                  >
                    {t(expanded ? "settings.bluetooth.done" : "settings.bluetooth.manage")}
                  </ChoiceOption>
                </ControlGroup>
              </BluetoothDeviceField>
            );
          })}
        </div>
      )}
    </SettingsSection>
  );
};
