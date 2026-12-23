import { House, X } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { memo } from "preact/compat";

import { Wordmark } from "../../../shared/components/Wordmark/Wordmark";
import { useStore } from "../../../shared/hooks/useStore";
import type { Translate } from "../../../shared/i18n/createTranslations";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { SettingsControl } from "../../components/SettingsControl/SettingsControl";
import { SettingsHeading } from "../../components/SettingsHeading/SettingsHeading";
import { SettingsPanel } from "../../components/SettingsPanel/SettingsPanel";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";
import type { SettingsLayout } from "../../hooks/useSettingsNavigation";
import { useSettingsNavigation } from "../../hooks/useSettingsNavigation";
import type { Category } from "../categories";
import { categories, categoryTitle } from "../categories";
import { SettingsCategory } from "../SettingsCategory/SettingsCategory";
import { SettingsFocusIndicator } from "../SettingsFocusIndicator/SettingsFocusIndicator";
import { SettingsHelp } from "../SettingsHelp/SettingsHelp";

import styles from "./SettingsDrawer.module.css";

const paneKicker = (category: Category, t: Translate) => {
  if (category === "about") {
    return;
  }
  if (category === "tv") {
    return t("settings.drawer.device");
  }
  return t("settings.drawer.customisation");
};

interface SettingsPaneProps {
  children: ComponentChildren;
  current: boolean;
  id: Category;
  open: boolean;
}

// A page out of sight is drawn again when it is shown, not at every change of a setting or the app list.
const SettingsPane = memo(
  ({ children, current, id }: SettingsPaneProps) => {
    const { panes } = useSettingsEnvironment();
    return (
      <section
        class={styles.pane}
        data-section-pane={id}
        ref={(node) => {
          if (node) {
            panes.set(id, node);
          } else {
            panes.delete(id);
          }
        }}
        hidden={!current}
      >
        {children}
      </section>
    );
  },
  (previous, next) => previous.open === next.open && !(next.open && (previous.current || next.current)),
);

interface SettingsDrawerProps {
  layout: SettingsLayout;
  open: boolean;
  panes: Record<Category, ComponentChildren>;
}

// Categories and remote behaviour are shared by both appearance themes.
// Moving through the sidebar renders only this frame: the panes that it receives stay the same.
export const SettingsDrawer = ({ open, layout, panes }: SettingsDrawerProps) => {
  const { drawer, categoryMenu, categoryContent, categoryScroll, bridge, actions, updates } = useSettingsEnvironment();
  useSettingsNavigation(open, layout);
  const state = useStore(drawer);
  const { unread } = useStore(updates);
  const { t } = useTranslation();
  const active = categories.find((category) => category.id === state.category);
  const headingKey = state.category === "about" ? "settings.about.heading" : active?.title;
  const expanded = state.expanded ? "true" : "false";
  return (
    <SettingsPanel class={styles.frame} data-settings-drawer="frame" data-expanded={expanded}>
      <aside class={styles.sidebar} data-settings-drawer="sidebar" data-expanded={expanded}>
        <div class={styles.head}>
          <Wordmark class={styles.wordmark} />
          <h2 class={styles.sidebarTitle}>{t("common.settings")}</h2>
        </div>
        <div class={styles.menu} data-settings-drawer="menu" ref={categoryMenu}>
          <SettingsFocusIndicator container={categoryMenu} sidebar />
          {categories.map((category) => {
            const hasUpdate = category.id === "about" && unread;
            const current = state.category === category.id;
            return (
              <SettingsCategory
                key={category.id}
                focusKey={"section:" + category.id}
                accessibleLabel={hasUpdate ? t("settings.about.sectionNotice") : categoryTitle(category, t)}
                expanded={current && state.expanded}
                current={current}
                icon={category.icon}
                label={categoryTitle(category, t)}
                hint={t(hasUpdate ? "settings.about.updateAvailable" : category.hint)}
                notice={hasUpdate}
                onSelect={() => drawer.set({ category: category.id, expanded: true })}
              />
            );
          })}
          <div class={styles.return}>
            <SettingsCategory
              id="escape"
              focusKey="escape"
              variant="return"
              icon={House}
              label={t("common.samsungHome")}
              onSelect={actions.useSamsungHome}
            />
          </div>
        </div>
        <SettingsHelp />
      </aside>
      <div class={styles.main} data-settings-drawer="main" ref={categoryContent} hidden={!state.expanded}>
        <SettingsHeading
          class={styles.contentHead}
          kicker={paneKicker(state.category, t)}
          title={headingKey ? t(headingKey) : ""}
          data-settings-title
        >
          <SettingsControl
            class={styles.close}
            focusKey="settings-close"
            role="button"
            aria-label={t("settings.drawer.close")}
            onClick={bridge.close}
          >
            <Icon icon={X} />
          </SettingsControl>
        </SettingsHeading>
        <div class={styles.scroll} data-settings-drawer="scroll" ref={categoryScroll}>
          <SettingsFocusIndicator container={categoryScroll} />
          {categories.map((category) => (
            <SettingsPane key={category.id} id={category.id} current={category.id === state.category} open={open}>
              {panes[category.id]}
            </SettingsPane>
          ))}
        </div>
      </div>
    </SettingsPanel>
  );
};
