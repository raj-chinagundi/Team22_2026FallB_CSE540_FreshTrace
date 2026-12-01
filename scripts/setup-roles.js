// Gives each demo wallet its role on an already deployed FreshTrace.
// Reads the contract address from deployments/<network>.json, so deploy first.
// Run with npm run roles:local or npm run roles:amoy.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

// same order as the Role enum in IFreshTrace.sol
const Role = { None: 0, Farmer: 1, Packer: 2, Carrier: 3, DistributionCenter: 4, Retailer: 5, Regulator: 6, Sensor: 7 };

// On localhost these go to accounts 1 to 7 in this order (account 0 is the admin)
const ROLES = [
  ["Farmer", Role.Farmer],
  ["Packer", Role.Packer],
  ["Carrier", Role.Carrier],
  ["DistributionCenter", Role.DistributionCenter],
  ["Retailer", Role.Retailer],
  ["Regulator", Role.Regulator],
  ["Sensor", Role.Sensor],
];

// Team MetaMask wallets for Amoy. Fill these in before running roles:amoy, or leave
// them as the zero address and set AMOY_MNEMONIC in .env to use its accounts 1 to 7.
// A role with no wallet either way is skipped.
const AMOY_WALLETS = {
  Farmer: ethers.ZeroAddress,
  Packer: ethers.ZeroAddress,
  Carrier: ethers.ZeroAddress,
  DistributionCenter: ethers.ZeroAddress,
  Retailer: ethers.ZeroAddress,
  Regulator: ethers.ZeroAddress,
  Sensor: ethers.ZeroAddress,
};

async function main() {
  const file = path.join(__dirname, "..", "deployments", `${network.name}.json`);
  if (!fs.existsSync(file)) {
    console.error(`No deployments/${network.name}.json found. Run the deploy script first.`);
    process.exitCode = 1;
    return;
  }

  const deployment = JSON.parse(fs.readFileSync(file, "utf8"));
  const signers = await ethers.getSigners();
  const admin = signers[0];   // setRole only works from the deployer

  if (admin.address !== deployment.deployer) {
    console.warn(`Warning: ${deployment.address} was deployed by ${deployment.deployer}, setRole will revert.`);
  }

  const freshTrace = await ethers.getContractAt("FreshTrace", deployment.address, admin);

  // the address in AMOY_WALLETS if one is filled in, otherwise accounts 1 to 7
  // (Hardhat test accounts locally, the AMOY_MNEMONIC wallets on Amoy)
  const targets = ROLES.map(([name, role], i) => {
    const filledIn = network.name === "amoy" && AMOY_WALLETS[name] !== ethers.ZeroAddress;
    return { name, role, account: filledIn ? AMOY_WALLETS[name] : signers[i + 1]?.address };
  });

  const assigned = [];
  for (const target of targets) {
    if (!target.account || target.account === ethers.ZeroAddress) {
      console.log(`Skipping ${target.name}, no wallet set yet`);
      continue;
    }
    const tx = await freshTrace.setRole(target.account, target.role);
    await tx.wait();
    assigned.push({ role: target.name, account: target.account });
  }

  // Save role name -> address in the deployments file so the web UI can show
  // "Packer" instead of a raw address. Skip it if nothing was assigned so we don't wipe it.
  if (assigned.length > 0) {
    deployment.wallets = Object.fromEntries(assigned.map((a) => [a.role, a.account]));
    fs.writeFileSync(file, JSON.stringify(deployment, null, 2) + "\n");
  }

  console.log(`FreshTrace at ${deployment.address} on ${network.name}`);
  console.log(`Admin:      ${admin.address}`);
  console.table(assigned);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
