# TODO

## Completed

- [x] Verify coordinator registration works - Run `npx ts-node src/index.ts register "TestCoordinator"` in cli/packages/coordinator-cli directory, check that default config is created and that coordinator.json keypair from accounts is used. Implementation: 1) Navigate to cli/packages/coordinator-cli/, 2) Ensure local Solana validator is running, 3) Verify coordinator config exists on-chain, 4) Execute register command with test name, 5) Verify transaction signature returned, 6) Check coordinator account created at expected PDA with pending state, 7) Validate name and owner are set correctly using coordinator.json keypair (commit: 68310bd)
- [x] Configure CLI packages for private npm publishing with restricted access: 1) Add publishConfig for restricted access to both CLI package.json files to enable publishing as private scoped packages to npm, 2) Add repository field pointing to main repository, 3) Verify yarn workspace integration works for publishing workflows, 4) Test with npm publish --dry-run to verify package contents and private publishing configuration. Files: /cli/packages/coordinator-cli/package.json, /cli/packages/crunch-cli/package.json (commit: 66ef34a)

## Open

- [] Create a publish action in package.json of the clis that pusblishes the package to npm