"""
Staker (delegator) strategy implementations.
"""
from .base import StakerStrategy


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
