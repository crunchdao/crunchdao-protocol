#!/bin/bash
# Test Old Faithful StreamTransactions with account_required filter

source ../.env

ENDPOINT_HOST="crunchda-solanam-d159.mainnet.rpcpool.com:443"
TOKEN="$TOKEN_OLDFAITHFUL"
TARGET_SLOT=391516702
START_SLOT=$((TARGET_SLOT - 5))
END_SLOT=$((TARGET_SLOT + 5))
COORDINATOR_PROGRAM="CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"

echo "Testing Old Faithful with account_required Filter"
echo "=================================================="
echo "Endpoint: $ENDPOINT_HOST"
echo "Slot range: $START_SLOT to $END_SLOT"
echo "Program: $COORDINATOR_PROGRAM"
echo ""

OUTPUT_FILE="transactions_account_required.json"

echo "Test 1: Using account_required (strict)"
echo "----------------------------------------"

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
echo "Results saved to $OUTPUT_FILE"
echo ""

# Count results
TOTAL_COUNT=$(grep -c '"transaction"' "$OUTPUT_FILE" 2>/dev/null || echo "0")
echo "Total transactions: $TOTAL_COUNT"

if [ "$TOTAL_COUNT" -gt 0 ]; then
  echo ""
  echo "Transaction count by slot:"
  grep '"slot"' "$OUTPUT_FILE" | sort | uniq -c
fi

echo ""
echo "Test completed!"
