# run a full release

# create a new program id
solana-keygen grind --starts-with CR:1
anchor keys sync
anchor build

# localnet
# To get the tests running with a the local validator again

1. start empty local validator, solana-test-validator
2. fund the deploy account solana airdrop 5 4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj
3. deploy the program to localnet, anchor deploy
4. create the config
  ts-node ./cli/admin-cli.ts -n localnet -w accounts/deploy-keypair.json -c createConfig '{
    "usdcMint": "2tZtnL8SK1S7FGhqbgc6SyMRSKeVxXypRzBSybEG79Et",
    "foundationMarginPercentage": 10,
    "burnMarginPercentage": 10,
    "foundationWallet": "./accounts/foundation_wallet.json",
    "burnWallet": "./accounts/burn_wallet.json",
    "claimExpirySeconds": 2419200
  }'

3. export the config account
  solana account 4PpqtKgJQAXaf3nxgStGWCm4RUQSLNwG2w4hrcysBEtH --output json > ./accounts/coordinator_config.json
4. update the addres of coordinator_config in the Anchor.toml file, line 66

# create a new release of the frontend library
pnpm run changeset
update the changeset file

# merge the changes into the main branch
# switch to the main branch
# pull main branch
# tag the branch with version number, use the same as the changeset version

# deploy the program

solana program write-buffer -u devnet ./target/deploy/coordinator.so --buffer-authority accounts/deploy-keypair.json --keypair accounts/deploy-keypair.json
solana program deploy -u d --buffer FJvqwopsg9P4b74Pi7pxWdBaySw3PqPjkeimJ8TRFB5X --program-id target/deploy/coordinator-keypair.json --keypair accounts/deploy-keypair.json

# generate the coordinator config in devnet

ts-node ./cli/admin-cli.ts -n devnet -w accounts/deploy-keypair.json -c createConfig '{
 "usdcMint": "B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy",
  "foundationMarginPercentage": 10,
  "burnMarginPercentage": 10,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json",
  "claimExpirySeconds": 2419200
}'


# create the and release the fe package
changeset version
pnpm run release

# run checkpoint initialize
# ts-node ./cli/crunch-cli.ts -n localnet -w accounts/coordinator.json -c "payout-checkpoint-initialize" "6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY" redis://localhost:6379 mock_prices

# run checkpoint transfer
# ts-node ./cli/crunch-cli.ts -n localnet -w accounts/coordinator.json -c "payout-checkpoint-transfer" "6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY"
