const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const { setImmediate: tick } = require("node:timers/promises");
const { measure, Scales } = require("../app/calibrate");
const { pictureSize } = require("../app/scale");
const { CustomGateway } = require("../app/vercel");
const { OpenAI, Google } = require("../app/openai");
const { Subscription } = require("../app/codex");

const looks = {
  red: ([r, g, b]) => r > 150 && g < 100 && b < 100,
  green: ([r, g, b]) => g > 120 && r < 100 && b < 120,
  blue: ([r, g, b]) => b > 150 && r < 100 && g < 120,
  yellow: ([r, g, b]) => r > 180 && g > 150 && b < 100,
};
// Finds the squares the way a model would: by looking at the picture it got.
function squares(url) {
  const { width, height } = pictureSize(url);
  const bytes = Buffer.from(url.split(",")[1], "base64");
  const parts = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const chunk = bytes.subarray(at + 4, at + 8 + length);
    assert.equal(bytes.readUInt32BE(at + 8 + length), zlib.crc32(chunk));
    if (chunk.toString("latin1", 0, 4) === "IDAT")
      parts.push(chunk.subarray(4));
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  assert.equal(raw.length, (width * 3 + 1) * height);
  return Object.entries(looks).map(([name, is]) => {
    let left = width,
      top = height,
      right = 0,
      bottom = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const at = y * (width * 3 + 1) + 1 + x * 3;
        if (!is(raw.subarray(at, at + 3))) continue;
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
      }
    assert.ok(right > left, name);
    return { name, x: (left + right) / 2, y: (top + bottom) / 2 };
  });
}
const inGrid = ({ x, y }) => [
  Math.round(x / 1.44),
  Math.round((y * 1000) / 810),
];
const inPixels = ({ x, y }) => [x, y];
const habits = {
  pixels: () => inPixels,
  grid: () => inGrid,
  told: (body) => (/are pixels of the latest/.test(body) ? inPixels : inGrid),
  lost: () => () => [500, 400],
};

// A service with a model that always points in its own way.
function service(habit, { each = 4, status = 200, Base = CustomGateway } = {}) {
  const bodies = [];
  const request = async (_, { body }) => {
    bodies.push(body);
    if (status !== 200) return new Response("{}", { status });
    const { messages } = JSON.parse(body);
    const image = messages
      .flatMap(({ content }) => (Array.isArray(content) ? content : []))
      .findLast(({ type }) => type === "image_url").image_url.url;
    const place = habits[habit](body);
    const steps = squares(image)
      .map((square) => {
        const [x, y] = place(square);
        return { action: "label", text: square.name, x, y, effect: "none" };
      })
      .slice((bodies.length - 1) * (each % 4), 4)
      .slice(0, each);
    const message = {
      role: "assistant",
      tool_calls: [
        {
          id: "call" + bodies.length,
          type: "function",
          function: { name: "desktop", arguments: JSON.stringify({ steps }) },
        },
      ],
    };
    return Response.json({ choices: [{ message }] });
  };
  class Client extends Base {
    constructor(key, callbacks) {
      super(key, callbacks, request);
    }
  }
  return { Client, bodies };
}
const options = (model) => ({ model, baseUrl: "https://example.com/v1" });

test("a model is asked in the scale it answers in", async () => {
  for (const [habit, model, expected, requests] of [
    ["pixels", "gpt-6-luna", { scale: "pixels", weak: false }, 1],
    ["pixels", "vision", { scale: "pixels", weak: false }, 2],
    ["grid", "gemini-4-neon", { scale: "grid", weak: false }, 1],
    ["grid", "openai/gpt-next", { scale: "grid", weak: false }, 2],
    ["told", "gemini-4-neon", { scale: "grid", weak: false }, 1],
    ["told", "anthropic/claude-next", { scale: "pixels", weak: false }, 1],
    ["lost", "vision", { scale: "grid", weak: true }, 2],
    ["lost", "gpt-next", { scale: "pixels", weak: true }, 2],
  ]) {
    const { Client, bodies } = service(habit);
    const name = `${habit} ${model}`;
    assert.deepEqual(await measure(Client, "", options(model)), expected, name);
    assert.equal(bodies.length, requests, name);
  }
});

test("only a drawn picture is sent, never the screen or anything personal", async () => {
  const { Client, bodies } = service("told");
  const touched = () => assert.fail("the person's own session was used");
  await measure(Client, "", {
    ...options("vision"),
    preferences: "My name is Sample",
    frame: touched,
    act: touched,
    observe: touched,
    bind: touched,
    zoom: touched,
    done: touched,
    error: touched,
    status: touched,
    arm: touched,
    cancel: touched,
  });
  assert.equal(bodies.length, 1);
  assert.doesNotMatch(bodies[0], /Sample/);
  assert.match(bodies[0], /data:image\/png/);
  assert.ok(bodies[0].length < 60000, "the picture is small");
});

test("a model may label the squares one after another", async () => {
  const { Client, bodies } = service("grid", { each: 1 });
  assert.deepEqual(await measure(Client, "", options("vision")), {
    scale: "grid",
    weak: false,
  });
  assert.equal(bodies.length, 4);
});

test("a service that doesn't answer says nothing about the model", async () => {
  const { Client, bodies } = service("told", { status: 429 });
  assert.equal(await measure(Client, "", options("vision")), undefined);
  assert.equal(bodies.length, 1);
  let closed = 0;
  class Silent {
    ask() {}
    close() {
      closed++;
    }
  }
  const slow = await measure(Silent, "", options("vision"), { timeout: 5 });
  assert.equal(slow, undefined);
  assert.equal(closed, 1);
  class Broken {
    constructor() {
      throw Error("Sample");
    }
  }
  assert.equal(await measure(Broken, "", options("vision")), undefined);
});

test("every kind of connection can be measured", async () => {
  // The other formats only differ in how they wrap the same request.
  const google = service("grid", { Base: Google });
  assert.equal(
    (await measure(google.Client, "", options("gemini"))).scale,
    "grid",
  );
  const requests = [];
  class Responses extends OpenAI {
    constructor(key, callbacks) {
      super(key, callbacks, async (_, { body }) => {
        requests.push(body);
        const { input } = JSON.parse(body);
        const image = input
          .flatMap(({ content }) => content ?? [])
          .find(({ type }) => type === "input_image").image_url;
        const steps = squares(image).map(({ name, x, y }) => ({
          action: "label",
          text: name,
          x,
          y,
          effect: "none",
        }));
        const output = [
          {
            type: "function_call",
            name: "desktop",
            call_id: "one",
            arguments: JSON.stringify({ steps }),
          },
        ];
        return Response.json({ status: "completed", output });
      });
    }
  }
  assert.equal(
    (await measure(Responses, "", options("gpt-next"))).scale,
    "pixels",
  );
  assert.equal(requests.length, 1);
});

const day = 86400000;
function book(saved = {}) {
  const state = { scales: saved, writes: 0, at: Date.UTC(2026, 11, 31) };
  const scales = new Scales({
    read: () => state.scales,
    write: (next) => {
      state.scales = next;
      state.writes++;
    },
    now: () => state.at,
  });
  let runs = 0;
  const find = (result, name = "openai", model = "gpt-next") =>
    scales.find(name, model, async () => {
      runs++;
      return result;
    });
  return { state, scales, find, runs: () => runs };
}
const pixels = { scale: "pixels", weak: false };

test("a measured scale is kept for a month", async () => {
  const { state, find, runs } = book();
  assert.equal(await find(pixels), "pixels");
  assert.equal(await find(pixels), "pixels");
  assert.equal(runs(), 1);
  assert.equal(state.writes, 1);
  state.at += 29 * day;
  await find(pixels);
  assert.equal(runs(), 1);
  state.at += 2 * day;
  assert.equal(await find({ scale: "grid", weak: false }), "grid");
  assert.equal(runs(), 2);
  // Another model, and the same one at another service, count on their own.
  await find(pixels, "openai", "gpt-other");
  await find(pixels, "custom https://example.com/v1", "gpt-next");
  assert.equal(runs(), 4);
});

test("a model that couldn't point gets another chance the next day", async () => {
  const { state, scales, find, runs } = book();
  assert.equal(await find({ scale: "pixels", weak: true }), "pixels");
  assert.equal(scales.weak("openai", "gpt-next"), true);
  assert.equal(scales.weak("openai", "gpt-other"), false);
  await find(pixels);
  assert.equal(runs(), 1);
  state.at += 2 * day;
  await find(pixels);
  assert.equal(runs(), 2);
  assert.equal(scales.weak("openai", "gpt-next"), false);
});

test("nothing is kept when measuring failed, and it doesn't fail each time", async () => {
  const { state, scales, find, runs } = book();
  assert.equal(await find(undefined, "openai", "gpt-next"), "pixels");
  assert.equal(await find(undefined, "google", "gemini"), "grid");
  assert.equal(state.writes, 0);
  assert.equal(await find(pixels), "pixels");
  assert.equal(runs(), 2);
  state.at += 11 * 60000;
  assert.equal(await find(pixels), "pixels");
  assert.equal(runs(), 3);
  assert.equal(state.writes, 1);
  const failing = () =>
    scales.find("openai", "o", () => Promise.reject(Error()));
  assert.equal(await failing(), "grid");
  // An older answer is better than a guess.
  state.at += 40 * day;
  state.scales["openai gpt-next"].scale = "grid";
  assert.equal(await find(undefined), "grid");
});

test("a slow model doesn't hold up the request, and is still measured", async () => {
  let saved = {};
  const scales = new Scales({
    read: () => saved,
    write: (next) => (saved = next),
    patience: 5,
  });
  let finish;
  const run = () => new Promise((resolve) => (finish = resolve));
  assert.equal(await scales.find("openai", "gpt-slow", run), "pixels");
  assert.deepEqual(saved, {});
  // The next request doesn't start a second one.
  assert.equal(await scales.find("openai", "gpt-slow", assert.fail), "pixels");
  finish({ scale: "grid", weak: false });
  await tick();
  assert.equal(scales.known("openai", "gpt-slow"), "grid");
});

test("a full disk doesn't stop the request", async () => {
  const scales = new Scales({
    read: () => {},
    write: () => {
      throw Error("ENOSPC");
    },
  });
  const run = async () => ({ scale: "pixels", weak: false });
  assert.equal(await scales.find("google", "gemini", run), "pixels");
});

test("what is known already needs no measuring", async () => {
  const { state, scales, find } = book();
  assert.equal(scales.known("openai", "gpt-next"), undefined);
  await find({ scale: "grid", weak: false });
  assert.equal(scales.known("openai", "gpt-next"), "grid");
  state.at += 31 * day;
  assert.equal(scales.known("openai", "gpt-next"), undefined);
  // The service didn't answer just now, so this is the best there is.
  await find(undefined);
  assert.equal(scales.known("openai", "gpt-next"), "grid");
});

test("two requests at once measure once", async () => {
  const { scales } = book();
  let runs = 0,
    finish;
  const run = () => {
    runs++;
    return new Promise((resolve) => (finish = resolve));
  };
  const both = [scales.find("a", "m", run), scales.find("a", "m", run)];
  await tick();
  finish(pixels);
  assert.deepEqual(await Promise.all(both), ["pixels", "pixels"]);
  assert.equal(runs, 1);
});

test("damaged or endless preferences do no harm", async () => {
  for (const saved of [
    undefined,
    null,
    "sample",
    { "openai gpt-next": null },
    { "openai gpt-next": { scale: "inches", at: Date.UTC(2026, 11, 31) } },
    { "openai gpt-next": { scale: "grid", at: Date.UTC(2030, 1, 1) } },
  ]) {
    const { find, runs } = book(saved);
    assert.equal(await find(pixels), "pixels");
    assert.equal(runs(), 1);
  }
  const { state, find } = book();
  for (let i = 0; i < 60; i++) {
    state.at += 1000;
    await find(pixels, "openai", "model" + i);
  }
  const kept = Object.keys(state.scales);
  assert.equal(kept.length, 40);
  assert.ok(kept.includes("openai model59"));
  assert.ok(!kept.includes("openai model0"));
});

const picture = "data:image/png;base64," + "A".repeat(8);
test("Stop while a model is measured keeps the screen from being read", async () => {
  let finish;
  const events = [];
  const client = new CustomGateway(
    "",
    {
      ...options("vision"),
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      scaleOf: (model) => {
        events.push(model);
        return new Promise((resolve) => (finish = resolve));
      },
      frame: async () => {
        events.push("frame");
        return picture;
      },
      act: assert.fail,
      done: assert.fail,
      error: assert.fail,
    },
    assert.fail,
  );
  const asked = client.ask("Open the menu");
  await tick();
  client.interrupt();
  finish("grid");
  await asked;
  assert.deepEqual(events, ["vision"]);
  client.close();
});

test("a service is measured once, before its first picture", async () => {
  const events = [];
  const { Client } = service("told");
  const drawn = [];
  await measure(
    class extends Client {
      constructor(key, callbacks) {
        super(key, {
          ...callbacks,
          frame: async () => {
            const image = await callbacks.frame();
            drawn.push(image);
            return image;
          },
        });
      }
    },
    "",
    options("vision"),
  );
  const client = new Client("", {
    ...options("vision"),
    preferences: "",
    arm() {},
    cancel() {},
    status() {},
    scaleOf: async () => {
      events.push("measured");
      return "pixels";
    },
    frame: async () => {
      events.push("frame");
      return drawn[0];
    },
    act: async ([{ x, y }]) => {
      events.push([x, y]);
      client.interrupt();
    },
    done() {},
    error: assert.fail,
  });
  await client.ask("Label the first square");
  const [red] = squares(drawn[0]);
  const place = [(red.x * 1000) / 1440, (red.y * 1000) / 810];
  assert.deepEqual(events, ["measured", "frame", place]);
  await client.ask("Again");
  assert.deepEqual(events.slice(3), ["frame", place]);
  client.close();
});

class Server {
  messages = [];
  account() {
    return true;
  }
  async request(method, p) {
    this.messages.push({ method, p });
    if (method === "config/read") return { config: {} };
    if (method === "model/list")
      return { data: [{ model: "gpt-next", inputModalities: ["image"] }] };
    if (method === "thread/start") return { thread: { id: "test" } };
    if (method === "turn/start") return { turn: { id: "turn" } };
  }
  send() {}
  close() {}
}
const chatgpt = (callbacks) =>
  new Subscription(
    null,
    {
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      error: assert.fail,
      ...callbacks,
    },
    Server,
  );

test("ChatGPT learns the scale of the model before its conversation starts", async () => {
  for (const [scale, words] of [
    ["pixels", /Coordinates are pixels/],
    ["grid", /normalized to 1000 by 1000/],
  ]) {
    const asked = [];
    const bot = chatgpt({
      scaleOf: async (model) => {
        asked.push(model);
        return scale;
      },
    });
    await bot.ready;
    assert.deepEqual(asked, ["gpt-next"]);
    const { p } = bot.server.messages.at(-1);
    assert.match(p.baseInstructions, words);
    const { maximum } =
      p.dynamicTools[0].inputSchema.properties.steps.items.properties.x;
    assert.equal(maximum, scale === "grid" ? 1000 : undefined);
    bot.close();
  }
});

test("preparing ChatGPT while somebody types sends nothing until they ask", async () => {
  const events = [];
  const scaleOf = async (_, begin) => {
    await begin();
    events.push("measured");
    return "pixels";
  };
  const settle = async () => {
    for (let i = 0; i < 10; i++) await tick();
  };
  const bot = chatgpt({ scaleOf, frame: async () => picture });
  await settle();
  assert.deepEqual(events, []);
  bot.close();
  await assert.rejects(bot.ready, /Cancelled/);
  assert.deepEqual(events, []);
  for (const start of [(b) => b.ask("Hello"), (b) => b.voiceReady()]) {
    const asked = chatgpt({ scaleOf, localVoice: false });
    await settle();
    assert.deepEqual(events.splice(0), []);
    start(asked).catch(() => {});
    await settle();
    assert.deepEqual(events.splice(0), ["measured"]);
    asked.close();
  }
});

test("the bar says so while a service is measured", async () => {
  const said = [];
  const client = new CustomGateway(
    "",
    {
      ...options("vision"),
      preferences: "",
      arm() {},
      cancel() {},
      status: (text) => said.push(text),
      scaleOf: async (_, begin) => {
        await begin();
        client.interrupt();
      },
    },
    assert.fail,
  );
  await client.ask("Open the menu");
  assert.deepEqual(said, ["Learning how this AI points…"]);
  client.close();
});

test("ChatGPT starts no conversation after it was closed while measuring", async () => {
  let finish;
  const bot = chatgpt({
    scaleOf: () => new Promise((resolve) => (finish = resolve)),
  });
  await tick();
  await tick();
  bot.close();
  finish("grid");
  await assert.rejects(bot.ready, /Cancelled/);
  assert.ok(!bot.server.messages.some((m) => m.method === "thread/start"));
});
