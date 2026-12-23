import type { LauncherInstallPlatform, PackageFile } from "../../contracts/launcherInstall";

// Reads the ZIP package of a launcher release. The browser has no ZIP reader, but it can unpack GZIP, which wraps the
// same compressed data in a different header and trailer. Chromium 80 and newer support that.
// Each object holds a ZIP record's signature and size, and the offsets of the fields read from it.
const DIRECTORY_END = { signature: 0x06054b50, bytes: 22, entryCount: 10, directoryOffset: 16 } as const;
const DIRECTORY_ENTRY = {
  signature: 0x02014b50,
  bytes: 46,
  method: 10,
  crc32: 16,
  compressedSize: 20,
  size: 24,
  nameLength: 28,
  extraLength: 30,
  commentLength: 32,
  localHeaderOffset: 42,
} as const;
const LOCAL_HEADER = { bytes: 30, nameLength: 26, extraLength: 28 } as const;
const DEFLATED = 8;
const GZIP_HEADER = [0x1f, 0x8b, DEFLATED, 0, 0, 0, 0, 0, 0, 0xff];
const GZIP_TRAILER_BYTES = 8;
const UNSAFE_NAME = /^\/|\\|(^|\/)\.\.?(\/|$)|\/\/|\/$/;

type Decompress = LauncherInstallPlatform["decompress"];

interface PackageEntry {
  readonly compressed: Uint8Array<ArrayBuffer>;
  readonly crc32: number;
  readonly name: string;
  readonly size: number;
}

const readEntries = (buffer: ArrayBuffer): PackageEntry[] => {
  const view = new DataView(buffer);
  const names = new TextDecoder();
  // The release tool writes no archive comment, so the end record is always last.
  const end = buffer.byteLength - DIRECTORY_END.bytes;
  if (end < 0 || view.getUint32(end, true) !== DIRECTORY_END.signature) {
    throw new Error("The package is not a ZIP archive");
  }
  const entries: PackageEntry[] = [];
  const count = view.getUint16(end + DIRECTORY_END.entryCount, true);
  let offset = view.getUint32(end + DIRECTORY_END.directoryOffset, true);
  for (let index = 0; index < count; index++) {
    const nameLength = view.getUint16(offset + DIRECTORY_ENTRY.nameLength, true);
    const name = names.decode(new Uint8Array(buffer, offset + DIRECTORY_ENTRY.bytes, nameLength));
    if (
      view.getUint32(offset, true) !== DIRECTORY_ENTRY.signature ||
      view.getUint16(offset + DIRECTORY_ENTRY.method, true) !== DEFLATED ||
      UNSAFE_NAME.test(name)
    ) {
      throw new Error("The package has an unsupported entry");
    }
    const local = view.getUint32(offset + DIRECTORY_ENTRY.localHeaderOffset, true);
    const start =
      local +
      LOCAL_HEADER.bytes +
      view.getUint16(local + LOCAL_HEADER.nameLength, true) +
      view.getUint16(local + LOCAL_HEADER.extraLength, true);
    entries.push({
      name,
      compressed: new Uint8Array(buffer, start, view.getUint32(offset + DIRECTORY_ENTRY.compressedSize, true)),
      crc32: view.getUint32(offset + DIRECTORY_ENTRY.crc32, true),
      size: view.getUint32(offset + DIRECTORY_ENTRY.size, true),
    });
    offset +=
      DIRECTORY_ENTRY.bytes +
      nameLength +
      view.getUint16(offset + DIRECTORY_ENTRY.extraLength, true) +
      view.getUint16(offset + DIRECTORY_ENTRY.commentLength, true);
  }
  return entries;
};

const unpack = async (
  { compressed, crc32, name, size }: PackageEntry,
  decompress: Decompress,
): Promise<PackageFile> => {
  const trailer = new DataView(new ArrayBuffer(GZIP_TRAILER_BYTES));
  trailer.setUint32(0, crc32, true);
  trailer.setUint32(4, size, true);
  // Decompressing rejects when the checksum or size in the trailer doesn't match.
  const data = await decompress(new Blob([new Uint8Array(GZIP_HEADER), compressed, trailer.buffer]));
  return { name, data: new Uint8Array(data) };
};

export const readPackage = async (buffer: ArrayBuffer, decompress: Decompress): Promise<PackageFile[]> => {
  const files: PackageFile[] = [];
  for (const entry of readEntries(buffer)) {
    files.push(await unpack(entry, decompress));
  }
  return files;
};
