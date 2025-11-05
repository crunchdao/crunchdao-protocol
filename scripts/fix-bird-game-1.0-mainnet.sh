#!/bin/bash

# Fix ClaimRecord Index Mismatches for bird-game-1.0 on Mainnet
# Generated from verification report: scripts/bird-game-1.0.crosscheck.mainnet.log

CRUNCH="bird-game-1.0"
NETWORK="mainnet"

echo "======================================"
echo "Fixing bird-game-1.0 Index Mismatches"
echo "Network: ${NETWORK}"
echo "Total mismatches to fix: 6"
echo "======================================"
echo ""

# Fix 1: List Index 245 -> Should be 245 (currently 273)
echo "[1/6] Fixing cruncher at index 245..."
echo "Cruncher: 8PqwMU77LmoJQjamRffkfepeEb9Xv6iKyALnaS9gNZgH"
echo "Current index: 273 -> Correct index: 245"
crunch-admin --url ${NETWORK} coordinator fix-claim-record-index \
  "${CRUNCH}" \
  "8PqwMU77LmoJQjamRffkfepeEb9Xv6iKyALnaS9gNZgH"
echo ""

# Fix 2: List Index 246 -> Should be 246 (currently 255)
echo "[2/6] Fixing cruncher at index 246..."
echo "Cruncher: 4mo9AmXxX3yjQY3Ua9fWurUcEoYFr16a3rKqqV9SeXVb"
echo "Current index: 255 -> Correct index: 246"
crunch-admin --url ${NETWORK} coordinator fix-claim-record-index \
  "${CRUNCH}" \
  "4mo9AmXxX3yjQY3Ua9fWurUcEoYFr16a3rKqqV9SeXVb"
echo ""

# Fix 3: List Index 248 -> Should be 248 (currently 268)
echo "[3/6] Fixing cruncher at index 248..."
echo "Cruncher: ApyE1wGn2fs8F8E8zEFfKuSwNfQAV92HNmLDGzXv7NLe"
echo "Current index: 268 -> Correct index: 248"
crunch-admin --url ${NETWORK} coordinator fix-claim-record-index \
  "${CRUNCH}" \
  "ApyE1wGn2fs8F8E8zEFfKuSwNfQAV92HNmLDGzXv7NLe"
echo ""

# Fix 4: List Index 250 -> Should be 250 (currently 262)
echo "[4/6] Fixing cruncher at index 250..."
echo "Cruncher: 43MJgBsEtbQCnRrzSv5oYVfXeL8yiDQYjP97RrdXPEZE"
echo "Current index: 262 -> Correct index: 250"
crunch-admin --url ${NETWORK} coordinator fix-claim-record-index \
  "${CRUNCH}" \
  "43MJgBsEtbQCnRrzSv5oYVfXeL8yiDQYjP97RrdXPEZE"
echo ""

# Fix 5: List Index 254 -> Should be 254 (currently 266)
echo "[5/6] Fixing cruncher at index 254..."
echo "Cruncher: yWefG3ys4PSKMJnZbkUt8seHguxHfusAGiCeLiPwn2G"
echo "Current index: 266 -> Correct index: 254"
crunch-admin --url ${NETWORK} coordinator fix-claim-record-index \
  "${CRUNCH}" \
  "yWefG3ys4PSKMJnZbkUt8seHguxHfusAGiCeLiPwn2G"
echo ""

# Fix 6: List Index 255 -> Should be 255 (currently 257)
echo "[6/6] Fixing cruncher at index 255..."
echo "Cruncher: 7Aim23RssMr1h3x6fUT159o2rHP3p2DFnkAXyq6jGyuA"
echo "Current index: 257 -> Correct index: 255"
crunch-admin --url ${NETWORK} coordinator fix-claim-record-index \
  "${CRUNCH}" \
  "7Aim23RssMr1h3x6fUT159o2rHP3p2DFnkAXyq6jGyuA"
echo ""

echo "======================================"
echo "All fixes completed!"
echo "======================================"
echo ""
echo "Next steps:"
echo "1. Verify the fixes:"
echo "   node scripts/verify-crunch.js bird-game-1.0 scripts/bird-game-1.0.crosscheck.mainnet.FIXED.log mainnet"
echo ""
echo "2. Check the verification report for 0 mismatches"
echo ""
