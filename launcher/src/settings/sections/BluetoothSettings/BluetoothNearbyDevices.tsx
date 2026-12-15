import { isUnnamedBluetoothDevice } from "../../../shared/bluetooth/bluetoothDevices";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsSection } from "../../components/SettingsSection/SettingsSection";
import { SettingsToggle } from "../../components/SettingsToggle/SettingsToggle";

import { BluetoothDeviceRow } from "./BluetoothDeviceRow";
import styles from "./BluetoothSettings.module.css";
import type { BluetoothPane } from "./useBluetoothSettings";
import { BLUETOOTH_FOCUS } from "./useBluetoothSettings";

const SCAN_BUTTON: Readonly<Record<BluetoothPane["scan"], MessageKey>> = {
  idle: "settings.bluetooth.add",
  scanning: "settings.bluetooth.searching",
  done: "settings.bluetooth.searchAgain",
  failed: "settings.bluetooth.searchAgain",
};

export const BluetoothNearbyDevices = ({ pane }: { pane: BluetoothPane }) => {
  const { t } = useTranslation();
  const named = pane.found.filter((device) => !isUnnamedBluetoothDevice(device));
  const unnamed = pane.found.filter(isUnnamedBluetoothDevice);
  const visible = pane.showUnnamed ? [...named, ...unnamed] : named;
  const pairing = pane.pairing;
  const failedDevice = pairing?.status === "failed" ? pane.found.find((d) => d.address === pairing.address) : undefined;
  let message: MessageKey | null = null;
  if (pane.scan === "failed") {
    message = "settings.bluetooth.searchFailed";
  } else if (pane.scan === "done" && !pane.found.length) {
    message = "settings.bluetooth.noneFound";
  }
  const scanning = pane.scan === "scanning";
  return (
    <SettingsSection title={t("settings.bluetooth.nearby")}>
      <SettingsField title={t("settings.bluetooth.addTitle")} description={t("settings.bluetooth.addTip")}>
        <ControlGroup id="bluetooth-scan">
          <ChoiceOption id={BLUETOOTH_FOCUS.add} fill busy={scanning} disabled={scanning} onSelect={pane.search}>
            {t(SCAN_BUTTON[pane.scan])}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
      {message && (
        <SettingsHint class={styles.message} role="status">
          {t(message)}
        </SettingsHint>
      )}
      {visible.length > 0 && (
        <div class={styles.list} data-bluetooth-found>
          {visible.map((device) => {
            const state = pairing?.address === device.address ? pairing.status : undefined;
            let status: string | undefined;
            if (state === "busy") {
              status = t("settings.bluetooth.pairing");
            } else if (state === "failed") {
              status = t("settings.bluetooth.pairFailedShort");
            }
            return (
              <BluetoothDeviceRow
                key={device.address}
                device={device}
                focusKey={BLUETOOTH_FOCUS.found(device.address)}
                status={status}
                busy={state === "busy"}
                onSelect={() => {
                  if (pairing?.status !== "busy") {
                    void pane.pair(device);
                  }
                }}
              />
            );
          })}
        </div>
      )}
      {failedDevice && (
        <SettingsField
          title={t("settings.bluetooth.pairFailed", { device: failedDevice.name })}
          description={t("settings.bluetooth.pairFailedHint")}
        >
          <ControlGroup id="bluetooth-retry">
            <ChoiceOption id={BLUETOOTH_FOCUS.retry} fill onSelect={() => void pane.pair(failedDevice)}>
              {t("settings.bluetooth.tryAgain")}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
      )}
      {unnamed.length > 0 && (
        <SettingsField title={t("settings.bluetooth.showUnnamed")} description={t("settings.bluetooth.unnamedHint")}>
          <SettingsToggle
            focusKey="bluetooth:unnamed"
            label={t("settings.bluetooth.showUnnamed")}
            checked={pane.showUnnamed}
            onChange={pane.setShowUnnamed}
          />
        </SettingsField>
      )}
    </SettingsSection>
  );
};
