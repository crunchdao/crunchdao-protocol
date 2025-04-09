#!/bin/bash

set -e
set -x

solana-keygen grind --starts-with CR:1

rm ./target/deploy/coordinator-keypair.json
mv CR* ./target/deploy/coordinator-keypair.json

COORDINATOR_PROGRAM_ID=`solana-keygen pubkey ./target/deploy/coordinator-keypair.json`

# somehow you need to sync the keys a few time before they are all synced in anchor.toml
anchor keys sync
anchor build

# Start solana-test-validator in the background
solana-test-validator --reset > validator.log 2>&1 &
validator_pid=$!

# Function to check if the validator is responding
check_validator() {
    curl --silent --head http://127.0.0.1:8899/health >/dev/null
    return $?
}

# Wait for the validator to become available
while ! check_validator; do
    # Check if the validator process is still running
    if ! kill -0 $validator_pid 2>/dev/null; then
        echo "Error: Validator process died unexpectedly"
        cat validator.log
        exit 1
    fi
    
    echo -n "."
    sleep 1
done

echo -e "\nValidator is ready!"

solana airdrop 5 4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj --url http://127.0.0.1:8899

anchor deploy --program-keypair ./target/deploy/coordinator-keypair.json  --program-name coordinator

ts-node ./cli/admin-cli.ts -n localnet -w accounts/deploy-keypair.json -c createConfig '{
  "usdcMint": "2tZtnL8SK1S7FGhqbgc6SyMRSKeVxXypRzBSybEG79Et",
  "foundationMarginPercentage": 10,
  "burnMarginPercentage": 10,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json",
  "claimExpirySeconds": 2419200
}'

CONFIG_ADDRESS=`ts-node ./cli/coordinator-cli.ts -n localnet -w accounts/deploy-keypair.json -c getConfig -l silent | jq -r ".address"`

echo "Config address: $CONFIG_ADDRESS"

solana account $CONFIG_ADDRESS --url http://127.0.0.1:8899 --output json > ./accounts/coordinator_config.json 

OLD_ADDRESS_RUBBISH=`grep -b1 "coordinator_config.json" anchor.toml | head -n1`
OLD_ADDRESS=`echo $OLD_ADDRESS_RUBBISH | sed 's/.*address = "\([^"]*\)".*/\1/'`

echo "OLD_ADDRESS: $OLD_ADDRESS"
echo "NEW_ADDRESS: $CONFIG_ADDRESS"

sed -i '' "s/$OLD_ADDRESS/$CONFIG_ADDRESS/g" anchor.toml

# Stop the validator once done
kill $validator_pid
echo "Solana test validator stopped."