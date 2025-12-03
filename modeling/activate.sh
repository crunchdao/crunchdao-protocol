#!/bin/bash
# Helper script to activate the virtual environment
# Usage: source activate.sh

if [ -d ".venv" ]; then
    source .venv/bin/activate
    echo "✓ Virtual environment activated"
    echo "Run 'deactivate' to exit the virtual environment"
else
    echo "❌ Virtual environment not found!"
    echo "Run './setup.sh' first to create the environment"
    exit 1
fi
