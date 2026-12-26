import { AppShell, Box, Burger, Group } from "@mantine/core";
import styles from "../styles.module.css";
import { Wordmark } from "./Wordmark";

export const DESKTOP_HEADER = { height: 64 };
export const MOBILE_HEADER = { height: { base: 52, sm: 0 } };

export function SidebarBrand() {
  return (
    <Box className={`${styles.brandSurface} ${styles.sidebarBrand}`} visibleFrom="sm">
      <Wordmark className={styles.wordmark} />
    </Box>
  );
}

export function Header({ sidebar }: { sidebar?: { opened: boolean; toggle(): void } }) {
  return (
    <AppShell.Header className={styles.brandSurface} hiddenFrom={sidebar ? "sm" : undefined}>
      <Group className={sidebar ? styles.mobileHeaderContent : styles.headerContent} gap="xs" wrap="nowrap">
        {sidebar && (
          <Burger
            className={styles.headerControl}
            opened={sidebar.opened}
            onClick={sidebar.toggle}
            color="white"
            size="sm"
            aria-label="Toggle sidebar"
            aria-expanded={sidebar.opened}
            aria-controls="desktop-sidebar"
          />
        )}
        <Wordmark className={styles.wordmark} />
      </Group>
    </AppShell.Header>
  );
}
