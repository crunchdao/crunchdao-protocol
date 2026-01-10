#!/bin/bash
# Test basic Old Faithful StreamTransactions with slot range

# Load environment variables
source ../.env

# Extract hostname from URL (remove https:// and path)
ENDPOINT_HOST="crunchda-solanam-d159.mainnet.rpcpool.com:443"
TOKEN="$TOKEN_OLDFAITHFUL"

# Target transaction details
TARGET_SLOT=391516702
START_SLOT=$((TARGET_SLOT - 5))
END_SLOT=$((TARGET_SLOT + 5))

echo "Testing Old Faithful gRPC with grpcurl"
echo "======================================"
echo "Endpoint: $ENDPOINT_HOST"
echo "Token: ${TOKEN:0:10}..."
echo "Slot range: $START_SLOT to $END_SLOT"
echo ""

# Test 1: Basic query with slot range only
echo "Test 1: Basic slot range query"
echo "-------------------------------"

grpcurl \
  -proto old-faithful.proto \
  -H "x-token: $TOKEN" \
  -d "{\"start_slot\": $START_SLOT, \"end_slot\": $END_SLOT}" \
  "$ENDPOINT_HOST" \
  OldFaithful.OldFaithful/StreamTransactions

echo ""
echo "Test completed!"
