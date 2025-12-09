"""
Follow the leader staker strategy.
"""
from ..base import StakerStrategy


class FollowTheLeader(StakerStrategy):
    """
    Small stakers that follow the coordinator with best performance/returns.

    Parameters:
    - stake_per_staker: int - Amount each staker stakes
    - update_frequency: int - Epochs between checking leaders
    - start_epoch: int - Epoch to start staking (default: 0)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.stake_amount = self.params.get('stake_per_staker', 50_000)
        self.update_frequency = self.params.get('update_frequency', 7)  # Weekly
        self.start_epoch = self.params.get('start_epoch', 0)

        # State
        self.current_coordinator_idx = None
        self.has_staked = False

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        # Check if it's time to evaluate
        if epoch == self.start_epoch or (epoch - self.start_epoch) % self.update_frequency == 0:
            # Find coordinator with highest effective stake (proxy for attractiveness)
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

            # Stake with the leader
            if not self.has_staked:
                coord = coordinators[best_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                self.current_coordinator_idx = best_idx
                self.has_staked = True
            else:
                # Track if we would switch (need remove_delegation for actual switch)
                if best_idx != self.current_coordinator_idx:
                    self.context['would_switch_to'] = best_idx
