#!/bin/bash

# Setup script for Git hooks
# This configures Git to use the .githooks directory instead of .git/hooks

set -e

echo "🔧 Setting up Git hooks..."

# Get the repository root directory
REPO_ROOT=$(git rev-parse --show-toplevel)

# Configure Git to use .githooks directory
git config core.hooksPath "$REPO_ROOT/.githooks"

echo "✅ Git hooks configured successfully!"
echo ""
echo "Git will now use hooks from: $REPO_ROOT/.githooks"
echo ""
echo "Available hooks:"
ls -1 "$REPO_ROOT/.githooks" | grep -v "\.sh$" | grep -v "README" || echo "  (none)"
