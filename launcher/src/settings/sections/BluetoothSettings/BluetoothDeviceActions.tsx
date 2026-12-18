import type { BluetoothDevice } from "../../../contracts/bluetooth";
import { BLUETOOTH_NAME_MAX_LENGTH } from "../../../shared/bluetooth/bluetoothDevices";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { SettingsTextInput } from "../../components/SettingsTextInput/SettingsTextInput";

import styles from "./BluetoothSettings.module.css";
import type { BluetoothPane } from "./useBluetoothSettings";
import { BLUETOOTH_FOCUS } from "./useBluetoothSettings";

export const BluetoothDeviceActions = ({ pane, device }: { device: BluetoothDevice; pane: BluetoothPane }) => {
  const { t } = useTranslation();
  const name = pane.displayName(device);
  const alias = pane.names[device.address];
  const removing = pane.removing?.address === device.address ? pane.removing : null;
  return (
    <div class={styles.actions} id="bluetooth-device-actions" data-bluetooth-actions>
      {device.kind === "controller" && !device.connected && (
        <SettingsHint class={styles.actionHint}>{t("settings.bluetooth.pressButton")}</SettingsHint>
      )}
      {pane.confirming ? (
        <>
          <SettingsHint class={styles.actionHint} role="alert">
            {t("settings.bluetooth.removeConfirm", { device: name })}
          </SettingsHint>
          <ControlGroup id="bluetooth-remove-confirm">
            <ChoiceOption
              id={BLUETOOTH_FOCUS.confirmRemove}
              fill
              busy={removing?.status === "busy"}
              disabled={removing?.status === "busy"}
              onSelect={() => void pane.remove(device)}
            >
              {t(removing?.status === "busy" ? "settings.bluetooth.removing" : "settings.bluetooth.remove")}
            </ChoiceOption>
            <ChoiceOption id={BLUETOOTH_FOCUS.cancelRemove} fill onSelect={pane.cancelRemove}>
              {t("common.cancel")}
            </ChoiceOption>
          </ControlGroup>
        </>
      ) : (
        <>
          <SettingsField title={t("settings.bluetooth.name")} description={t("settings.bluetooth.nameHint")}>
            <SettingsTextInput
              focusKey={BLUETOOTH_FOCUS.rename}
              value={name}
              maxLength={BLUETOOTH_NAME_MAX_LENGTH}
              placeholder={device.name}
              label={t("settings.bluetooth.nameLabel", { device: device.name })}
              onCommit={(value) => pane.rename(device, value)}
            />
          </SettingsField>
          <div class={styles.buttons}>
            <ControlGroup id="bluetooth-device-buttons">
              {alias && (
                <ChoiceOption id={BLUETOOTH_FOCUS.resetName} fill onSelect={() => pane.resetName(device)}>
                  {t("settings.bluetooth.resetName")}
                </ChoiceOption>
              )}
              <ChoiceOption id={BLUETOOTH_FOCUS.remove} fill onSelect={pane.askRemove}>
                {t("settings.bluetooth.remove")}
              </ChoiceOption>
            </ControlGroup>
          </div>
        </>
      )}
      {removing?.status === "failed" && (
        <SettingsHint class={styles.actionHint} role="status">
          {t("settings.bluetooth.removeFailed", { device: name })}
        </SettingsHint>
      )}
    </div>
  );
};
