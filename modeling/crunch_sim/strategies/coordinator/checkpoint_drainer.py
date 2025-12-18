"""
Coordinator strategy that periodically creates emission checkpoints to drain crunch fund.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class CheckpointDrainer(CoordinatorStrategy):
    """
    Strategy that creates emission checkpoints to drain crunch fund balance.

    This simulates real usage of the tokenomics where coordinators distribute
    accumulated crunch funds to crunchers, compute providers, and data providers.

    The CrunchEmissionConfig specifies ABSOLUTE amounts to allocate per checkpoint.
    These amounts are drained from coordinator/staker emission buckets (at EPOCH_DRAIN_RATE).
    The checkpoint then distributes those amounts to participants based on percentages.

    Parameters:
    - initial_self_stake: int - Amount to self-stake at start (default: 100_000)
    - start_epoch: int - Epoch to start staking (default: 0)
    - checkpoint_frequency: int - How often to create checkpoints in epochs (default: 7)
    - checkpoint_start_epoch: int - When to start creating checkpoints (default: 14)
    - cruncher_emission_amount: int - Absolute tokens for crunchers per checkpoint (default: 1_000)
    - dataprovider_emission_amount: int - Absolute tokens for data providers per checkpoint (default: 200)
    - compute_provider_emission_amount: int - Absolute tokens for compute providers per checkpoint (default: 300)
    - crunch_pubkey: str - Pubkey for crunch token (default: auto-generated)
    - num_crunchers: int - Number of crunchers to distribute to (default: 5)
    - num_compute_providers: int - Number of compute providers (default: 1)
    - num_data_providers: int - Number of data providers (default: 1)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Staking parameters
        self.initial_stake = self.params.get('initial_self_stake', 100_000)
        self.start_epoch = self.params.get('start_epoch', 0)

        # Checkpoint parameters
        self.checkpoint_frequency = self.params.get('checkpoint_frequency', 7)
        self.checkpoint_start_epoch = self.params.get('checkpoint_start_epoch', 14)

        # Participant counts
        self.num_crunchers = self.params.get('num_crunchers', 5)
        self.num_compute_providers = self.params.get('num_compute_providers', 1)
        self.num_data_providers = self.params.get('num_data_providers', 1)

        # Emission configuration parameters
        # These are ABSOLUTE amounts drained per checkpoint from coordinator/staker emission buckets
        self.cruncher_emission_amount = self.params.get('cruncher_emission_amount', 1_000)
        self.dataprovider_emission_amount = self.params.get('dataprovider_emission_amount', 200)
        self.compute_provider_emission_amount = self.params.get('compute_provider_emission_amount', 300)

        # Crunch pubkey (auto-generate if not provided)
        if 'crunch_pubkey' in self.params:
            self.crunch_pubkey = self.params['crunch_pubkey']
        else:
            # Create valid base58 pubkey (base58 alphabet: 123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz)
            # Use coordinator index + padding with '1' (valid base58)
            self.crunch_pubkey = f"CRUNCH{coordinator_idx+1}{'1' * (38 - len(str(coordinator_idx+1)))}"  # 44 chars total

        self.has_staked = False

        # Set up crunch emission configuration
        # These amounts will be drained from coordinator/staker emission buckets at EPOCH_DRAIN_RATE
        crunch_config = crunch_modeling.CrunchEmissionConfig(
            cruncher_emission_amount=self.cruncher_emission_amount,
            dataprovider_emission_amount=self.dataprovider_emission_amount,
            compute_provider_emission_amount=self.compute_provider_emission_amount,
            crunch=self.crunch_pubkey
        )
        pool.add_crunch_fund_config(coordinator_idx, crunch_config)

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        # Initial stake
        if epoch >= self.start_epoch and not self.has_staked:
            if self.initial_stake > 0:
                pool.add_delegation(self.coordinator_pk, self.stake_account, self.initial_stake)
                self.has_staked = True

        # Create emission checkpoints periodically
        if epoch >= self.checkpoint_start_epoch and (epoch - self.checkpoint_start_epoch) % self.checkpoint_frequency == 0:
            try:
                # IMPORTANT: Checkpoint rewards are PERCENTAGES (in frac64 format)
                # They should sum to 100% (10_000_000) within each category
                # The actual amounts drained come from CrunchEmissionConfig
                FRAC64_100_PERCENT = 10_000_000

                # Prepare crunchers as (cruncher_index, reward_pct) tuples
                # Distribute 100% equally among crunchers
                if self.num_crunchers > 0:
                    cruncher_pct = FRAC64_100_PERCENT // self.num_crunchers
                    scaled_crunchers = [
                        (i, cruncher_pct)
                        for i in range(self.num_crunchers)
                    ]
                else:
                    scaled_crunchers = []

                # Prepare compute providers as (pubkey, reward_pct) tuples
                # Distribute 100% equally among compute providers
                if self.num_compute_providers > 0:
                    compute_pct = FRAC64_100_PERCENT // self.num_compute_providers
                    scaled_compute = [
                        (f"COMPUTE{coordinator_idx}{i:0>36}", compute_pct)
                        for i in range(self.num_compute_providers)
                    ]
                else:
                    scaled_compute = []

                # Prepare data providers as (pubkey, reward_pct) tuples
                # Distribute 100% equally among data providers
                if self.num_data_providers > 0:
                    data_pct = FRAC64_100_PERCENT // self.num_data_providers
                    scaled_data = [
                        (f"DATAPROV{coordinator_idx}{i:0>35}", data_pct)
                        for i in range(self.num_data_providers)
                    ]
                else:
                    scaled_data = []

                # Write checkpoint to buffer
                # IMPORTANT: Use epoch+1 because advance_epoch processes checkpoints
                # for the NEXT epoch (the epoch being advanced to)
                if 'emission_checkpoints_buffer' in context:
                    buffer = context['emission_checkpoints_buffer']
                    buffer.add_checkpoint(
                        coordinator_idx,
                        self.crunch_pubkey,
                        epoch + 1,  # Next epoch, matches advance_epoch(current_epoch=epoch+1)
                        scaled_crunchers,
                        scaled_compute,
                        scaled_data
                    )

                    # Also store in engine for tracking/plotting
                    if 'engine' in context:
                        # Calculate total amount that will be drained based on CrunchEmissionConfig
                        total_amount = (
                            self.cruncher_emission_amount +
                            self.compute_provider_emission_amount +
                            self.dataprovider_emission_amount
                        )

                        # Convert percentages to actual token amounts for visualization
                        FRAC64_100_PERCENT = 10_000_000

                        cruncher_rewards = [
                            crunch_modeling.EmissionCheckpointParticipant(
                                f"cruncher_{i}",
                                int(self.cruncher_emission_amount * reward_pct / FRAC64_100_PERCENT)
                            )
                            for i, reward_pct in scaled_crunchers
                        ]

                        compute_rewards = [
                            crunch_modeling.EmissionCheckpointParticipant(
                                pubkey,
                                int(self.compute_provider_emission_amount * reward_pct / FRAC64_100_PERCENT)
                            )
                            for pubkey, reward_pct in scaled_compute
                        ]

                        data_rewards = [
                            crunch_modeling.EmissionCheckpointParticipant(
                                pubkey,
                                int(self.dataprovider_emission_amount * reward_pct / FRAC64_100_PERCENT)
                            )
                            for pubkey, reward_pct in scaled_data
                        ]

                        checkpoint = crunch_modeling.EmissionCheckpoint(
                            epoch + 1,  # Match the buffer checkpoint epoch
                            coordinator_idx,
                            total_amount,  # Total from CrunchEmissionConfig
                            cruncher_rewards,
                            compute_rewards,
                            data_rewards
                        )
                        context['engine'].emission_checkpoints.append(checkpoint)

            except Exception as e:
                print(f"Failed to create emission checkpoint for coordinator {coordinator_idx} at epoch {epoch}: {e}")
