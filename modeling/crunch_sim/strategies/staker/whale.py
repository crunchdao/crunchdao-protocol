"""
Whale staker strategy.
"""
from ..base import StakerStrategy


class Whale(StakerStrategy):
    """
    Large staker that concentrates stake on one coordinator, occasionally rebalances.

    Parameters:
    - total_stake: int - Total amount to stake
    - rebalance_frequency: int - Epochs between rebalancing (0 = never)
    - start_epoch: int - Epoch to start staking (default: 0)
    - preferred_coordinator: int - Index of preferred coordinator (default: 0)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.total_stake = self.params.get('total_stake', 5_000_000)
        self.rebalance_frequency = self.params.get('rebalance_frequency', 0)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.preferred_coordinator_idx = self.params.get('preferred_coordinator', 0)

        # State
        self.current_delegation = None  # (coordinator_idx, amount)
        self.has_staked = False

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        # Initial stake
        if not self.has_staked:
            coord = coordinators[self.preferred_coordinator_idx]
            pool.add_delegation(coord['pubkey'], staker_pk, self.total_stake)
            self.current_delegation = (self.preferred_coordinator_idx, self.total_stake)
            self.has_staked = True
            return

        # Rebalancing logic
        if self.rebalance_frequency > 0 and epoch % self.rebalance_frequency == 0:
            # Find coordinator with highest effective stake (most attractive)
            best_idx = 0
            best_effective = 0

            for i, coord in enumerate(coordinators):
                effective = pool.calculate_coordinator_effective_stake(
                    coord['index'],
                    context.get('max_effective_stake', 100_000_000)
                )
                if effective > best_effective:
                    best_effective = effective
                    best_idx = i

            # Note: In reality, we'd need remove_delegation to rebalance
            # For now, we just track what we would do
            if best_idx != self.current_delegation[0]:
                self.context['would_rebalance_to'] = best_idx
