import { useTranslation } from "../../../shared/i18n/useTranslation";
import { SettingsSection } from "../../components/SettingsSection/SettingsSection";

import { BluetoothNearbyDevice } from "./BluetoothNearbyDevice";
import { sharedNames } from "./sharedNames";
import type { BluetoothPane } from "./useBluetoothSettings";

// Unnamed devices show their address and follow the named ones.
export const BluetoothNearbyDevices = ({ pane }: { pane: BluetoothPane }) => {
  const { t } = useTranslation();
  if (!pane.found.length) {
    return null;
  }
  const shared = sharedNames(pane.found, (device) => device.name);
  return (
    <SettingsSection title={t("settings.bluetooth.nearby")}>
      <div data-bluetooth-found>
        {pane.found.map((device) => (
          <BluetoothNearbyDevice key={device.address} device={device} duplicate={shared.has(device.name)} pane={pane} />
        ))}
      </div>
    </SettingsSection>
  );
};
