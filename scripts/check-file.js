// Checks that an off-chain file wasn't changed, using only what's stored on-chain.
// A .json file is treated as a sensor log: its keccak256 hash has to match one of the
// batch's reading summaries. Anything else is treated as the certificate: its IPFS CID
// has to match the batch's certificateCID. Read-only, so no wallet is needed.
// Usage: npm run check:local -- <batchId> <file>
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const { cidOf } = require("./cid.js");
require("dotenv").config({ quiet: true });

// Stops the script with a short message instead of a stack trace
function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

async function main() {
  const [network, idText, file] = process.argv.slice(2);
  const batchId = Number(idText);

  if (network !== "localhost" && network !== "amoy") fail("network has to be localhost or amoy");
  const npmName = network === "localhost" ? "local" : "amoy";
  if (!Number.isInteger(batchId) || batchId < 1 || !file) {
    fail(`usage: npm run check:${npmName} -- <batchId> <file>`);
  }
  if (!fs.existsSync(file)) fail(`can't find ${file}`);

  const deployFile = path.join(__dirname, "..", "deployments", `${network}.json`);
  if (!fs.existsSync(deployFile)) fail(`no deployments/${network}.json found. Run npm run deploy:${npmName} first.`);
  const deployment = JSON.parse(fs.readFileSync(deployFile, "utf8"));

  const rpcUrl = network === "localhost"
    ? "http://127.0.0.1:8545"
    : process.env.AMOY_RPC_URL || "https://polygon-amoy-bor-rpc.publicnode.com";
  const provider = new ethers.JsonRpcProvider(rpcUrl, deployment.chainId, { staticNetwork: true });
  const contract = new ethers.Contract(deployment.address, deployment.abi, provider);

  let batch;
  try {
    batch = await contract.getBatch(batchId);
  } catch (e) {
    fail(e.revert ? `${e.revert.name}(${batchId})` : `can't reach ${rpcUrl}. Is the node running?`);
  }
  const bytes = fs.readFileSync(file);
  console.log(`Batch #${batchId} "${batch.product}" on ${network}`);

  if (file.endsWith(".json")) {
    // Sensor log: same hash the sensor sent to recordReadings
    const hash = ethers.keccak256(bytes);
    const readings = await contract.getReadings(batchId);
    const index = readings.findIndex((r) => r.logHash === hash);
    console.log(`File hash:  ${hash}`);
    console.log(`On-chain:   ${readings.length} reading summaries`);
    console.log(index >= 0
      ? `MATCH: this log is reading #${index + 1}, it hasn't been changed`
      : "NO MATCH: this log was changed or belongs to another batch");
    if (index < 0) process.exitCode = 1;
  } else {
    // Certificate: same CID that IPFS gives the file
    const cid = cidOf(bytes);
    console.log(`File CID:   ${cid}`);
    console.log(`On-chain:   ${batch.certificateCID}`);
    console.log(cid === batch.certificateCID
      ? "MATCH: this is the certificate the farmer registered"
      : "NO MATCH: this certificate was changed or belongs to another batch");
    if (cid !== batch.certificateCID) process.exitCode = 1;
  }
}

main().catch((e) => fail(e.shortMessage || e.message));
