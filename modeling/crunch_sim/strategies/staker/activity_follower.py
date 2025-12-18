"""
Activity Follower staker strategy - prefers coordinators with recent checkpoints.
"""
from ..base import StakerStrategy


class ActivityFollower(StakerStrategy):
    """
    Staker that follows coordinators with recent checkpoint activity.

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
                new_coord = coordinators[best_idx]

                # Remove from current, add to new
                pool.remove_delegation(
                    current_coord['pubkey'],
                    staker_pk,
                    self.stake_amount
                )
                pool.add_delegation(new_coord['pubkey'], staker_pk, self.stake_amount)

                self.current_coordinator_idx = best_idx
                self.last_rebalance_epoch = epoch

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
