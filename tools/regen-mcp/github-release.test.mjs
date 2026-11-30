import test from "node:test";
import assert from "node:assert/strict";
import { validateReleaseRequest } from "./github-release.mjs";

test("accepts a GitHub release artifact inside builds", () => {
  const result = validateReleaseRequest({ repository: "cezii-pixel/MyGame", tag: "v1.0.0", title: "My Game 1.0", notes: "First release", artifactPath: "builds/game.apk" });
  assert.equal(result.repository, "cezii-pixel/MyGame");
  assert.equal(result.artifactPath, "builds/game.apk");
});

test("rejects unsafe repository, tag and artifact paths", () => {
  const base = { repository: "cezii-pixel/MyGame", tag: "v1.0.0", title: "Release", notes: "", artifactPath: "builds/game.apk" };
  assert.throws(() => validateReleaseRequest({ ...base, repository: "https://evil.test/owner/repo" }), /owner\/repository/);
  assert.throws(() => validateReleaseRequest({ ...base, tag: "../latest" }), /tag/);
  assert.throws(() => validateReleaseRequest({ ...base, artifactPath: "../game.apk" }), /builds/);
  assert.throws(() => validateReleaseRequest({ ...base, artifactPath: "builds/../outside.apk" }), /builds/);
});
