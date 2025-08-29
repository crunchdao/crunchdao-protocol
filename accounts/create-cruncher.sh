#!/bin/bash

# Script to create a new cruncher keypair, fund it, and register it to a crunch
# Usage: ./create-cruncher.sh <number> <crunch_name>
# Example: ./create-cruncher.sh 1 test-competition

set -e

# Check if correct number of arguments provided
if [ "$#" -ne 2 ]; then
    echo "Usage: $0 <number> <crunch_name>"
    echo "Example: $0 1 test-competition"
    exit 1
fi

# Parse arguments
CRUNCHER_NUMBER=$1
CRUNCH_NAME=$2

# Validate number argument
if ! [[ "$CRUNCHER_NUMBER" =~ ^[0-9]+$ ]]; then
    echo "Error: First argument must be a number"
    exit 1
fi

# Detect Solana environment from config
RPC_URL=$(solana config get | grep "RPC URL:" | cut -d' ' -f3)
if [[ "$RPC_URL" == *"mainnet"* ]]; then
    ENV="mainnet"
elif [[ "$RPC_URL" == *"devnet"* ]]; then
    ENV="devnet"
elif [[ "$RPC_URL" == *"localhost"* ]] || [[ "$RPC_URL" == *"127.0.0.1"* ]]; then
    ENV="localnet"
else
    echo "⚠️  Warning: Unknown RPC URL ($RPC_URL), defaulting to localnet"
    ENV="localnet"
fi

# File paths
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRUNCHER_FILE="${SCRIPT_DIR}/crunchers/${ENV}/cruncher_${CRUNCHER_NUMBER}.json"
CRUNCHER_NAME="user_${CRUNCHER_NUMBER}"

# Create environment-specific directory if it doesn't exist
mkdir -p "${SCRIPT_DIR}/crunchers/${ENV}"

echo "🚀 Creating cruncher setup for number: ${CRUNCHER_NUMBER}"
echo "   Environment: ${ENV}"
echo "   Crunch: ${CRUNCH_NAME}"
echo "   Cruncher name: ${CRUNCHER_NAME}"
echo "   Keypair file: ${CRUNCHER_FILE}"
echo ""

# Step 1: Create the keypair
echo "📄 Step 1: Creating Solana keypair..."
if [ -f "$CRUNCHER_FILE" ]; then
    echo "✅ Keypair already exists, skipping creation: $CRUNCHER_FILE"
    PUBLIC_KEY=$(solana-keygen pubkey "$CRUNCHER_FILE")
    echo "   Public Key: ${PUBLIC_KEY}"
    echo ""
else
    # Generate new keypair
    solana-keygen new --no-bip39-passphrase --silent --outfile "$CRUNCHER_FILE"
    
    if [ ! -f "$CRUNCHER_FILE" ]; then
        echo "❌ Failed to create keypair file"
        exit 1
    fi
    
    # Get the public key
    PUBLIC_KEY=$(solana-keygen pubkey "$CRUNCHER_FILE")
    echo "✅ Keypair created successfully"
    echo "   Public Key: ${PUBLIC_KEY}"
    echo ""
fi

# Check if cruncher already exists
cd "${SCRIPT_DIR}/.."
CRUNCHER_EXISTS=false
if ts-node ./cli/packages/cruncher-cli/src/index.ts get --wallet "$CRUNCHER_FILE" > /dev/null 2>&1; then
    CRUNCHER_EXISTS=true
fi

if [ "$CRUNCHER_EXISTS" = true ]; then
    echo "✅ Cruncher $CRUNCHER_NAME already exists, skipping all setup steps"
    echo ""
    
    # Still get balance for summary
    BALANCE=$(solana balance "$PUBLIC_KEY" | cut -d' ' -f1)
    
    # Set model ID for summary
    MODEL_ID="model_${CRUNCHER_NAME}"
else
    # Step 2: Transfer SOL from configured wallet, so we do not run into airdrop rate limits
    SOL_TO_TRANSFER=0.02
    CONFIG_KEYPAIR=$(solana config get | grep "Keypair Path:" | cut -d' ' -f3)
    echo "💰 Step 2: Transferring $SOL_TO_TRANSFER SOL..."
    echo "   From wallet: $CONFIG_KEYPAIR"
    solana transfer "$PUBLIC_KEY" $SOL_TO_TRANSFER --allow-unfunded-recipient --from "$CONFIG_KEYPAIR" --fee-payer "$CONFIG_KEYPAIR"

    # Verify balance
    BALANCE=$(solana balance "$PUBLIC_KEY" | cut -d' ' -f1)
    echo "✅ Airdrop completed"
    echo "   Balance: ${BALANCE} SOL"
    echo ""

    # Step 3: Create cruncher account
    echo "👤 Step 3: Creating cruncher account..."
    ts-node ./cli/packages/cruncher-cli/src/index.ts create "$CRUNCHER_NAME" \
        --wallet "$CRUNCHER_FILE"

    echo "✅ Cruncher account created"
    echo ""

    # Step 4: Register to crunch
    echo "📝 Step 4: Registering cruncher to crunch..."
    ts-node ./cli/packages/cruncher-cli/src/index.ts register "$CRUNCH_NAME" "$CRUNCHER_NAME" \
        --wallet "$CRUNCHER_FILE"

    echo "✅ Cruncher registered successfully"
    echo ""

    # Step 5: Add model
    MODEL_ID="model_${CRUNCHER_NAME}"
    echo "🤖 Step 5: Adding model..."
    echo "   Model ID: ${MODEL_ID}"
    ts-node ./cli/packages/cruncher-cli/src/index.ts model add "$CRUNCH_NAME" "$MODEL_ID" "submission1" "resource1" "GPU" "START" \
        --wallet "$CRUNCHER_FILE"

    echo "✅ Model added successfully"
    echo ""
fi

# Summary
echo "🎉 Setup completed successfully!"
echo "═══════════════════════════════════════"
echo "Cruncher Number: ${CRUNCHER_NUMBER}"
echo "Cruncher Name: ${CRUNCHER_NAME}"
echo "Crunch: ${CRUNCH_NAME}"
echo "Model ID: ${MODEL_ID}"
echo "Keypair: ${CRUNCHER_FILE}"
echo "Public Key: ${PUBLIC_KEY}"
echo "Balance: ${BALANCE} SOL"
echo ""
echo "💡 Next steps:"
echo "   • Use this keypair for cruncher operations"
echo "   • Update model with: ts-node ./cli/packages/cruncher-cli/src/index.ts model update ..."
echo "   • Check status with: ts-node ./cli/packages/cruncher-cli/src/index.ts get"
echo "   • Claim rewards with: ts-node ./cli/packages/cruncher-cli/src/index.ts claim"
echo ""