#!/bin/bash
# Test Old Faithful StreamTransactions with filters for Coordinator program

# Load environment variables
source ../.env

# Extract hostname from URL
ENDPOINT_HOST="crunchda-solanam-d159.mainnet.rpcpool.com:443"
TOKEN="$TOKEN_OLDFAITHFUL"

# Target transaction details
TARGET_SLOT=391516702
START_SLOT=$((TARGET_SLOT - 5))
END_SLOT=$((TARGET_SLOT + 5))
COORDINATOR_PROGRAM="CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"

echo "Testing Old Faithful with Coordinator Program Filter"
echo "====================================================="
echo "Endpoint: $ENDPOINT_HOST"
echo "Slot range: $START_SLOT to $END_SLOT"
echo "Program: $COORDINATOR_PROGRAM"
echo ""

# Query with filters
echo "Querying transactions..."
echo "------------------------"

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
  OldFaithful.OldFaithful/StreamTransactions

echo ""
echo "Test completed!"
