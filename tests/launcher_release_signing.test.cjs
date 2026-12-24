const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { generateKeyPairSync, webcrypto } = require("node:crypto");
const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const SIGNER = path.join(__dirname, "../tools/sign-launcher-release.mjs");
const MANIFEST = Buffer.from('{\n  "version": "4.0.0"\n}\n');

function createTestRelease(context) {
  const dir = mkdtempSync(path.join(tmpdir(), "aerotizen-release-signing-"));
  context.after(() => rmSync(dir, { force: true, recursive: true }));
  const manifestPath = path.join(dir, "launcher-release.json");
  const publicKeyPath = path.join(dir, "launcher-release-public-key.pem");
  writeFileSync(manifestPath, MANIFEST);
  return {
    manifestPath,
    publicKeyPath,
    signaturePath: manifestPath + ".sig",
    sign(privateKey) {
      return spawnSync(process.execPath, [SIGNER, manifestPath, publicKeyPath], {
        encoding: "utf8",
        env: { LAUNCHER_RELEASE_SIGNING_KEY: privateKey?.export({ format: "pem", type: "pkcs8" }) ?? "" },
      });
    },
  };
}

test("the release signature verifies the original manifest bytes in Web Crypto", async (context) => {
  const { manifestPath, publicKeyPath, signaturePath, sign } = createTestRelease(context);
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  writeFileSync(publicKeyPath, publicKey.export({ format: "pem", type: "spki" }));

  const result = sign(privateKey);
  assert.equal(result.status, 0, result.stderr);
  const signature = readFileSync(signaturePath);
  assert.equal(signature.byteLength, 64);
  assert.deepEqual(readFileSync(manifestPath), MANIFEST);
  const verifier = await webcrypto.subtle.importKey(
    "spki",
    publicKey.export({ format: "der", type: "spki" }),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  const algorithm = { name: "ECDSA", hash: "SHA-256" };
  assert.equal(await webcrypto.subtle.verify(algorithm, verifier, signature, MANIFEST), true);
  const changedManifest = Buffer.from(MANIFEST.toString().replace("4.0.0", "4.0.1"));
  assert.equal(await webcrypto.subtle.verify(algorithm, verifier, signature, changedManifest), false);
});

test("the unsigned release path requires both keys to be absent", (context) => {
  const { publicKeyPath, signaturePath, sign } = createTestRelease(context);
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });

  assert.equal(sign().status, 0);
  assert.equal(sign(privateKey).status, 1);
  writeFileSync(publicKeyPath, publicKey.export({ format: "pem", type: "spki" }));
  assert.equal(sign().status, 1);
  assert.equal(existsSync(signaturePath), false);
});

test("the signer rejects a private key that does not match the committed public key", (context) => {
  const { publicKeyPath, signaturePath, sign } = createTestRelease(context);
  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  writeFileSync(publicKeyPath, publicKey.export({ format: "pem", type: "spki" }));

  const result = sign(privateKey);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /does not match the public key/);
  assert.equal(existsSync(signaturePath), false);
});
