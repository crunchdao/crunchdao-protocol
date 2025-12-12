"""
Cap-aware growth coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class CapAwareGrowth(CoordinatorStrategy):
    """
    Smart growth strategy that understands the CES formula and optimizes self-stake.

    Key insight: CES = min(CMES, DS + min(SS, DS))
    - Optimal self-stake = DS (delegated stake)
    - Any SS > DS is wasted (doesn't increase effective stake)

    Parameters:
    - target_self_stake: int - Maximum self-stake target
    - growth_rate: float - Weekly stake increase rate (default: 0.10)
    - start_epoch: int - Epoch to start staking (default: 0)
    - match_delegation: bool - Keep SS = DS for optimal efficiency (default: True)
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
        self.match_delegation = self.params.get('match_delegation', True)

    def calculate_optimal_self_stake(self, pool, context: dict) -> int:
        """
        Calculate optimal self-stake based on current delegation.

        Returns: min(target, current_DS) to maximize efficiency
        """
        # Get current delegated stake
        delegated_state = pool.get_delegation_state(self.coordinator_idx)
        current_ds = delegated_state.total_delegation

        if not self.match_delegation:
            # Just grow toward target
            return self.target

        # Optimal SS = DS (any more is wasted)
        # But cap at our target to avoid over-committing
        optimal_ss = min(self.target, current_ds)

        return optimal_ss

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        if epoch < self.start_epoch:
            return

        # Calculate optimal self-stake for current delegation
        optimal_ss = self.calculate_optimal_self_stake(pool, context)

        if self.current_self_stake >= optimal_ss:
            return  # Already at optimal

        # Calculate next stake amount
        if self.current_self_stake == 0:
            # Initial stake - start with minimum or 10% of optimal
            initial = self.params.get('initial_self_stake', 100_000)
            next_stake = max(initial, int(optimal_ss * 0.1))
        else:
            # Grow by growth_rate toward optimal
            next_stake = int(self.current_self_stake * self.growth_rate)

        # Don't overshoot optimal
        if self.current_self_stake + next_stake > optimal_ss:
            next_stake = optimal_ss - self.current_self_stake

        if next_stake > 0:
            pool.add_delegation(self.coordinator_pk, self.stake_account, next_stake)
            self.current_self_stake += next_stake

            # Track efficiency metrics
            delegated_state = pool.get_delegation_state(self.coordinator_idx)
            current_ds = delegated_state.total_delegation

            # Log efficiency (in context for analysis)
            if not hasattr(self, 'efficiency_log'):
                self.efficiency_log = []

            efficiency = self.current_self_stake / current_ds if current_ds > 0 else 0
            self.efficiency_log.append({
                'epoch': epoch,
                'self_stake': self.current_self_stake,
                'delegated_stake': current_ds,
                'efficiency_ratio': efficiency,  # Optimal = 1.0
            })
