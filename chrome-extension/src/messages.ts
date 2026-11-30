// Messages between the side panel and the content script.
export interface PageElement {
  n: number; // 1-based number shown to the model
  tag: string;
  role: string;
  label: string; // visible text / aria-label / placeholder / title / alt
  x: number; // centre, viewport px
  y: number;
  w: number;
  h: number;
  /** Text boxes only: whether something is typed in it. The text itself is never read. */
  field?: "empty" | "filled";
}

export interface FieldInfo { n: number; label: string; placeholder: string; type: string }

export type ToContent =
  | { type: "scan" }
  | { type: "pageFacts" }
  | { type: "formFields" }
  | { type: "pointField"; n: number; label?: string }
  | { type: "point"; n: number; label: string; step?: number; typeText?: string }
  | { type: "choices"; ns: number[]; label?: string }
  | { type: "celebrate"; text: string }
  | { type: "warn"; text: string }
  | { type: "widget"; action: "toggle" | "open" | "close" | "minimize" | "resize"; height?: number }
  | { type: "watchNav" }
  | { type: "clear" };

export type FromContent =
  | { type: "scanResult"; url: string; title: string; elements: PageElement[] }
  | { type: "clicked"; n: number; via?: "enter" }
  | { type: "escape" }
  | { type: "pageFactsResult"; url: string; title: string; text: string; fieldLabels: string[] }
  | { type: "formFieldsResult"; fields: FieldInfo[] };
