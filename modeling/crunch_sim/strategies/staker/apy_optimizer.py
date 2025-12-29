"""
APY optimizer staker strategy.

This strategy uses ACTUAL delegator emissions from the coordinator pool
to calculate APR and reallocates to maximize returns while respecting
the 1-epoch unstaking cooldown.
"""
from ..base import StakerStrategy


class APYOptimizer(StakerStrategy):
    """
    Smart staker that uses actual APR data and reallocates to maximize returns.

    KEY FEATURES:
    - Uses ACTUAL delegator emissions from coordinator pool events (not estimates)
    - Respects 1-epoch unstaking cooldown before reallocating funds
    - Tracks historical APR for analysis
    - Switches when APR drops below threshold or better alternative exists

    Parameters:
    - stake_amount: int - Amount to stake
    - update_frequency: int - Epochs between APR checks (default: 4)
    - start_epoch: int - Epoch to start staking (default: 0)
    - min_apr_threshold: float - Minimum acceptable APR% (default: 5.0)
    - min_apr_improvement: float - Min APR improvement to justify switch (default: 20.0%)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.stake_amount = self.params.get('stake_amount', 100_000)
        self.update_frequency = self.params.get('update_frequency', 4)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.min_apr_threshold = self.params.get('min_apr_threshold', 5.0)
        self.min_apr_improvement = self.params.get('min_apr_improvement', 20.0)  # Percentage

        # State
        self.current_coordinator_idx = None
        self.has_staked = False
        self.historical_aprs = {}  # coordinator_idx -> list of APRs
        self.pending_reallocation = None  # {from_idx, to_idx, amount, unstake_epoch}

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        # Handle pending reallocation (funds in cooldown)
        if self.pending_reallocation is not None:
            if self._can_reallocate_from(self.pending_reallocation['from_idx'], epoch):
                # Cooldown complete - execute reallocation
                to_coord = coordinators[self.pending_reallocation['to_idx']]
                pool.add_delegation(
                    to_coord['pubkey'],
                    staker_pk,
                    self.pending_reallocation['amount']
                )

                # Update state
                self.current_coordinator_idx = self.pending_reallocation['to_idx']
                self._clear_cooldown(self.pending_reallocation['from_idx'])
                self.pending_reallocation = None
            else:
                # Still in cooldown - skip this epoch
                return

        # Initial stake - pick best coordinator
        if not self.has_staked:
            best_idx = self._find_best_coordinator(pool, coordinators, epoch)
            if best_idx is not None:
                coord = coordinators[best_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                self.current_coordinator_idx = best_idx
                self.has_staked = True
            return

        # Periodic APR check and potential reallocation
        if (epoch - self.start_epoch) % self.update_frequency == 0:
            # Get current APR using actual emissions from pool
            current_apr = self._get_coordinator_delegator_apr(
                pool,
                self.current_coordinator_idx,
                epoch
            )

            # Track historical APR
            if self.current_coordinator_idx not in self.historical_aprs:
                self.historical_aprs[self.current_coordinator_idx] = []
            self.historical_aprs[self.current_coordinator_idx].append(current_apr)

            # Find best alternative
            best_idx = self._find_best_coordinator(pool, coordinators, epoch)
            if best_idx is None or best_idx == self.current_coordinator_idx:
                return

            best_apr = self._get_coordinator_delegator_apr(pool, best_idx, epoch)

            # Calculate APR improvement percentage
            apr_improvement = ((best_apr - current_apr) / current_apr * 100) if current_apr > 0 else 0

            # Switch if:
            # 1. Current APR below threshold, OR
            # 2. Alternative is significantly better (meets min improvement %)
            should_switch = (
                current_apr < self.min_apr_threshold or
                apr_improvement >= self.min_apr_improvement
            )

            if should_switch:
                # Start unstaking process
                current_coord = coordinators[self.current_coordinator_idx]

                pool.remove_delegation(
                    current_coord['pubkey'],
                    staker_pk,
                    self.stake_amount
                )

                # Track unstaking for cooldown enforcement
                self._track_unstake(self.current_coordinator_idx, self.stake_amount, epoch)

                # Queue reallocation for next epoch
                self.pending_reallocation = {
                    'from_idx': self.current_coordinator_idx,
                    'to_idx': best_idx,
                    'amount': self.stake_amount,
                    'unstake_epoch': epoch
                }

                # Track the switch for analysis
                self.context['last_switch_epoch'] = epoch
                self.context['switched_from'] = self.current_coordinator_idx
                self.context['switched_to'] = best_idx
                self.context['previous_apr'] = current_apr
                self.context['new_apr'] = best_apr
                self.context['apr_improvement'] = apr_improvement

    def _find_best_coordinator(self, pool, coordinators: list, epoch: int) -> int:
        """
        Find coordinator with best APR using ACTUAL emissions data.

        Args:
            pool: CoordinatorPool instance
            coordinators: List of coordinator info
            epoch: Current epoch

        Returns:
            Index of best coordinator, or None if none found
        """
        best_idx = None
        best_apr = 0.0

        for i, coord in enumerate(coordinators):
            apr = self._get_coordinator_delegator_apr(pool, coord['index'], epoch)

            if apr > best_apr:
                best_apr = apr
                best_idx = i

        return best_idx
