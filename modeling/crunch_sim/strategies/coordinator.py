"""
Coordinator strategy implementations.
"""
import crunch_modeling
from .base import CoordinatorStrategy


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


class MarketTimer(CoordinatorStrategy):
    """
    Adjusts self-stake based on total pool stake (market conditions).

    Parameters:
    - base_self_stake: int - Baseline self-stake amount
    - max_self_stake: int - Maximum self-stake amount
    - pool_stake_threshold_low: int - Below this, increase stake
    - pool_stake_threshold_high: int - Above this, hold/reduce stake
    - adjustment_rate: float - Rate to adjust stake (default: 0.05)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Track total self-stake
        self.current_self_stake = 0

        # Parameters
        self.base_stake = self.params.get('base_self_stake', 200_000)
        self.max_stake = self.params.get('max_self_stake', 1_000_000)
        self.threshold_low = self.params.get('pool_stake_threshold_low', 5_000_000)
        self.threshold_high = self.params.get('pool_stake_threshold_high', 20_000_000)
        self.adjustment_rate = self.params.get('adjustment_rate', 0.05)

        # Start with base stake
        if self.base_stake > 0:
            pool.add_delegation(self.coordinator_pk, self.stake_account, self.base_stake)
            self.current_self_stake = self.base_stake

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        # Calculate total pool stake across ALL coordinators
        # Sum up delegation state for all coordinators to gauge market conditions
        all_del_states = pool.get_all_delegation_states()
        all_self_del_states = pool.get_all_self_delegation_states()
        total_pool_stake = sum(
            del_state.total_delegation + self_del_state.total_delegation
            for del_state, self_del_state in zip(all_del_states, all_self_del_states)
        )

        # Determine target stake based on market conditions
        if total_pool_stake < self.threshold_low:
            # Low competition - increase stake to capture more rewards
            target = min(self.max_stake, self.current_self_stake * (1 + self.adjustment_rate))
        elif total_pool_stake > self.threshold_high:
            # High competition - maintain or reduce
            target = max(self.base_stake, self.current_self_stake * (1 - self.adjustment_rate / 2))
        else:
            # Medium competition - maintain
            target = self.current_self_stake

        # Calculate stake adjustment needed
        delta = int(target - self.current_self_stake)

        if delta > 0:
            # Need to add stake
            pool.add_delegation(self.coordinator_pk, self.stake_account, delta)
            self.current_self_stake += delta
        # Note: We don't remove stake in this simulation (would need remove_delegation)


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
