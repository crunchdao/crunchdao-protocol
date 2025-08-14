# CLI Configuration Guide

This guide covers the global configuration system shared by all CrunchDAO CLI packages. The configuration system eliminates the need to repeatedly specify network, wallet, and other common options.

## Configuration File Location

All CLI packages share a global configuration file:

```
~/.crunch/config.json
```

## Default Configuration

When first run, the CLI creates a default configuration:

```json
{
  "network": "localnet",
  "wallet": "~/.config/solana/id.json",
  "loglevel": "info",
  "profiles": {}
}
```

## Configuration Parameters

### Core Parameters

| Parameter | Description | Default | Valid Values |
|-----------|-------------|---------|--------------|
| `network` | Solana network to use | `localnet` | `localnet`, `devnet`, `mainnet` |
| `wallet` | Path to wallet keypair | `~/.config/solana/id.json` | Any valid file path |
| `loglevel` | Logging verbosity | `info` | `debug`, `info`, `warn`, `error` |

### Network Endpoints

Each network resolves to specific RPC endpoints:

- **localnet**: `http://127.0.0.1:8899`
- **devnet**: `https://devnet.helius-rpc.com/?api-key=4d96182e-e611-482d-b8dc-c29b19dc8f7a`
- **mainnet**: `https://mainnet.helius-rpc.com/?api-key=4d96182e-e611-482d-b8dc-c29b19dc8f7a`

## Managing Configuration

### Setting Values

Use any CLI to set global configuration values:

```bash
# Set network
crunch-admin config set network devnet
crunch-coordinator config set network devnet
crunch-cruncher config set network devnet

# Set wallet path
crunch-admin config set wallet accounts/my-keypair.json

# Set log level
crunch-admin config set loglevel debug
```

### Viewing Configuration

Display current configuration from any CLI:

```bash
crunch-admin config show
crunch-coordinator config show
crunch-cruncher config show
```

**Output:**
```json
{
  "network": "devnet",
  "wallet": "accounts/my-keypair.json",
  "loglevel": "debug",
  "profiles": {
    "staging": {
      "network": "devnet",
      "wallet": "accounts/staging.json"
    }
  }
}
```

## Configuration Profiles

Profiles allow you to maintain different configurations for different environments.

### Creating Profiles

Profiles are created by manually editing the configuration file:

```json
{
  "network": "localnet",
  "wallet": "accounts/dev-keypair.json",
  "loglevel": "info",
  "profiles": {
    "staging": {
      "network": "devnet",
      "wallet": "accounts/staging-keypair.json",
      "loglevel": "debug"
    },
    "production": {
      "network": "mainnet",
      "wallet": "accounts/prod-keypair.json",
      "loglevel": "warn"
    },
    "testing": {
      "network": "localnet",
      "wallet": "accounts/test-keypair.json",
      "loglevel": "debug"
    }
  }
}
```

### Using Profiles

Switch to a profile from any CLI:

```bash
# Switch to staging environment
crunch-admin config use-profile staging

# Switch to production environment
crunch-coordinator config use-profile production

# Switch to testing environment
crunch-cruncher config use-profile testing
```

When you switch profiles, the active configuration is updated with the profile's values.

## Command-Line Overrides

Global configuration can be overridden on a per-command basis:

```bash
# Override network for a single command
crunch-admin create-config <config> --network mainnet

# Override wallet for a single command
crunch-coordinator register "My Coordinator" --wallet accounts/special-keypair.json

# Override multiple options
crunch-cruncher create "Test Competition" 1000 5 --network devnet --loglevel debug
```

## Configuration Precedence

Configuration values are resolved in this order (highest to lowest priority):

1. **Command-line flags** (`--network devnet`)
2. **Active configuration** (current values in config.json)
3. **Default values** (built-in defaults)

## Environment-Specific Configurations

### Development Environment

```json
{
  "network": "localnet",
  "wallet": "accounts/dev-keypair.json",
  "loglevel": "debug"
}
```

### Staging Environment

```json
{
  "network": "devnet",
  "wallet": "accounts/staging-keypair.json",
  "loglevel": "info"
}
```

### Production Environment

```json
{
  "network": "mainnet",
  "wallet": "accounts/prod-keypair.json",
  "loglevel": "warn"
}
```

## Wallet Management

### Wallet Path Resolution

The CLI supports several wallet path formats:

```bash
# Absolute paths
"wallet": "/home/user/.config/solana/id.json"

# Relative paths (from current directory)
"wallet": "accounts/my-keypair.json"

# Home directory expansion
"wallet": "~/.config/solana/id.json"
```

### Multiple Wallets

Use profiles for different wallet configurations:

```json
{
  "profiles": {
    "admin": {
      "wallet": "accounts/admin-keypair.json"
    },
    "coordinator": {
      "wallet": "accounts/coordinator-keypair.json"
    },
    "participant": {
      "wallet": "accounts/participant-keypair.json"
    }
  }
}
```

## Security Best Practices

### Wallet Security

1. **Secure Storage**: Store keypairs in secure, encrypted locations
2. **Access Control**: Limit file permissions on keypair files
3. **Backup**: Maintain secure backups of critical keypairs
4. **Separation**: Use different wallets for different roles

```bash
# Set secure permissions on keypair files
chmod 600 accounts/*.json
```

### Network Verification

Always verify you're on the intended network:

```bash
# Check current configuration before critical operations
crunch-admin config show

# Use network override for safety
crunch-admin approve <coordinator> --network devnet
```

### Configuration File Security

```bash
# Secure the configuration directory
chmod 700 ~/.crunch
chmod 600 ~/.crunch/config.json
```

## Troubleshooting

### Common Issues

1. **"Wallet file not found"**
   ```bash
   # Check wallet path
   crunch-admin config show

   # Verify file exists
   ls -la accounts/my-keypair.json
   ```

2. **"Network connection failed"**
   ```bash
   # Check network setting
   crunch-admin config show

   # Test with explicit network
   crunch-admin get-config --network devnet
   ```

3. **"Permission denied"**
   ```bash
   # Check file permissions
   ls -la ~/.crunch/config.json

   # Fix permissions
   chmod 600 ~/.crunch/config.json
   ```

### Debugging Configuration

Enable debug logging to troubleshoot configuration issues:

```bash
# Temporary debug mode
crunch-admin config show --loglevel debug

# Permanent debug mode
crunch-admin config set loglevel debug
```

## Migration from Legacy CLIs

### Old vs New Configuration

| Legacy Approach | New Approach |
|-----------------|--------------|
| `ts-node cli/admin-cli.ts -n devnet -w wallet.json` | `crunch-admin` (uses global config) |
| Repeat options for every command | Set once, use everywhere |
| No environment management | Profile-based environments |
| Manual network/wallet specification | Automatic resolution |

### Migration Steps

1. **Set global configuration:**
   ```bash
   crunch-admin config set network devnet
   crunch-admin config set wallet accounts/admin-keypair.json
   ```

2. **Create environment profiles:**
   ```bash
   # Edit ~/.crunch/config.json to add profiles
   ```

3. **Test configuration:**
   ```bash
   crunch-admin config show
   crunch-coordinator get-config
   ```

## Advanced Configuration

### Custom RPC Endpoints

For custom RPC endpoints, you can modify the provider setup in each CLI package, or use environment variables if supported by your Solana client configuration.

### Batch Operations

Use profiles for batch operations across environments:

```bash
# Process across multiple environments
for env in dev staging prod; do
  crunch-admin config use-profile $env
  crunch-admin get-config
done
```

### Configuration Validation

Validate your configuration before critical operations:

```bash
# Test connection
crunch-coordinator get-config

# Verify wallet
solana address --keypair $(jq -r .wallet ~/.crunch/config.json)

# Check balance
solana balance --keypair $(jq -r .wallet ~/.crunch/config.json)
```
