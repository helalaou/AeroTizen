import type { MessageKey } from "../shared/i18n/catalogues";
import type { Store } from "../shared/state/createStore";

import type { AppsConfig } from "./apps";
import type { DateFormat, SettingsDefaults, TimeFormat } from "./preferences";
import type { InputScope } from "./remoteInput";

export interface InputSource {
  readonly active?: boolean;
  readonly connected?: boolean;
  readonly editName?: string;
  readonly ipControl?: boolean;
  readonly number?: number;
  readonly raw?: unknown;
  readonly type: string;
}

export interface InstalledApp {
  readonly icon?: string;
  readonly id: string;
  readonly name: string;
  readonly storeId?: string;
}
export interface InputOption {
  readonly placeholder?: string;
  readonly port: string;
}
export interface ContinueSource {
  readonly icon?: string;
  readonly id: string;
  /** Provider-owned identity; never a Samsung Store ID. */
  readonly localFeedId?: string;
  readonly name: string;
  readonly status: string;
  readonly storeId: string;
  readonly supportsSeparateBackdrop?: boolean;
}
type BackgroundId = Extract<MessageKey, `scene.${string}`> extends `scene.${infer Id}` ? Id : never;

export interface Background {
  readonly anim?: string;
  readonly category?: "solid" | "gradient";
  readonly id: BackgroundId;
  readonly lightBackground?: boolean;
  /** Flips the wallpaper in right-to-left languages, so its brightest side stays where the layout expects it. */
  readonly mirrorRtl?: boolean;
}
export interface BackgroundOption extends Background {
  readonly preview: string;
  readonly requiresWebGL: boolean;
}
export interface ClockPlatform {
  dateTimeFormat(locales: string[], options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat;
  getDatePattern(): string;
  getLocales(): string[];
  getTimePattern(): string;
}
export interface ClockService extends Store<number> {
  clearTimeWidthCache?(): void;
  DATE_FORMATS: ReadonlyArray<{ id: DateFormat; format(date: Date): string }>;
  defaultTimeFormat(): TimeFormat;
  formatDate(date: Date, format: DateFormat): string;
  formatTime(date: Date, format: TimeFormat): string;
  formatTimeParts?(date: Date, format: TimeFormat): { hour: string; minute: string; dayPeriod: string } | null;
  measureTime(format: TimeFormat, font: string, measureText: (value: string) => number): number;
  measureTimeDeferred?(
    format: TimeFormat,
    font: string,
    measureText: (value: string) => number,
    onWidth: (width: number) => void,
  ): () => void;
  start(): void;
  tick(): void;
}
export type ClockFormatter = Pick<ClockService, "formatDate" | "formatTime" | "subscribe" | "DATE_FORMATS">;
export interface LauncherConfig extends AppsConfig {
  readonly APP_ID: string;
  readonly DEFAULTS?: Partial<SettingsDefaults>;
  readonly KEY: Readonly<
    Record<"LEFT" | "RIGHT" | "UP" | "DOWN" | "ENTER" | "BACK" | "ESC" | "IME_DONE" | "IME_CANCEL", number>
  >;
  readonly LONG_PRESS_MS: number;
  readonly SERVICE_ID: string;
  readonly SERVICE_URL: string;
  readonly SPEED: Readonly<{ MIN: number; MAX: number; STEP: number }>;
  readonly STORAGE_KEY: string;
}
export interface AppPresentation {
  readonly appIcon?: string;
  readonly artwork: readonly string[];
  readonly title: string;
}
export interface NavigationHandlers {
  blur(): void;
  focus(): void;
  keydown(code: number, event: Pick<KeyboardEvent, "preventDefault">): void;
}
export interface RemoteKeyHandler {
  isActive(): boolean;
  keydown(code: number, event: Pick<KeyboardEvent, "preventDefault">): void;
  subscribe?(listener: () => void): () => void;
}
export interface SettingsBridge {
  close(): void;
  focus(): void;
  inputScope: InputScope;
  isOpen(): boolean;
  keydown(code: number, event: Pick<KeyboardEvent, "preventDefault">): void;
  open(): void;
  register(handlers: NavigationHandlers): () => void;
}
export interface ContinueItem {
  readonly backdropImage?: string;
  readonly backgroundImage?: string;
  readonly duration: number;
  readonly episode: number;
  readonly image?: string;
  readonly key: string;
  readonly playback: number;
  readonly season: number;
  readonly sourceIcon?: string;
  readonly sourceId: string;
  readonly sourceName: string;
  readonly thumbnailImage?: string;
  readonly title: string;
}
export interface HomeBridge {
  blur(): void;
  buildRows(): void;
  cancelInput(): void;
  focus(): void;
  inputScope: InputScope;
  keydown(code: number, event: Pick<KeyboardEvent, "preventDefault">): void;
  keyup(code: number): void;
  refreshApps(): void;
  render(): void;
}
