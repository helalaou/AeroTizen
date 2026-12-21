import { useTranslation } from "../../../shared/i18n/useTranslation";
import { InputScopeContext } from "../../../shared/input/context";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";

import { BluetoothAddDevice } from "./BluetoothAddDevice";
import { BluetoothNearbyDevices } from "./BluetoothNearbyDevices";
import { BluetoothPairedDevices } from "./BluetoothPairedDevices";
import styles from "./BluetoothSettings.module.css";
import { BLUETOOTH_FOCUS, useBluetoothSettings } from "./useBluetoothSettings";

export const BluetoothSettings = ({ active }: { active: boolean }) => {
  const { t } = useTranslation();
  const pane = useBluetoothSettings(active);
  if (pane.adapter === "unavailable") {
    return (
      <SettingsHint class={styles.message} role="status" data-bluetooth-state="unavailable">
        {t("settings.bluetooth.unavailable")}
      </SettingsHint>
    );
  }
  if (pane.adapter === "off") {
    const busy = pane.power === "busy";
    return (
      <SettingsField
        title={t("settings.bluetooth.off")}
        description={t("settings.bluetooth.offHint")}
        detailsHidden={pane.power !== "failed"}
        details={
          <SettingsHint class={styles.actionHint} role="status">
            {pane.power === "failed" && t("settings.bluetooth.turnOnFailed")}
          </SettingsHint>
        }
      >
        <ControlGroup id="bluetooth-power">
          <ChoiceOption id={BLUETOOTH_FOCUS.turnOn} fill busy={busy} disabled={busy} onSelect={pane.turnOn}>
            {t(busy ? "settings.bluetooth.turningOn" : "settings.bluetooth.turnOn")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
    );
  }
  return (
    <InputScopeContext.Provider value={pane.inputScope}>
      <div data-bluetooth-state="on">
        <BluetoothAddDevice pane={pane} />
        <BluetoothNearbyDevices pane={pane} />
        <BluetoothPairedDevices pane={pane} />
      </div>
    </InputScopeContext.Provider>
  );
};
