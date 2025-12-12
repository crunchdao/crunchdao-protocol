"""
Static configuration coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class StaticConfig(CoordinatorStrategy):
    """
    Simple strategy that just sets up initial self-stake and does nothing else.

    Parameters:
    - initial_self_stake: int - Amount to self-stake at start
    - start_epoch: int - Epoch to stake (default: 0)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Parameters
        self.initial_stake = self.params.get('initial_self_stake', 100_000)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.has_staked = False

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        if epoch >= self.start_epoch and not self.has_staked:
            if self.initial_stake > 0:
                pool.add_delegation(self.coordinator_pk, self.stake_account, self.initial_stake)
                self.has_staked = True
