#!/bin/bash
set -x

# this script installs a crunch on the localnet
# and prepares it for a payout checkpoint
# point solana cli to localnet
# > solana config set --url localnet
# run localnet
# > anchor localnet
# run the init script from the crunchdao directory
# sh scripts/install_crunch.sh

# you can also use this script to install a crunch on devnet
# just change the NETWORK variable to devnet
# you need to redeploy the coordinator config in devnet
# run the export_coordinator_config.sh script to redeploy the coordinator config in devnet
# also you should mint to the coordinator address otherwise you cannot deposit usdc and you need 
# that to start the crunch
# example mint to the coordinator address, the address can change if you change the programId
# spl-token create-account B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy --owner accounts/coordinator.json    
# spl-token mint B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy 10000000 9dbXE4D1UQjje1wd1Mut5iAzcTr57iw3h1nd3THCckFy

print_message() {
    echo -e "\033[0;32m$1\033[0m"
    read -p "Press [space] to continue..." -n1 -r -t 3
}

NETWORK=localnet
CRUNCH_NAME="boris crunch"

CRUNCH_ADDRESS=`ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/coordinator.json -c address "Boris Coordinator"`
echo "CRUNCH_ADDRESS: $CRUNCH_ADDRESS"

print_message "Generating COORDINATOR_ADDRESS..."
COORDINATOR_ADDRESS=$(solana-keygen pubkey ./accounts/coordinator.json)

print_message "Airdropping to COORDINATOR_ADDRESS..."
solana airdrop 5  $COORDINATOR_ADDRESS

print_message "Checking Coordinator Balance..."
print_message "Coordinator Balance: "
solana balance $COORDINATOR_ADDRESS

print_message "Generating AUTHORITY_ADDRESS..."
AUTHORITY_ADDRESS=$(solana-keygen pubkey ./accounts/deploy-keypair.json)

print_message "Airdropping to AUTHORITY_ADDRESS..."
solana airdrop 5  $AUTHORITY_ADDRESS

print_message "Checking Authority Balance..."
print_message "Authority Balance: "
solana balance $AUTHORITY_ADDRESS

print_message "Generating USER_ADDRESS..."
USER_ADDRESS=$(solana-keygen pubkey ./accounts/user.json)

print_message "Airdropping to USER_ADDRESS..."
solana airdrop 5  $USER_ADDRESS

print_message "User Balance: "
solana balance $USER_ADDRESS

# print_message "Generating COORDINATOR_CONFIG_ADDRESS, the usdcMint is the value for devnet. only need to do this once..."
# ts-node ./cli/coordinator-cli.ts -n devnet -w accounts/deploy-keypair.json -c createConfig '{
#  "usdcMint": "B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy",
#  "foundationMarginPercentage": 10,
#  "burnMarginPercentage": 10,
#  "foundationWallet": "./accounts/foundation_wallet.json",
#  "burnWallet": "./accounts/burn_wallet.json"
#}'

print_message "Registering coordinator..."
ts-node ./cli/coordinator-cli.ts -n $NETWORK -w accounts/coordinator.json -c register "Boris Coordinator"

print_message "Approving coordinator..."
ts-node ./cli/coordinator-cli.ts -n $NETWORK -w accounts/deploy-keypair.json -c approve $COORDINATOR_ADDRESS

print_message "Creating crunch..."
ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/coordinator.json -c create-crunch $CRUNCH_NAME "first onchain crunch" 429496000

print_message "Depositing Reward USDC to crunch..."
ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/coordinator.json -c deposit-reward $CRUNCH_ADDRESS 1000

print_message "Starting crunch..."
ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/coordinator.json -c start-crunch $CRUNCH_ADDRESS

print_message "Registering a cruncher..."
ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/user.json -c create-cruncher "boris cruncher"

print_message "Registering the cruncher..."
ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/user.json -c register-cruncher $CRUNCH_ADDRESS

# print_message "Adding a model to the crunch..."
#ts-node ./cli/crunch-cli.ts -n $NETWORK -w accounts/user.json -c add-model $CRUNCH_ADDRESS "model1" "submission1" "resource1" "GPU" "START"
