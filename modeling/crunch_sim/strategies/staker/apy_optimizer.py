"""
APY optimizer staker strategy.
"""
from ..base import StakerStrategy


class APYOptimizer(StakerStrategy):
    """
    Smart staker that calculates actual APY and reallocates to maximize returns.

    Understands:
    - Effective stake caps (max_effective_stake)
    - Dilution when coordinator is over-staked
    - Actual delegator emissions vs total delegated stake

    Parameters:
    - stake_amount: int - Amount to stake
    - update_frequency: int - Epochs between APY checks (default: 4)
    - start_epoch: int - Epoch to start staking (default: 0)
    - min_apy_threshold: float - Minimum acceptable APY% (default: 5.0)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.stake_amount = self.params.get('stake_amount', 100_000)
        self.update_frequency = self.params.get('update_frequency', 4)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.min_apy_threshold = self.params.get('min_apy_threshold', 5.0)

        # State
        self.current_coordinator_idx = None
        self.has_staked = False
        self.historical_apys = {}  # coordinator_idx -> list of APYs

    def calculate_coordinator_apy(self, pool, coordinator_idx: int, coord_pubkey: str,
                                  context: dict) -> float:
        """
        Calculate estimated APY for a coordinator.

        APY = (annual_delegator_emissions / total_delegated_stake) * 100
        """
        # Get delegation states
        delegated_state = pool.get_delegation_state(coordinator_idx)
        total_delegated = delegated_state.total_delegation

        if total_delegated == 0:
            return 0.0

        # Get effective stake (what actually earns emissions)
        max_effective = context.get('max_effective_stake', 100_000_000)
        effective_stake = pool.calculate_coordinator_effective_stake(coordinator_idx, max_effective)

        # Get total effective stake across all coordinators
        total_effective = 0
        for i, coord in enumerate(self.coordinators):
            coord_effective = pool.calculate_coordinator_effective_stake(
                coord['index'],
                max_effective
            )
            total_effective += coord_effective

        if total_effective == 0:
            return 0.0

        # Estimate coordinator's share of emissions
        base_emission = context.get('emission', 1_000_000)
        coordinator_emission_share = (effective_stake / total_effective) * base_emission

        # Assume 50% goes to delegators (staker_fund_percentage)
        # And 50% of that is unlocked immediately (50% locked)
        delegator_emission = coordinator_emission_share * 0.50 * 0.50

        # Calculate weekly APY
        weekly_return = (delegator_emission / total_delegated) * 100

        # Annualize (52 weeks)
        annual_apy = weekly_return * 52

        return annual_apy

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        # Initial stake - pick best coordinator
        if not self.has_staked:
            best_idx = self._find_best_coordinator(pool, coordinators, context)
            if best_idx is not None:
                coord = coordinators[best_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                self.current_coordinator_idx = best_idx
                self.has_staked = True
            return

        # Periodic APY check and reallocation
        if (epoch - self.start_epoch) % self.update_frequency == 0:
            current_apy = self.calculate_coordinator_apy(
                pool,
                self.current_coordinator_idx,
                coordinators[self.current_coordinator_idx]['pubkey'],
                context
            )

            # Track historical APY
            if self.current_coordinator_idx not in self.historical_apys:
                self.historical_apys[self.current_coordinator_idx] = []
            self.historical_apys[self.current_coordinator_idx].append(current_apy)

            # Find best alternative
            best_idx = self._find_best_coordinator(pool, coordinators, context)
            if best_idx is None:
                return

            best_apy = self.calculate_coordinator_apy(
                pool,
                best_idx,
                coordinators[best_idx]['pubkey'],
                context
            )

            # Switch if:
            # 1. Current APY below threshold, OR
            # 2. Alternative is significantly better (>20% improvement)
            should_switch = (
                current_apy < self.min_apy_threshold or
                (best_apy > current_apy * 1.2 and best_idx != self.current_coordinator_idx)
            )

            if should_switch and best_idx != self.current_coordinator_idx:
                # Move stake from current to best coordinator
                current_coord = coordinators[self.current_coordinator_idx]
                new_coord = coordinators[best_idx]

                pool.remove_delegation(
                    current_coord['pubkey'],
                    staker_pk,
                    self.stake_amount
                )
                pool.add_delegation(new_coord['pubkey'], staker_pk, self.stake_amount)

                # Track the switch for analysis
                self.context = getattr(self, 'context', {})
                self.context['last_switch_epoch'] = epoch
                self.context['switched_from'] = self.current_coordinator_idx
                self.context['switched_to'] = best_idx
                self.context['previous_apy'] = current_apy
                self.context['new_apy'] = best_apy

                self.current_coordinator_idx = best_idx

    def _find_best_coordinator(self, pool, coordinators: list, context: dict) -> int:
        """Find coordinator with best APY."""
        best_idx = None
        best_apy = 0.0

        for i, coord in enumerate(coordinators):
            apy = self.calculate_coordinator_apy(pool, coord['index'], coord['pubkey'], context)

            if apy > best_apy:
                best_apy = apy
                best_idx = i

        return best_idx
