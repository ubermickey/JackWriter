import type { ComponentType } from "react";

export interface ModalProps {
  selectedText: string;
  onInsert: (markdown: string) => void;
  onClose: () => void;
}

export interface Feature {
  id: string;
  label: string;
  /** Return true when this feature should offer itself for the current selection */
  detect: (text: string) => boolean;
  action:
    | { kind: "modal"; component: ComponentType<ModalProps> }
    | { kind: "replace"; transform: (text: string) => string }
    | { kind: "insert"; build: (text: string) => string };
}