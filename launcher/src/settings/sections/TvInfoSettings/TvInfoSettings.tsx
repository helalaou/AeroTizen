import { useEffect, useState } from "preact/hooks";

import type { DeviceInfo } from "../../../contracts/deviceInfo";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";

import { tvInfoGroups } from "./tvInfoGroups";
import styles from "./TvInfoSettings.module.css";

const MASKED_VALUE = "••••";
const PERCENT = 100;

// Used share of a capacity, as a bar width.
const usageWidth = (usage: number) => Math.min(PERCENT, Math.max(0, usage * PERCENT)) + "%";

const withoutNetwork = (info: DeviceInfo): DeviceInfo => ({
  ...info,
  connection: undefined,
  wifiName: undefined,
  ipAddress: undefined,
  ipv6Address: undefined,
  macAddress: undefined,
});

export const TvInfoSettings = ({ active }: { active: boolean }) => {
  const { drawer, services } = useSettingsEnvironment();
  const { t } = useTranslation();
  const current = useStoreSelector(drawer, (state) => state.category === "tv");
  const expanded = useStoreSelector(drawer, (state) => state.expanded);
  const reading = active && current;
  const visible = reading && expanded;
  const [info, setInfo] = useState<DeviceInfo | null>(null);
  // Addresses are hidden by default so photos of the screen do not reveal them.
  const [showAddresses, setShowAddresses] = useState(false);
  useEffect(() => {
    if (!reading) {
      return undefined;
    }
    // The pane stays mounted, so opening it reads again. The TV facts stay while that loads, but the
    // connection may have changed since, so the earlier network rows are dropped first.
    setInfo((previous) => previous && withoutNetwork(previous));
    return services.readDeviceInfo((next) =>
      setInfo((previous) => (previous ? { ...withoutNetwork(previous), ...next } : next)),
    );
  }, [reading, expanded, services]);
  useEffect(() => {
    // Hide the addresses again whenever a visit ends.
    if (!visible) {
      setShowAddresses(false);
    }
  }, [visible]);
  if (!info) {
    return (
      <SettingsHint class={styles.status} role="status" data-tv-info-status>
        {t("settings.tv.reading")}
      </SettingsHint>
    );
  }
  const groups = tvInfoGroups(info, t);
  const hasPrivateRows = groups.some((group) => group.rows.some((row) => row.private));
  return (
    <div class={styles.groups} data-tv-info>
      {groups.map((group) => (
        <section key={group.id} class={styles.group} data-tv-info-group={group.id}>
          <h4 class={styles.title}>{t(group.title)}</h4>
          {group.rows.length > 0 ? (
            <dl class={styles.facts}>
              {group.rows.map((row) => (
                <div key={row.key} class={styles.fact} data-tv-info-row={row.key}>
                  <dt class={styles.term}>{row.label}</dt>
                  {row.private && !showAddresses ? (
                    <dd class={styles.definition} aria-label={t("settings.tv.hidden")}>
                      {MASKED_VALUE}
                    </dd>
                  ) : (
                    <dd class={styles.definition}>
                      {/* Isolate Latin model names and addresses inside right-to-left text. */}
                      <bdi>{row.value}</bdi>
                      {row.usage !== undefined && (
                        <span class={styles.usage} aria-hidden="true">
                          <span class={styles.used} style={{ width: usageWidth(row.usage) }} />
                        </span>
                      )}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          ) : (
            <p class={styles.empty}>{t("settings.tv.notAvailable")}</p>
          )}
        </section>
      ))}
      {hasPrivateRows && (
        <div class={styles.actions}>
          <ControlGroup id="tv-address-actions">
            <ChoiceOption id="tv:addresses" fill inline onSelect={() => setShowAddresses((shown) => !shown)}>
              {t(showAddresses ? "settings.tv.hideAddresses" : "settings.tv.showAddresses")}
            </ChoiceOption>
          </ControlGroup>
        </div>
      )}
    </div>
  );
};
