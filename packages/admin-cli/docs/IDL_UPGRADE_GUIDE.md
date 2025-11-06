# IDL Upgrade Guide

This guide explains how to upgrade the IDL (Interface Definition Language) for the Coordinator and Staking programs on mainnet using the Squads multisig.

## Overview

The IDL upgrade commands allow you to update the program's interface definition without upgrading the program binary itself. This is useful when you:

- Add documentation or comments to instructions
- Update type definitions
- Make non-breaking changes to the interface
- Need to sync the IDL with the actual deployed program

## Prerequisites

1. **Anchor CLI**: Ensure you have the Anchor CLI installed
2. **Updated IDL file**: Generated from the current program source
3. **Multisig access**: You must be a member of the Squads multisig on mainnet
4. **Admin CLI**: Install the latest version of `@crunchdao/admin-cli`

```bash
npm install -g @crunchdao/admin-cli@latest
```

## Step-by-Step Process

### Step 1: Build and Generate IDL

First, build your program and generate the updated IDL:

```bash
# Build the programs
anchor build

# This generates IDL files at:
# - target/idl/coordinator.json
# - target/idl/staking.json
```

### Step 2: Create IDL Buffer

Upload the new IDL to a buffer account on the blockchain:

```bash
# For Coordinator program
anchor idl write-buffer CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN \
  --filepath target/idl/coordinator.json \
  --provider.cluster mainnet \
  --provider.wallet ~/.config/solana/mainnet-wallet.json

# For Staking program
anchor idl write-buffer H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc \
  --filepath target/idl/staking.json \
  --provider.cluster mainnet \
  --provider.wallet ~/.config/solana/mainnet-wallet.json
```

**Important**: Save the buffer address from the output. It will look like:
```
Idl buffer created: 5Kf8gXxR9z5dJr8PqXWj3LHKJvGc4K1FqKPp3G2Dw9h
```

### Step 3: Propose IDL Upgrade to Multisig

Use the admin CLI to create a multisig proposal for the IDL upgrade:

#### For Coordinator Program:

```bash
crunch-admin coordinator upgrade-idl <IDL_BUFFER_ADDRESS> \
  --url mainnet \
  --wallet ~/.config/solana/mainnet-wallet.json \
  --multisig GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
```

#### For Staking Program:

```bash
crunch-admin staking upgrade-idl <IDL_BUFFER_ADDRESS> \
  --url mainnet \
  --wallet ~/.config/solana/mainnet-wallet.json \
  --multisig GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
```

### Step 4: Approve and Execute via Squads

1. **Access Squads UI**: Navigate to [https://v3.squads.so](https://v3.squads.so)
2. **Find the proposal**: Look for the "Upgrade [Program] IDL" transaction
3. **Review the transaction**: Verify the IDL buffer address matches what you created
4. **Approve**: Have the required number of signers approve the transaction
5. **Execute**: Once approved, execute the transaction

The IDL will be updated on-chain, and clients can fetch the new IDL using standard Anchor methods.

### Step 5: Verify the Upgrade

Verify the IDL has been updated:

```bash
# Fetch the on-chain IDL
anchor idl fetch CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN \
  --provider.cluster mainnet \
  --out /tmp/coordinator-onchain.json

# Compare with your local IDL
diff target/idl/coordinator.json /tmp/coordinator-onchain.json
```

If the diff shows no changes (or only expected differences), the upgrade was successful!

## Configuration Profiles

To simplify the process, you can use configuration profiles:

```bash
# Set up a mainnet admin profile
crunch-admin config use-profile mainnet-admin
crunch-admin config set url mainnet
crunch-admin config set wallet ~/.config/solana/mainnet-wallet.json
crunch-admin config set multisigAddress GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg

# Now you can run commands without specifying these options
crunch-admin coordinator upgrade-idl <IDL_BUFFER_ADDRESS>
```

## Testing on Devnet

Before upgrading on mainnet, always test on devnet first:

```bash
# Create IDL buffer on devnet
anchor idl write-buffer CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN \
  --filepath target/idl/coordinator.json \
  --provider.cluster devnet

# Upgrade IDL directly (no multisig on devnet)
crunch-admin coordinator upgrade-idl <IDL_BUFFER_ADDRESS> --url devnet
```

## Troubleshooting

### "IDL buffer not found"
- Verify the buffer address is correct
- Ensure the buffer was created on the correct network (mainnet vs devnet)
- Check that the buffer hasn't been closed or already consumed

### "Authority mismatch"
- Verify that the multisig vault is the upgrade authority for the program
- Check that you're using the correct multisig address

### "Transaction too large"
- IDL upgrades should fit in a single transaction
- If the IDL is very large, consider optimizing it or splitting into multiple updates

## Program IDs

- **Coordinator**: `CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN`
- **Staking**: `H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc`
- **Multisig Vault (Mainnet)**: `GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg`

## Security Considerations

1. **Always verify the IDL buffer contents** before proposing the upgrade
2. **Test on devnet first** to ensure the IDL is valid
3. **Double-check the program ID** to ensure you're upgrading the correct program
4. **Review the multisig proposal** carefully in the Squads UI before approving
5. **Keep the buffer private key secure** until the upgrade is complete

## Additional Resources

- [Anchor IDL Documentation](https://www.anchor-lang.com/docs/cli#idl)
- [Squads Protocol Documentation](https://docs.squads.so/)
- [Solana Program Deployment Guide](https://docs.solana.com/cli/deploy-a-program)
