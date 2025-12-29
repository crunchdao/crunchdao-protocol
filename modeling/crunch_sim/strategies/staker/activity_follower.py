"""
Activity Follower staker strategy - prefers coordinators with recent checkpoints.

This strategy respects the 1-epoch unstaking cooldown.
"""
from ..base import StakerStrategy


class ActivityFollower(StakerStrategy):
    """
    Staker that follows coordinators with recent checkpoint activity.

    Respects 1-epoch unstaking cooldown when rebalancing.

    Parameters:
    - stake_amount: int - Amount to stake
    - start_epoch: int - Epoch to start staking
    - rebalance_frequency: int - How often to check and rebalance (in epochs)
    - activity_lookback: int - How many epochs to look back for activity (default: 6)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        self.staker_pk = staker_pk
        self.coordinators = coordinators

        # Parameters
        self.stake_amount = self.params.get('stake_amount', 100_000)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.rebalance_frequency = self.params.get('rebalance_frequency', 5)
        self.activity_lookback = self.params.get('activity_lookback', 6)

        # State
        self.current_coordinator_idx = None
        self.last_rebalance_epoch = -1
        self.pending_reallocation = None  # {from_idx, to_idx, amount, unstake_epoch}

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        # Not started yet
        if epoch < self.start_epoch:
            return

        # Get engine reference to track checkpoints
        engine = context.get('engine')
        if engine is None:
            # Fallback to lazy staker behavior
            if self.current_coordinator_idx is None:
                self.current_coordinator_idx = 0
                coord = coordinators[0]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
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
                self.last_rebalance_epoch = epoch
                self._clear_cooldown(self.pending_reallocation['from_idx'])
                self.pending_reallocation = None
            else:
                # Still in cooldown - skip this epoch
                return

        # Initial staking
        if self.current_coordinator_idx is None:
            best_idx = self._find_most_active_coordinator(epoch, engine, coordinators)
            if best_idx is not None:
                coord = coordinators[best_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                self.current_coordinator_idx = best_idx
                self.last_rebalance_epoch = epoch
            return

        # Check if it's time to rebalance
        if epoch - self.last_rebalance_epoch >= self.rebalance_frequency:
            best_idx = self._find_most_active_coordinator(epoch, engine, coordinators)

            # Move to more active coordinator if found
            if best_idx is not None and best_idx != self.current_coordinator_idx:
                current_coord = coordinators[self.current_coordinator_idx]

                # Start unstaking process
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

    def _find_most_active_coordinator(self, epoch: int, engine, coordinators: list) -> int:
        """Find coordinator with most recent checkpoint activity."""
        best_idx = None
        best_score = -1

        # Count checkpoints per coordinator in recent epochs
        for i, coord in enumerate(coordinators):
            idx = coord['index']

            # Count checkpoints in lookback window
            recent_checkpoints = 0
            for checkpoint in engine.emission_checkpoints:
                if checkpoint.coordinator_index == idx:
                    # Check if checkpoint is in recent window
                    if checkpoint.epoch >= epoch - self.activity_lookback and checkpoint.epoch <= epoch:
                        recent_checkpoints += 1

            # Score is number of recent checkpoints
            score = recent_checkpoints

            if score > best_score:
                best_score = score
                best_idx = i

        # If no one has checkpoints, pick based on fund balance (potential for checkpoints)
        if best_score == 0:
            for i, coord in enumerate(coordinators):
                idx = coord['index']
                budget = engine.pool.get_fund_budget(idx)
                score = budget.crunch_balance  # More crunch balance = more potential

                if score > best_score:
                    best_score = score
                    best_idx = i

        return best_idx
