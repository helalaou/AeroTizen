import type { InstalledApp } from "../../contracts/launcher";

import { apps } from "./appCatalog.json";
import { artworkAlias } from "./appNames";

interface AppVariant {
  // Store IDs that the same app reports on some TVs, tried after storeId.
  readonly alternateStoreIds?: readonly string[];
  readonly appId: string;
  readonly preloaded?: boolean;
  readonly sideloaded?: boolean;
  readonly storeId?: string;
}

export interface AppCatalogEntry {
  readonly key: string;
  readonly legacy?: { readonly artworkNames?: readonly string[] };
  readonly name: string;
  readonly variants: readonly AppVariant[];
}

type ArtworkIdentity = Pick<InstalledApp, "id"> & Partial<Pick<InstalledApp, "name">>;

export interface AppCatalog {
  alternateStoreIds(id: string): readonly string[];
  readonly apps: readonly AppCatalogEntry[];
  artworkStoreId(app: ArtworkIdentity): string | null;
  preloadedStoreId(id: string): string | null;
  storeId(id: string): string | null;
  storeIdByName(name: string): string | null;
}

const NO_STORE_IDS: readonly string[] = Object.freeze([]);

export const createAppCatalog = (entries: readonly AppCatalogEntry[]): AppCatalog => {
  const byId = new Map<string, string | null>();
  const byName = new Map<string, string | null>();
  const byEntryName = new Map<string, string>();
  const preloaded = new Map<string, string>();
  const alternates = new Map<string, readonly string[]>();
  for (const entry of entries) {
    for (const variant of entry.variants) {
      const storeId = variant.storeId || null;
      if (variant.appId) {
        byId.set(variant.appId, storeId);
      }
      if (variant.storeId) {
        byId.set(variant.storeId, storeId);
      }
      if (variant.storeId && variant.alternateStoreIds?.length) {
        const alternateStoreIds = Object.freeze([...variant.alternateStoreIds]);
        alternates.set(variant.appId, alternateStoreIds);
        alternates.set(variant.storeId, alternateStoreIds);
        // An app reported under an alternate store ID keeps its own artwork and feed ID.
        alternateStoreIds.forEach((alternate) => byId.set(alternate, alternate));
      }
      if (variant.preloaded && variant.storeId) {
        preloaded.set(variant.appId, variant.storeId);
      }
    }
    const entryStoreId = entry.variants.find((variant) => !!variant.storeId)?.storeId;
    if (entryStoreId && !byEntryName.has(artworkAlias(entry.name))) {
      byEntryName.set(artworkAlias(entry.name), entryStoreId);
    }
    for (const name of entry.legacy?.artworkNames || []) {
      if (!byName.has(name)) {
        byName.set(name, entry.variants[0]?.storeId || null);
      }
    }
  }
  return Object.freeze({
    alternateStoreIds: (id: string) => alternates.get(id) || NO_STORE_IDS,
    apps: entries,
    artworkStoreId: (app: ArtworkIdentity) => {
      if (byId.has(app.id)) {
        return byId.get(app.id) || null;
      }
      return byName.get(artworkAlias(app.name || "")) || null;
    },
    preloadedStoreId: (id: string) => preloaded.get(id) || null,
    storeId: (id: string) => byId.get(id) || null,
    storeIdByName: (name: string) => byEntryName.get(artworkAlias(name)) || null,
  });
};

export const appCatalog = createAppCatalog(apps);
