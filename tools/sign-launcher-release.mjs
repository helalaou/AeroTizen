import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const PRIVATE_KEY_SECRET = "LAUNCHER_RELEASE_SIGNING_KEY";
const P256_CURVE = "prime256v1";
const SIGNATURE_SUFFIX = ".sig";

function readPublicKey(path) {
  try {
    return readFileSync(path);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function signManifest(manifestPath, publicKeyPath, privateKeyPem) {
  if (!manifestPath || !publicKeyPath) {
    throw new Error("Specify the launcher manifest and public key paths.");
  }

  const publicKeyPem = readPublicKey(publicKeyPath);
  if (!publicKeyPem && !privateKeyPem) {
    console.log("Launcher release signing is not configured.");
    return;
  }
  if (!publicKeyPem || !privateKeyPem) {
    throw new Error(`Configure both ${publicKeyPath} and the ${PRIVATE_KEY_SECRET} secret.`);
  }

  const privateKey = createPrivateKey(privateKeyPem);
  if (privateKey.asymmetricKeyType !== "ec" || privateKey.asymmetricKeyDetails.namedCurve !== P256_CURVE) {
    throw new Error("The launcher release signing key must use ECDSA P-256.");
  }
  if (!createPublicKey(publicKeyPem).equals(createPublicKey(privateKey))) {
    throw new Error("The launcher release signing key does not match the public key.");
  }

  const signature = sign("sha256", readFileSync(manifestPath), { key: privateKey, dsaEncoding: "ieee-p1363" });
  writeFileSync(manifestPath + SIGNATURE_SUFFIX, signature, { flag: "wx" });
}

const [manifestPath, publicKeyPath] = process.argv.slice(2);
try {
  signManifest(manifestPath, publicKeyPath, process.env[PRIVATE_KEY_SECRET]?.trim());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
