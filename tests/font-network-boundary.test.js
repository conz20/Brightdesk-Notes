const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const FONTS = path.join(__dirname, "..", "src", "vendor", "brightdesk-fonts");
const loadLibrary = () =>
  import("../src/vendor/brightdesk-fonts/src/index.mjs");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const BASE = `https://raw.githubusercontent.com/google/fonts/${"a".repeat(40)}/ofl/testsans`;

async function temporary(t) {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), "brightdesk-font-network-"),
  );
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

/** The real library with one small test font to download and a connection the test controls. */
async function library(t) {
  const packageRoot = await temporary(t);
  const storeDir = await temporary(t);
  const font = Buffer.from("test font bytes");
  const licence = Buffer.from("test licence text");
  await fs.mkdir(path.join(packageRoot, "catalogue"));
  const write = (name, value) =>
    fs.writeFile(
      path.join(packageRoot, "catalogue", name),
      JSON.stringify(value),
    );
  const read = async (name) =>
    JSON.parse(await fs.readFile(path.join(FONTS, "catalogue", name), "utf8"));
  await write("fonts.json", { ...(await read("fonts.json")), fonts: [] });
  await write("font-details.json", { schemaVersion: 1, families: [] });
  await write("system-only-fonts.json", await read("system-only-fonts.json"));
  await write("download-index.json", {
    format: "brightdesk-font-download-index",
    schemaVersion: 1,
    catalogueVersion: 1,
    families: [
      {
        id: "ofl-testsans",
        family: "Test Sans",
        version: "1",
        category: "Sans Serif",
        collections: ["Sans Serif"],
        scripts: ["Latin"],
        source: {
          name: "Google Fonts",
          url: "https://github.com/google/fonts",
        },
        license: {
          spdxId: "OFL-1.1",
          licenseUrl: "https://openfontlicense.org",
          copyright: "Copyright Test",
          author: "Test",
          reservedFontName: false,
          textUrl: `${BASE}/OFL.txt`,
          textSha256: digest(licence),
        },
        files: [
          {
            path: "assets/fonts/ofl/testsans/TestSans.ttf",
            format: "ttf",
            sha256: digest(font),
            size: font.length,
            url: `${BASE}/TestSans.ttf`,
            fullName: "Test Sans Regular",
            face: {
              id: "ofl-testsans-regular",
              style: "normal",
              weight: 400,
              italic: false,
              oblique: false,
              axes: [],
            },
          },
        ],
      },
    ],
  });
  const connection = { state: "on", requests: [] };
  const fetchImpl = async (url, options) => {
    connection.requests.push({ url: String(url), options });
    if (connection.state === "off") throw new TypeError("no connection");
    if (connection.state === "drops" && url.endsWith(".ttf")) {
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(font.subarray(0, 4));
          },
          pull(controller) {
            controller.error(new TypeError("connection lost"));
          },
        }),
      );
    }
    return new Response(url.endsWith(".ttf") ? font : licence);
  };
  const { createFontLibrary } = await loadLibrary();
  const fonts = createFontLibrary({ storeDir, packageRoot, fetchImpl });
  const status = async () =>
    (await fonts.snapshot()).families.find((item) => item.id === "ofl-testsans")
      .status;
  return {
    fonts,
    connection,
    font,
    status,
    stored: () => fs.readdir(path.join(storeDir, "families")).catch(() => []),
  };
}

test("the full font list and the included fonts work with no connection and make no request", async (t) => {
  const { createFontLibrary } = await loadLibrary();
  const requests = [];
  const fonts = createFontLibrary({
    storeDir: await temporary(t),
    fetchImpl: async (url) => {
      requests.push(url);
      throw new TypeError("no connection");
    },
  });
  const { families } = await fonts.snapshot();
  assert.ok(families.length > 1900);
  const included = families.filter((item) => item.distribution === "bundled");
  assert.ok(included.length >= 100, `${included.length} fonts are built in`);
  for (const family of included)
    assert.ok(
      (await fonts.readFace(family.id, family.files[0].face.id)).length > 1000,
    );
  assert.deepEqual(requests, []);
});

test("a lost connection ends only the font download, and it works again after reconnecting", async (t) => {
  const { fonts, connection, font, status, stored } = await library(t);
  for (const state of ["off", "drops"]) {
    connection.state = state;
    await assert.rejects(fonts.download("ofl-testsans"));
    assert.deepEqual(await stored(), [], "no partly downloaded font is kept");
    assert.equal(await status(), "download-required");
  }
  connection.state = "on";
  const before = connection.requests.length;
  assert.equal(await status(), "download-required");
  assert.equal(
    connection.requests.length,
    before,
    "reconnecting does not repeat a download by itself",
  );
  await fonts.download("ofl-testsans");
  connection.state = "off";
  assert.deepEqual(
    await fonts.readFace("ofl-testsans", "ofl-testsans-regular"),
    font,
  );
});

test("a font download contacts only the approved address and sends nothing about the person", async (t) => {
  const { fonts, connection } = await library(t);
  await fonts.download("ofl-testsans");
  assert.deepEqual(
    connection.requests.map((item) => item.url),
    [`${BASE}/OFL.txt`, `${BASE}/TestSans.ttf`],
  );
  for (const { options } of connection.requests) {
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.body, undefined);
    assert.equal(options.headers, undefined);
    assert.equal(options.method, undefined);
  }
});

test("an online font can be used without keeping it, and only when the connection allows", async (t) => {
  const { fonts, connection, font, status, stored } = await library(t);
  connection.state = "off";
  await assert.rejects(fonts.useFace("ofl-testsans", "ofl-testsans-regular"), {
    code: "FONT_OFFLINE",
  });
  connection.state = "on";
  const bytes = await fonts.useFace("ofl-testsans", "ofl-testsans-regular");
  assert.equal(digest(bytes), digest(font));
  assert.deepEqual(await stored(), [], "nothing is kept on the computer");
  assert.equal(await status(), "download-required");
});
