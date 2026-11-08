# Stake-Sync escrow contract (Stellar / Soroban)

A port of the Solana program in `../programs/stake_sync` with the same rules: USDC stakes, sponsor
pools, strikes, freezes, disputes and deterministic settlement. Settlement math lives in
`contracts/stake-sync/src/math.rs` and matches the Solana `math.rs`.

## Deployments

| Network | Contract | Stake token |
| --- | --- | --- |
| Mainnet | `CDQL7OSOOU3AEWAZS2B5GFBNY5B3FUIXB3UXV2VR6V75QJ76TJHQVPTO` | Circle USDC SAC `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` |
| Testnet | `CBOHMKJLAVHZU4LF66MIZSHEODB263D6333LCWGKPFBO3ISL4ZAHNHNY` | native XLM SAC (smoke test only) |

Mainnet wasm hash: `55a9030f0a539049798e3483166099b3898d884fb5a2effb58679898340f27ae`

Mainnet config at deploy: admin and treasury `GCBTZNFG23ZGMFRFQFAS3ZZD4C4767GFBHZG7XBAR3OE5PZOECED2YGX`
(holds a USDC trustline), verifier `GD2HQ3OLYX7JFXN32COXW2LSA25LGOH553PDKEAHUUG26WBEUAWPH3S4`,
60% of forfeits to the platform, 2% joining fee.

RPC: `https://mainnet.sorobanrpc.com` (backups: `https://rpc.lightsail.network`,
`https://soroban-rpc.mainnet.stellar.gateway.fm`).

## Differences from the Solana program

- Challenges get a sequential id from the contract (`create_challenge` returns it) instead of a
  `(creator, id)` PDA. Every function takes that id.
- One contract holds every challenge's tokens. Each challenge tracks its own `balance`, and a payout
  that doesn't fit inside it fails, so one challenge can never pay out another's money.
- `claim`, `refund_cancelled` and `reclaim_sponsorship` can be submitted by anyone; the money only
  goes to the participant or sponsor. The backend can pay winners automatically.
- Setup runs in the constructor, inside the deploy transaction, so it can't be front-run.
- Changing the admin needs the new admin's signature too.
- `upgrade(wasm_hash)` lets the admin replace the code, like the Solana upgrade authority. Move the
  admin to a multisig account before holding significant value, and get an audit.
- The treasury and payout addresses need a USDC trustline to receive funds.

## Build, test, deploy

```bash
cargo test                     # 19 tests: math, full flows, errors, auth
stellar contract build         # target/wasm32v1-none/release/stake_sync.wasm
stellar contract upload --wasm target/wasm32v1-none/release/stake_sync.wasm \
  --source <key> --network <net> --inclusion-fee 10000
stellar contract deploy --wasm-hash <hash> --source <key> --network <net> -- \
  --admin <G...> --verifier <G...> --treasury <G...> --token <USDC SAC> \
  --fees '{"forfeit_bps":6000,"join_bps":200}'
```

Uploading the 34 KB wasm on mainnet cost about 33 XLM; creating the instance about 0.1 XLM.
