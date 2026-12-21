import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";

import type { BluetoothPane } from "./useBluetoothSettings";
import { BLUETOOTH_FOCUS } from "./useBluetoothSettings";

const SCAN_BUTTON: Readonly<Record<BluetoothPane["scan"], MessageKey>> = {
  idle: "settings.bluetooth.search",
  scanning: "settings.bluetooth.searching",
  done: "settings.bluetooth.searchAgain",
  failed: "settings.bluetooth.searchAgain",
};

// Stays first and keeps its height, so the button sits in the same place on every visit.
export const BluetoothAddDevice = ({ pane }: { pane: BluetoothPane }) => {
  const { t } = useTranslation();
  let message: MessageKey | null = null;
  if (pane.scan === "failed") {
    message = "settings.bluetooth.searchFailed";
  } else if (pane.scan === "done" && !pane.found.length) {
    message = "settings.bluetooth.noneFound";
  }
  // Searching stops discovery, which would interrupt a pairing in progress.
  const blocked = pane.scan === "scanning" || pane.pairing?.status === "busy";
  return (
    <SettingsField
      title={t("settings.bluetooth.addTitle")}
      description={t("settings.bluetooth.addTip")}
      detailsHidden={!message}
      details={
        <SettingsHint role="status" hidden={!message}>
          {message && t(message)}
        </SettingsHint>
      }
    >
      <ControlGroup id="bluetooth-scan">
        <ChoiceOption
          id={BLUETOOTH_FOCUS.add}
          fill
          busy={pane.scan === "scanning"}
          disabled={blocked}
          onSelect={pane.search}
        >
          {t(SCAN_BUTTON[pane.scan])}
        </ChoiceOption>
      </ControlGroup>
    </SettingsField>
  );
};
