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

# Check if create-cruncher.sh exists
if [ ! -f "$CREATE_CRUNCHER_SCRIPT" ]; then
    echo "❌ Error: create-cruncher.sh not found at $CREATE_CRUNCHER_SCRIPT"
    exit 1
fi

# Make sure create-cruncher.sh is executable
chmod +x "$CREATE_CRUNCHER_SCRIPT"

echo "🚀 Creating $COUNT crunchers for crunch: $CRUNCH_NAME"
echo "══════════════════════════════════════════════════════"
echo ""

# Create crunchers directory if it doesn't exist
CRUNCHERS_DIR="${SCRIPT_DIR}/crunchers"
mkdir -p "$CRUNCHERS_DIR"

# Loop to create crunchers
for i in $(seq 1 $COUNT); do
    echo "📋 Creating cruncher $i of $COUNT..."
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
echo "Crunchers: user_1 to user_$COUNT"
echo "Keypairs: cruncher_1.json to cruncher_$COUNT.json"
echo "Models: model_user_1 to model_user_$COUNT"

# Generate prizes.json if requested
if [ "$GENERATE_PRIZES" = true ]; then
    echo ""
    echo "📄 Generating prizes.json file..."
    
    PRIZES_FILE="${CRUNCHERS_DIR}/prizes.json"
    CURRENT_TIMESTAMP=$(date +%s)000  # Current timestamp in milliseconds (seconds * 1000)
    
    # Create the prizes.json file
    > "$PRIZES_FILE"  # Clear the file
    
    for i in $(seq 1 $COUNT); do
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