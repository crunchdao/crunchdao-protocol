"""
Strategy package for coordinators and stakers.
"""
from .base import CoordinatorStrategy, StakerStrategy

# Import all coordinator strategies
from .coordinator import (
    AggressiveGrowth,
    Conservative,
    MarketTimer,
    StaticConfig,
    CapAwareGrowth,
    DelegationMatcher,
    EfficiencyOptimizer,
)

# Import all staker strategies
from .staker import (
    Whale,
    FollowTheLeader,
    Diversified,
    LazyStaker,
    GradualBuilder,
    APYOptimizer,
    SmartFollowTheLeader,
)

__all__ = [
    # Base classes
    'CoordinatorStrategy',
    'StakerStrategy',
    # Coordinator strategies
    'AggressiveGrowth',
    'Conservative',
    'MarketTimer',
    'StaticConfig',
    'CapAwareGrowth',
    'DelegationMatcher',
    'EfficiencyOptimizer',
    # Staker strategies
    'Whale',
    'FollowTheLeader',
    'Diversified',
    'LazyStaker',
    'GradualBuilder',
    'APYOptimizer',
    'SmartFollowTheLeader',
]
