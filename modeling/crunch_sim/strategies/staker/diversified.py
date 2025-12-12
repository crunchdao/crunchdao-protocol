"""
Diversified staker strategy.
"""
from ..base import StakerStrategy


class Diversified(StakerStrategy):
    """
    Risk-averse staker that spreads stake across multiple coordinators.

    Parameters:
    - total_stake: int - Total amount to stake
    - allocation: dict - Map of coordinator_index -> percentage (e.g., {0: 0.4, 1: 0.6})
    - start_epoch: int - Epoch to start staking (default: 0)
    - rebalance_frequency: int - Epochs between rebalancing (0 = never)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.total_stake = self.params.get('total_stake', 500_000)
        self.allocation = self.params.get('allocation', {})  # e.g., {"0": 0.5, "1": 0.5}
        self.start_epoch = self.params.get('start_epoch', 0)
        self.rebalance_frequency = self.params.get('rebalance_frequency', 0)

        # Normalize allocation if not provided
        if not self.allocation:
            # Equal split across all coordinators
            n = len(coordinators)
            self.allocation = {str(i): 1.0 / n for i in range(n)}

        # State
        self.has_staked = False
        self.current_allocations = {}  # coordinator_idx -> amount

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        # Initial stake
        if not self.has_staked:
            for coord_idx_str, pct in self.allocation.items():
                coord_idx = int(coord_idx_str)
                if coord_idx >= len(coordinators):
                    continue

                amount = int(self.total_stake * pct)
                if amount > 0:
                    coord = coordinators[coord_idx]
                    pool.add_delegation(coord['pubkey'], staker_pk, amount)
                    self.current_allocations[coord_idx] = amount

            self.has_staked = True
            return

        # Rebalancing (would need remove_delegation in practice)
        if self.rebalance_frequency > 0 and epoch % self.rebalance_frequency == 0:
            # Could implement dynamic rebalancing based on performance
            pass
