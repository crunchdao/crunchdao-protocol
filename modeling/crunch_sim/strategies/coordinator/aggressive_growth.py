"""
Aggressive growth coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class AggressiveGrowth(CoordinatorStrategy):
    """
    Aggressively builds self-stake to reach target as quickly as possible.

    Parameters:
    - target_self_stake: int - Target self-stake amount
    - growth_rate: float - Weekly stake increase as % of current stake (e.g., 0.1 = 10%)
    - start_epoch: int - Epoch to start staking (default: 0)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Track total self-stake
        self.current_self_stake = 0

        # Parameters
        self.target = self.params.get('target_self_stake', 1_000_000)
        self.growth_rate = self.params.get('growth_rate', 0.10)
        self.start_epoch = self.params.get('start_epoch', 0)

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        if epoch < self.start_epoch:
            return

        if self.current_self_stake >= self.target:
            return  # Already at target

        # Calculate next stake amount
        if self.current_self_stake == 0:
            # Initial stake
            next_stake = self.params.get('initial_stake', 100_000)
        else:
            # Grow by growth_rate
            next_stake = int(self.current_self_stake * self.growth_rate)

        # Don't overshoot target
        if self.current_self_stake + next_stake > self.target:
            next_stake = self.target - self.current_self_stake

        if next_stake > 0:
            pool.add_delegation(self.coordinator_pk, self.stake_account, next_stake)
            self.current_self_stake += next_stake
