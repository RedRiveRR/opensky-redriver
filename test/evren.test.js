const test = require("node:test");
const assert = require("node:assert/strict");
const { Evren, evrenModels } = require("../app/evren");
const {
  availableKey,
  defaults,
  readKey,
  saveConfig,
} = require("../app/providers");

const base = "https://evren-llmapi.ssyz.org.tr/v1";
const key = "evren_llm_synthetic";
const model = defaults.evren;
const listed = (id, capabilities, more) => ({
  id,
  task: "chat",
  capabilities: { vision: true, tools: true, ...capabilities },
  ...more,
});
const storage = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(s),
  decryptString: (b) => b.toString(),
};

test("the list has only the models that see and use tools", async () => {
  const list = await evrenModels(key, async (url, options) => {
    assert.equal(url, base + "/models");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer " + key);
    return Response.json({
      data: [
        listed("qwen3.8-flash-next"),
        listed(model),
        listed("text-only", { vision: false }),
        listed("no-tools", { tools: false }),
        listed("scanner", {}, { task: "ocr" }),
        listed("bad id"),
        { id: "auto" },
        null,
      ],
    });
  });
  assert.deepEqual(list, [{ id: model }, { id: "qwen3.8-flash-next" }]);
  assert.deepEqual(await evrenModels("", assert.fail), []);
  for (const answer of [
    new Response(null, { status: 503 }),
    Response.json({ data: {} }),
  ])
    await assert.rejects(
      evrenModels(key, async () => answer),
      /Evren model list unavailable/,
    );
});

test("Evren keeps a key of its own, and no other service gets one of its keys", () => {
  const prefs = { provider: "evren", model, preferences: "" };
  const saved = saveConfig({}, { ...prefs, key }, storage, {});
  assert.equal(readKey("evren", saved, storage, {}), key);
  assert.equal(readKey("openai", saved, storage, {}), "");
  for (const provider of ["openai", "deepseek", "google", "trustedrouter"])
    assert.throws(
      () =>
        saveConfig(
          {},
          { ...prefs, provider, model: defaults[provider], key },
          storage,
          {},
        ),
      /Choose Evren for this key/,
    );
  assert.throws(
    () => saveConfig({}, { ...prefs, key: "sk-proj-synthetic" }, storage, {}),
    /Use an Evren key beginning with evren_/,
  );
  const removed = saveConfig(saved, { ...prefs, remove: true }, storage, {});
  assert.equal(readKey("evren", removed, storage, {}), "");
});

test("Evren is only used after somebody chooses it", () => {
  // It records requests, so a key set for another program isn’t a yes.
  const env = { EVREN_API_KEY: key };
  assert.equal(availableKey({}, env), undefined);
  assert.equal(availableKey({ evrenSecret: "saved" }, {}), undefined);
  assert.equal(readKey("evren", { provider: "evren" }, storage, env), key);
});

test("a request to Evren streams, sends the picture and leaves thinking off", async () => {
  const replies = [];
  const client = new Evren(
    key,
    {
      model,
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => "data:image/jpeg;base64,AA==",
      act: assert.fail,
      error: assert.fail,
      done: (reply) => replies.push(reply),
    },
    async (url, options) => {
      assert.equal(url, base + "/chat/completions");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, "Bearer " + key);
      const body = JSON.parse(options.body);
      assert.equal(body.model, model);
      assert.equal(body.stream, true);
      assert.equal(body.thinking, false);
      assert.equal(body.tools[0].function.name, "desktop");
      assert.equal(body.messages.at(-1).content[1].type, "image_url");
      return new Response(
        'data: {"choices":[{"index":0,"delta":{"content":"A browser window"},"finish_reason":"stop"}]}\n\n',
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
  );
  await client.ask("What is on my screen?");
  assert.deepEqual(replies, ["A browser window"]);
});
