import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const executablePath = resolve(
  packageRoot,
  ".build",
  "release",
  "brightdesk-font-discovery"
);

let collection;

test("macOS Core Text helper exists and returns a valid local system-font collection", () => {
  assert.ok(
    existsSync(executablePath),
    "Build the helper first with npm run native:build:macos."
  );

  const output = execFileSync(executablePath, [], {
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true
  });

  collection = JSON.parse(output);
  assert.deepEqual(
    Object.keys(collection).sort(),
    ["families", "platform", "provider", "source"]
  );
  assert.equal(collection.source, "system");
  assert.equal(collection.platform, "macos");
  assert.equal(collection.provider, "macos-coretext");
  assert.ok(Array.isArray(collection.families));
  assert.ok(collection.families.length > 0, "Core Text returned no installed font families.");
});

test("every returned family and face has valid, bounded metadata", () => {
  assert.ok(collection, "The Core Text collection test must run first.");

  for (const family of collection.families) {
    assert.equal(typeof family.familyName, "string");
    assert.ok(family.familyName.trim().length > 0);
    assert.deepEqual(Object.keys(family).sort(), ["faces", "familyName"]);
    assert.ok(Array.isArray(family.faces));
    assert.ok(family.faces.length > 0);

    for (const face of family.faces) {
      assert.equal(typeof face.faceName, "string");
      assert.ok(face.faceName.trim().length > 0);
      assert.ok(
        face.postScriptName === undefined || typeof face.postScriptName === "string"
      );
      assert.ok(["normal", "italic", "oblique"].includes(face.style));
      assert.ok(Number.isInteger(face.weight) && face.weight >= 1 && face.weight <= 1000);
      assert.equal(typeof face.italic, "boolean");
      assert.equal(typeof face.oblique, "boolean");
      assert.ok(!(face.italic && face.oblique));
      assert.ok(Array.isArray(face.axes));

      const allowedFaceKeys = [
        "axes",
        "faceName",
        "italic",
        "languages",
        "oblique",
        "postScriptName",
        "style",
        "weight"
      ];
      for (const key of Object.keys(face)) {
        assert.ok(allowedFaceKeys.includes(key), `Unexpected face metadata field: ${key}`);
      }

      for (const axis of face.axes) {
        assert.deepEqual(Object.keys(axis).sort(), ["default", "max", "min", "tag"]);
        assert.match(axis.tag, /^[\x20-\x7e]{4}$/);
        assert.ok(Number.isFinite(axis.min));
        assert.ok(Number.isFinite(axis.default));
        assert.ok(Number.isFinite(axis.max));
        assert.ok(axis.min <= axis.default && axis.default <= axis.max);
        if (axis.tag === "wght") {
          assert.ok(Number.isInteger(axis.default));
          assert.equal(face.weight, axis.default);
        }
      }
    }
  }
});

test("system-font metadata contains no font paths, URLs or checksums", () => {
  assert.ok(collection, "The Core Text collection test must run first.");
  const serialized = JSON.stringify(collection);
  assert.doesNotMatch(serialized, /"path"\s*:/i);
  assert.doesNotMatch(serialized, /"url"\s*:/i);
  assert.doesNotMatch(serialized, /"sha256"\s*:/i);
});
