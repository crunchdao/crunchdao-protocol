
yarn build:anchor
anchor deploy
cd packages/admin-cli
solana airdrop 1000 /Users/boris/projects/crunch/crunchdao-protocol/accounts/deploy-keypair.json
npx tsx src/index.ts staking setup-config config
npx tsx src/index.ts coordinator-pool initialize-pool-data Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS 1000
solana account EhfuVnMbsKANVDrDSg5Dcpb8cKWEBTZJmwxWn57N9mDW --urllocalhost