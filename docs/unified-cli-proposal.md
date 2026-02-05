# CrunchDAO Unified CLI Proposal

## Overview

This proposal unifies the current fragmented CLI structure (`admin-cli`, `coordinator-cli`, `cruncher-cli`, `staker-cli`) into a single, consistent `crunch` CLI that provides better user experience, maintainability, and discoverability.

## Current State Analysis

### Existing CLIs
- **crunch-admin**: Administrative operations (coordinator approval, staking config, token management)
- **crunch-coordinator**: Coordinator operations (registration, crunch management)
- **crunch-cruncher**: Participant operations (registration, model submission)  
- **crunch-staker**: Staking operations (deposit, withdraw, delegate)
- **shared-cli**: Common utilities

### Identified Issues

1. **Fragmented User Experience**: Users need to know which CLI to use for each operation
2. **Naming Inconsistency**: Different CLIs use different patterns (`crunch-admin` vs `crunch-coordinator`)
3. **Option Inconsistency**: Each CLI implements global options differently
4. **Help Information**: Varies in quality and discoverability
5. **Command Duplication**: Some functionality overlaps between CLIs
6. **Installation Overhead**: Users must install multiple packages

## Proposed Unified CLI Design

### Single Entry Point: `crunch`

```bash
npm install -g @crunchdao/cli
# or
crunch --version
```

### Domain-Based Command Structure

Instead of role-based CLIs, organize by functional domains:

```
crunch
├── admin         # Administrative operations (requires admin privileges)
├── coordinator   # Coordinator-specific operations  
├── cruncher      # Participant operations
├── staking       # All staking-related operations
├── competition   # Competition/crunch management
├── governance    # Governance operations
├── token         # Token operations
└── config        # Global configuration management
```

## Detailed Command Structure

### Global Options (Consistent Across All Commands)

```bash
Global Options:
  -V, --version                    Show version information
  -h, --help                       Show help information  
  -v, --verbose                    Enable verbose logging
  -q, --quiet                      Suppress non-error output
  -n, --network <network>          Solana network (mainnet-beta|testnet|devnet|localhost)
  -w, --wallet <path>              Path to wallet keypair file
  -u, --url <url>                  Custom RPC URL (overrides network)
  -o, --output <format>            Output format (json|table|yaml) [default: table]
  -c, --config <path>              Path to config file
  --dry-run                        Show what would be executed without running
  --timeout <seconds>              Command timeout in seconds [default: 60]
```

### Command Domains

#### 1. Admin Commands (`crunch admin`)

```bash
crunch admin [global-options] <command> [options]

Administrative operations requiring admin privileges

Commands:
  coordinator                      Coordinator management operations
  staking                         Staking system administration  
  governance                      Governance and voting operations
  token                          Token management operations
  system                         System-wide configuration and upgrades

Examples:
  crunch admin coordinator approve <address>
  crunch admin staking setup-config <config-file>
  crunch admin system upgrade --buffer <program-buffer>
```

#### 2. Coordinator Commands (`crunch coordinator`)

```bash
crunch coordinator [global-options] <command> [options]

Coordinator-specific operations

Commands:
  register <name>                 Register as a coordinator
  get [address]                   Get coordinator details
  set-emission <cruncher%> <staker%> <fund%>  Configure emission percentages
  hotkey                          Manage SMP hotkey operations
  
Competition Management:
  competition                     Competition/crunch management commands
  
Examples:  
  crunch coordinator register "MyCoordinator"
  crunch coordinator competition create "DataSci2024" 10000
  crunch coordinator competition start "DataSci2024"
```

#### 3. Cruncher Commands (`crunch cruncher`)

```bash
crunch cruncher [global-options] <command> [options]

Participant operations for crunchers

Commands:
  register <coordinator> <name>   Register as a cruncher
  get [address]                   Get cruncher details
  
Model Management:
  model add <crunch> <model-id> <submission-id> <resource-id> <hardware-type> <state>
  model update <crunch> <model-id> <update-data>
  model get <model-id>            Get model details
  model list <crunch>             List models for a crunch
  
Competition:
  claim <crunch>                  Claim checkpoint rewards
  checkpoints <crunch>            List claimable checkpoints
  
Examples:
  crunch cruncher register "MyCoordinator" "MyBot"  
  crunch cruncher model add "DataSci2024" "bot1" "sub123" "res456" "gpu" "start"
  crunch cruncher claim "DataSci2024"
```

#### 4. Staking Commands (`crunch staking`)

```bash
crunch staking [global-options] <command> [options]

All staking-related operations

Commands:
  deposit <amount>                Deposit CRNCH tokens
  withdraw <amount>               Withdraw CRNCH tokens  
  delegate <coordinator> <amount> Delegate tokens to coordinator
  undelegate <coordinator> <amount> Undelegate tokens
  
Status & Information:
  positions                       Show all staking positions
  available                       Show available balance to stake
  rewards                         Show claimable rewards
  claim                          Claim all rewards
  
Account Management:
  accounts                       List staking accounts
  positions-accounts             List position accounts
  
Examples:
  crunch staking deposit 1000
  crunch staking delegate CoordAddr123 500  
  crunch staking rewards
  crunch staking claim
```

#### 5. Competition Commands (`crunch competition`)

```bash
crunch competition [global-options] <command> [options]

Competition/crunch management (context-aware permissions)

Commands:
  create <name> <payout> [max-models]  Create new competition (coordinator)
  list                            List all competitions  
  get <name>                      Get competition details
  start <name>                    Start competition (coordinator)
  end <name>                      End competition (coordinator)
  
Participant View:
  join <name>                     Register for competition (cruncher)
  models <name>                   List models in competition
  leaderboard <name>              Show current standings
  
Management (Coordinator/Admin):
  deposit <name> <amount>         Add reward funds
  checkpoint create <name> <prize-file> Create payout checkpoint  
  checkpoint list <name>          List checkpoints
  margin <name>                   Process margin payout
  drain <name>                    Drain remaining funds
  
Examples:
  crunch competition create "Q1-2024-Finance" 50000 3
  crunch competition get "Q1-2024-Finance"  
  crunch competition join "Q1-2024-Finance"
  crunch competition checkpoint create "Q1-2024-Finance" prizes.json
```

#### 6. Token Commands (`crunch token`)

```bash
crunch token [global-options] <command> [options]

Token operations and management

Commands:
  setup                          Setup token configuration (admin)
  transfer-authority <new-auth>   Transfer token authority (admin)
  airdrop <file>                 Execute airdrop from file (admin)
  metadata                       Metadata operations (admin)
  
Examples:
  crunch token setup
  crunch token airdrop airdrop-list.json
```

#### 7. Governance Commands (`crunch governance`)

```bash
crunch governance [global-options] <command> [options]

Governance and voting operations

Commands:
  propose <proposal-file>        Create new proposal
  vote <proposal-id> <choice>    Vote on proposal  
  proposals                      List active proposals
  get <proposal-id>             Get proposal details
  
Examples:
  crunch governance propose upgrade-proposal.json
  crunch governance vote PROP123 approve
  crunch governance proposals
```

#### 8. Config Commands (`crunch config`)

```bash
crunch config [global-options] <command> [options]

Global configuration management

Commands:
  show                           Show current configuration
  set <key> <value>              Set configuration value
  unset <key>                    Remove configuration value
  reset                          Reset to default configuration
  validate                       Validate current configuration
  
Configuration Keys:
  network                        Default Solana network
  wallet                         Default wallet path
  rpc-url                        Custom RPC endpoint
  output                         Default output format
  timeout                        Default timeout seconds
  
Examples:
  crunch config set network devnet
  crunch config set wallet ~/.config/solana/devnet.json
  crunch config show
```

## Enhanced Help System

### Top-Level Help

```bash
$ crunch --help

crunch - CrunchDAO Protocol CLI

USAGE:
    crunch [GLOBAL_OPTIONS] <COMMAND> [ARGS...]

GLOBAL OPTIONS:
    -n, --network <network>     Solana network [default: devnet]
    -w, --wallet <path>         Wallet keypair file path
    -o, --output <format>       Output format: table, json, yaml [default: table]
    -v, --verbose              Enable verbose output
    -q, --quiet                Suppress non-error output  
    --dry-run                  Show actions without executing
    -h, --help                 Show this help message
    -V, --version              Show version information

COMMANDS:
    admin          Administrative operations (requires admin privileges)
    coordinator    Coordinator-specific operations
    cruncher       Participant/cruncher operations  
    staking        Token staking and delegation
    competition    Competition management and participation
    governance     Governance proposals and voting
    token          Token management operations
    config         CLI configuration management

GETTING STARTED:
    # Configure your environment
    crunch config set network devnet
    crunch config set wallet ~/.config/solana/devnet.json
    
    # Check your setup  
    crunch config show
    
    # Register as a coordinator
    crunch coordinator register "MyCoordinator"
    
    # Or register as a cruncher
    crunch cruncher register <coordinator-address> "MyBot"

For detailed help on any command:
    crunch <command> --help
    crunch <command> <subcommand> --help

DOCUMENTATION:
    https://docs.crunchdao.com/cli
    
EXAMPLES:
    crunch competition list
    crunch staking positions  
    crunch cruncher model list "DataSci2024"
```

### Command-Specific Help

Each command group provides detailed help with examples:

```bash
$ crunch staking --help

crunch staking - Token staking and delegation

USAGE:
    crunch staking [OPTIONS] <COMMAND> [ARGS...]

DESCRIPTION:
    Manage CRNCH token staking, delegation, and reward claiming.
    Staking allows you to earn rewards by delegating tokens to coordinators.

COMMANDS:
    deposit <amount>                    Deposit CRNCH tokens to staking account
    withdraw <amount>                   Withdraw CRNCH tokens from staking  
    delegate <coordinator> <amount>     Delegate tokens to a coordinator
    undelegate <coordinator> <amount>   Remove delegation from coordinator
    positions                          Show all your staking positions
    available                          Show available balance to stake
    rewards                            Show claimable rewards from all coordinators  
    claim                             Claim all pending rewards
    accounts                          List all staking account addresses
    positions-accounts                List all staking positions account addresses

OPTIONS:
    -h, --help    Show this help message

EXAMPLES:
    # Deposit tokens to start staking
    crunch staking deposit 1000
    
    # Delegate to a coordinator  
    crunch staking delegate 7x8yF...3k9L 500
    
    # Check your positions and rewards
    crunch staking positions
    crunch staking rewards
    
    # Claim rewards
    crunch staking claim
    
    # Withdraw tokens
    crunch staking withdraw 200

For more information: https://docs.crunchdao.com/cli/staking
```

## Implementation Benefits

### 1. Improved User Experience
- **Single Installation**: One package covers all functionality
- **Intuitive Command Structure**: Domain-based organization is more logical
- **Consistent Interface**: All commands follow same patterns and options
- **Better Discovery**: Users can explore related commands easily

### 2. Enhanced Developer Experience  
- **Shared Components**: Common functionality in one place
- **Consistent Testing**: Unified testing patterns across all commands
- **Easier Maintenance**: Single codebase for all CLI functionality
- **Better Documentation**: Centralized help and examples

### 3. Operational Benefits
- **Reduced Package Overhead**: One package instead of 4+
- **Consistent Configuration**: Global config works across all operations
- **Better Error Handling**: Unified error messages and patterns
- **Simpler Deployment**: Single binary distribution

## Migration Strategy

### Phase 1: Unified Package Creation
1. Create new `@crunchdao/cli` package
2. Implement unified command structure using shared-cli components
3. Migrate commands from existing CLIs maintaining backward compatibility
4. Implement enhanced help system

### Phase 2: Alias Support for Backward Compatibility
```bash
# Old commands continue to work via aliases
crunch-admin coordinator approve <addr>  # -> crunch admin coordinator approve <addr>
crunch-cruncher register <coord> <name>  # -> crunch cruncher register <coord> <name>
```

### Phase 3: Deprecation and Migration
1. Mark old packages as deprecated
2. Provide migration guide and tooling
3. Update documentation to use new CLI
4. Support both versions for transition period

### Phase 4: Legacy Removal
1. Remove old CLI packages
2. Update all documentation and examples
3. Final cleanup and optimization

## Technical Implementation

### Package Structure
```
@crunchdao/cli/
├── src/
│   ├── commands/
│   │   ├── admin/
│   │   ├── coordinator/
│   │   ├── cruncher/
│   │   ├── staking/
│   │   ├── competition/
│   │   ├── governance/
│   │   ├── token/
│   │   └── config/
│   ├── shared/
│   │   ├── config/
│   │   ├── providers/
│   │   ├── output/
│   │   └── utils/
│   ├── types/
│   └── index.ts
├── bin/
│   └── crunch
└── package.json
```

### Key Dependencies
- `@crunchdao/shared-cli` - Reuse existing shared components  
- `commander` - Command-line interface framework
- `chalk` - Colored terminal output
- `cli-table3` - Table formatting
- `@crunchdao/sdk` - Core SDK functionality

## Conclusion

This unified CLI design provides a much better user experience while maintaining all existing functionality. The domain-based organization is more intuitive than role-based separation, and the consistent command patterns make the CLI easier to learn and use.

The migration strategy ensures backward compatibility during transition while moving toward a more maintainable and user-friendly solution.