"""
Lazy staker strategy.
"""
from ..base import StakerStrategy


class LazyStaker(StakerStrategy):
    """
    Staker that stakes once and never changes.

    Parameters:
    - stake_amount: int - Amount to stake
    - coordinator_index: int - Which coordinator to stake with
    - start_epoch: int - Epoch to start staking (default: 0)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.stake_amount = self.params.get('stake_amount', 100_000)
        self.coordinator_idx = self.params.get('coordinator_index', 0)
        self.start_epoch = self.params.get('start_epoch', 0)

        # State
        self.has_staked = False

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch >= self.start_epoch and not self.has_staked:
            if self.coordinator_idx < len(coordinators):
                coord = coordinators[self.coordinator_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                self.has_staked = True
