import { defaultOfficialShelfCatalogUrl, loadDefaultNleShelfSnapshot } from "@hypit/nle/session/node";

const bundled = loadDefaultNleShelfSnapshot(defaultOfficialShelfCatalogUrl);
console.log(
  `Bundled ${Object.keys(bundled.value.cards).length} shelf cards (${Object.keys(bundled.value.tabs).length} tabs, updated ${bundled.publishedAt}) at ${bundled.revision}.`,
);
