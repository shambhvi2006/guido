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
}

export type ToContent =
  | { type: "scan" }
  | { type: "point"; n: number; label: string }
  | { type: "choices"; ns: number[] }
  | { type: "clear" };

export type FromContent =
  | { type: "scanResult"; url: string; title: string; elements: PageElement[] }
  | { type: "clicked"; n: number };
