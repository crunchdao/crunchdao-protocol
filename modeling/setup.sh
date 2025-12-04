#!/bin/bash
# Setup script for CrunchDAO tokenomics modeling

set -e

echo "🚀 Setting up CrunchDAO Tokenomics Modeling..."

# Check for Python
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is required but not installed. Please install Python 3.8+"
    exit 1
fi

echo "✓ Python 3 found: $(python3 --version)"

# Check for Rust
if ! command -v cargo &> /dev/null; then
    echo "❌ Rust is required but not installed."
    echo "Install Rust with: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
    exit 1
fi

echo "✓ Rust found: $(rustc --version)"

# Create virtual environment if it doesn't exist
if [ ! -d ".venv" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv .venv
fi

# Activate virtual environment
echo "🔄 Activating virtual environment..."
source .venv/bin/activate

# Install/upgrade maturin in the venv
echo "📦 Installing maturin..."
pip install -U pip maturin

echo "✓ Maturin found: $(maturin --version)"

# Build and install in development mode
echo "🔨 Building Python package..."
# Set forward compatibility for newer Python versions
export PYO3_USE_ABI3_FORWARD_COMPATIBILITY=1
maturin develop --release

# Install optional dependencies
echo "📦 Installing optional dependencies (jupyter, pandas, matplotlib)..."
pip install jupyter pandas matplotlib numpy

echo ""
echo "✅ Setup complete!"
echo ""
echo "📝 Next steps:"
echo ""
echo "1. Activate the virtual environment (in a new terminal):"
echo "   source .venv/bin/activate"
echo ""
echo "2. Test the installation:"
echo "   python test_installation.py"
echo ""
echo "3. Start Jupyter notebook:"
echo "   jupyter notebook notebooks/tokenomics_simulation.ipynb"
echo ""
echo "💡 Tip: Always activate the venv before using crunch_modeling:"
echo "   source .venv/bin/activate"
