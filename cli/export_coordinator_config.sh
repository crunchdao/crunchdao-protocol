npx esrun ./cli/coordinator-cli.ts -n localnet -w accounts/deploy-keypair.json -c createConfig '{
  "usdcMint": "5i6j7k8l9m0n1o2p3q4r5s6t7u8v9w0x1y2z3a4b5c6d7e8f9g0h1i2j3k4l5m6n",
  "slashCustody": "6j7k8l9m0n1o2p3q4r5s6t7u8v9w0x1y2z3a4b5c6d7e8f9g0h1i2j3k4l5m6n7o",
  "foundationMarginPercentage": 10,
  "burnMarginPercentage": 10,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json"
}'

solana account 8k6WHz25wVMx4GXZq2FF6a4JWY7H5xK7MPPJ3ZtbMsic --output json > ./accounts/coordinator_config.json


npx esrun ./cli/coordinator-cli.ts -n localnet -w accounts/deploy-keypair.json -c createConfig '{
  "usdcMint": "BGa9fm6AzLwPBZEYEhZQa7gf58iCFhZHgA4snDXAxkvg",
  "slashCustody": "6j7k8l9m0n1o2p3q4r5s6t7u8v9w0x1y2z3a4b5c6d7e8f9g0h1i2j3k4l5m6n7o",
  "foundationMarginPercentage": 5,
  "burnMarginPercentage": 5,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json"
}'

# run checkpoint initialize
# ts-node ./cli/crunch-cli.ts -n localnet -w accounts/coordinator.json -c "payout-checkpoint-initialize" "6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY" redis://localhost:6379 mock_prices

# run checkpoint transfer
# ts-node ./cli/crunch-cli.ts -n localnet -w accounts/coordinator.json -c "payout-checkpoint-transfer" "6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY"
