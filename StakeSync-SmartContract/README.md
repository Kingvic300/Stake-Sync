# Stake Sync Smart Contract

## Overview
This folder contains the Sui Move smart contract for the StakeSync platform. It implements on-chain staking synchronization logic for blockchain-based staking pools and challenges.

## Tech Stack
- **Sui Move** (edition 2024.beta)
- Module: `stake_sync_smart_contract::stake_sync_smart_contract`

## Quick Start
1. Install Sui CLI: https://docs.sui.io/guides/developer/getting-started/sui-install
2. Build: `sui move build`
3. Test: `sui move test`
4. Deploy: `sui move new-env --local; sui client publish --gas-budget 100000000`

## Project Structure
```
stake_sync_smart_contract/
├── Move.toml              # Package config
├── sources/               # Move modules
│   └── stake_sync_smart_contract.move
└── tests/                 # Unit tests
    └── stake_sync_smart_contract_tests.move
```

## Named Addresses
- `stake_sync_smart_contract = "0x0"`

For Move conventions: https://docs.sui.io/concepts/sui-move-concepts/conventions

---

Part of the StakeSync monorepo: [stake-sync-backend](./../stake-sync-backend/) | [StakeSync-Frontend](./../StakeSync-Frontend/)
