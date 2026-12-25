const KEY_ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGNATURE_ALGORITHM = { name: "ECDSA", hash: "SHA-256" } as const;

const readPem = (pem: string) =>
  Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, "")), (character) => character.charCodeAt(0));

// Checks data against its signature with a public key in SPKI PEM format.
export const createSignatureCheck =
  (subtle: Pick<SubtleCrypto, "importKey" | "verify">, publicKey: string) =>
  async (data: ArrayBuffer, signature: ArrayBuffer) => {
    const key = await subtle.importKey("spki", readPem(publicKey), KEY_ALGORITHM, false, ["verify"]);
    return subtle.verify(SIGNATURE_ALGORITHM, key, signature, data);
  };
