const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { inPixels, pictureSize, toGrid } = require("../app/scale");
const { CustomGateway } = require("../app/vercel");
const { View, desktopTool, zoomInstructions } = require("../app/zoom");
const { quickInstructions } = require("../app/realtime");
const { tool, validate } = require("../app/commands");

const jpeg = (name) =>
  "data:image/jpeg;base64," +
  readFileSync(join(__dirname, "fixtures", name + ".jpg"), "base64");
// Only the part of a PNG that says how large it is.
function png(width, height) {
  const start = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
  const size = Buffer.alloc(8);
  size.writeUInt32BE(width);
  size.writeUInt32BE(height, 4);
  return (
    "data:image/png;base64," +
    Buffer.concat([start, size, Buffer.alloc(9)]).toString("base64")
  );
}
const screen = png(1440, 810);
const size = { width: 1440, height: 810 };
const click = (x, y) => ({ action: "click", x, y, effect: "none" });

test("the size comes from the picture itself", () => {
  assert.deepEqual(pictureSize(jpeg("blue")), { width: 400, height: 300 });
  assert.deepEqual(pictureSize(jpeg("circle-red")), {
    width: 512,
    height: 360,
  });
  assert.deepEqual(pictureSize(screen), size);
  for (const unknown of [
    undefined,
    null,
    "sample",
    png(0, 810),
    "data:image/webp;base64,AAAA",
    "data:image/jpeg;base64," + Buffer.from("not a picture").toString("base64"),
    "data:image/png;base64,iVBORw0KGgo=",
    jpeg("blue").slice(0, 80),
  ])
    assert.equal(pictureSize(unknown), undefined);
});

test("pixels become the 0–1000 grid without changing the model's own steps", () => {
  const steps = [click(309, 440), { action: "type", text: "8", dy: 300 }];
  const before = structuredClone(steps);
  const [point, typed] = toGrid(steps, size);
  assert.deepEqual(steps, before);
  assert.equal(point.x, 309000 / 1440);
  assert.equal(point.y, 440000 / 810);
  assert.deepEqual(typed, steps[1]);
  // The right third of the screen is above 1000 in pixels.
  assert.doesNotThrow(() => validate(toGrid([click(1216, 700)], size)));
  assert.doesNotThrow(() => validate(toGrid([click(1440, 810)], size)));
  // Nothing outside the picture is moved onto something in it.
  for (const outside of [click(1441, 5), click(5, 811), click(-1, 5)])
    assert.throws(() => validate(toGrid([outside], size)), /Invalid position/);
  // What isn't a list of steps is left to the usual checks.
  for (const odd of [undefined, "steps", [null], [{ action: "click", x: "5" }]])
    assert.deepEqual(toGrid(odd, size), odd);
});

test("a box up to the edge of the picture stays inside the grid", () => {
  for (let x = 1; x < 1440; x += 7) {
    const box = { action: "box", x, y: 3, w: 1440 - x, h: 807 };
    assert.doesNotThrow(() => validate(toGrid([box], size)), "x " + x);
  }
  const beyond = { action: "box", x: 1000, y: 3, w: 442, h: 100 };
  assert.throws(() => validate(toGrid([beyond], size)), /Invalid region/);
});

test("a rectangle for a close-up becomes whole numbers", () => {
  const zoom = (x, y, w, h) =>
    toGrid([{ action: "zoom", x, y, w, h, effect: "none" }], size)[0];
  assert.deepEqual(zoom(576, 243, 288, 122), {
    action: "zoom",
    x: 400,
    y: 300,
    w: 200,
    h: 151,
    effect: "none",
  });
  // Rounding both ends must not push it out of the screen.
  for (let x = 721; x < 1400; x += 3) {
    const { x: left, w } = zoom(x, 405, 1440 - x, 405);
    assert.ok(left + w <= 1000, `${left} + ${w}`);
  }
});

test("a model that uses pixels never hears about the grid", () => {
  const client = { scale: "pixels", zoom() {} };
  const { description, parameters } = desktopTool(client);
  const words = [
    inPixels(quickInstructions),
    description,
    inPixels(zoomInstructions),
  ];
  for (const text of words) {
    assert.doesNotMatch(text, /1000|0–1000/);
    assert.match(text, /pixels/);
  }
  const { properties } = parameters.properties.steps.items;
  for (const side of ["x", "y", "w", "h"])
    assert.deepEqual(properties[side], { type: "number", minimum: 0 });
  // Its limits have nothing to do with the picture.
  assert.equal(properties.dy.maximum, 3000);
  assert.ok(properties.action.enum.includes("zoom"));
});

test("other models get exactly the same words as before", () => {
  for (const scale of [undefined, "grid"]) {
    assert.equal(desktopTool({ scale }), tool);
    const { description, parameters } = desktopTool({ scale, zoom() {} });
    assert.equal(description, tool.description + zoomInstructions);
    assert.equal(parameters.properties.steps.items.properties.x.maximum, 1000);
  }
  assert.match(tool.description, /use 0 to 1000 on each axis/);
  assert.match(quickInstructions, /normalized to 1000 by 1000/);
});

function view(callbacks = {}) {
  const sent = [];
  const client = {
    scale: "pixels",
    frame: async () => screen,
    act: async (steps) => void sent.push(steps),
    ...callbacks,
  };
  return { view: new View(client), sent };
}

test("a click in pixels lands on the point the model meant", async () => {
  const observed = [];
  const { view: looking, sent } = view({
    observe: async (...args) => {
      observed.push(args);
      return "Controls";
    },
  });
  const { hint } = await looking.read(() => true);
  // The places of controls need the same scale.
  assert.deepEqual(observed, [[screen, true, size]]);
  assert.equal(hint, "The image is 1440 × 810 pixels.\nControls");
  const { steps } = looking.resolve([click(1152, 162)]);
  await looking.act(steps);
  assert.deepEqual(sent, [[click(800, 200)]]);
});

test("a point outside the picture is refused with advice in pixels", async () => {
  const { view: looking } = view();
  await looking.read(() => true);
  for (const [step, name] of [
    [click(1500, 200), /Invalid position/],
    [{ action: "box", x: 9, y: 9, w: 0, h: 5, effect: "none" }, /region/],
  ])
    assert.throws(
      () => looking.resolve([step]),
      (error) => {
        assert.match(error.message, name);
        assert.match(error.hint, /pixels/);
        assert.match(error.hint, /The image is 1440 × 810 pixels\.$/);
        assert.doesNotMatch(error.hint, /1000/);
        return true;
      },
    );
  // Advice about something else stays as it is.
  assert.throws(
    () =>
      looking.resolve([{ action: "open", text: "nothing", effect: "none" }]),
    ({ hint }) => !/pixels/.test(hint),
  );
});

test("a click isn't guessed when the size of the picture is unknown", async () => {
  const { view: looking } = view({ frame: async () => "sample" });
  await assert.rejects(
    looking.read(() => true),
    /Missing screen image/,
  );
});

test("a close-up is measured by its own size", async () => {
  const zooms = [];
  const { view: looking } = view({
    zoom: async (box) => {
      zooms.push(box);
      return { image: png(720, 540), frame: png(1440, 811), region: box };
    },
  });
  await looking.read(() => true);
  const { box } = looking.resolve([
    { action: "zoom", x: 576, y: 243, w: 288, h: 162, effect: "none" },
  ]);
  assert.deepEqual(box, { x: 400, y: 300, w: 200, h: 200 });
  const { prompt, hint } = await looking.read(() => true, box);
  assert.deepEqual(zooms, [box]);
  assert.match(prompt, /^Close-up only\. Use the pixels of this image/);
  assert.doesNotMatch(prompt, /1000/);
  assert.equal(hint, "The image is 720 × 540 pixels.");
  // What it may send names the same scale, and a point can be beyond 1000.
  const { description, parameters } = looking.tool;
  assert.match(description, /^Close-up only\. Use the pixels of this image/);
  assert.doesNotMatch(JSON.stringify(looking.tool), /1000/);
  const { x, w } = parameters.properties.steps.items.properties;
  assert.deepEqual([x, w], Array(2).fill({ type: "number", minimum: 0 }));
  // The middle of the close-up is the middle of the rectangle.
  assert.deepEqual(looking.resolve([click(360, 270)]).steps, [click(500, 400)]);
  assert.throws(
    () => looking.resolve([click(800, 200)]),
    /Invalid position/,
    "800 fits the full screen but not this picture",
  );
});

test("a wrong rectangle for a close-up is explained in pixels", async () => {
  const { view: looking } = view({ zoom: assert.fail });
  await looking.read(() => true);
  assert.throws(
    () =>
      looking.resolve([
        { action: "zoom", x: 0, y: 0, w: 1440, h: 810, effect: "none" },
      ]),
    ({ hint }) => /half of the image/.test(hint) && !/1000|500/.test(hint),
  );
});

test("the request to a service names one scale only", async () => {
  const bodies = [];
  const acted = [];
  const client = new CustomGateway(
    "",
    {
      model: "vision",
      baseUrl: "https://example.com/v1",
      scale: "pixels",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => screen,
      act: async (steps) => void acted.push(steps),
      error: assert.fail,
      done() {},
    },
    async (_, init) => {
      bodies.push(init.body);
      const message =
        bodies.length > 1
          ? { role: "assistant", content: "Finished" }
          : {
              role: "assistant",
              tool_calls: [
                {
                  id: "1",
                  type: "function",
                  function: {
                    name: "desktop",
                    arguments: JSON.stringify({ steps: [click(1152, 162)] }),
                  },
                },
              ],
            };
      return Response.json({ choices: [{ message }] });
    },
  );
  await client.ask("Open the menu");
  assert.deepEqual(acted, [[click(800, 200)]]);
  assert.match(bodies[0], /Coordinates are pixels of the latest image/);
  for (const body of bodies) {
    assert.doesNotMatch(body, /1000/);
    assert.match(body, /The image is 1440 × 810 pixels\./);
  }
  client.close();
});
