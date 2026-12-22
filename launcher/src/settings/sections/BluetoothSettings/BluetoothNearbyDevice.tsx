import type { BluetoothDevice } from "../../../contracts/bluetooth";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";

import { BluetoothDeviceField } from "./BluetoothDeviceField";
import type { BluetoothPane } from "./useBluetoothSettings";
import { BLUETOOTH_FOCUS } from "./useBluetoothSettings";

export const BluetoothNearbyDevice = ({
  device,
  duplicate,
  pane,
}: {
  device: BluetoothDevice;
  duplicate: boolean;
  pane: BluetoothPane;
}) => {
  const { t } = useTranslation();
  const pairing = pane.pairing;
  const state = pairing?.address === device.address ? pairing.status : undefined;
  const otherBusy = pairing?.status === "busy" && state !== "busy";
  let label: MessageKey = "settings.bluetooth.pair";
  if (state === "busy") {
    label = "settings.bluetooth.pairing";
  } else if (state === "failed") {
    label = "settings.bluetooth.tryAgain";
  }
  return (
    <BluetoothDeviceField
      device={device}
      title={device.name}
      status={state === "failed" ? t("settings.bluetooth.pairFailed") : undefined}
      notes={duplicate ? [device.address] : []}
    >
      <ControlGroup id={"bluetooth-pair:" + device.address}>
        <ChoiceOption
          id={BLUETOOTH_FOCUS.found(device.address)}
          fill
          ariaLabel={t("settings.bluetooth.pairLabel", { device: device.name })}
          busy={state === "busy"}
          disabled={state === "busy" || otherBusy}
          onSelect={() => pane.pair(device)}
        >
          {t(label)}
        </ChoiceOption>
      </ControlGroup>
    </BluetoothDeviceField>
  );
};
