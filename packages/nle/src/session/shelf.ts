import {
  packCardAssetKinds,
  type PackAssetCard,
  type PackAudioAssetCard,
  type PackAudioPreview,
  type PackCard,
  type PackCardAssetKind,
  type PackCardPreview,
  type PackLocalizedText,
  type PackOfferingCard,
  type PackVisualAssetCard,
  type PackVisualPreview,
} from "@hypit/project";

export const shelfFormat = "hypit.shelf.v1" as const;

export const shelfTabIds = [
  "assets",
  "audio",
  "text",
  "component",
  "effect",
  "transition",
] as const;

export type ShelfTabId = typeof shelfTabIds[number];

/** Only direct audiovisual media may appear as Asset cards on the NLE Shelf. */
export const shelfAssetKinds = packCardAssetKinds;
export type ShelfAssetKind = PackCardAssetKind;

export type ShelfVisualPreview = PackVisualPreview;
export type ShelfAudioPreview = PackAudioPreview;
export type ShelfCardPreview = PackCardPreview;

export type ShelfSection = {
  readonly id: string;
  readonly label: PackLocalizedText;
  readonly cards: readonly string[];
};

/** Offering card referencing a Pack component package Offering (`@<packId>/<slug>#<offering>`). */
export type ShelfOfferingCard = PackOfferingCard;

/** Visual media asset card (`video` / `image`) referencing a Pack asset under `assets/`. */
export type ShelfVisualAssetCard = PackVisualAssetCard;

/** Audio media asset card (`audio`) referencing a Pack asset under `assets/`. */
export type ShelfAudioAssetCard = PackAudioAssetCard;

export type ShelfAssetCard = PackAssetCard;

export type ShelfCard = PackCard;

export type ShelfSnapshot = {
  readonly format: typeof shelfFormat;
  readonly updatedAt?: string;
  readonly cards: Readonly<Record<string, ShelfCard>>;
  readonly tabs: Readonly<Partial<Record<ShelfTabId, readonly ShelfSection[]>>>;
};

export type ProjectedShelfOfferingCard = ShelfOfferingCard & {
  readonly ready: boolean;
  readonly incompatible?: boolean;
};

export type ProjectedShelfVisualAssetCard = ShelfVisualAssetCard & {
  readonly ready: boolean;
  readonly incompatible?: boolean;
};

export type ProjectedShelfAudioAssetCard = ShelfAudioAssetCard & {
  readonly ready: boolean;
  readonly incompatible?: boolean;
};

export type ProjectedShelfAssetCard = ProjectedShelfVisualAssetCard | ProjectedShelfAudioAssetCard;

export type ProjectedShelfCard = ProjectedShelfOfferingCard | ProjectedShelfAssetCard;

export type NleShelfProjection = {
  readonly format: typeof shelfFormat;
  readonly source: "bundled" | "cache" | "remote";
  readonly revision?: string;
  readonly updatedAt?: string;
  readonly cards: Readonly<Record<string, ProjectedShelfCard>>;
  readonly tabs: Readonly<Partial<Record<ShelfTabId, readonly ShelfSection[]>>>;
};

export type NleShelfChangeListener = () => void;

/** Read-only NLE Shelf curation catalog (`shelf/v1` channel + local Pack readiness projection). */
export type NleShelfCatalog = {
  observe(options?: { readonly refresh?: boolean }): Promise<NleShelfProjection>;
  subscribe(listener: NleShelfChangeListener): () => void;
  checkNow?(): void;
  close?(): void | Promise<void>;
};
