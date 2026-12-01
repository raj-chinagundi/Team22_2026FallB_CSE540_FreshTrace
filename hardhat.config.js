// Networks: the default hardhat network for tests, localhost (npx hardhat node)
// and amoy (Polygon testnet). Keys and the RPC URL are read from .env.
// On Amoy, AMOY_MNEMONIC gives accounts 0-7 (admin + the 7 roles, same order as
// localhost). Without it, only DEPLOYER_PRIVATE_KEY is used.
require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config({ quiet: true });

const { AMOY_RPC_URL, AMOY_MNEMONIC, DEPLOYER_PRIVATE_KEY } = process.env;

function amoyAccounts() {
  if (AMOY_MNEMONIC) return { mnemonic: AMOY_MNEMONIC, count: 8 };
  return DEPLOYER_PRIVATE_KEY ? [DEPLOYER_PRIVATE_KEY] : [];
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    amoy: {
      url: AMOY_RPC_URL || "https://polygon-amoy-bor-rpc.publicnode.com",
      chainId: 80002,
      accounts: amoyAccounts(),
    },
  },
  // REPORT_GAS=true npx hardhat test prints gas used per function
  gasReporter: {
    enabled: process.env.REPORT_GAS === "true",
  },
};
