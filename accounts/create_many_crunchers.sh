#!/bin/bash

# Script to create multiple crunchers by calling create-cruncher.sh in a loop
# Usage: ./create_many_crunchers.sh <count> <crunch_name> [--generate-prizes]
# Example: ./create_many_crunchers.sh 5 test-competition
# Example: ./create_many_crunchers.sh 5 test-competition --generate-prizes

set -e

# Parse arguments
GENERATE_PRIZES=false
COUNT=""
CRUNCH_NAME=""

while [[ $# -gt 0 ]]; do
    case $1 in
        --generate-prizes)
            GENERATE_PRIZES=true
            shift
            ;;
        *)
            if [ -z "$COUNT" ]; then
                COUNT=$1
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
if [ -z "$COUNT" ] || [ -z "$CRUNCH_NAME" ]; then
    echo "Usage: $0 <count> <crunch_name> [--generate-prizes]"
    echo "Example: $0 5 test-competition"
    echo "Example: $0 5 test-competition --generate-prizes"
    exit 1
fi

# Validate count argument
if ! [[ "$COUNT" =~ ^[0-9]+$ ]] || [ "$COUNT" -lt 1 ]; then
    echo "Error: Count must be a positive number"
    exit 1
fi

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CREATE_CRUNCHER_SCRIPT="${SCRIPT_DIR}/create-cruncher.sh"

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

# Check if create-cruncher.sh exists
if [ ! -f "$CREATE_CRUNCHER_SCRIPT" ]; then
    echo "❌ Error: create-cruncher.sh not found at $CREATE_CRUNCHER_SCRIPT"
    exit 1
fi

# Make sure create-cruncher.sh is executable
chmod +x "$CREATE_CRUNCHER_SCRIPT"

echo "🚀 Creating $COUNT crunchers for crunch: $CRUNCH_NAME"
echo "🌐 Environment: $ENV"
echo "══════════════════════════════════════════════════════"
echo ""

# Create environment-specific crunchers directory
CRUNCHERS_DIR="${SCRIPT_DIR}/crunchers/${ENV}"
mkdir -p "$CRUNCHERS_DIR"

echo "🌐 Detected Solana environment: $ENV"
echo "📁 Using directory: $CRUNCHERS_DIR"

# Find the highest existing cruncher number
HIGHEST_EXISTING=0
if [ -d "$CRUNCHERS_DIR" ] && [ "$(ls -A "$CRUNCHERS_DIR" 2>/dev/null)" ]; then
    # Find all cruncher_*.json files and extract the highest number
    for file in "$CRUNCHERS_DIR"/cruncher_*.json; do
        if [ -f "$file" ]; then
            # Extract number from filename (e.g., cruncher_123.json -> 123)
            filename=$(basename "$file")
            number=$(echo "$filename" | sed 's/cruncher_\([0-9]*\)\.json/\1/')
            if [[ "$number" =~ ^[0-9]+$ ]] && [ "$number" -gt "$HIGHEST_EXISTING" ]; then
                HIGHEST_EXISTING=$number
            fi
        fi
    done
fi

# Calculate starting number
START_FROM=$((HIGHEST_EXISTING + 1))
END_AT=$((START_FROM + COUNT - 1))

echo "🔍 Existing crunchers found: $HIGHEST_EXISTING"
echo "🎯 Will create crunchers $START_FROM to $END_AT"
echo ""

# Loop to create crunchers starting from the next available number
for i in $(seq $START_FROM $END_AT); do
    CURRENT_INDEX=$((i - START_FROM + 1))
    echo "📋 Creating cruncher $i ($CURRENT_INDEX of $COUNT)..."
    echo "──────────────────────────────────────"
    
    # Call create-cruncher.sh with the current index and crunch name
    if "$CREATE_CRUNCHER_SCRIPT" "$i" "$CRUNCH_NAME"; then
        echo "✅ Cruncher $i created successfully"
    else
        echo "❌ Failed to create cruncher $i"
        exit 1
    fi
    
    echo ""
done

echo "🎉 All $COUNT crunchers created successfully!"
echo "══════════════════════════════════════════════════════"
echo "Crunch: $CRUNCH_NAME"
echo "Crunchers: user_$START_FROM to user_$END_AT"
echo "Keypairs: cruncher_$START_FROM.json to cruncher_$END_AT.json"
echo "Models: model_user_$START_FROM to model_user_$END_AT"

# Generate prizes.json if requested
if [ "$GENERATE_PRIZES" = true ]; then
    echo ""
    echo "📄 Generating prizes.json file..."
    
    PRIZES_FILE="${CRUNCHERS_DIR}/prizes.json"
    CURRENT_TIMESTAMP=$(date +%s)000  # Current timestamp in milliseconds (seconds * 1000)
    
    # Create the prizes.json file
    > "$PRIZES_FILE"  # Clear the file
    
    for i in $(seq $START_FROM $END_AT); do
        # Generate a random prize between 10 and 100
        PRIZE=$((RANDOM % 91 + 10))
        
        echo "{\"timestamp\": $CURRENT_TIMESTAMP, \"model\": \"model_user_$i\", \"prize\": $PRIZE}" >> "$PRIZES_FILE"
    done
    
    echo "✅ Prizes file created: $PRIZES_FILE"
    echo "   Contains $COUNT prize entries"
fi

echo ""
echo "💡 Next steps:"
echo "   • Update models with scores"
echo "   • Check statuses with: ts-node ./cli/packages/cruncher-cli/src/index.ts get --wallet ./accounts/crunchers/cruncher_X.json"
if [ "$GENERATE_PRIZES" = true ]; then
    echo "   • Use prizes.json for checkpoint creation: $PRIZES_FILE"
fi
echo "   • Create checkpoints and distribute prizes"
echo ""