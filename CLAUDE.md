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
npm link @crunchdao/sdk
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

## Modeling & Tokenomics

The `modeling/` directory contains Python simulation tools for tokenomics analysis and audit.

### CRITICAL: Testing Before Delivery

**MANDATORY: Always run the validation test suite before passing work back to the user.**

```bash
cd modeling
source .venv/bin/activate && python tests/test_simulation_scenarios.py
```

This test suite validates:
- ✅ All scenario pubkeys are valid Base58 (44 chars)
- ✅ All scenarios load without errors
- ✅ Baseline scenario runs end-to-end
- ✅ All notebook helper functions work
- ✅ All staker strategies can be instantiated

**DO NOT** return work to the user if any tests fail. Fix all issues first.

### Documentation (Always Consult First!)

When working on **any tokenomics, emissions, APR, or financial calculations**, consult these docs:

1. **[modeling/docs/mathematical_formulas.md](modeling/docs/mathematical_formulas.md)** ⭐ REQUIRED
   - All formulas with exact Python and Rust implementations
   - Effective stake, emission distribution, APR calculations, fund reconciliation
   - **Common pitfalls section** - includes the APR double-division bug fix
   - Use for: Implementing calculations, verifying correctness

2. **[modeling/docs/edge_cases.md](modeling/docs/edge_cases.md)** ⭐ REQUIRED
   - 42+ edge cases with expected behavior
   - Test status: ✓ verified, ⚠️ needs test, ❓ needs clarification
   - Use for: Testing, debugging, handling unusual scenarios

3. **[modeling/docs/Crunch Tokenomics Design.md](modeling/docs/Crunch%20Tokenomics%20Design.md)** ⭐ REQUIRED
   - Complete protocol specification (source of truth)
   - Design rationale, flywheels, attack vectors
   - Use for: Understanding the "why" behind decisions

### Quick Reference

| Problem | Solution |
|---------|----------|
| Need a formula | Check `modeling/docs/mathematical_formulas.md` |
| APR shows 0.00% | See Common Pitfalls in `mathematical_formulas.md` Section 10 |
| Hit an edge case | Check `modeling/docs/edge_cases.md` for expected behavior |
| Emissions don't match stake | Verify using `effective_stake` not `total_stake` |
| Fund balance wrong | See `mathematical_formulas.md` Section 5 (reconciliation) |
| Writing tests | Check `edge_cases.md` for test priorities |

### Important Constants

```python
FRAC_64 = 1_000_000_000  # 9 decimal places (Rust fixed-point)
WEEKS_PER_YEAR = 52      # For APR annualization
FUND_EXPIRY_WEEKS = 52   # Fund expiration period
```

### Common Formulas

**Effective Stake:**
```python
effective_stake = min(max_cap, delegated_stake + min(self_stake, delegated_stake))
```

**APR (CORRECT):**
```python
apr = (emission / stake) * 52 * 100  # Do NOT divide by FRAC_64 again!
```

**Emission Share:**
```python
share = total_emission × (effective_stake / total_effective_stake)
```

See `modeling/docs/mathematical_formulas.md` for all formulas with full implementations.

## Working with CLI Tools

The project includes comprehensive CLI tools for all operations via published npm packages.

### Unified CLI (Recommended)

The new unified CLI provides a single entry point with git-style extension support:

```bash
# Install the unified CLI
npm install -g @crunchdao/cli

# Use unified commands
crunch coordinator list-crunches
crunch staking positions
crunch config show

# Install Python extensions (optional)
pip install crunch-cli

# Python extensions are automatically available
crunch simulate run scenarios/baseline.yaml
crunch analyze apr --weeks 52
crunch model validate my_model.pkl

# List available extensions
crunch extensions list
```

### Git-Style Extensions

The unified CLI supports a git-style extension system. Any executable named `crunch-<command>` in PATH is automatically available as `crunch <command>`.

### Legacy CLIs

The legacy CLIs are still available and also work as extensions to the unified CLI:

```bash
# Install legacy CLI packages globally (optional)
npm install -g @crunchdao/admin-cli@latest
npm install -g @crunchdao/coordinator-cli@latest
npm install -g @crunchdao/cruncher-cli@latest

# Admin operations (multisig required for most)
crunch-admin [command]
crunch admin [command]  # via unified CLI

# Coordinator management
crunch-coordinator [command]
crunch coordinator [command]  # via unified CLI

# Cruncher competition management
crunch-cruncher [command]

# Configuration management (available in all packages)
crunch-admin config set url devnet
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

# Coordinator pool reward management
crunch-admin coordinator-pool create-reward-custody    # Create reward custody ATA (all networks)
crunch-admin coordinator-pool mint-rewards 1000000     # Mint CRNCH to rewards (devnet only)

# Token airdrop (devnet only)
crunch-admin token airdrop <recipient-wallet> <amount>  # Mint and airdrop CRNCH to wallet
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

## CLI Configuration and Network Management

### RPC URL Configuration

All CLI tools support flexible RPC URL configuration through the `--url` parameter:

```bash
# Using network monikers (recommended)
crunch-admin --url mainnet list-coordinators
crunch-coordinator --url devnet list-crunches
crunch-cruncher --url localhost crunch get my-crunch

# Using full URLs
crunch-admin --url https://api.mainnet-beta.solana.com list-coordinators
crunch-coordinator --url https://api.devnet.solana.com list-crunches

# Using custom RPC endpoints (e.g., Helius, QuickNode)
crunch-admin --url https://mainnet.helius-rpc.com/?api-key=YOUR_KEY list-coordinators
```

#### Supported Network Monikers
- **mainnet-beta** or **m**: Solana mainnet
- **devnet** or **d**: Solana devnet
- **testnet** or **t**: Solana testnet
- **localhost** or **l**: Local Solana validator (http://127.0.0.1:8899)

### Configuration File Management

The CLI tools use a shared configuration file at `~/.crunch/config.json` to store default settings:

```bash
# Set default RPC URL (avoids specifying --url each time)
crunch-admin config set url devnet
crunch-admin config set url https://mainnet.helius-rpc.com/?api-key=YOUR_KEY

# Set default wallet path
crunch-admin config set wallet ~/.config/solana/id.json

# Set log level
crunch-admin config set loglevel info

# View current configuration
crunch-admin config show
```

### Configuration Profiles

Profiles allow you to quickly switch between different configurations (wallet, RPC URL, multisig settings):

```bash
# Create and switch to a devnet profile
crunch-admin config use-profile devnet

# Create and switch to a mainnet admin profile with multisig
crunch-admin config use-profile m-admin

# List available profiles
crunch-admin config list-profiles
```

#### Example Profile Configuration

Your `~/.crunch/config.json` might look like this:

```json
{
  "url": "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY",
  "wallet": "/Users/you/.config/solana/deploy.json",
  "loglevel": "info",
  "profiles": {
    "devnet": {
      "wallet": "/Users/you/.config/solana/devnet-deploy.json",
      "url": "https://devnet.helius-rpc.com/?api-key=YOUR_KEY"
    },
    "m-admin": {
      "wallet": "/Users/you/.config/solana/deploy.json",
      "url": "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY",
      "multisigAddress": "GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg"
    },
    "local-dev": {
      "wallet": "./accounts/deploy-keypair.json",
      "url": "localhost"
    }
  }
}
```

#### Profile Usage Examples

```bash
# Switch to devnet for testing
crunch-admin config use-profile devnet
crunch-admin list-coordinators  # Uses devnet settings

# Switch to mainnet admin with multisig for production operations
crunch-admin config use-profile m-admin
crunch-admin update-burn-margin-percentage 10  # Proposes to multisig

# Save current configuration as a profile
crunch-admin config set url mainnet
crunch-admin config set multisigAddress GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
crunch-admin config save-profile production-multisig

# List available profiles
crunch-admin config list-profiles

# Override profile settings with CLI parameters
crunch-admin config use-profile devnet
crunch-admin --url mainnet list-coordinators  # Uses mainnet despite devnet profile
```

### Priority System

Configuration resolution follows this priority order:
1. CLI parameters (`--url`, `--wallet`, `--multisig`) - highest priority
2. Active configuration profile settings
3. Base configuration file settings
4. Default values (localhost, ~/.config/solana/id.json) - lowest priority

### Network-Specific Notes
- **Localnet**: Default for development and testing
- **Devnet**: Used for staging deployments and testing with live network conditions
- **Mainnet**: Production deployment (requires different program IDs and often multisig operations)
