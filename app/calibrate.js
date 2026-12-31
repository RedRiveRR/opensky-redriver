// Models count positions in different ways, and what they are told doesn't settle
// it. So Opensky shows each model a drawn picture once and sees where it points.
const zlib = require("node:zlib");

const width = 1440,
  height = 810,
  side = 64;
// Each place is inside the picture in both scales, so an answer in the wrong one
// is a clear miss and not a mistake that the model gets to correct.
const squares = [
  { name: "red", color: [220, 30, 30], x: 240, y: 180 },
  { name: "green", color: [20, 160, 60], x: 900, y: 150 },
  { name: "blue", color: [30, 70, 220], x: 300, y: 640 },
  { name: "yellow", color: [240, 200, 20], x: 960, y: 600 },
];
const request =
  "Label the red, green, blue and yellow square, each at its center, with its color as text. Use one desktop call with four label steps.";

// Drawn here, so it never depends on the screen. A PNG keeps every edge sharp.
let drawn;
function picture() {
  if (drawn) return drawn;
  const row = width * 3 + 1;
  const pixels = Buffer.alloc(row * height, 238);
  for (let y = 0; y < height; y++) pixels[y * row] = 0;
  for (const { color, x, y } of squares)
    for (let down = y - side / 2; down < y + side / 2; down++)
      for (let across = x - side / 2; across < x + side / 2; across++)
        pixels.set(color, down * row + 1 + across * 3);
  const chunk = (type, data) => {
    const named = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4),
      sum = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(named));
    return Buffer.concat([length, named, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  const file = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return (drawn = "data:image/png;base64," + file.toString("base64"));
}

// Whether the model points at the squares when it hears about this scale.
// Undefined when it couldn't be asked, which says nothing about the model.
function points(Client, key, options, scale, timeout) {
  return new Promise((resolve) => {
    const found = new Set();
    let client;
    const end = (result) => {
      clearTimeout(timer);
      client?.close();
      resolve(result);
    };
    const timer = setTimeout(end, timeout);
    const nothing = () => {};
    try {
      // Its own session: no screen, no preferences and nothing that can act.
      client = new Client(key, {
        provider: options.provider,
        model: options.model,
        baseUrl: options.baseUrl,
        audioEnabled: options.audioEnabled,
        language: "auto",
        preferences: "",
        scale,
        arm: nothing,
        cancel: nothing,
        status: nothing,
        frame: async () => picture(),
        act: async (steps) => {
          for (const { action, text, x, y } of steps) {
            if (action !== "label") continue;
            const square = squares.find(({ name }) =>
              text.toLowerCase().includes(name),
            );
            const near = (at, center, length) =>
              Math.abs((at * length) / 1000 - center) <= side / 2;
            if (
              !square ||
              !near(x, square.x, width) ||
              !near(y, square.y, height)
            )
              return end(false);
            found.add(square.name);
          }
          if (found.size === squares.length) end(true);
        },
        done: () => end(false),
        error: () => end(),
      });
      Promise.resolve(client.ask(request)).catch(() => end());
    } catch {
      end();
    }
  });
}

// GPT and Claude learned to point in pixels, most others in 0 to 1000. This only
// decides what to try first.
const likely = (model) =>
  /gpt-|claude/i.test(model) ? ["pixels", "grid"] : ["grid", "pixels"];

async function measure(Client, key, options, { timeout = 60000 } = {}) {
  const order = likely(options.model);
  for (const scale of order) {
    const works = await points(Client, key, options, scale, timeout);
    if (works === undefined) return;
    if (works) return { scale, weak: false };
  }
  return { scale: order[0], weak: true };
}

const day = 86400000;
const most = 40;
const usable = (entry, now) =>
  ["grid", "pixels"].includes(entry?.scale) &&
  Number.isFinite(entry.at) &&
  entry.at <= now;

// What was measured, kept in the preferences by service and model.
class Scales {
  #running = new Map();
  #failed = new Map();

  constructor({ read, write, now = Date.now, patience = 20000 }) {
    Object.assign(this, { read, write, now, patience });
  }

  #all() {
    const saved = this.read();
    if (!saved || typeof saved !== "object") return {};
    const now = this.now();
    return Object.fromEntries(
      Object.entries(saved).filter(([, entry]) => usable(entry, now)),
    );
  }

  weak(name, model) {
    return this.#all()[`${name} ${model}`]?.weak === true;
  }

  // The scale to use, or undefined if it has to be measured first.
  known(name, model) {
    const id = `${name} ${model}`;
    const saved = this.#all()[id];
    // A service can change a model without a new name.
    const age = saved && this.now() - saved.at;
    if (saved && age < (saved.weak ? 1 : 30) * day) return saved.scale;
    // Don't let every request wait for a service that doesn't answer.
    if (this.#failed.get(id) > this.now()) return this.#best(id, model);
  }

  #best(id, model) {
    return this.#all()[id]?.scale ?? likely(model)[0];
  }

  async find(name, model, run) {
    const known = this.known(name, model);
    if (known) return known;
    const id = `${name} ${model}`;
    if (this.#running.has(id)) return this.#running.get(id);
    const { promise, resolve } = Promise.withResolvers();
    this.#running.set(id, promise);
    // Some models need a minute for a picture. The request goes on without the
    // answer then, and the next one has it.
    const timer = setTimeout(
      () => resolve(this.#best(id, model)),
      this.patience,
    );
    run()
      .catch(() => {})
      .then((result) => {
        clearTimeout(timer);
        this.#running.delete(id);
        if (result) this.#keep(id, result);
        else this.#failed.set(id, this.now() + 600000);
        resolve(result?.scale ?? this.#best(id, model));
      });
    return promise;
  }

  #keep(id, { scale, weak }) {
    this.#failed.delete(id);
    const all = { ...this.#all(), [id]: { scale, weak, at: this.now() } };
    const newest = Object.entries(all).sort(([, a], [, b]) => b.at - a.at);
    try {
      this.write(Object.fromEntries(newest.slice(0, most)));
    } catch {
      // A full disk only means that it's measured again next time.
    }
  }
}

module.exports = { measure, Scales };
