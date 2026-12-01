// Works out the IPFS CID of a file without uploading it, so we can check that a
// certificate still matches the CID stored on-chain. It's the CIDv1 "raw" form
// (bafkrei...) that IPFS and Pinata give a file that fits in one block (256 KiB).
const crypto = require("crypto");

const BLOCK_SIZE = 256 * 1024;   // bigger files get split into blocks and get a different CID

// RFC 4648 base32, lowercase, no padding (the "b" multibase used by CIDv1)
function base32(bytes) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

// CID = version 1, raw codec (0x55), sha2-256 multihash (0x12, 32 bytes) of the file
function cidOf(buffer) {
  if (buffer.length > BLOCK_SIZE) throw new Error("file is over 256 KiB, cidOf only handles one-block files");
  const digest = crypto.createHash("sha256").update(buffer).digest();
  const bytes = Buffer.concat([Buffer.from([0x01, 0x55, 0x12, 0x20]), digest]);
  return "b" + base32(bytes);
}

module.exports = { cidOf };
