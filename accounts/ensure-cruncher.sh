#!/bin/bash

# Script to ensure a cruncher is registered and has a model for a given crunch
# Usage: ./ensure-cruncher.sh <keypair_path> <crunch_name> [--dry-run]
# Example: ./ensure-cruncher.sh ./crunchers/mainnet/cruncher_1.json test-competition
# Example: ./ensure-cruncher.sh ./crunchers/mainnet/cruncher_1.json test-competition --dry-run

set -e

# Initialize variables
DRY_RUN=false
KEYPAIR_PATH=""
CRUNCH_NAME=""

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        *)
            if [ -z "$KEYPAIR_PATH" ]; then
                KEYPAIR_PATH=$1
            elif [ -z "$CRUNCH_NAME" ]; then
                CRUNCH_NAME=$1
            else
                echo "Error: Too many arguments"
                exit 1
            fi
            shift
            ;;
    esac
done

# Check if required arguments provided
if [ -z "$KEYPAIR_PATH" ] || [ -z "$CRUNCH_NAME" ]; then
    echo "Usage: $0 <keypair_path> <crunch_name> [--dry-run]"
    echo "Example: $0 ./crunchers/mainnet/cruncher_1.json test-competition"
    echo "Example: $0 ./crunchers/mainnet/cruncher_1.json test-competition --dry-run"
    exit 1
fi

# Validate keypair file exists
if [ ! -f "$KEYPAIR_PATH" ]; then
    echo "❌ Error: Keypair file not found at $KEYPAIR_PATH"
    exit 1
fi

# Get script directory and change to project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}/.."

# Get public key and derive cruncher name
PUBLIC_KEY=$(solana-keygen pubkey "$KEYPAIR_PATH")
KEYPAIR_FILENAME=$(basename "$KEYPAIR_PATH")
CRUNCHER_NUMBER=$(echo "$KEYPAIR_FILENAME" | sed 's/cruncher_\([0-9]*\)\.json/\1/')
CRUNCHER_NAME="user_${CRUNCHER_NUMBER}"

echo "🔍 Checking cruncher setup"
echo "   Keypair: $KEYPAIR_PATH"
echo "   Public Key: $PUBLIC_KEY"
echo "   Cruncher Name: $CRUNCHER_NAME"
echo "   Crunch: $CRUNCH_NAME"
if [ "$DRY_RUN" = true ]; then
    echo "   Mode: DRY RUN (commands will be displayed but not executed)"
fi
echo ""

# Function to execute or display commands based on dry-run mode
execute_command() {
    local cmd="$1"
    local description="$2"
    
    if [ "$DRY_RUN" = true ]; then
        echo "🔍 [DRY RUN] Would execute: $cmd"
        return 0
    else
        if [ -n "$description" ]; then
            echo "▶️  Executing: $description"
        fi
        eval "$cmd"
    fi
}

# Function to check if cruncher exists
check_cruncher_exists() {
    echo "📋 Step 1: Checking if cruncher exists..."
    
    if ts-node ./cli/packages/cruncher-cli/src/index.ts get --wallet "$KEYPAIR_PATH" > /dev/null 2>&1; then
        echo "✅ Cruncher account exists"
        return 0
    else
        echo "❌ Cruncher account does not exist"
        return 1
    fi
}

# Function to create cruncher
create_cruncher() {
    echo "👤 Step 2: Creating cruncher account..."
    local create_cmd="ts-node ./cli/packages/cruncher-cli/src/index.ts create '$CRUNCHER_NAME' --wallet '$KEYPAIR_PATH'"
    
    if execute_command "$create_cmd" "Creating cruncher account"; then
        echo "✅ Cruncher account created"
    else
        echo "❌ Failed to create cruncher account"
        return 1
    fi
    echo ""
}

# Function to check if crunch exists
check_crunch_exists() {
    echo "📋 Step 2: Checking if crunch exists..."
    
    # Try to list crunches and see if our crunch exists (using coordinator CLI)
    if ts-node ./cli/packages/coordinator-cli/src/index.ts crunch get "$CRUNCH_NAME" > /dev/null 2>&1; then
        echo "✅ Crunch exists: $CRUNCH_NAME"
        return 0
    else
        echo "❌ Crunch does not exist: $CRUNCH_NAME"
        echo "   Please create the crunch first or use an existing crunch name"
        return 1
    fi
}

# Function to check if registered to crunch
check_crunch_registration() {
    echo "📝 Step 3: Checking if registered to crunch..."
    
    # Try to get cruncher info for the specific crunch
    if ts-node ./cli/packages/cruncher-cli/src/index.ts crunch get "$CRUNCH_NAME" --wallet "$KEYPAIR_PATH" > /dev/null 2>&1; then
        echo "✅ Cruncher is registered to crunch: $CRUNCH_NAME"
        return 0
    else
        echo "❌ Cruncher is not registered to crunch: $CRUNCH_NAME"
        return 1
    fi
}

# Function to register to crunch
register_to_crunch() {
    echo "📝 Step 4: Registering cruncher to crunch..."
    local register_cmd="ts-node ./cli/packages/cruncher-cli/src/index.ts register '$CRUNCH_NAME' '$CRUNCHER_NAME' --wallet '$KEYPAIR_PATH'"
    
    if [ "$DRY_RUN" = true ]; then
        echo "🔍 [DRY RUN] Would execute: $register_cmd"
        echo "✅ [DRY RUN] Cruncher would be registered to crunch successfully"
    else
        if ts-node ./cli/packages/cruncher-cli/src/index.ts register "$CRUNCH_NAME" "$CRUNCHER_NAME" --wallet "$KEYPAIR_PATH"; then
            echo "✅ Cruncher registered to crunch successfully"
        else
            echo "❌ Failed to register cruncher to crunch"
            echo "   This could be because:"
            echo "   - The crunch doesn't exist or is not open for registration"
            echo "   - The cruncher is already registered"
            echo "   - Network/RPC issues"
            return 1
        fi
    fi
    echo ""
}

# Function to check if model exists
check_model_exists() {
    echo "🤖 Step 5: Checking if model exists..."
    MODEL_ID="model_${CRUNCHER_NAME}"
    
    # Try to list models and check if our model exists
    if ts-node ./cli/packages/cruncher-cli/src/index.ts model list "$CRUNCH_NAME" --wallet "$KEYPAIR_PATH" 2>/dev/null | grep -q "$MODEL_ID"; then
        echo "✅ Model exists: $MODEL_ID"
        return 0
    else
        echo "❌ Model does not exist: $MODEL_ID"
        return 1
    fi
}

# Function to add model
add_model() {
    echo "🤖 Step 6: Adding model..."
    MODEL_ID="model_${CRUNCHER_NAME}"
    echo "   Model ID: ${MODEL_ID}"
    local add_cmd="ts-node ./cli/packages/cruncher-cli/src/index.ts model add '$CRUNCH_NAME' '$MODEL_ID' 'submission1' 'resource1' 'GPU' 'START' --wallet '$KEYPAIR_PATH'"
    
    if [ "$DRY_RUN" = true ]; then
        echo "🔍 [DRY RUN] Would execute: $add_cmd"
        echo "✅ [DRY RUN] Model would be added successfully"
    else
        if ts-node ./cli/packages/cruncher-cli/src/index.ts model add "$CRUNCH_NAME" "$MODEL_ID" "submission1" "resource1" "GPU" "START" --wallet "$KEYPAIR_PATH"; then
            echo "✅ Model added successfully"
        else
            echo "❌ Failed to add model"
            return 1
        fi
    fi
    echo ""
}

# Main workflow
echo "🚀 Starting cruncher setup validation..."
echo "══════════════════════════════════════════════════════"
echo ""

# Check if cruncher exists, create if not
if ! check_cruncher_exists; then
    create_cruncher
fi

echo ""

# Check if crunch exists before proceeding
if ! check_crunch_exists; then
    echo ""
    echo "❌ Cannot proceed without a valid crunch. Exiting."
    exit 1
fi

echo ""

# Check if registered to crunch, register if not
if ! check_crunch_registration; then
    if ! register_to_crunch; then
        echo ""
        echo "❌ Failed to register cruncher. Skipping model setup."
        exit 1
    fi
fi

echo ""

# Check if model exists, add if not
if ! check_model_exists; then
    add_model
fi

# Final summary
echo "🎉 Cruncher setup validation completed!"
echo "═══════════════════════════════════════"
echo "Cruncher Name: $CRUNCHER_NAME"
echo "Crunch: $CRUNCH_NAME"
echo "Model ID: model_${CRUNCHER_NAME}"
echo "Keypair: $KEYPAIR_PATH"
echo "Public Key: $PUBLIC_KEY"
echo ""
echo "💡 Next steps:"
echo "   • Update model with: ts-node ./cli/packages/cruncher-cli/src/index.ts model update ..."
echo "   • Check status with: ts-node ./cli/packages/cruncher-cli/src/index.ts get --wallet $KEYPAIR_PATH"
echo "   • Check crunch status: ts-node ./cli/packages/cruncher-cli/src/index.ts crunch get $CRUNCH_NAME --wallet $KEYPAIR_PATH"
echo ""