# Claude Commands

This directory contains custom Claude commands for the CrunchDAO Protocol.

## mint_crunch

Mints CRNCH tokens to a specified wallet address.

### Usage

```bash
/mint_crunch <recipient_wallet> <amount> [network]
```

### Parameters

- `recipient_wallet` (required): The wallet address to receive the tokens
- `amount` (required): The number of tokens to mint
- `network` (optional): The network to mint on (default: `devnet`)
  - Supported networks: `mainnet`, `devnet`, `localnet`

### Examples

```bash
# Mint 1000 CRNCH tokens to a wallet on devnet (default)
/mint_crunch 27gj81wqwSb4GVs3m78FM3JSMgBGNWPvUNMSWqqABcp2 1000

# Mint 100 billion CRNCH tokens to a wallet on devnet
/mint_crunch 27gj81wqwSb4GVs3m78FM3JSMgBGNWPvUNMSWqqABcp2 100000000000 devnet

# Mint on mainnet
/mint_crunch SomeWalletAddress 5000000 mainnet
```

### Prerequisites

- `spl-token` CLI tool must be installed
- Fee payer wallet must exist at `~/.config/solana/deploy.json`
- You must have mint authority for the CRNCH token on the target network

### Network Token Addresses

- **Mainnet**: `92yPc4VbwdrHo67eMAZfXS7PqvTEfbTQjogBnhVCqSkz`
- **Devnet**: `C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC`
- **Localnet**: `7xuuBso1daCzwfLTLZXHconfRM5XrpdjnoqMGJABjZa8`

### Output

The command provides detailed output including:
- Current token balance before minting
- Transaction signature
- New balance after minting
- Explorer link to view the transaction
- Associated token account address

### Error Handling

The command includes comprehensive error checking for:
- Missing parameters
- Invalid network names
- Non-existent token mints
- Missing fee payer wallet
- Failed transactions