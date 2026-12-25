import { flushSync } from "preact/compat";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";

import type { HomeLayoutId } from "../../shared/homeLayout";
import { useStore } from "../../shared/hooks/useStore";
import { useTranslation } from "../../shared/i18n/useTranslation";
import type { Direction } from "../../shared/navigation/createNavigation";
import { categories } from "../layout/categories";
import type { SettingsInventorySnapshot } from "../types";

import { useSettingsEnvironment } from "./useSettingsEnvironment";

export interface SettingsLayout extends SettingsInventorySnapshot {
  animated: boolean;
  continueEnabled: boolean;
  dateEnabled: boolean;
  hdmiExceptionsEnabled: boolean;
  homeLayout: HomeLayoutId;
  locationLabel?: string;
  timeEnabled: boolean;
  weatherEnabled: boolean;
}
const SPACE_KEY = 32;
const SIDEBAR_EDGE_TOLERANCE_PX = 64;
const TEXT_SCROLL_STEP_PX = 160;
const FIELD_CONTROLS_SELECTOR = "[data-settings-field-controls], [data-settings-field-details]";

export const useSettingsNavigation = (
  active: boolean,
  {
    apps,
    inputs,
    continueSources,
    continueMessage,
    continueEnabled,
    animated,
    locationLabel,
    weatherEnabled,
    timeEnabled,
    dateEnabled,
    hdmiExceptionsEnabled,
    homeLayout,
  }: SettingsLayout,
) => {
  const { language } = useTranslation();
  const { navigation, bridge, services, settings, root, drawer, categoryMenu, categoryContent, categoryScroll, panes } =
    useSettingsEnvironment();
  const directions = useMemo<Partial<Record<number, Direction>>>(() => {
    const { KEY } = services.config;
    return { [KEY.LEFT]: "left", [KEY.RIGHT]: "right", [KEY.UP]: "up", [KEY.DOWN]: "down" };
  }, [services.config]);
  const category = useStore(drawer);
  const scopeRevision = useStore(bridge.inputScope);
  const previousDrawer = useRef<typeof category>();
  useLayoutEffect(() => {
    if (active && !previousDrawer.current && category.expanded) {
      drawer.set({ ...category, expanded: false });
    }
    navigation.invalidate();
    const drawerScope = category.expanded ? categoryContent.current : categoryMenu.current;
    navigation.setScope?.(drawerScope);
    const moved = previousDrawer.current !== category;
    if (moved) {
      if (categoryScroll.current) {
        categoryScroll.current.scrollTop = 0;
      }
      const key = category.expanded
        ? navigation.firstKey(panes.get(category.category)) || "settings-close"
        : "section:" + category.category;
      navigation.reset(key);
    }
    previousDrawer.current = active ? category : undefined;
    if (active) {
      // The pages render after this, so one that was just left can still have its own input scope.
      if (moved || bridge.inputScope.getPath().length === 1) {
        navigation.focus();
      }
    } else {
      navigation.clear();
    }
  }, [
    active,
    apps,
    inputs,
    continueSources,
    continueMessage,
    continueEnabled,
    animated,
    locationLabel,
    weatherEnabled,
    timeEnabled,
    dateEnabled,
    hdmiExceptionsEnabled,
    homeLayout,
    language,
    navigation,
    settings,
    category,
    scopeRevision,
    bridge,
    root,
    drawer,
    categoryContent,
    categoryMenu,
    categoryScroll,
    panes,
  ]);
  useLayoutEffect(() => {
    if (!active) {
      return;
    }
    const resize = () => {
      navigation.invalidate();
      if (bridge.inputScope.getPath().length === 1) {
        flushSync(() => navigation.focus());
      }
    };
    window.addEventListener("resize", resize);
    const unregister = bridge.register({
      focus: () => {
        if (bridge.inputScope.getPath().length === 1) {
          flushSync(() => navigation.focus());
        }
      },
      blur: () => {
        const activeElement = document.activeElement;
        if (activeElement instanceof HTMLElement && root.current?.contains(activeElement)) {
          activeElement.blur();
        }
        navigation.clear();
      },
      keydown: (code, event) => {
        const K = services.config.KEY;
        // Remote input and native focus can arrive before the next render.
        const currentDrawer = drawer.getSnapshot();
        const current = navigation.current();
        // The sidebar sits on the right in right-to-left languages, so the keys that
        // open a section and return to the sidebar swap sides with it.
        const rtl = document.documentElement.dir === "rtl";
        const into = rtl ? K.LEFT : K.RIGHT;
        const out = rtl ? K.RIGHT : K.LEFT;
        if (!currentDrawer.expanded) {
          event.preventDefault();
          if (code === K.BACK || code === K.ESC) {
            bridge.close();
          } else if (code === K.UP || code === K.DOWN) {
            flushSync(() => {
              navigation.move(code === K.UP ? "up" : "down");
              const next = categories.find((item) => navigation.getSnapshot() === "section:" + item.id);
              if (next && next.id !== currentDrawer.category) {
                drawer.set({ category: next.id, expanded: false });
              }
            });
          } else if (current?.id === "escape") {
            if (code === K.ENTER || code === SPACE_KEY) {
              current.click();
            }
          } else if (code === into || code === K.ENTER || code === SPACE_KEY) {
            const focusedCategory = categories.find((item) => current?.dataset.key === "section:" + item.id);
            flushSync(() => drawer.set({ category: focusedCategory?.id ?? currentDrawer.category, expanded: true }));
          }
          return;
        }
        const pane = categoryContent.current?.getBoundingClientRect();
        const field = current?.closest(FIELD_CONTROLS_SELECTOR);
        const edge = field?.querySelector("[data-key]")?.getBoundingClientRect() ?? pane;
        const atSidebarEdge = (box: DOMRect) =>
          rtl
            ? box.right >= (edge?.right || 0) - SIDEBAR_EDGE_TOLERANCE_PX
            : box.left <= (edge?.left || 0) + SIDEBAR_EDGE_TOLERANCE_PX;
        const leavesPane =
          code === out &&
          current &&
          (atSidebarEdge(current.getBoundingClientRect()) ||
            (current.dataset.key === "settings-close" && !navigation.firstKey(panes.get(currentDrawer.category))));
        if (code === K.BACK || code === K.ESC || leavesPane) {
          event.preventDefault();
          flushSync(() => drawer.set({ ...currentDrawer, expanded: false }));
          return;
        }
        const role = current?.getAttribute("role");
        const acceptsSpace = role === "button" || role === "switch";
        if (code === K.ENTER || (code === SPACE_KEY && acceptsSpace)) {
          event.preventDefault();
          current?.click();
          return;
        }
        const direction = directions[code];
        if (direction) {
          event.preventDefault();
          const scroll = categoryScroll.current;
          const firstKey = navigation.firstKey(panes.get(currentDrawer.category));
          // Text past the last control has nothing to focus, so Down scrolls to it and Up scrolls back.
          if (code === K.UP && scroll?.scrollTop && current?.dataset.key === firstKey) {
            scroll.scrollTop -= TEXT_SCROLL_STEP_PX;
            return;
          }
          const scrollTop = scroll?.scrollTop ?? 0;
          flushSync(() => {
            navigation.move(direction);
            if (code === K.DOWN && scroll && navigation.current() === current) {
              // Moving refocuses the last control, which scrolls it back into view first.
              scroll.scrollTop = scrollTop + TEXT_SCROLL_STEP_PX;
            }
            // An incomplete row can start inside the field's first column.
            if (code === out && navigation.current() === current) {
              drawer.set({ ...currentDrawer, expanded: false });
            }
          });
        }
      },
    });
    return () => {
      unregister();
      window.removeEventListener("resize", resize);
      navigation.clear();
    };
  }, [active, bridge, navigation, root, services, drawer, categoryContent, categoryScroll, directions, panes]);
};
