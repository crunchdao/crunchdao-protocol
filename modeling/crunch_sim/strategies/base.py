"""
Base strategy classes for coordinator and staker behaviors.
"""
from abc import ABC, abstractmethod
from typing import Any, Dict, List


class CoordinatorStrategy(ABC):
    """
    Base class for coordinator strategies.

    Coordinators can implement custom logic for:
    - Managing their emission configuration
    - Building self-stake over time
    - Responding to market conditions
    """

    def __init__(self, params: Dict[str, Any]):
        """
        Initialize strategy with parameters from YAML config.

        Args:
            params: Dictionary of strategy-specific parameters
        """
        self.params = params
        self.context = {}  # Strategy-specific state

    @abstractmethod
    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        """
        Called once when simulation starts.

        Args:
            pool: CoordinatorPool instance
            coordinator_idx: Index of this coordinator in the pool
            coordinator_pk: Public key of this coordinator
        """
        pass

    @abstractmethod
    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: Dict[str, Any]):
        """
        Called every epoch to execute strategy logic.

        Args:
            epoch: Current epoch number
            pool: CoordinatorPool instance
            coordinator_idx: Index of this coordinator in the pool
            context: Global simulation context (season info, etc.)
        """
        pass

    def on_season_change(self, old_season: int, new_season: int, pool, coordinator_idx: int):
        """
        Optional callback when season changes.

        Args:
            old_season: Previous season number
            new_season: New season number
            pool: CoordinatorPool instance
            coordinator_idx: Index of this coordinator in the pool
        """
        pass


class StakerStrategy(ABC):
    """
    Base class for staker (delegator) strategies.

    Stakers can implement custom logic for:
    - Choosing which coordinators to delegate to
    - Rebalancing stake across coordinators
    - Responding to coordinator performance
    """

    def __init__(self, params: Dict[str, Any]):
        """
        Initialize strategy with parameters from YAML config.

        Args:
            params: Dictionary of strategy-specific parameters
        """
        self.params = params
        self.context = {}  # Strategy-specific state

    @abstractmethod
    def on_init(self, pool, staker_pk: str, coordinators: List[Dict[str, Any]]):
        """
        Called once when simulation starts.

        Args:
            pool: CoordinatorPool instance
            staker_pk: Public key of this staker
            coordinators: List of coordinator info dicts with keys:
                - 'pubkey': str
                - 'index': int
                - 'strategy': str
        """
        pass

    @abstractmethod
    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: List[Dict[str, Any]], context: Dict[str, Any]):
        """
        Called every epoch to execute strategy logic.

        Args:
            epoch: Current epoch number
            pool: CoordinatorPool instance
            staker_pk: Public key of this staker
            coordinators: List of coordinator info dicts
            context: Global simulation context
        """
        pass

    def on_season_change(self, old_season: int, new_season: int, pool, staker_pk: str):
        """
        Optional callback when season changes.

        Args:
            old_season: Previous season number
            new_season: New season number
            pool: CoordinatorPool instance
            staker_pk: Public key of this staker
        """
        pass
