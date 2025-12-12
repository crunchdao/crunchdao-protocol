"""
Delegation matching coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class DelegationMatcher(CoordinatorStrategy):
    """
    Conservative strategy that precisely matches self-stake to delegated stake.

    Maintains SS = DS for perfect efficiency.
    Never wastes capital on ineffective self-stake.

    Parameters:
    - max_self_stake: int - Maximum self-stake limit
    - update_frequency: int - Epochs between adjustments (default: 1)
    - start_epoch: int - Epoch to start staking (default: 0)
    - tolerance: float - Allow SS to drift from DS by this % (default: 0.05)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Track total self-stake
        self.current_self_stake = 0

        # Parameters
        self.max_stake = self.params.get('max_self_stake', 1_000_000)
        self.update_frequency = self.params.get('update_frequency', 1)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.tolerance = self.params.get('tolerance', 0.05)

        # Initial minimum stake
        self.initial_stake = self.params.get('initial_self_stake', 50_000)

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        if epoch < self.start_epoch:
            return

        # Initial stake
        if self.current_self_stake == 0:
            pool.add_delegation(self.coordinator_pk, self.stake_account, self.initial_stake)
            self.current_self_stake = self.initial_stake
            return

        # Periodic adjustment
        if (epoch - self.start_epoch) % self.update_frequency != 0:
            return

        # Get current delegated stake
        delegated_state = pool.get_delegation_state(self.coordinator_idx)
        current_ds = delegated_state.total_delegation

        if current_ds == 0:
            return  # No delegation yet

        # Target: SS = DS (capped at max_stake)
        target_ss = min(self.max_stake, current_ds)

        # Check if we're within tolerance
        if current_ds > 0:
            ratio = self.current_self_stake / current_ds
            if abs(ratio - 1.0) <= self.tolerance:
                return  # Close enough to optimal

        # Calculate adjustment needed
        delta = target_ss - self.current_self_stake

        if delta > 0:
            # Need to add stake
            pool.add_delegation(self.coordinator_pk, self.stake_account, delta)
            self.current_self_stake += delta
        # Note: Removing stake would need remove_delegation
