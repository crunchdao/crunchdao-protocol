#!/bin/bash
# Run integration tests only
# Usage:
#   ./run-tests.sh              # Run all integration tests
#   ./run-tests.sh undelegate   # Run specific test file
#   ./run-tests.sh -v           # Run with verbose output

set -e

# Build coordinator program with test-helpers feature
# This is required for test-only instructions like set_last_crunch
echo "Building coordinator program with test-helpers feature..."
(cd ../programs/coordinator && cargo build-sbf --features test-helpers) > /dev/null 2>&1

# Set BPF_OUT_DIR to find compiled .so files
export BPF_OUT_DIR=../target/deploy

if [ "$1" = "-v" ] || [ "$2" = "-v" ]; then
    NOCAPTURE="-- --nocapture"
else
    NOCAPTURE=""
fi

if [ -z "$1" ] || [ "$1" = "-v" ]; then
    echo "Running all integration tests..."
    cargo test --tests $NOCAPTURE
elif [ "$1" = "all" ]; then
    echo "Running all integration tests..."
    cargo test --tests $NOCAPTURE
else
    echo "Running integration test: $1..."
    cargo test --test "$1" $NOCAPTURE
fi
