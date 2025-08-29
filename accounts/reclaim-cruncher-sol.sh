#!/bin/bash

# Script to transfer SOL from cruncher accounts back to the configured wallet
# Usage: ./reclaim-sol.sh [number_of_accounts] [--dry-run]
# Examples:
#   ./reclaim-sol.sh                    # Process all accounts
#   ./reclaim-sol.sh 5                  # Process only first 5 accounts
#   ./reclaim-sol.sh --dry-run          # Show what would be transferred
#   ./reclaim-sol.sh 5 --dry-run        # Process 5 accounts in dry-run mode

set -e

# Initialize variables
MAX_ACCOUNTS=""
DRY_RUN=false

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        *)
            if [[ "$1" =~ ^[0-9]+$ ]]; then
                if [ -z "$MAX_ACCOUNTS" ]; then
                    MAX_ACCOUNTS=$1
                else
                    echo "Error: Multiple numeric arguments provided"
                    echo "Usage: $0 [number_of_accounts] [--dry-run]"
                    exit 1
                fi
            else
                echo "Error: Unknown argument: $1"
                echo "Usage: $0 [number_of_accounts] [--dry-run]"
                exit 1
            fi
            shift
            ;;
    esac
done

# Detect Solana environment from config
RPC_URL=$(solana config get | grep "RPC URL:" | cut -d' ' -f3)
if [[ "$RPC_URL" == *"mainnet"* ]]; then
    ENV="mainnet"
elif [[ "$RPC_URL" == *"devnet"* ]]; then
    ENV="devnet"
elif [[ "$RPC_URL" == *"localhost"* ]] || [[ "$RPC_URL" == *"127.0.0.1"* ]]; then
    ENV="localnet"
else
    echo "⚠️  Warning: Unknown RPC URL ($RPC_URL), defaulting to mainnet"
    ENV="mainnet"
fi

# Get target address from solana config (current wallet)
TARGET_ADDRESS=$(solana-keygen pubkey $(solana config get | grep "Keypair Path:" | cut -d' ' -f3))
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRUNCHERS_DIR="${SCRIPT_DIR}/crunchers/${ENV}"

# Minimum rent-exempt balance to keep in accounts (0.00203928 SOL)
RENT_EXEMPT_BALANCE=0.00203928

echo "🔄 SOL Reclamation Script"
echo "═══════════════════════════════════════"
echo "Environment: ${ENV}"
echo "RPC URL: ${RPC_URL}"
echo "Target Address: ${TARGET_ADDRESS}"
echo "Crunchers Directory: ${CRUNCHERS_DIR}"
if [ -n "$MAX_ACCOUNTS" ]; then
    echo "Max Accounts to Process: ${MAX_ACCOUNTS}"
fi
if [ "$DRY_RUN" = true ]; then
    echo "Mode: DRY RUN (transfers will be displayed but not executed)"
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
        
        # Perform the transfer or show dry-run output
        TRANSFER_CMD="solana transfer '$TARGET_ADDRESS' '$TRANSFER_AMOUNT' --from '$KEYPAIR_FILE' --fee-payer '$KEYPAIR_FILE'"
        
        if [ "$DRY_RUN" = true ]; then
            echo "   🔍 [DRY RUN] Would execute: $TRANSFER_CMD"
            echo "   ✅ [DRY RUN] Transfer would be successful"
            SUCCESSFUL_TRANSFERS=$((SUCCESSFUL_TRANSFERS + 1))
            TOTAL_RECLAIMED=$(echo "$TOTAL_RECLAIMED + $TRANSFER_AMOUNT" | bc -l)
        else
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
if [ "$DRY_RUN" = true ]; then
    echo "[DRY RUN] Would check balance of target address: $TARGET_ADDRESS"
    echo "[DRY RUN] Current balance would be increased by: ${TOTAL_RECLAIMED} SOL"
else
    TARGET_BALANCE=$(solana balance "$TARGET_ADDRESS" 2>/dev/null)
    if [ $? -eq 0 ]; then
        echo "Target Address Balance: $TARGET_BALANCE"
    else
        echo "❌ Could not check target address balance"
    fi
fi