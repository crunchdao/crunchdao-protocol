#!/bin/bash

# Upload program IDLs to local validator
# This script uploads the IDLs for coordinator, staking, and coordinator_pool programs
# use this when you run tests then detach the validator and updload the IDLs 
# to more easily read the account data

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
IDL_DIR="$PROJECT_ROOT/target/idl"

echo "Uploading program IDLs to local validator..."
echo ""

# Coordinator program
echo "📦 Uploading coordinator IDL..."
anchor idl init \
  --filepath "$IDL_DIR/coordinator.json" \
  CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN
echo ""

# Staking program
echo "📦 Uploading staking IDL..."
anchor idl init \
  --filepath "$IDL_DIR/staking.json" \
  H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc
echo ""

# Coordinator pool program
echo "📦 Uploading coordinator_pool IDL..."
anchor idl init \
  --filepath "$IDL_DIR/coordinator_pool.json" \
  EPub1ykNBPdYLSDfb8RV6iZ8EYFMvVs5fBvaWiCgdRnS
echo ""

echo "✅ All IDLs uploaded successfully!"
