# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

CrunchDAO Protocol is a decentralized platform for data science competitions on Solana. It consists of two main programs:
- **Coordinator Program**: Manages competitions ("Crunches"), models, and prize distribution
- **Staking Program**: Handles staking pools, reward emissions, and bonding curves

## Development Commands

use anchor localnet to start local net, it loads the correct acccounts

### Building
```bash
# Build both Solana programs and TypeScript package
yarn build

# Build only Solana programs
anchor build

# Build only TypeScript distribution
yarn tsup
```

### Testing
```bash
# Run all tests with coverage
anchor test

# Run a specific test file
./node_modules/.bin/jest tests/specific-test.test.ts
```

### Code Quality
```bash
# Format code
yarn format

# Check formatting
yarn format:check
```

### Local Development
```bash
# Install dependencies
yarn install

# Link package for local development
npm link  # in root directory
npm link @crunchdao/crunch-client  # in client directory
```

## Architecture

### Program Structure
```
programs/
├── coordinator/    # Competition management (CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN)
│   ├── src/
│   │   ├── instructions/  # Individual instruction handlers
│   │   ├── state/        # Account structures
│   │   └── errors.rs     # Custom error definitions
└── staking/       # Staking and rewards (H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc)
    └── src/       # Similar structure to coordinator
```

### Client SDK Architecture
```
lib/
├── services/      # High-level service interfaces
│   ├── CoordinatorService.ts
│   ├── StakingService.ts
│   └── CrunchService.ts
├── utils/         # Utility functions and helpers
└── types/         # TypeScript type definitions
```

### Key Patterns
- **Services Layer**: All program interactions go through service classes in `lib/services/`
- **Account Derivation**: PDAs are derived using consistent seeds (e.g., "coordinator", "crunch", "stake-pool")
- **Error Handling**: Custom errors defined in each program's `errors.rs`
- **Testing**: Integration tests use pre-funded test accounts from `accounts/` directory

## Working with CLI Tools

The project includes comprehensive CLI tools for all operations via published npm packages:

```bash
# Install CLI packages globally
npm install -g @crunchdao/admin-cli@latest
npm install -g @crunchdao/coordinator-cli@latest  
npm install -g @crunchdao/cruncher-cli@latest

# Admin operations (multisig required for most)
crunch-admin [command]

# Coordinator management
crunch-coordinator [command]

# Cruncher competition management
crunch-cruncher [command]

# Configuration management (available in all packages)
crunch-admin config set network devnet
crunch-coordinator config show
crunch-cruncher config use-profile production

# Admin configuration commands (multisig compatible)
crunch-admin update-burn-margin-percentage 10
crunch-admin update-foundation-margin-percentage 5
crunch-admin update-foundation-wallet <wallet-address>
crunch-admin update-burn-wallet <wallet-address>
crunch-admin update-claim-expiry 86400
crunch-admin propose-coordinator-authority <new-authority>
crunch-admin accept-coordinator-authority
```

## Important Considerations

### When Modifying Smart Contracts
1. Update program IDs in `Anchor.toml` and `lib/constants.ts` if deploying new versions
2. Run `anchor build` to generate new IDL files
3. Update TypeScript types by running the build process

### When Adding Instructions
1. Create instruction handler in `programs/*/src/instructions/`
2. Add to `mod.rs` in instructions directory
3. Update service layer in `lib/services/`
4. Add corresponding CLI command if needed

### Testing Strategy
- Tests require a local Solana validator with pre-configured accounts
- Test accounts are stored in `accounts/` directory
- Use `anchor test` which automatically starts a test validator

### Release Process
1. Create changeset: `yarn changeset`
2. Update versions: `yarn version-packages`
3. Release: `yarn release`

The project uses GitHub Actions for automated deployments to devnet.

## Key Dependencies and Versions
- Anchor Framework: 0.31.1
- Solana Web3.js: 1.x
- TypeScript: 5.x
- Node.js: 20.x (recommended)

## Network Configuration
- **Localnet**: Default for testing
- **Devnet**: Used for staging deployments
- **Mainnet**: Production deployment (requires different program IDs)