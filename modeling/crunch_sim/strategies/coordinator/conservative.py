"""
Conservative coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class Conservative(CoordinatorStrategy):
    """
    Builds self-stake slowly and steadily over time.

    Parameters:
    - target_self_stake: int - Target self-stake amount
    - epochs_to_target: int - Number of epochs to reach target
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
        self.target = self.params.get('target_self_stake', 500_000)
        self.epochs_to_target = self.params.get('epochs_to_target', 100)
        self.start_epoch = self.params.get('start_epoch', 0)

        # Calculate fixed increment per epoch
        self.increment_per_epoch = self.target // self.epochs_to_target

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        if epoch < self.start_epoch:
            return

        epochs_since_start = epoch - self.start_epoch

        if epochs_since_start >= self.epochs_to_target:
            return  # Already at target

        if self.current_self_stake >= self.target:
            return  # Already at target

        # Add fixed increment
        next_stake = min(self.increment_per_epoch, self.target - self.current_self_stake)

        if next_stake > 0:
            pool.add_delegation(self.coordinator_pk, self.stake_account, next_stake)
            self.current_self_stake += next_stake
