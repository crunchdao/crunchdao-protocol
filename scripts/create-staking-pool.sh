
yarn build:anchor
solana airdrop 1000 /Users/boris/projects/crunch/crunchdao-protocol/accounts/deploy-keypair.json
anchor deploy
cd packages/admin-cli
npx tsx src/index.ts staking setup-config config
npx tsx src/index.ts coordinator-pool initialize-pool-data Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS 1000
solana account 293NrJXBZ6Sjsk8CbhqsMmUP66XTXf9su5W4vgy24qmi --url localhost