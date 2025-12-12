"""
Market timing coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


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
