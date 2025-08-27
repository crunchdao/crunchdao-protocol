#!/bin/bash

# Script to generate a prizes.json file for all existing crunchers
# Usage: ./generate-prizes.sh [output_file]
# Example: ./generate-prizes.sh prizes.json

set -e

# Parse arguments
OUTPUT_FILE="prizes.json"
if [ "$#" -eq 1 ]; then
    OUTPUT_FILE="$1"
elif [ "$#" -gt 1 ]; then
    echo "Error: Too many arguments"
    echo "Usage: $0 [output_file]"
    exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRUNCHERS_DIR="${SCRIPT_DIR}/crunchers"

echo "🏆 Prize File Generator"
echo "═══════════════════════════════════════"
echo "Crunchers Directory: ${CRUNCHERS_DIR}"
echo "Output File: ${OUTPUT_FILE}"
echo ""

# Check if crunchers directory exists
if [ ! -d "$CRUNCHERS_DIR" ]; then
    echo "❌ Crunchers directory not found: $CRUNCHERS_DIR"
    exit 1
fi

# Find all existing cruncher files and extract numbers
CRUNCHER_NUMBERS=()
for file in "$CRUNCHERS_DIR"/cruncher_*.json; do
    if [ -f "$file" ]; then
        # Extract number from filename (e.g., cruncher_123.json -> 123)
        filename=$(basename "$file")
        number=$(echo "$filename" | sed 's/cruncher_\([0-9]*\)\.json/\1/')
        if [[ "$number" =~ ^[0-9]+$ ]]; then
            CRUNCHER_NUMBERS+=("$number")
        fi
    fi
done

# Check if any crunchers were found
if [ ${#CRUNCHER_NUMBERS[@]} -eq 0 ]; then
    echo "❌ No cruncher files found in $CRUNCHERS_DIR"
    exit 1
fi

# Sort the numbers
IFS=$'\n' CRUNCHER_NUMBERS=($(sort -n <<<"${CRUNCHER_NUMBERS[*]}"))
unset IFS

TOTAL_CRUNCHERS=${#CRUNCHER_NUMBERS[@]}
FIRST_CRUNCHER=${CRUNCHER_NUMBERS[0]}
LAST_INDEX=$((TOTAL_CRUNCHERS - 1))
LAST_CRUNCHER=${CRUNCHER_NUMBERS[$LAST_INDEX]}

echo "📊 Found $TOTAL_CRUNCHERS crunchers"
echo "   Range: cruncher_$FIRST_CRUNCHER to cruncher_$LAST_CRUNCHER"
echo ""

# Get current timestamp in milliseconds
CURRENT_TIMESTAMP=$(date +%s)000

# Create the prizes file
echo "🎲 Generating prizes..."
> "$OUTPUT_FILE"  # Clear the file

for number in "${CRUNCHER_NUMBERS[@]}"; do
    # Assign prize of 1 to all models
    PRIZE=1
    
    # Add entry to prizes file
    echo "{\"timestamp\": $CURRENT_TIMESTAMP, \"model\": \"model_user_$number\", \"prize\": $PRIZE}" >> "$OUTPUT_FILE"
done

echo "✅ Prize file generated successfully!"
echo "═══════════════════════════════════════"
echo "File: $OUTPUT_FILE"
echo "Entries: $TOTAL_CRUNCHERS"
echo "Timestamp: $CURRENT_TIMESTAMP"
echo ""

# Show a few sample entries
echo "📄 Sample entries:"
head -3 "$OUTPUT_FILE" | while read line; do
    echo "   $line"
done
if [ $TOTAL_CRUNCHERS -gt 3 ]; then
    echo "   ..."
    tail -1 "$OUTPUT_FILE" | while read line; do
        echo "   $line"
    done
fi

echo ""
echo "💡 Next steps:"
echo "   • Use this file for checkpoint creation"
echo "   • Command example: ts-node ./cli/packages/coordinator-cli/src/index.ts checkpoint create <crunch_name> $OUTPUT_FILE"
echo ""