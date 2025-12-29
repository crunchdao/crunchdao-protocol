"""
New Coordinator Supporter staker strategy.

This strategy helps new coordinators that are below the minimum active stake
threshold by providing delegated stake to help them reach activation levels.
"""
from ..base import StakerStrategy


class NewCoordinatorSupporter(StakerStrategy):
    """
    Staker that supports new/under-staked coordinators below activation threshold.

    KEY FEATURES:
    - Filters coordinators below min_active_stake threshold
    - Stakes to help them reach minimum required levels
    - Can rotate between multiple under-staked coordinators
    - Prioritizes based on configurable strategy (newest, closest to threshold, best APR)

    Parameters:
    - stake_amount: int - Amount to stake per coordinator
    - min_active_stake: int - Minimum active stake threshold (default: 50000)
    - selection_strategy: str - How to pick coordinator: 'newest', 'closest_to_threshold', 'best_apr' (default: 'newest')
    - rotation_frequency: int - Epochs between rotations (0 = no rotation, default: 0)
    - start_epoch: int - Epoch to start staking (default: 0)
    - support_multiple: bool - Whether to support multiple coordinators simultaneously (default: False)
    - max_coordinators: int - Max number of coordinators to support simultaneously (default: 1)
    """

    def on_init(self, pool, staker_pk: str, coordinators: list):
        # Parameters
        self.stake_amount = self.params.get('stake_amount', 100_000)
        self.min_active_stake = self.params.get('min_active_stake', 50_000)
        self.selection_strategy = self.params.get('selection_strategy', 'newest')
        self.rotation_frequency = self.params.get('rotation_frequency', 0)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.support_multiple = self.params.get('support_multiple', False)
        self.max_coordinators = self.params.get('max_coordinators', 1)

        # Per-staker state (use staker_pk as key since strategy instance is shared)
        if not hasattr(self, 'staker_states'):
            self.staker_states = {}

        self.staker_states[staker_pk] = {
            'supported_coordinator_idxs': [],
            'has_staked': False,
            'pending_reallocations': []
        }

    def on_epoch(self, epoch: int, pool, staker_pk: str, coordinators: list, context: dict):
        if epoch < self.start_epoch:
            return

        max_effective_stake = context.get('max_effective_stake', 1_000_000)

        # Get per-staker state
        state = self.staker_states[staker_pk]

        # Handle pending reallocations (funds in cooldown)
        completed_reallocations = []
        for realloc in state['pending_reallocations']:
            if self._can_reallocate_from(realloc['from_idx'], epoch):
                # Cooldown complete - execute reallocation
                to_coord = coordinators[realloc['to_idx']]
                pool.add_delegation(
                    to_coord['pubkey'],
                    staker_pk,
                    realloc['amount']
                )

                # Update state
                if realloc['from_idx'] in state["supported_coordinator_idxs"]:
                    state["supported_coordinator_idxs"].remove(realloc['from_idx'])
                if realloc['to_idx'] not in state["supported_coordinator_idxs"]:
                    state["supported_coordinator_idxs"].append(realloc['to_idx'])

                self._clear_cooldown(realloc['from_idx'])
                completed_reallocations.append(realloc)

        # Remove completed reallocations
        for realloc in completed_reallocations:
            state["pending_reallocations"].remove(realloc)

        # If we have pending reallocations, wait for them to complete
        if state["pending_reallocations"]:
            return

        # Initial stake - find eligible coordinators
        if not state["has_staked"]:
            eligible_coordinators = self._get_eligible_coordinators(pool, coordinators, max_effective_stake, epoch)

            num_to_support = self.max_coordinators if self.support_multiple else 1

            # Rotate the eligible list based on staker_pk to distribute support across different coordinators
            # This prevents all stakers from picking the same coordinator
            if eligible_coordinators:
                staker_offset = hash(staker_pk) % len(eligible_coordinators)
                eligible_coordinators = eligible_coordinators[staker_offset:] + eligible_coordinators[:staker_offset]

            coordinators_to_support = eligible_coordinators[:num_to_support]

            for coord_idx in coordinators_to_support:
                coord = coordinators[coord_idx]
                pool.add_delegation(coord['pubkey'], staker_pk, self.stake_amount)
                state["supported_coordinator_idxs"].append(coord_idx)

            if coordinators_to_support:
                state["has_staked"] = True
            return

        # Periodic rotation check (if enabled)
        if self.rotation_frequency > 0 and (epoch - self.start_epoch) % self.rotation_frequency == 0:
            self._rotate_support(pool, coordinators, staker_pk, state, max_effective_stake, epoch)

    def _get_eligible_coordinators(self, pool, coordinators: list, max_effective_stake: int, epoch: int) -> list:
        """
        Get list of coordinators below minimum active stake threshold.

        Returns:
            List of coordinator indices, sorted by selection strategy
        """
        eligible = []

        for i, coord in enumerate(coordinators):
            coord_idx = coord['index']

            # Calculate effective stake
            effective_stake = pool.calculate_coordinator_effective_stake(coord_idx, max_effective_stake)

            # Check if below threshold
            if effective_stake < self.min_active_stake:
                eligible.append({
                    'index': i,
                    'coord_idx': coord_idx,
                    'effective_stake': effective_stake,
                    'gap_to_threshold': self.min_active_stake - effective_stake,
                    'coord': coord
                })

        # Sort by selection strategy
        if self.selection_strategy == 'newest':
            # Newest coordinators have highest index
            eligible.sort(key=lambda x: x['coord_idx'], reverse=True)
        elif self.selection_strategy == 'closest_to_threshold':
            # Coordinators closest to reaching threshold (smallest gap)
            eligible.sort(key=lambda x: x['gap_to_threshold'])
        elif self.selection_strategy == 'best_apr':
            # Best potential APR among eligible
            for coord_info in eligible:
                coord_info['apr'] = self._get_coordinator_delegator_apr(
                    pool, coord_info['coord_idx'], epoch
                )
            eligible.sort(key=lambda x: x.get('apr', 0.0), reverse=True)
        elif self.selection_strategy == 'furthest_from_threshold':
            # Coordinators furthest from threshold (largest gap) - need most help
            eligible.sort(key=lambda x: x['gap_to_threshold'], reverse=True)

        return [coord_info['index'] for coord_info in eligible]

    def _rotate_support(self, pool, coordinators: list, staker_pk: str, state: dict, max_effective_stake: int, epoch: int):
        """
        Check if we should rotate support to different under-staked coordinators.
        """
        # Get current eligible coordinators
        eligible_coordinators = self._get_eligible_coordinators(pool, coordinators, max_effective_stake, epoch)

        # Check each currently supported coordinator
        for supported_idx in list(state["supported_coordinator_idxs"]):
            coord_idx = coordinators[supported_idx]['index']
            effective_stake = pool.calculate_coordinator_effective_stake(coord_idx, max_effective_stake)

            # Check if coordinator has reached threshold or is no longer eligible
            should_rotate = False
            rotation_reason = None

            if effective_stake >= self.min_active_stake:
                should_rotate = True
                rotation_reason = "reached_threshold"
            elif supported_idx not in eligible_coordinators and eligible_coordinators:
                # There are better candidates now
                should_rotate = True
                rotation_reason = "better_candidate"

            if should_rotate and eligible_coordinators:
                # Find best alternative that we're not already supporting
                for new_idx in eligible_coordinators:
                    if new_idx not in state["supported_coordinator_idxs"]:
                        # Start rotation
                        coord = coordinators[supported_idx]
                        pool.remove_delegation(
                            coord['pubkey'],
                            staker_pk,
                            self.stake_amount
                        )

                        self._track_unstake(supported_idx, self.stake_amount, epoch)

                        # Queue reallocation
                        state["pending_reallocations"].append({
                            'from_idx': supported_idx,
                            'to_idx': new_idx,
                            'amount': self.stake_amount,
                            'unstake_epoch': epoch
                        })

                        # Track for analysis
                        self.context['last_rotation_epoch'] = epoch
                        self.context['rotated_from'] = supported_idx
                        self.context['rotated_to'] = new_idx
                        self.context['rotation_reason'] = rotation_reason

                        break  # Only rotate one at a time

                # Only process one rotation per epoch
                break
