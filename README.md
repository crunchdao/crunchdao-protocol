# CrunchDAO Protocol

CrunchDAO Protocol enables decentralised coordination for data science competitions.

1. **[Full Documentation](https://protocol.crunchdao.com/overview)**
2. **[Tokenomics Documentation](./docs/Crunch%20Tokenomics%20Design.pdf)**

The platform consists of three main components:

1. **Coordinator Program**: Manages the registration and organization of "Crunches" (data science competitions). Coordinators can sign up to create and manage competitions on the platform.
2. **Staking Program**: Allowing participants to stake tokens and earn rewards based on their contributions and performance.
2. **Coordinator Pool Program**: Handles staking pools and reward emissions, allowing participants to stake tokens on coordinators and earn rewards based on their contributions and performance.

The platform is built using:
- Solana blockchain for decentralized execution
- Anchor framework for smart contract development
- React-based frontend for user interaction
- CLI tools for administrative functions

## Project Structure

```
├── accounts:           # Canned accounts and keys used for testing and devneet
├── packages/           # Monorepo packages
│   ├── sdk/            # SDK for interacting with programs
│   ├── admin-cli/      # Admin CLI tool
│   ├── coordinator-cli/# Coordinator CLI tool
│   ├── cruncher-cli/   # Participant CLI tool
│   ├── shared-cli/     # Shared CLI utilities
│   └── programs/       # Generated types and IDL
├── programs/           # Solana programs
│   ├── coordinator/    # Handles Coordinators, Crunches and Models
│   ├── coordinator-pool/ # Coordinator Integrity Pools to Stake on
│   └── staking/        # Handles staking positions of delegators
├── target:             # Build output directory
├── tests/              # Integration tests
└── scripts/            # Utility scripts
```

## Prerequisites

- Node.js v18.18.0+
- Rust v1.84.0+
- Anchor CLI 0.31.0+
- Solana CLI 2.1.16+
- Yarn v1.22+

## Setup

```bash
# Install dependencies
yarn install

# Setup Git hooks (linting, formatting, IDL sync)
./.githooks/setup.sh

# Build everything
yarn build:all
```

## Commands

```bash
# Run tests
anchor test

# Build everything (packages & programs)
yarn build:all

# Build only packages
yarn build:packages

# Create Changeset changelog
yarn changeset

# Create version using changeset
yarn version-packages

# Release packages
yarn release
```

## CLI Tools

```bash
# Install admin-cli — Public
yarn global add @crunchdao/admin-cli
# OR
npm install -g @crunchdao/admin-cli

# Install coordinator-cli — Private
npm install -g @crunchdao/coordinator-cli
# OR
yarn global add @crunchdao/coordinator-cli

# Install cruncher-cli — Private
npm install -g @crunchdao/cruncher-cli
# OR
yarn global add @crunchdao/cruncher-cli

# Basic usage
crunch-admin --help
crunch-coordinator --help
crunch-cruncher --help
```

## Deployment

### Deploy Program to Devnet

1. Create new program ID (if needed):
   ```bash
   sh scripts/new_coordinator_programId.sh
   ```

2. Update CHANGELOG.coordinator.md & the version in `programs/coordinator/Cargo.toml`

3. Merge your changes, then potentially update PROGRAM_ADDRESS_KEYPAIR github secret (see warning)

4. Fund deploy wallet on the the deploy keypar:
   ```bash
   solana airdrop 5 <4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj | DEPLOY_WALLET_ADDRESS>
   ```

5. Run deployment workflow in GitHub Actions

### Backup the Mainnet version

To make a backup:

```bash
mkdir ./backups/
solana program dump <PROGRAM_ID> ./backups/coordinator-backup-$(date +%Y%m%d).so --url mainnet-beta
```

To restore it:

```bash
# Write the backup binary to a new buffer
solana program write-buffer ./backups/coordinator-backup-YYYYMMDD.so \
  --keypair ./accounts/deploy-keypair.json \
  --url mainnet-beta

# Transfer buffer authority to Squads vault
solana program set-buffer-authority <BUFFER_ADDRESS> \
  --new-buffer-authority <SQUADS_VAULT_ADDRESS> \
  --keypair ./accounts/deploy-keypair.json \
  --url mainnet-beta
```

## Setup the fee relayers
We use TurnKey for fee relaying.
Basically, the cruncher’s transactions get paid from the foundation’s wallet.

In TurnKey, policies are set up to handle this fee relaying, and they’re filtered by program ID.
That way, we only cover fees for the deployed CrunchDAO coordinator program.

Whenever we deploy a new program, we just need to update the program ID in the policies.

* [The staging policy](https://app.turnkey.com/dashboard/security/policies/detail?id=039b8973-246d-461c-9a4d-bfb46f149a9b)
* [The prod policy](https://app.turnkey.com/dashboard/security/policies/detail?id=0a6688c8-780e-4119-aa23-19874d9aa27e)

## Release js package

1. https://github.com/crunchdao/crunchdao-protocol/actions/workflows/release_coordinator_client.yml
2. A release version PR should have been created
3. Merge if you like it
4. run 1 again, it will release the package


## Documentation

- [./docs/cli.md](./cli.md) - How to use the CLIs
- [./docs/configuration.md](./configuration.md) - CLI configuration
- [./docs/launch_crunch.md](./launch_crunch.md) - Start a new crunch
- [./docs/versioning_workflow.md](./docs/versioning_workflow.md) - Version & release packages
- [./docs/manual_release_packages.md](./docs/manual_release_packages.md) - Manual release packages
- [CLAUDE.md](./CLAUDE.md) - AI assistant instructions
