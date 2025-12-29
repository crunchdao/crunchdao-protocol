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

    IMPORTANT: Unstaking Cooldown
    - When stake is removed from a coordinator, it takes 1 epoch to become effective
    - The unstaked funds can only be reallocated starting from the NEXT epoch
    - This prevents instant reallocation and matches the protocol behavior
    """

    def __init__(self, params: Dict[str, Any]):
        """
        Initialize strategy with parameters from YAML config.

        Args:
            params: Dictionary of strategy-specific parameters
        """
        self.params = params
        self.context = {}  # Strategy-specific state

        # Cooldown tracking: {coordinator_index: epoch_when_available}
        # Funds unstaked from a coordinator at epoch N become available at epoch N+1
        self._unstake_cooldowns = {}  # coordinator_idx -> epoch when funds are available
        self._cooling_down_amounts = {}  # coordinator_idx -> amount in cooldown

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

    # ===== Cooldown Tracking Methods =====

    def _track_unstake(self, coordinator_idx: int, amount: int, current_epoch: int):
        """
        Track an unstake operation to enforce cooldown period.

        When funds are unstaked at epoch N, they become available for reallocation at epoch N+1.

        Args:
            coordinator_idx: Index of coordinator being unstaked from
            amount: Amount being unstaked
            current_epoch: Current epoch number
        """
        # Funds unstaked at epoch N become available at epoch N+1
        self._unstake_cooldowns[coordinator_idx] = current_epoch + 1
        self._cooling_down_amounts[coordinator_idx] = amount

    def _can_reallocate_from(self, coordinator_idx: int, current_epoch: int) -> bool:
        """
        Check if funds unstaked from a coordinator are available for reallocation.

        Args:
            coordinator_idx: Index of coordinator to check
            current_epoch: Current epoch number

        Returns:
            True if funds from this coordinator can be reallocated, False if in cooldown
        """
        if coordinator_idx not in self._unstake_cooldowns:
            return True  # No unstake tracked, funds are available

        available_epoch = self._unstake_cooldowns[coordinator_idx]
        return current_epoch >= available_epoch

    def _get_cooling_down_amount(self, coordinator_idx: int) -> int:
        """
        Get the amount currently in cooldown from a coordinator.

        Args:
            coordinator_idx: Index of coordinator

        Returns:
            Amount in cooldown, or 0 if no cooldown active
        """
        return self._cooling_down_amounts.get(coordinator_idx, 0)

    def _clear_cooldown(self, coordinator_idx: int):
        """
        Clear cooldown tracking for a coordinator (called after reallocation).

        Args:
            coordinator_idx: Index of coordinator
        """
        if coordinator_idx in self._unstake_cooldowns:
            del self._unstake_cooldowns[coordinator_idx]
        if coordinator_idx in self._cooling_down_amounts:
            del self._cooling_down_amounts[coordinator_idx]

    # ===== Helper Methods for APR Calculation =====

    def _get_coordinator_delegator_apr(
        self,
        pool,
        coordinator_idx: int,
        current_epoch: int
    ) -> float:
        """
        Get the ACTUAL delegator APR for a coordinator from the most recent event.

        This uses the real emissions data from the coordinator pool rather than estimating.

        Args:
            pool: CoordinatorPool instance
            coordinator_idx: Index of coordinator
            current_epoch: Current epoch number

        Returns:
            Delegator APR as a percentage (e.g., 52.5 for 52.5% APR), or 0.0 if no data available
        """
        if pool.num_events == 0:
            return 0.0

        # Get the most recent event
        event_index = pool.num_events - 1
        event = pool.get_event(event_index)
        coord_event_data = event.get_coordinator_event_data(coordinator_idx)

        # Get delegated stake
        delegation_state = pool.get_delegation_state(coordinator_idx)
        total_delegated = delegation_state.total_delegation

        if total_delegated == 0:
            return 0.0

        # Calculate delegator emission using FRAC_64
        FRAC_64 = 1_000_000_000
        delegator_emission = (total_delegated * coord_event_data.other_reward_ratio) / FRAC_64

        # Calculate APR: (emission / stake) * 52 weeks * 100
        delegator_reward_rate = delegator_emission / total_delegated
        delegator_apr = delegator_reward_rate * 52 * 100

        return delegator_apr
