"""
Gradual builder staker strategy.
"""
from ..base import StakerStrategy


class GradualBuilder(StakerStrategy):
    """
    Staker that builds stake gradually over time.

    Parameters:
    - target_stake: int - Target total stake
    - epochs_to_target: int - Number of epochs to reach target
    - coordinator_index: int - Which coordinator to stake with
    - start_epoch: int - Epoch to start staking (default: 0)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.target_stake = self.params.get('target_stake', 500_000)
        self.epochs_to_target = self.params.get('epochs_to_target', 50)
        self.coordinator_idx = self.params.get('coordinator_index', 0)
        self.start_epoch = self.params.get('start_epoch', 0)

        # State
        self.current_stake = 0
        self.increment_per_epoch = self.target_stake // self.epochs_to_target

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        epochs_since_start = epoch - self.start_epoch

        if epochs_since_start >= self.epochs_to_target:
            return  # Already at target

        if self.current_stake >= self.target_stake:
            return  # Already at target

        # Add increment
        next_stake = min(self.increment_per_epoch, self.target_stake - self.current_stake)

        if next_stake > 0 and self.coordinator_idx < len(coordinators):
            coord = coordinators[self.coordinator_idx]
            pool.add_delegation(coord['pubkey'], staker_pk, next_stake)
            self.current_stake += next_stake
