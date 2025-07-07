# TODO

## Completed

- [x] Verify coordinator registration works - Run `npx ts-node src/index.ts register "TestCoordinator"` in cli/packages/coordinator-cli directory, check that default config is created and that coordinator.json keypair from accounts is used. Implementation: 1) Navigate to cli/packages/coordinator-cli/, 2) Ensure local Solana validator is running, 3) Verify coordinator config exists on-chain, 4) Execute register command with test name, 5) Verify transaction signature returned, 6) Check coordinator account created at expected PDA with pending state, 7) Validate name and owner are set correctly using coordinator.json keypair (commit: 68310bd)

## Open