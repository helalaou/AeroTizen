import type { InputSource } from "../contracts/launcher";
import { USB_MEDIA_SOURCE } from "../shared/inputs/inputSources";

export const previewInputs: readonly InputSource[] = Object.freeze([
  Object.freeze({ type: "HDMI", number: 1, editName: "Xbox", connected: true }),
  Object.freeze({ type: "HDMI", number: 2, connected: false }),
  Object.freeze({ type: "HDMI", number: 3, editName: "PC", connected: false }),
  USB_MEDIA_SOURCE,
  Object.freeze({ type: "TV", number: 1, connected: true }),
]);
