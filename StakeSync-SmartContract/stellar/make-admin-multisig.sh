#!/usr/bin/env bash
# Turns the Stellar admin/treasury account into a 2-of-3 multisig.
#
#   ./make-admin-multisig.sh G...SIGNER_ONE G...SIGNER_TWO
#
# After this, the server key alone can't do anything with the account: every admin call on the escrow
# contract (update_config, upgrade, cancel) and every payment out of the treasury needs 2 of the 3 keys.
# Check both addresses are yours and that you can sign with each BEFORE running: a wrong address with
# a 2-of-3 setup still leaves you two working keys, but two wrong addresses lock the account forever.
set -euo pipefail
ONE=${1:?first signer G... address}
TWO=${2:?second signer G... address}
NET=${NET:-stakesync-mainnet}
SRC=${SRC:-stakesync-mainnet-admin}
for a in "$ONE" "$TWO"; do [[ $a =~ ^G[A-Z2-7]{55}$ ]] || { echo "not a Stellar address: $a"; exit 1; }; done
[[ $ONE != "$TWO" ]] || { echo "the two signers must differ"; exit 1; }
FEE=(--inclusion-fee 10000)
stellar tx new set-options --source "$SRC" --network "$NET" "${FEE[@]}" --signer "$ONE" --signer-weight 1
stellar tx new set-options --source "$SRC" --network "$NET" "${FEE[@]}" --signer "$TWO" --signer-weight 1
# Last: master key weight 1 and every threshold 2. From here on, changes need two signatures.
stellar tx new set-options --source "$SRC" --network "$NET" "${FEE[@]}" --master-weight 1 --low-threshold 2 --med-threshold 2 --high-threshold 2
curl -s "https://horizon.stellar.org/accounts/$(stellar keys address "$SRC")" | python3 -c "import sys,json;d=json.load(sys.stdin);print('thresholds',d['thresholds']);print('signers',[(s['key'],s['weight']) for s in d['signers']])"
