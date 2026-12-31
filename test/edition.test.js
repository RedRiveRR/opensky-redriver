const test = require("node:test");
const assert = require("node:assert/strict");
const { repository, versionName } = require("../app/edition");
const manifest = require("../package.json");

test("Settings can tell this version from the original Opensky", () => {
  assert.equal(versionName("0.9.22"), "0.9.22 · RedRiver");
});

test("a build of this version gets updates only from its own releases", () => {
  // The original’s installer would replace the changes made here.
  assert.equal(repository, "RedRiveRR/opensky-redriver");
  assert.equal(
    manifest.build.publish.url,
    `https://github.com/${repository}/releases/latest/download/`,
  );
});
