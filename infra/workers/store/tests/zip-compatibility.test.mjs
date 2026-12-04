import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const ownerSource = readFileSync("infra/workers/owner/worker.js", "utf8");
const storeSource = readFileSync("infra/workers/store/worker.js", "utf8");

function extract(source, startToken, endToken, label) {
  const start = source.indexOf(startToken);
  const end = source.indexOf(endToken, start);
  assert.ok(start >= 0 && end > start, label + " helper bounds not found");
  return source.slice(start, end);
}

const ownerHelpers = extract(
  ownerSource,
  "const OWNER_STORE_ENCODER = new TextEncoder();",
  "const validateStorePlugin = async",
  "Owner ZIP"
);
const storeHelpers = extract(
  storeSource,
  "const storeEncoder = new TextEncoder();",
  "async function loadD1Package",
  "Store ZIP"
);

const ownerApi = new Function("crypto", ownerHelpers + "\nreturn { zip: ownerStoreZip, sha: ownerStoreSha };")(webcrypto);
const storeZip = new Function("crypto", storeHelpers + "\nreturn zipStoreFiles;")(webcrypto);

const files = [
  { path: "addons/regen-sample/plugin.cfg", file_path: "addons/regen-sample/plugin.cfg", content: "[plugin]\nname=\"ReGen Sample\"\ndescription=\"Archive compatibility test\"\nauthor=\"ReGen\"\nversion=\"1.0\"\nscript=\"res://addons/regen-sample/plugin.gd\"\n" },
  { path: "addons/regen-sample/plugin.gd", file_path: "addons/regen-sample/plugin.gd", content: "@tool\nextends EditorPlugin\n\nfunc _enter_tree() -> void:\n\tpass\n\nfunc _exit_tree() -> void:\n\tpass\n" },
  { path: "addons/regen-sample/README.md", file_path: "addons/regen-sample/README.md", content: "# ReGen Sample\n\nA deterministic package test.\n" }
];

const ownerBytes = ownerApi.zip(files.map(({path,content}) => ({path,content})));
const storeBytes = storeZip(files.map(({file_path,content}) => ({file_path,content})));
assert.deepEqual(Buffer.from(storeBytes), Buffer.from(ownerBytes), "Owner and Store must build byte-identical ZIP archives");

const expectedSha = createHash("sha256").update(Buffer.from(ownerBytes)).digest("hex");
assert.equal(await ownerApi.sha(ownerBytes), expectedSha, "Owner SHA-256 must match Node crypto");
assert.throws(() => storeZip([{file_path:"../outside.txt",content:"bad"}]), /Unsafe package path/, "Store must reject traversal paths");

const directory = mkdtempSync(join(tmpdir(),"regen-store-zip-"));
try {
  const archive = join(directory,"sample.zip");
  writeFileSync(archive, Buffer.from(storeBytes));
  execFileSync("python3",["-c",
    "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; assert z.namelist()==['addons/regen-sample/plugin.cfg','addons/regen-sample/plugin.gd','addons/regen-sample/README.md']; assert b'ReGen Sample' in z.read('addons/regen-sample/plugin.cfg'); print('ZIP CRC, file list and payload checks passed')",
    archive
  ],{stdio:"inherit"});
} finally {
  rmSync(directory,{recursive:true,force:true});
}
console.log("Owner and Store ZIP compatibility checks passed:",expectedSha);
