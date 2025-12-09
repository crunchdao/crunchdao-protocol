"""
Efficiency optimizer coordinator strategy.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class EfficiencyOptimizer(CoordinatorStrategy):
    """
    Advanced strategy that maximizes effective stake per capital deployed.

    Monitors:
    - Effective stake utilization
    - Capital efficiency (CES / total_stake)
    - Delegation trends

    Parameters:
    - target_ces: int - Target coordinator effective stake
    - max_self_stake: int - Maximum self-stake limit
    - start_epoch: int - Epoch to start staking (default: 0)
    - efficiency_target: float - Target efficiency ratio (default: 0.95)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Track total self-stake
        self.current_self_stake = 0

        # Parameters
        self.target_ces = self.params.get('target_ces', 2_000_000)
        self.max_stake = self.params.get('max_self_stake', 1_000_000)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.efficiency_target = self.params.get('efficiency_target', 0.95)

        # Initial stake
        self.initial_stake = self.params.get('initial_self_stake', 100_000)

    def calculate_metrics(self, pool, context: dict) -> dict:
        """Calculate current efficiency metrics."""
        # Get stakes
        self_del_state = pool.get_self_delegation_state(self.coordinator_idx)
        other_del_state = pool.get_delegation_state(self.coordinator_idx)

        ss = self_del_state.total_delegation
        ds = other_del_state.total_delegation
        total_stake = ss + ds

        # Calculate CES
        max_effective = context.get('max_effective_stake', 100_000_000)
        ces = min(max_effective, ds + min(ss, ds))

        # Calculate efficiency
        efficiency = ces / total_stake if total_stake > 0 else 0

        return {
            'self_stake': ss,
            'delegated_stake': ds,
            'total_stake': total_stake,
            'effective_stake': ces,
            'efficiency': efficiency,
            'wasted_stake': total_stake - ces,
        }

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        if epoch < self.start_epoch:
            return

        # Initial stake
        if self.current_self_stake == 0:
            pool.add_delegation(self.coordinator_pk, self.stake_account, self.initial_stake)
            self.current_self_stake = self.initial_stake
            return

        # Get current metrics
        metrics = self.calculate_metrics(pool, context)

        # If we're at target CES, stop
        if metrics['effective_stake'] >= self.target_ces:
            return

        # If efficiency is good and under target, grow self-stake
        if metrics['efficiency'] >= self.efficiency_target:
            # Room to grow - increase self-stake
            delegated_stake = metrics['delegated_stake']

            if delegated_stake > 0:
                # Optimal: match delegation
                target_ss = min(self.max_stake, delegated_stake)

                if self.current_self_stake < target_ss:
                    # Add 10% of the gap
                    delta = int((target_ss - self.current_self_stake) * 0.1)

                    if delta > 0:
                        pool.add_delegation(self.coordinator_pk, self.stake_account, delta)
                        self.current_self_stake += delta
        else:
            # Efficiency is poor - we're over-staked relative to delegation
            # In a real system, would reduce self-stake
            # For simulation, just hold and wait for more delegation
            pass
