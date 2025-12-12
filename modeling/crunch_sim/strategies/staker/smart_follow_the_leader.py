"""
Smart follow the leader staker strategy.
"""
from ..base import StakerStrategy


class SmartFollowTheLeader(StakerStrategy):
    """
    Enhanced FollowTheLeader that understands effective stake caps and dilution.

    Parameters:
    - stake_per_staker: int - Amount each staker stakes
    - update_frequency: int - Epochs between checking leaders
    - start_epoch: int - Epoch to start staking (default: 0)
    - consider_cap_utilization: bool - Avoid over-staked coordinators (default: True)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.stake_amount = self.params.get('stake_per_staker', 50_000)
        self.update_frequency = self.params.get('update_frequency', 4)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.consider_cap = self.params.get('consider_cap_utilization', True)

        # State
        self.current_coordinator_idx = None
        self.has_staked = False

    def calculate_utilization_score(self, pool, coordinator_idx: int, context: dict) -> float:
        """
        Calculate how efficiently a coordinator is using the effective stake cap.

        Returns 0-1, where 1.0 = perfectly utilized, 0.0 = at/over cap
        """
        max_effective = context.get('max_effective_stake', 100_000_000)

        # Get actual stakes
        self_del_state = pool.get_self_delegation_state(coordinator_idx)
        other_del_state = pool.get_delegation_state(coordinator_idx)

        self_stake = self_del_state.total_delegation
        delegated_stake = other_del_state.total_delegation
        total_stake = self_stake + delegated_stake

        # Calculate effective stake: CES = min(CMES, DS + min(SS, DS))
        effective_stake = min(max_effective, delegated_stake + min(self_stake, delegated_stake))

        if total_stake == 0:
            return 1.0  # New coordinator, full capacity

        # Utilization = what % of total stake is actually effective
        utilization = effective_stake / total_stake

        return utilization

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        # Check if it's time to evaluate
        if epoch == self.start_epoch or (epoch - self.start_epoch) % self.update_frequency == 0:
            best_idx = self._find_best_coordinator(pool, coordinators, context)

            # Initial stake
            if not self.has_staked and best_idx is not None:
                coord = coordinators[best_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                self.current_coordinator_idx = best_idx
                self.has_staked = True
            elif self.has_staked and best_idx != self.current_coordinator_idx:
                # Would switch (needs remove_delegation)
                self.context = getattr(self, 'context', {})
                self.context['would_switch_to'] = best_idx

    def _find_best_coordinator(self, pool, coordinators: list, context: dict) -> int:
        """Find coordinator with best combination of effective stake and utilization."""
        best_idx = None
        best_score = 0.0

        for i, coord in enumerate(coordinators):
            # Get effective stake (shows attractiveness/emissions)
            max_effective = context.get('max_effective_stake', 100_000_000)
            effective = pool.calculate_coordinator_effective_stake(coord['index'], max_effective)

            # Get utilization score (shows if there's room for more stake)
            utilization = self.calculate_utilization_score(pool, coord['index'], context)

            if self.consider_cap:
                # Penalize coordinators at/over cap
                # High effective stake but low utilization = diluted returns
                score = effective * (utilization ** 2)  # Square utilization to heavily penalize low values
            else:
                # Just follow highest effective stake
                score = effective

            if score > best_score:
                best_score = score
                best_idx = i

        return best_idx
