"""
CrunchDAO Protocol CLI Python Extensions

This package provides Python-based extensions for the CrunchDAO Protocol CLI.
Extensions are automatically discovered by the main `crunch` CLI when installed.

Usage:
    pip install crunch-cli

This installs the following extensions:
    crunch simulate  - Run tokenomics simulations
    crunch analyze   - Analyze protocol data
    crunch model     - Model management utilities
"""

__version__ = "0.1.0"
__author__ = "CrunchDAO"

from .config import CrunchConfig, get_config
from .output import console, print_json, print_table, print_yaml

__all__ = [
    "__version__",
    "CrunchConfig",
    "get_config",
    "console",
    "print_json",
    "print_table",
    "print_yaml",
]
