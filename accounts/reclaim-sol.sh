#!/bin/bash

# Script to transfer SOL from cruncher accounts back to a main wallet
# Usage: ./reclaim-sol.sh [number_of_accounts]
# Examples:
#   ./reclaim-sol.sh        # Process all accounts
#   ./reclaim-sol.sh 5      # Process only first 5 accounts
# Target address: 7N7RCCCfQ9722cjEuKYpX7Hm67TMNUGZmWzUkiiZVvTS

set -e

# Parse arguments
MAX_ACCOUNTS=""
if [ "$#" -eq 1 ]; then
    if [[ "$1" =~ ^[0-9]+$ ]]; then
        MAX_ACCOUNTS=$1
    else
        echo "Error: Argument must be a positive number"
        echo "Usage: $0 [number_of_accounts]"
        exit 1
    fi
elif [ "$#" -gt 1 ]; then
    echo "Error: Too many arguments"
    echo "Usage: $0 [number_of_accounts]"
    exit 1
fi

TARGET_ADDRESS="7N7RCCCfQ9722cjEuKYpX7Hm67TMNUGZmWzUkiiZVvTS"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRUNCHERS_DIR="${SCRIPT_DIR}/crunchers/mainnet"

# Minimum rent-exempt balance to keep in accounts (0.00203928 SOL)
RENT_EXEMPT_BALANCE=0.00203928

echo "🔄 SOL Reclamation Script"
echo "═══════════════════════════════════════"
echo "Target Address: ${TARGET_ADDRESS}"
echo "Crunchers Directory: ${CRUNCHERS_DIR}"
if [ -n "$MAX_ACCOUNTS" ]; then
    echo "Max Accounts to Process: ${MAX_ACCOUNTS}"
fi
echo ""

# Check if crunchers directory exists
if [ ! -d "$CRUNCHERS_DIR" ]; then
    echo "❌ Crunchers directory not found: $CRUNCHERS_DIR"
    exit 1
fi

# Count total files
TOTAL_FILES=$(find "$CRUNCHERS_DIR" -name "cruncher_*.json" | wc -l)
echo "📊 Found ${TOTAL_FILES} cruncher files"
echo ""

PROCESSED=0
SUCCESSFUL_TRANSFERS=0
TOTAL_RECLAIMED=0

# Process each cruncher file
for KEYPAIR_FILE in "$CRUNCHERS_DIR"/cruncher_*.json; do
    if [ ! -f "$KEYPAIR_FILE" ]; then
        continue
    fi
    
    PROCESSED=$((PROCESSED + 1))
    FILENAME=$(basename "$KEYPAIR_FILE")
    
    # Check if we've reached the maximum number of accounts to process
    if [ -n "$MAX_ACCOUNTS" ] && [ $PROCESSED -gt $MAX_ACCOUNTS ]; then
        echo "🛑 Reached maximum accounts limit ($MAX_ACCOUNTS). Stopping."
        echo ""
        break
    fi
    
    # Update display counter based on limit
    DISPLAY_TOTAL=$TOTAL_FILES
    if [ -n "$MAX_ACCOUNTS" ] && [ $MAX_ACCOUNTS -lt $TOTAL_FILES ]; then
        DISPLAY_TOTAL=$MAX_ACCOUNTS
    fi
    
    echo "[$PROCESSED/$DISPLAY_TOTAL] Processing: $FILENAME"
    
    # Get the public key
    PUBLIC_KEY=$(solana-keygen pubkey "$KEYPAIR_FILE" 2>/dev/null)
    if [ $? -ne 0 ]; then
        echo "   ❌ Failed to get public key from $FILENAME"
        echo ""
        continue
    fi
    
    # Get current balance
    BALANCE_OUTPUT=$(solana balance "$PUBLIC_KEY" 2>/dev/null)
    if [ $? -ne 0 ]; then
        echo "   ❌ Failed to get balance for $PUBLIC_KEY"
        echo ""
        continue
    fi
    
    # Extract numeric balance
    CURRENT_BALANCE=$(echo "$BALANCE_OUTPUT" | cut -d' ' -f1)
    
    # Check if balance is sufficient for transfer (more than rent-exempt + fees)
    MIN_TRANSFER_AMOUNT=$(echo "$RENT_EXEMPT_BALANCE + 0.000005" | bc -l)
    
    # Compare balances using bc
    if [ $(echo "$CURRENT_BALANCE > $MIN_TRANSFER_AMOUNT" | bc -l) -eq 1 ]; then
        # Calculate amount to transfer (leave rent-exempt balance)
        TRANSFER_AMOUNT=$(echo "$CURRENT_BALANCE - $RENT_EXEMPT_BALANCE" | bc -l)
        
        echo "   💰 Balance: ${CURRENT_BALANCE} SOL"
        echo "   📤 Transferring: ${TRANSFER_AMOUNT} SOL"
        
        # Perform the transfer
        TRANSFER_OUTPUT=$(solana transfer "$TARGET_ADDRESS" "$TRANSFER_AMOUNT" \
            --from "$KEYPAIR_FILE" \
            --fee-payer "$KEYPAIR_FILE" 2>&1)
        
        if [ $? -eq 0 ]; then
            echo "   ✅ Transfer successful"
            SUCCESSFUL_TRANSFERS=$((SUCCESSFUL_TRANSFERS + 1))
            TOTAL_RECLAIMED=$(echo "$TOTAL_RECLAIMED + $TRANSFER_AMOUNT" | bc -l)
        else
            echo "   ❌ Transfer failed:"
            echo "   $TRANSFER_OUTPUT"
        fi
    else
        echo "   💰 Balance: ${CURRENT_BALANCE} SOL (insufficient for transfer)"
        echo "   ⏭️  Skipping (balance too low)"
    fi
    
    echo ""
done

echo "🎉 Reclamation Complete!"
echo "═══════════════════════════════════════"
echo "Total Files Processed: $PROCESSED"
echo "Successful Transfers: $SUCCESSFUL_TRANSFERS"
echo "Total SOL Reclaimed: ${TOTAL_RECLAIMED} SOL"
echo "Target Address: ${TARGET_ADDRESS}"
echo ""

# Verify final balance at target address
echo "🔍 Final balance check:"
TARGET_BALANCE=$(solana balance "$TARGET_ADDRESS" 2>/dev/null)
if [ $? -eq 0 ]; then
    echo "Target Address Balance: $TARGET_BALANCE"
else
    echo "❌ Could not check target address balance"
fi