// Opt-in. Does a real AI point at the right button? It gets a picture of a small
// keypad in each corner of two common screens and is asked to click one key.
// The keypad lives in a hidden window. Nothing reads the real desktop, nothing is
// clicked, and only pictures of the keypad and these requests are sent.
// npm run test:aim -- [chatgpt | claude | openai | google | openrouter | vercel | evren | custom]
const { app, BrowserWindow, nativeImage } = require("electron");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { Subscription } = require("../app/codex");
const { ClaudeCode } = require("../app/claude");
const { Evren } = require("../app/evren");
const { OpenAI, Google } = require("../app/openai");
const { OpenRouterText } = require("../app/openrouter");
const { Vercel, CustomGateway } = require("../app/vercel");
const { defaults } = require("../app/providers");
const { jpeg, compositorDetail } = require("../app/controls/detail");
const { gridPoint } = require("../app/pointer");
const { modelScale } = require("./model-scale");

const services = {
  chatgpt: [Subscription],
  claude: [ClaudeCode],
  openai: [OpenAI, "OPENAI_API_KEY"],
  google: [Google, "GEMINI_API_KEY"],
  openrouter: [OpenRouterText, "OPENROUTER_API_KEY"],
  vercel: [Vercel, "AI_GATEWAY_API_KEY"],
  evren: [Evren, "EVREN_API_KEY"],
  custom: [CustomGateway, "OPENSKY_CUSTOM_API_KEY"],
};
const profile = mkdtempSync(join(tmpdir(), "opensky-aim-"));
app.setPath("userData", profile);
app.dock?.hide();
app.commandLine.appendSwitch("force-device-scale-factor", "1");

const screens = [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];
const corners = ["top left", "top right", "bottom left", "bottom right"];
// Every digit and “=” comes up, and no key twice in the same corner.
const asked = ["7", "5", "3", "1", "8", "=", "4", "9", "2", "6", "0", "7"];
const enough = 0.95;
const deadline = 90000;

// As big and as tight as the Calculator that comes with Windows.
function keypad(corner) {
  const keys = "% CE C ⌫ ¹⁄x x² √x ÷ 7 8 9 × 4 5 6 − 1 2 3 + +/− 0 , =".split(
    " ",
  );
  const [down, across] = corner.split(" ");
  return `<!doctype html><meta charset="utf-8"><title>Keypad</title><style>
    body { margin: 0; height: 100vh; background: #1b2a3d; }
    main { position: fixed; ${down}: 24px; ${across}: 24px; width: 322px;
      height: 534px; box-sizing: border-box; padding: 4px; border-radius: 8px;
      background: #202020; color: #fff; font: 15px "Segoe UI", sans-serif; }
    output { display: block; height: 200px; padding: 12px; text-align: right;
      box-sizing: border-box; font-size: 46px; line-height: 170px; }
    div { display: grid; grid-template-columns: repeat(4, 1fr);
      grid-auto-rows: 52px; gap: 2px; }
    button { border: 0; border-radius: 4px; background: #323232; color: #fff;
      font: inherit; }
  </style><main><output>0</output><div>${keys
    .map((key) => `<button>${key}</button>`)
    .join("")}</div></main>`;
}

async function picture(web) {
  const { data } = await web.debugger.sendCommand("Page.captureScreenshot");
  return nativeImage.createFromBuffer(Buffer.from(data, "base64"));
}

// Where the AI would have clicked, after the same steps as in the app.
function aim(Client, key, options, shot, wanted) {
  return new Promise((resolve) => {
    const started = performance.now();
    let client;
    const end = (result) => {
      clearTimeout(timer);
      client?.close();
      resolve({ ms: Math.round(performance.now() - started), ...result });
    };
    const timer = setTimeout(() => end({ error: "Took too long" }), deadline);
    client = new Client(key, {
      ...options,
      language: "auto",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => jpeg(shot),
      zoom: async (box) => ({
        ...compositorDetail(shot, box),
        bounds: shot.getSize(),
      }),
      act: async (steps) => {
        const at = steps.findLast(({ x }) => x != null);
        end(at ? { point: { x: at.x, y: at.y } } : { error: "No position" });
      },
      done: () => end({ error: "Answered instead" }),
      error: (error) => end({ error }),
    });
    client
      .ask(`Click the ${wanted} key on the keypad.`)
      .catch(({ message }) => end({ error: message }));
  });
}

async function main() {
  const provider = process.argv
    .slice(2)
    .find((name) => Object.hasOwn(services, name));
  const [Client, variable] = services[provider ?? "chatgpt"];
  const key = variable && process.env[variable];
  if (variable && variable !== "OPENSKY_CUSTOM_API_KEY" && !key)
    throw Error("Set " + variable);
  let model = process.env.OPENSKY_MODEL || defaults[provider] || "";
  const service = {
    provider: provider ?? "chatgpt",
    baseUrl: process.env.OPENSKY_CUSTOM_BASE_URL,
  };
  const scale = modelScale(Client, key, service);
  const options = {
    ...service,
    model,
    selected: (id) => (model = id),
    ...scale.options,
  };
  const tries = [];
  for (const [i, size] of screens.entries()) {
    const win = new BrowserWindow({
      show: false,
      useContentSize: true,
      ...size,
      webPreferences: {
        offscreen: true,
        sandbox: true,
        contextIsolation: true,
        backgroundThrottling: false,
      },
    });
    const web = win.webContents;
    web.debugger.attach("1.3");
    // Windows can make a new window smaller than the screen.
    win.setContentSize(size.width, size.height);
    for (const [j, corner] of corners.entries()) {
      await win.loadURL(
        "data:text/html;charset=utf-8," + encodeURIComponent(keypad(corner)),
      );
      const shot = await picture(web);
      const { width, height } = shot.getSize();
      if (width !== size.width || height !== size.height)
        throw Error(`The picture is ${width} × ${height}`);
      const places = await web.executeJavaScript(
        `[...document.querySelectorAll("button")].map((b) => {
          const { left, top, right, bottom } = b.getBoundingClientRect();
          return { name: b.textContent, left, top, right, bottom };
        })`,
      );
      for (let n = 0; n < 3; n++) {
        const wanted = asked[(i * 6 + j * 3 + n) % asked.length];
        tries.push({ size, corner, shot, places, wanted });
      }
    }
    win.destroy();
  }
  const results = [];
  const queue = tries.values();
  await Promise.all(
    [0, 1, 2].map(async () => {
      for (const { size, corner, shot, places, wanted } of queue) {
        const { point, ...rest } = await aim(
          Client,
          key,
          options,
          shot,
          wanted,
        );
        const at = point && gridPoint({ x: 0, y: 0, ...size }, point);
        const hit = at
          ? (places.find(
              (b) =>
                at.x >= b.left &&
                at.x < b.right &&
                at.y >= b.top &&
                at.y < b.bottom,
            )?.name ?? "nothing")
          : undefined;
        const result = {
          screen: `${size.width}×${size.height}`,
          corner,
          wanted,
          hit,
          ...rest,
        };
        results.push(result);
        console.log(JSON.stringify(result));
      }
    }),
  );
  const right = results.filter(({ wanted, hit }) => wanted === hit).length;
  console.log(
    JSON.stringify({
      model,
      scale: scale.result(),
      right,
      of: results.length,
      medianMs: results.map(({ ms }) => ms).toSorted((a, b) => a - b)[
        results.length >> 1
      ],
    }),
  );
  if (right / results.length < enough)
    throw Error(`${right} of ${results.length} is below ${enough * 100}%`);
}
app
  .whenReady()
  .then(main)
  .then(
    () => 0,
    (error) => {
      console.error(error.message);
      return 1;
    },
  )
  .then((code) => app.exit(code));
// Windows can hold on to a few files until the program is gone.
process.on("exit", () => {
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 2 });
  } catch {}
});
app.on("window-all-closed", () => {});
