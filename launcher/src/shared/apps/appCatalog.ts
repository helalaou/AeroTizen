import type { InstalledApp } from "../../contracts/launcher";

import { apps } from "./appCatalog.json";
import { artworkAlias } from "./appNames";

interface AppVariant {
  readonly appId: string;
  readonly preloaded?: boolean;
  readonly sideloaded?: boolean;
  // The first ID is the default. Continue Watching tries the other IDs in order.
  readonly storeIds: readonly string[];
}

export interface AppCatalogEntry {
  readonly key: string;
  readonly legacy?: { readonly artworkNames?: readonly string[] };
  readonly name: string;
  readonly variants: readonly AppVariant[];
}

type ArtworkIdentity = Pick<InstalledApp, "id"> & Partial<Pick<InstalledApp, "name">>;

export interface AppCatalog {
  readonly apps: readonly AppCatalogEntry[];
  artworkStoreId(app: ArtworkIdentity): string | null;
  isSideloaded(id: string): boolean;
  preloadedStoreId(id: string): string | null;
  storeId(id: string): string | null;
  storeIdByName(name: string): string | null;
  storeIds(id: string): readonly string[];
}

const NO_STORE_IDS: readonly string[] = Object.freeze([]);

export const createAppCatalog = (entries: readonly AppCatalogEntry[]): AppCatalog => {
  const byId = new Map<string, readonly string[]>();
  const byName = new Map<string, string | null>();
  const byEntryName = new Map<string, string>();
  const preloaded = new Map<string, string>();
  const sideloaded = new Set<string>();
  for (const entry of entries) {
    for (const variant of entry.variants) {
      const storeIds = Object.freeze([...variant.storeIds]);
      const [storeId, ...alternateIds] = storeIds;
      byId.set(variant.appId, storeIds);
      if (storeId) {
        byId.set(storeId, storeIds);
      }
      // A TV that gives an alternate ID directly has already identified the store entry.
      alternateIds.forEach((id) => byId.set(id, Object.freeze([id])));
      if (variant.sideloaded) {
        sideloaded.add(variant.appId);
      }
      if (variant.preloaded && storeId) {
        preloaded.set(variant.appId, storeId);
      }
    }
    const entryStoreId = entry.variants.find((variant) => variant.storeIds.length)?.storeIds[0];
    if (entryStoreId && !byEntryName.has(artworkAlias(entry.name))) {
      byEntryName.set(artworkAlias(entry.name), entryStoreId);
    }
    for (const name of entry.legacy?.artworkNames || []) {
      if (!byName.has(name)) {
        byName.set(name, entry.variants[0]?.storeIds[0] ?? null);
      }
    }
  }
  return Object.freeze({
    apps: entries,
    artworkStoreId: (app: ArtworkIdentity) => {
      const storeIds = byId.get(app.id);
      if (storeIds) {
        return storeIds[0] ?? null;
      }
      return byName.get(artworkAlias(app.name || "")) || null;
    },
    isSideloaded: (id: string) => sideloaded.has(id),
    preloadedStoreId: (id: string) => preloaded.get(id) || null,
    storeId: (id: string) => byId.get(id)?.[0] ?? null,
    storeIdByName: (name: string) => byEntryName.get(artworkAlias(name)) || null,
    storeIds: (id: string) => byId.get(id) ?? NO_STORE_IDS,
  });
};

export const appCatalog = createAppCatalog(apps);
