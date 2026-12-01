# FreshTrace

Team 22, CSE 540: Engineering Blockchain Applications (Fall B 2026)

Team members: Basavraj Chinagundi, Ashwanth Balakrishnan, Chitra Chowdary Joguparthi, Hemanth Reddy Gundepally, Vaibav Venkatapathy

## About

Fresh produce moves from a farm to a packer, carrier, distribution center and retailer, each keeping its own editable records. When a batch spoils or is contaminated, nobody can quickly prove where it came from, who held it, or whether it was kept in safe conditions. FreshTrace gives every party and the customer one tamper-proof record per batch.

FreshTrace tracks batches from farm to retailer through a React web UI, MetaMask and a role-based Solidity smart contract on the Polygon Amoy testnet.

- A farmer registers each batch, and it gets handed from one party to the next. Only the current holder can transfer it or update its status.
- When registering, the farmer sets a safe range for the sensor readings. A simulated sensor posts the min and max of each set of readings, plus a hash of the full log. If a reading is out of range, the batch is flagged and can't be transferred anymore.
- A regulator can recall any batch, which freezes it.
- Inspection certificates are stored on IPFS. Only the CID goes on-chain, so if someone changes a certificate it won't match. `npm run check:local` shows this for a certificate or a sensor log.
- Customers scan a QR code to see the batch history. They don't need a wallet.

Physical sensor hardware and payments are out of scope. Sensor readings come from a simulated sensor script.

![FreshTrace architecture](docs/architecture.png)

*Figure 1. FreshTrace architecture and batch lifecycle*

## Live deployment

FreshTrace is deployed on the Polygon Amoy testnet (chain ID 80002):

- Contract: [`0x25a3751d19F76b1EEB67329A10F11F753058a529`](https://amoy.polygonscan.com/address/0x25a3751d19F76b1EEB67329A10F11F753058a529)
- `deployments/amoy.json` has the address, the ABI and the team's role wallets, so the web UI runs against it with `VITE_NETWORK=amoy`
- Batches #1 and #2 went from the farmer to the retailer with sensor readings; batch #3 was flagged by an out-of-range reading and recalled

## Smart contract design

The contract is split into two files:

- `contracts/IFreshTrace.sol`: the interface, with the roles, statuses, structs, events, errors and function signatures
- `contracts/FreshTrace.sol`: the contract that implements it

Roles (one per wallet, set by the admin, who is the deployer): Farmer, Packer, Carrier, DistributionCenter, Retailer, Regulator, Sensor. Customers don't have a role.

Status only moves forward: Harvested → Packed → InTransit → AtDistributionCenter → AtRetailer

| Function | Who can call it | What it does |
|---|---|---|
| `setRole(account, role)` | Admin | Gives a wallet a role, or removes it with `Role.None` |
| `registerBatch(product, quantityKg, minLimit, maxLimit, certificateCID)` | Farmer | Creates a new batch |
| `transferCustody(batchId, to)` | Current holder | Passes the batch to a packer, carrier, distribution center or retailer |
| `updateStatus(batchId, newStatus)` | Current holder | Moves the batch to the next status |
| `recordReadings(batchId, minValue, maxValue, logHash)` | Sensor | Saves a reading summary, flags the batch if out of range |
| `recallBatch(batchId, reason)` | Regulator | Recalls the batch |
| `getBatch`, `getHistory`, `getReadings`, `roleOf`, `batchCount` | Anyone | Read functions for the customer page |

Flagged or recalled batches can't be transferred or updated. Readings and limits are stored as integers ×10, so 4.5 °C is stored as 45.

Every failed check reverts with a custom error from the interface (`NotAdmin`, `WrongRole`, `NotCurrentHolder`, `BatchNotFound`, `BatchIsFlagged`, `BatchIsRecalled`, `InvalidLimits`, `EmptyBatchDetails`, `InvalidReadings`, `InvalidRecipient`, `StatusCannotGoBack`). The web UI turns these into short messages.

What is stored where:

| Data | Where | Why |
|---|---|---|
| Batch details, holder, status, flag, recall | On-chain (`batches`) | Needed by the contract's checks |
| Custody and status history | On-chain (`histories`), plus events | The customer's journey view |
| Sensor min, max, log hash | On-chain (`readings`) | Cheap, and enough to flag the batch |
| Full sensor log | Off-chain JSON (`sensor-logs/`) | Too big to store on-chain, its hash is on-chain |
| Certificate PDF | IPFS (Pinata) | Only the CID is on-chain |

## Repository structure

```
contracts/   interface and main contract
test/        Hardhat tests
scripts/     deploy, role setup, demo data, sensor simulator, IPFS upload, file check
frontend/    React web UI
docs/        architecture figure and a sample certificate
```

## Dependencies

- Node.js 20 or 22 and npm
- Hardhat 2 with `@nomicfoundation/hardhat-toolbox` (includes ethers v6, Mocha/Chai and the gas reporter)
- Solidity 0.8.24 (Hardhat downloads it)
- dotenv
- MetaMask
- Test POL from the [Polygon faucet](https://faucet.polygon.technology) to deploy on Amoy
- A free [Pinata](https://pinata.cloud) account for IPFS uploads

## Setup

```bash
git clone https://github.com/raj-chinagundi/Team22_2026FallB_CSE540_FreshTrace.git
cd Team22_2026FallB_CSE540_FreshTrace
npm install
cp .env.example .env    # add your own test keys
npx hardhat compile
npx hardhat test
```

## Deploying

`deploy.js` writes the contract address and the ABI to `deployments/<network>.json`.
`setup-roles.js` reads that file, so always deploy before assigning roles.

Local chain:

```bash
npx hardhat node        # terminal 1
npm run demo:local      # terminal 2: deploy + roles + a demo batch
```

`demo:local` runs `deploy:local`, `roles:local` and `seed:local` in that order. On a local chain the
roles go to test accounts 1 to 7 (Farmer, Packer, Carrier, DistributionCenter, Retailer, Regulator,
Sensor). Account 0 is the admin and sends the `setRole` calls. The seed script then walks batch #1
from the farmer to the retailer, so the customer page has a full journey to show.

The chain is wiped every time `npx hardhat node` restarts, so run `npm run demo:local` again after a
restart.

Sensor readings (Hardhat account 7 is the sensor):

```bash
npm run sensor:local -- 1          # 12 readings inside the safe range
npm run sensor:local -- 2 --bad    # one reading 3 °C too warm, so batch 2 gets flagged
```

The full log is saved to `sensor-logs/`. Only the min, the max and the log's keccak256 hash go
on-chain.

Checking an off-chain file against the chain (no wallet needed):

```bash
npm run check:local -- 1 docs/sample-certificate.pdf               # certificate vs. certificateCID
npm run check:local -- 1 sensor-logs/localhost-batch1-seed.json    # sensor log vs. logHash
```

It prints `MATCH`, or `NO MATCH` if even one byte of the file was changed. The demo batch uses the
CID of `docs/sample-certificate.pdf` (worked out by `scripts/cid.js`, the same CID IPFS gives it).

Polygon Amoy:

1. Make 8 MetaMask accounts from one test phrase (Admin, Farmer, Packer, Carrier,
   DistributionCenter, Retailer, Regulator, Sensor, in that order) and put the phrase in
   `AMOY_MNEMONIC` in `.env`. Never use a phrase that holds real funds.
2. Get POL for the Admin account from the [faucet](https://faucet.polygon.technology) and send a
   little to each role wallet for gas.
3. `npm run deploy:amoy`, then `npm run roles:amoy` (gives accounts 2 to 8 their roles; or fill in
   `AMOY_WALLETS` in `scripts/setup-roles.js` to use other addresses).
4. Optional: `npm run seed:amoy` for the demo batch and `npm run sensor:amoy -- <batchId>`.
5. In `frontend/.env` set `VITE_NETWORK=amoy`.

Without a phrase, `DEPLOYER_PRIVATE_KEY` and `SENSOR_PRIVATE_KEY` still work for the deploy, the
roles (with `AMOY_WALLETS` filled in) and the sensor.

## How it's used

1. The admin assigns roles on the Admin page (`setRole`).
2. The farmer uploads the certificate to IPFS with `npm run upload-cert -- <file>`, then registers the batch on the Register batch page with the CID and the safe range (`registerBatch`). The page shows a QR code for the batch.
3. Each holder moves the batch along on the My batches page (`transferCustody` and `updateStatus`).
4. The sensor script posts readings during transit (`recordReadings`). Out-of-range readings flag the batch.
5. A regulator can recall any batch on the Recall page (`recallBatch`).
6. The customer scans the QR code, which opens the Verify batch page (`/batch/:id`). It shows `getBatch`, `getHistory` and `getReadings` and needs no wallet.

## Testing

```bash
npx hardhat test                     # 34 tests
REPORT_GAS=true npx hardhat test     # same, plus gas used per function
npx hardhat coverage                 # line and branch coverage
```

| Test file | What it covers |
|---|---|
| `Roles.test.js` | Admin-only `setRole`, role checks on every restricted function |
| `BatchCustody.test.js` | `registerBatch` (empty details, bad limits), `transferCustody` (holder only, bad recipients) |
| `StatusAndViews.test.js` | Forward-only status, holder-only updates, `getBatch` and `getHistory` |
| `SensorAndRecall.test.js` | In-range and out-of-range readings, limits exactly on the edge, flag freeze, recall freeze |
| `EndToEnd.test.js` | One batch from farmer to retailer with every role |

Gas used per transaction, from receipts (optimizer on, 200 runs). Polygon Amoy charges a bit more
gas per call than the local Hardhat chain; deployment is the same.

| Transaction | Hardhat | Polygon Amoy |
|---|---|---|
| Deploy | 1,604,702 | 1,604,702 |
| `registerBatch` (59-character CID) | ~260,000 | ~292,000 |
| `recordReadings` | 103,000 to 125,000 | 124,000 to 145,000 |
| `transferCustody` | ~62,000 | ~77,000 |
| `updateStatus` | ~59,000 | ~71,000 |
| `setRole` | ~46,000 | ~49,000 |
| `recallBatch` | ~35,000 | ~44,000 |
| One batch, farm to retailer (register, 4 transfers, 4 status updates, 1 reading) | 867,048 | 1,027,500 (0.082 POL at 79.9 gwei) |

### Running the web UI

See [`frontend/README.md`](frontend/README.md) for how to run the UI locally or on Amoy, and what each page does.
