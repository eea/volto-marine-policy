// Colour assignment for the record cards of the combined Article 13/14
// explorer. A card carries two related cues, both derived from the same value
// so they never disagree:
//
// * the leading accent stripe of the card, and
// * the badge on the right of the card header (the reported status text).
//
// The value is the record's "state" column: the implementation status for a
// measure (Article 13) and the exception type for an exception (Article 14).
// Each section declares an explicit `label -> colour` map for the values it
// knows about, so the same status always reads the same colour across the
// list, the pages and the two sections.
//
// Reported labels are free text typed by the Member States, so an unmapped
// label must not break (or fall into "no colour"): it is hashed onto the
// section's fallback palette. The hash is stable, so an unknown label keeps
// one colour for the whole session and two different unknown labels rarely
// collide. This is only a fallback: labels that carry meaning get an entry in
// the maps below (see STATUS_MAPS in the renderer).

// Normalize a reported label before it is matched: case and repeated
// whitespace must not create two different colours for the same value.
export const normalizeStatus = (text) =>
  (text == null ? '' : String(text)).toLowerCase().replace(/\s+/g, ' ').trim();

// Stable, non-negative hash of a normalized label (djb2). Used only to pick a
// fallback colour, so the exact distribution does not matter, only that it is
// deterministic across renders and reloads.
export const hashStatus = (text) => {
  let hash = 5381;

  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 33 + text.charCodeAt(index)) % 2147483647;
  }

  return hash;
};

// Resolve the colour of a reported status/exception type.
//
// `colors` is the section's `{'normalized label': '#RRGGBB'}` map and
// `fallbackPalette` the colours unknown labels are hashed onto. Returns
// `null` when the card has no status value at all, so the caller can decide
// whether to draw the stripe/badge.
//
// A map entry matches a label that merely contains it as well as an exact
// match, so the reported spelling can drift ("Started", "Started (2023)",
// "Art. 14(1)(b) - Natural causes") without losing its colour. Keys are tried
// longest first, which keeps the more specific entry in charge: "not
// started" wins over "started".
const matchEntries = (colors) =>
  Object.keys(colors || {})
    .map((label) => [normalizeStatus(label), colors[label]])
    .filter(([label]) => Boolean(label))
    .sort(([left], [right]) => right.length - left.length);

export const statusColor = (text, colors, fallbackPalette = []) => {
  const key = normalizeStatus(text);

  if (!key) return null;

  const match = matchEntries(colors).find(([label]) => key.includes(label));

  if (match) return match[1];

  if (!fallbackPalette.length) return null;

  return fallbackPalette[hashStatus(key) % fallbackPalette.length];
};

// Pick an EEA greyscale text colour for a status badge. Light palette colours
// need dark text, while dark palette colours need white text; choosing the
// higher contrast keeps both combinations at WCAG AA for normal text.
export const statusTextColor = (color) => {
  const match = /^#([0-9a-f]{6})$/i.exec(color || '');

  if (!match) return null;

  const channels = [0, 2, 4].map((offset) => {
    const channel = parseInt(match[1].slice(offset, offset + 2), 16) / 255;

    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance =
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  const whiteContrast = 1.05 / (luminance + 0.05);
  const blackContrast = (luminance + 0.05) / 0.05;

  return blackContrast > whiteContrast ? '#000000' : '#FFFFFF';
};
