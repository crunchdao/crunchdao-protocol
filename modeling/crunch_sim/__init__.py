"""
CrunchDAO Protocol Simulation Package

This package provides simulation tools for modeling CrunchDAO's coordinator pool
and tokenomics system.
"""

from .engine import SimulationEngine
from .plotting_utils import (
    plot_simulation_results,
    plot_stake_composition,
    plot_comparative_metrics,
    plot_emission_checkpoints,
    print_summary_stats,
)

__all__ = [
    "SimulationEngine",
    "plot_simulation_results",
    "plot_stake_composition",
    "plot_comparative_metrics",
    "plot_emission_checkpoints",
    "print_summary_stats",
]

__version__ = "0.1.0"
