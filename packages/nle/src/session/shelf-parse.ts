import {
  packCardKey,
  parsePackCard,
  parsePackLocalizedText,
} from "@hypit/project";
import {
  shelfFormat,
  shelfTabIds,
  type ShelfCard,
  type ShelfSection,
  type ShelfSnapshot,
  type ShelfTabId,
} from "./shelf.js";

export type ParseShelfOptions = {
  readonly strict?: boolean;
  readonly onWarning?: (message: string) => void;
};

const allowedSnapshotKeys = new Set([
  "format",
  "updatedAt",
  "cards",
  "tabs",
]);
const allowedSectionKeys = new Set([
  "id",
  "label",
  "cards",
]);
const validTabIds = new Set<string>(shelfTabIds);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isIsoUtcTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || value.trim() === "") return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

function tabPlacementError(tabId: ShelfTabId, sectionId: string, cardKey: string, card: ShelfCard): string | undefined {
  if (tabId === "assets") {
    if (card.kind !== "asset" || (card.assetKind !== "video" && card.assetKind !== "image")) {
      return `Shelf tabs.assets.${sectionId} card "${cardKey}" must be a visual asset card (video or image).`;
    }
    return undefined;
  }
  if (tabId === "audio") {
    if (card.kind === "asset" && card.assetKind !== "audio") {
      return `Shelf tabs.audio.${sectionId} card "${cardKey}" must be an audio asset card or an offering card.`;
    }
    return undefined;
  }
  if (card.kind !== "offering") {
    return `Shelf tabs.${tabId}.${sectionId} card "${cardKey}" must be an offering card.`;
  }
  return undefined;
}

/** Parse a `shelf/v1` snapshot (`hypit.shelf.v1`). */
export function parseShelfSnapshot(
  raw: unknown,
  baseUrl?: string,
  options: ParseShelfOptions = {},
): ShelfSnapshot {
  const strict = options.strict === true;
  if (!isPlainObject(raw)) {
    throw new Error("Shelf snapshot must be a JSON object.");
  }
  if (raw.format !== shelfFormat) {
    throw new Error(`Shelf snapshot requires format "${shelfFormat}".`);
  }
  if (strict) {
    for (const key of Object.keys(raw)) {
      if (!allowedSnapshotKeys.has(key)) {
        throw new Error(`Shelf snapshot has unexpected field "${key}".`);
      }
    }
  }
  let updatedAt: string | undefined;
  if (raw.updatedAt !== undefined) {
    if (!isIsoUtcTimestamp(raw.updatedAt)) {
      throw new Error("Shelf snapshot updatedAt must be a canonical ISO-8601 UTC timestamp.");
    }
    updatedAt = raw.updatedAt;
  }

  if (!isPlainObject(raw.cards)) {
    throw new Error("Shelf snapshot requires a cards object.");
  }
  const cardsByKey = new Map<string, ShelfCard>();
  const cardEntries = Object.entries(raw.cards);
  for (let i = 0; i < cardEntries.length; i += 1) {
    const [rawKey, rawCard] = cardEntries[i]!;
    try {
      const card = parsePackCard(rawCard, i, {
        ...(baseUrl === undefined ? {} : { baseUrl }),
        strict,
        labelPrefix: "Shelf card",
      });
      const canonicalKey = packCardKey(card);
      if (rawKey !== canonicalKey) {
        throw new Error(`Shelf card key "${rawKey}" does not match canonical target key "${canonicalKey}".`);
      }
      cardsByKey.set(canonicalKey, card);
    } catch (error) {
      if (strict) throw error;
      options.onWarning?.(
        `Skipped shelf card "${rawKey}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (!isPlainObject(raw.tabs)) {
    throw new Error("Shelf snapshot requires a tabs object.");
  }
  const tabs: Partial<Record<ShelfTabId, readonly ShelfSection[]>> = {};
  const referencedKeys = new Set<string>();

  for (const [rawTabId, rawSections] of Object.entries(raw.tabs)) {
    if (!validTabIds.has(rawTabId)) {
      const message = `Shelf snapshot tabs references unknown tab "${rawTabId}".`;
      if (strict) throw new Error(message);
      options.onWarning?.(`Skipped ${message}`);
      continue;
    }
    const tabId = rawTabId as ShelfTabId;
    if (!Array.isArray(rawSections)) {
      const message = `Shelf snapshot tabs.${tabId} must be an array.`;
      if (strict) throw new Error(message);
      options.onWarning?.(`Skipped ${message}`);
      continue;
    }
    const parsedSections: ShelfSection[] = [];
    const seenSectionIds = new Set<string>();

    for (let s = 0; s < rawSections.length; s += 1) {
      const rawSection = rawSections[s];
      if (!isPlainObject(rawSection) || typeof rawSection.id !== "string" || rawSection.id.trim().length === 0) {
        const message = `Shelf snapshot tabs.${tabId}[${s}] must be an object with a non-empty id.`;
        if (strict) throw new Error(message);
        options.onWarning?.(`Skipped ${message}`);
        continue;
      }
      const sectionId = rawSection.id.trim();
      if (strict) {
        for (const key of Object.keys(rawSection)) {
          if (!allowedSectionKeys.has(key)) {
            throw new Error(`Shelf tabs.${tabId}.${sectionId} has unexpected field "${key}".`);
          }
        }
      }
      if (seenSectionIds.has(sectionId)) {
        const message = `Shelf snapshot tabs.${tabId} repeats section id "${sectionId}".`;
        if (strict) throw new Error(message);
        options.onWarning?.(`Skipped ${message}`);
        continue;
      }
      let label: ShelfSection["label"];
      try {
        label = parsePackLocalizedText(rawSection.label, `Shelf tabs.${tabId}.${sectionId}.label`);
      } catch (error) {
        if (strict) throw error;
        options.onWarning?.(
          `Skipped shelf section "${tabId}.${sectionId}": ${error instanceof Error ? error.message : String(error)}`,
        );
        continue;
      }
      if (!Array.isArray(rawSection.cards)) {
        const message = `Shelf tabs.${tabId}.${sectionId}.cards must be an array.`;
        if (strict) throw new Error(message);
        options.onWarning?.(`Skipped ${message}`);
        continue;
      }
      const sectionCards: string[] = [];
      const seenInSection = new Set<string>();
      for (let c = 0; c < rawSection.cards.length; c += 1) {
        const rawCardKey = rawSection.cards[c];
        if (typeof rawCardKey !== "string" || rawCardKey.length === 0 || rawCardKey.trim() !== rawCardKey) {
          const message = `Shelf tabs.${tabId}.${sectionId}.cards[${c}] must be a non-empty canonical card key.`;
          if (strict) throw new Error(message);
          options.onWarning?.(`Skipped ${message}`);
          continue;
        }
        if (seenInSection.has(rawCardKey)) {
          const message = `Shelf tabs.${tabId}.${sectionId} repeats card "${rawCardKey}".`;
          if (strict) throw new Error(message);
          options.onWarning?.(`Skipped ${message}`);
          continue;
        }
        const card = cardsByKey.get(rawCardKey);
        if (card === undefined) {
          const message = `Shelf tabs.${tabId}.${sectionId} references unknown card "${rawCardKey}".`;
          if (strict) throw new Error(message);
          options.onWarning?.(`Skipped ${message}`);
          continue;
        }
        const placementError = tabPlacementError(tabId, sectionId, rawCardKey, card);
        if (placementError !== undefined) {
          if (strict) throw new Error(placementError);
          options.onWarning?.(`Skipped ${placementError}`);
          continue;
        }
        seenInSection.add(rawCardKey);
        sectionCards.push(rawCardKey);
        referencedKeys.add(rawCardKey);
      }
      if (sectionCards.length === 0) {
        const message = `Shelf tabs.${tabId}.${sectionId} must reference at least one card.`;
        if (strict) throw new Error(message);
        options.onWarning?.(`Skipped ${message}`);
        continue;
      }
      seenSectionIds.add(sectionId);
      parsedSections.push({
        id: sectionId,
        label,
        cards: sectionCards,
      });
    }

    if (parsedSections.length > 0) {
      tabs[tabId] = parsedSections;
    } else if (strict && rawSections.length === 0) {
      throw new Error(`Shelf snapshot tabs.${tabId} must contain at least one section.`);
    }
  }

  const cards: Record<string, ShelfCard> = {};
  for (const [cardKey, card] of cardsByKey) {
    if (!referencedKeys.has(cardKey)) {
      const message = `Shelf card "${cardKey}" is not referenced by any tab section.`;
      if (strict) throw new Error(message);
      options.onWarning?.(`Skipped ${message}`);
      continue;
    }
    cards[cardKey] = card;
  }

  return {
    format: shelfFormat,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    cards,
    tabs,
  };
}
