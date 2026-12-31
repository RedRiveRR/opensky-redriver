// Opensky counts 0 to 1000 across the screen. Some models point well only in the
// pixels of the picture they get, whatever they are told. They hear about pixels
// everywhere, and their points become the 0–1000 grid before anything checks them.

// Everything the AI reads about positions, as written for the grid and for
// pixels. Changing only some of it makes a model mix up the two.
const words = [
  [
    "Coordinates are normalized to 1000 by 1000, origin top left.",
    "Coordinates are pixels of the latest image, origin top left. Its size comes with it.",
  ],
  [
    "All positions and dimensions use 0 to 1000 on each axis.",
    "All positions and dimensions are pixels of the latest image, origin top left. Its size comes with it.",
  ],
  [
    "Give the top left and size as whole numbers on the 0–1000 full screen. Keep w and h between 10 and 500 and the rectangle inside the screen.",
    "Give the top left and size in whole pixels of the full screen image. Keep w and h at least 20, at most half of the image's width and height, and the rectangle inside the image.",
  ],
  [
    "Use 0 to 1000 across this image, starting at its top left.",
    "Use the pixels of this image, starting at its top left.",
  ],
  [
    "Keep w and h between 10 and 500, and x + w and y + h at most 1000.",
    "Use pixels. Keep w and h at least 20, at most half of the image's width and height, and the rectangle inside the image.",
  ],
  [
    "Give x and y from 0 to 1000 on the latest image.",
    "Give x and y in pixels of the latest image, inside it.",
  ],
  [
    "Give x, y, w and h from 0 to 1000, with w and h above 0 and the whole region inside the image.",
    "Give x, y, w and h in pixels of the latest image, with w and h above 0 and the whole region inside it.",
  ],
];
const inPixels = (text) =>
  words.reduce((all, [grid, pixels]) => all.replaceAll(grid, pixels), text);
const sizeNote = ({ width, height }) =>
  `The image is ${width} × ${height} pixels.`;

// A PNG says its size right at the start. A JPEG has other parts before it,
// such as a color profile, which can hold a small picture of their own.
function pictureSize(image) {
  const [, type, data] =
    /^data:image\/(png|jpeg);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(image) ?? [];
  if (!data) return;
  const bytes = Buffer.from(data, "base64");
  const size = (height, width) =>
    width && height ? { width, height } : void 0;
  if (type === "png")
    return bytes.length >= 24 && bytes.toString("latin1", 12, 16) === "IHDR"
      ? size(bytes.readUInt32BE(20), bytes.readUInt32BE(16))
      : undefined;
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) return;
  for (let at = 2; at + 9 <= bytes.length;) {
    if (bytes[at] !== 0xff) return;
    const marker = bytes[at + 1];
    // C4, C8 and CC are tables, not the start of the picture.
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    )
      return size(bytes.readUInt16BE(at + 5), bytes.readUInt16BE(at + 7));
    at += 2 + bytes.readUInt16BE(at + 2);
  }
}

// The model's own steps stay as they are. A point outside the picture ends up
// outside the grid too, so the usual checks refuse it.
function toGrid(steps, { width, height }) {
  if (!Array.isArray(steps)) return steps;
  return steps.map((step) => {
    if (!step || typeof step !== "object") return step;
    const next = { ...step };
    for (const [start, span, length] of [
      ["x", "w", width],
      ["y", "h", height],
    ]) {
      const from = step[start],
        long = step[span];
      if (Number.isFinite(from)) next[start] = (from * 1000) / length;
      if (Number.isFinite(long)) next[span] = (long * 1000) / length;
      const whole = step.action === "zoom";
      if (whole && Number.isFinite(from)) next[start] = Math.round(next[start]);
      if (whole && Number.isFinite(long)) next[span] = Math.round(next[span]);
      // Rounding alone must not push it over the edge.
      if (from + long <= length && next[start] + next[span] > 1000) {
        if (whole) next[start] = 1000 - next[span];
        else next[span] = 1000 - next[start];
      }
    }
    return next;
  });
}

module.exports = { inPixels, sizeNote, pictureSize, toGrid };
