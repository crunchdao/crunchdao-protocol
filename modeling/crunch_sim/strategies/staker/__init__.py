"""
Staker (delegator) strategy implementations.
"""
from .whale import Whale
from .follow_the_leader import FollowTheLeader
from .diversified import Diversified
from .lazy_staker import LazyStaker
from .gradual_builder import GradualBuilder
from .apy_optimizer import APYOptimizer
from .smart_follow_the_leader import SmartFollowTheLeader
from .activity_follower import ActivityFollower
from .new_coordinator_supporter import NewCoordinatorSupporter

__all__ = [
    'Whale',
    'FollowTheLeader',
    'Diversified',
    'LazyStaker',
    'GradualBuilder',
    'APYOptimizer',
    'SmartFollowTheLeader',
    'ActivityFollower',
    'NewCoordinatorSupporter',
]
