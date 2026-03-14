import { AsciiImageModal } from "../ui/AsciiImageModal";
import { detectAsciiChart } from "../utils/asciiDetector";
import type { Feature } from "./types";

export const asciiImageFeature: Feature = {
  id: "ascii-image",
  detect: detectAsciiChart,
  label: "Convert to Image ✦",
  action: { kind: "modal", component: AsciiImageModal },
};
