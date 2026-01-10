#!/bin/bash
# Fetch the specific target transaction using Old Faithful

source ../.env

ENDPOINT_HOST="crunchda-solanam-d159.mainnet.rpcpool.com:443"
TOKEN="$TOKEN_OLDFAITHFUL"
TARGET_SLOT=391516702
TARGET_SIG="4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW"
START_SLOT=$((TARGET_SLOT - 5))
END_SLOT=$((TARGET_SLOT + 5))
COORDINATOR_PROGRAM="CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"

echo "Fetching Coordinator Transactions"
echo "=================================="
echo "Target slot: $TARGET_SLOT"
echo "Target signature: $TARGET_SIG"
echo "Slot range: $START_SLOT to $END_SLOT"
echo ""

# Fetch transactions and save to file
OUTPUT_FILE="transactions_slot_${TARGET_SLOT}.json"

echo "Streaming transactions to $OUTPUT_FILE..."
grpcurl \
  -proto old-faithful.proto \
  -H "x-token: $TOKEN" \
  -d "{
    \"start_slot\": $START_SLOT,
    \"end_slot\": $END_SLOT,
    \"filter\": {
      \"account_required\": [\"$COORDINATOR_PROGRAM\"]
    }
  }" \
  "$ENDPOINT_HOST" \
  OldFaithful.OldFaithful/StreamTransactions > "$OUTPUT_FILE" 2>&1

echo ""
echo "✅ Transactions saved to $OUTPUT_FILE"
echo ""

# Count transactions per slot
echo "Transaction count by slot:"
echo "-------------------------"
grep '"slot"' "$OUTPUT_FILE" | sort | uniq -c

echo ""
echo "Transactions at target slot $TARGET_SLOT:"
echo "---------------------------------------"
grep -B 2 '"slot": "'$TARGET_SLOT'"' "$OUTPUT_FILE" | grep -c '"transaction"'

echo ""
echo "💡 To decode transactions, use: jq command or process with Node.js"
echo ""
echo "File saved: $(pwd)/$OUTPUT_FILE"
