# when you redeploy the coordinator config you need to recreate the coordinator config.
# because the programId changed the address wil change.
# you need to use the usdcMint for the network you are deploying to
# run localnet
# create the config
# find the address of the config
# set set the address of the config file in the second command solana account 
# update the addres of coordinator_config in the Anchor.toml file, line 66
# run the first command to redeploy the coordinator config in devnet

ts-node ./cli/coordinator-cli.ts -n devnet -w accounts/deploy-keypair.json -c createConfig '{
  "usdcMint": "B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy",
  "foundationMarginPercentage": 10,
  "burnMarginPercentage": 10,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json"
}'

solana account 8qCnjETeRNeRsDGkAaWks2aisph4dA54j8JDUPKiUf1m --output json > ./accounts/coordinator_config.json



# run checkpoint initialize
# ts-node ./cli/crunch-cli.ts -n localnet -w accounts/coordinator.json -c "payout-checkpoint-initialize" "6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY" redis://localhost:6379 mock_prices

# run checkpoint transfer
# ts-node ./cli/crunch-cli.ts -n localnet -w accounts/coordinator.json -c "payout-checkpoint-transfer" "6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY"
