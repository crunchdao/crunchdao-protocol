use {
    super::event::{CoordinatorEventData, Event},
    crate::{
        constants::{MAX_COORDINATORS, MAX_CRUNCHES_PER_COORDINATOR, MAX_EVENTS},
        errors::CoordinatorPoolError,
        state::{
            emission_bucket,
            emission_checkpoint::EmissionCheckpointsBuffer,
            event::{CrunchRewards, CruncherReward, ProviderReward},
            fund_budget::FundBudget,
            season::Season,
        },
        utils::{
            types::{frac64, FRAC_64_MULTIPLIER},
            utils::ratio_scaled,
        },
    },
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
    staking::{
        constants::{STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
        state::{DynamicPositionArray, PositionState, TargetWithParameters},
        ID as STAKING_PROGRAM_ID,
    },
    std::{
        cmp::min,
        collections::HashMap,
        convert::{TryFrom, TryInto},
    },
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CoordinatorData {
    pub public_key: Pubkey,
    pub cap: u64,
}

// record of delegation state for an epoch
#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq, Default,
)]
#[repr(C)]
pub struct DelegationState {
    // total delegation at the beginning of the epoch
    pub total_delegation: u64,
    // amount of delegate/undelegate during the epoch
    // will take effect at the end of the epoch
    pub delta_delegation: i64,
}

pub struct EligibleDelegationData {
    pub self_delegation: u64,
    pub other_delegation: u64,
    pub self_eligible_delegation: u64,
    pub other_eligible_delegation: u64,
}

pub struct RewardRatios {
    pub self_reward_ratio: frac64,
    pub other_reward_ratio: frac64,
}

impl EligibleDelegationData {
    pub fn from_delegation_data(self_delegation: u64, other_delegation: u64) -> Self {
        let self_eligible_delegation = min(other_delegation, self_delegation);
        Self {
            self_delegation,
            other_delegation,
            self_eligible_delegation,
            other_eligible_delegation: other_delegation,
        }
    }

    pub fn get_reward_ratios(&self) -> Result<RewardRatios> {
        // 100% for all for now to keep things simple
        Ok(RewardRatios {
            self_reward_ratio: FRAC_64_MULTIPLIER,
            other_reward_ratio: FRAC_64_MULTIPLIER,
        })
    }

    pub fn get_total_eligible_delegation(&self) -> u64 {
        self.self_eligible_delegation + self.other_eligible_delegation
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CoordinatorCrunchEmissionConfig {
    pub cruncher_emission_amount: u64,
    pub dataprovider_emission_amount: u64,
    pub compute_provider_emission_amount: u64,
    pub crunch: Pubkey,
}

impl Default for CoordinatorCrunchEmissionConfig {
    fn default() -> Self {
        Self {
            cruncher_emission_amount: 0,
            dataprovider_emission_amount: 0,
            compute_provider_emission_amount: 0,
            crunch: Pubkey::default(),
        }
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CoordinatorEmissionConfig {
    pub coordinator_pct: u64,
    pub staker_pct: u64,
    pub crunch_fund_pct: u64,
}

impl Default for CoordinatorEmissionConfig {
    fn default() -> Self {
        Self {
            coordinator_pct: 500_000_000,
            staker_pct: 400_000_000,
            crunch_fund_pct: 100_000_000,
        }
    }
}

pub struct CrunchCheckpointsReceipt {
    pub coordinator_emission: u64,
    pub staker_emission: u64,
    pub crunch_funds_used: u64,
    pub data_provider_funds_used: u64,
    pub compute_provider_funds_used: u64,
}

pub struct AdvanceEpochParams<'a> {
    pub base_emission: u64,
    pub current_epoch: u64,
    pub season: Option<Season>,
    pub max_effective_stake: u64,
    pub coordinator_fund_pct: u64,
    pub staker_fund_pct: u64,
    pub coordinator_min_activation_selfstake: u64,
    pub coordinator_min_active_stake: u64,
    pub emission_checkpoints_buffer: &'a mut EmissionCheckpointsBuffer,
}

#[account(zero_copy)]
#[repr(C)]
pub struct CoordinatorPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub coordinator_emissions_config: [CoordinatorEmissionConfig; MAX_COORDINATORS],
    pub coordinator_crunch_fund_config:
        [[CoordinatorCrunchEmissionConfig; MAX_CRUNCHES_PER_COORDINATOR]; MAX_COORDINATORS],
    pub fund_budget: [FundBudget; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
}

#[cfg(test)]
impl Default for CoordinatorPoolData {
    fn default() -> Self {
        Self {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            coordinator_emissions_config: [CoordinatorEmissionConfig::default(); MAX_COORDINATORS],
            coordinator_crunch_fund_config: [[CoordinatorCrunchEmissionConfig::default();
                MAX_CRUNCHES_PER_COORDINATOR];
                MAX_COORDINATORS],
            fund_budget: [FundBudget::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        }
    }
}

impl CoordinatorPoolData {
    // Actual size needed (with MAX_CRUNCHERS_PER_EVENT=20, MAX_DATA_PROVIDERS_PER_EVENT=2):
    // - Basic fields: 24 bytes
    // - coordinators (215 * 32): 6,880 bytes
    // - del_state + self_del_state (215 * 16 * 2): 6,880 bytes
    // - coordinator_emissions_config (215 * 24): 5,160 bytes
    // - coordinator_crunch_fund_config (215 * 5 * 56): 60,200 bytes
    // - fund_budget (215 * 2,944): 632,960 bytes
    // - events (52 * 151,496): 7,877,792 bytes
    // Total: 8,589,896 bytes (~8.19 MB)
    // Using 10 MB (max allowed by Solana) - fits comfortably with current constants
    pub const LEN: usize = 10 * 1024 * 1024;

    pub fn derive_coordinator_accounts(coordinator: &Pubkey) -> (Pubkey, Pubkey) {
        let (stake_account, _) = Pubkey::find_program_address(
            &[STAKING_ACCOUNT_SEED.as_bytes(), coordinator.as_ref()],
            &STAKING_PROGRAM_ID,
        );
        let positions_account =
            Pubkey::create_with_seed(&coordinator, STAKING_POSITIONS_SEED, &STAKING_PROGRAM_ID)
                .unwrap();

        (stake_account, positions_account)
    }

    /// Checks if a coordinator is active based on minimum
    /// self_stake > min_active_stake and delegated stake > min_active_stake
    pub fn is_active_coordinator(
        &self,
        coordinator_index: usize,
        coordinator_min_active_stake: u64,
        coordinator_min_activation_selfstake: u64,
    ) -> bool {
        let delegated_stake = self.del_state[coordinator_index].total_delegation;
        let self_stake = self.self_del_state[coordinator_index].total_delegation;
        delegated_stake > coordinator_min_active_stake
            && self_stake > coordinator_min_activation_selfstake
    }

    pub fn get_event_mut(&mut self, index: usize) -> &mut Event {
        // unwrap is safe because index is always in bounds
        self.events.get_mut(index % MAX_EVENTS).unwrap()
    }

    pub fn get_event(&self, index: usize) -> &Event {
        // unwrap is safe because index is always in bounds
        self.events.get(index % MAX_EVENTS).unwrap()
    }

    pub fn get_coordinator_index(&self, coordinator: &Pubkey) -> Result<usize> {
        if *coordinator == Pubkey::default() {
            return err!(CoordinatorPoolError::InvalidCoordinator);
        }

        for i in 0..MAX_COORDINATORS {
            if self.coordinators[i] == *coordinator {
                return Ok(i);
            }
        }
        err!(CoordinatorPoolError::CoordinatorNotFound)
    }

    pub fn calculate_reward(
        &self,
        from_epoch: u64,
        stake_positions_address: &Pubkey,
        stake_positions: &DynamicPositionArray,
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> Result<frac64> {
        msg!(
            "calculate_reward: from_epoch={}, current_epoch={}, num_events={}, num_positions={}",
            from_epoch,
            current_epoch,
            self.num_events,
            stake_positions.get_position_capacity()
        );

        self.assert_up_to_date(current_epoch)?;

        let coordinator_index = self.get_coordinator_index(coordinator)?;
        let (_, coordinator_positions_key) = Self::derive_coordinator_accounts(coordinator);

        let mut reward: frac64 = 0;
        let mut event_amounts = [0_u64; MAX_EVENTS];

        for i in 0..stake_positions.get_position_capacity() {
            let position = match stake_positions.read_position(i)? {
                Some(position) => position,
                None => continue,
            };

            match position.target_with_parameters {
                TargetWithParameters::CoordinatorPool {
                    coordinator: ref position_coordinator,
                } if position_coordinator == coordinator => {}
                _ => continue,
            }

            let mut last_event_index: usize = self.num_events.try_into()?;
            msg!(
                "Processing position (activation_epoch={}, crnch_staked={})",
                position.activation_epoch,
                position.amount
            );
            loop {
                // prevent infinite loop and double counting events
                // by breaking the loop when visiting all events
                if usize::try_from(self.num_events)? == last_event_index + MAX_EVENTS {
                    break;
                }

                match last_event_index {
                    0 => break,
                    _ => last_event_index -= 1,
                }

                let event = self.get_event(last_event_index);
                if event.epoch < from_epoch {
                    break;
                }

                let position_state = position.get_current_position(event.epoch)?;

                msg!(
                    "Position {}, {} state at epoch {}: {:?}",
                    position.activation_epoch,
                    position.amount,
                    event.epoch,
                    position_state
                );
                // Skip positions that are not locked
                match position_state {
                    PositionState::ACTIVE => {}
                    PositionState::WARMUP => {
                        continue;
                    }
                }
                msg!(
                    "Adding {} to event index {}",
                    position.amount,
                    last_event_index
                );
                event_amounts[last_event_index % MAX_EVENTS] += position.amount;
            }
        }
        for (i, amount) in event_amounts.iter().enumerate() {
            let event = self.get_event(i);
            msg!(
                "Event {}: amount={}, epoch={}, y={}",
                i,
                amount,
                event.epoch,
                event.total_emission
            );
            if *amount > 0 {
                let reward_for_event = event.calculate_reward(
                    *amount,
                    coordinator_index,
                    coordinator_positions_key == *stake_positions_address,
                )?;
                msg!("Reward for event {}: {}", i, reward_for_event);
                reward += reward_for_event;
            }
        }

        Ok(reward)
    }

    pub fn advance(&mut self, params: AdvanceEpochParams) -> Result<()> {
        let current_epoch = params.current_epoch;
        require_gt!(
            current_epoch,
            self.last_updated_epoch,
            CoordinatorPoolError::PoolDataAlreadyUpToDate
        );

        let epochs_passed = 1; // for now we just do one epoch for simplicity
                               //let epochs_passed = current_epoch - self.last_updated_epoch; // future: handle multiple epochs

        msg!(
            "advance: current_epoch={}, last_updated_epoch={}, base_emission={}, season_emission={}",
            current_epoch,
            self.last_updated_epoch,
            params.base_emission,
            params.season.as_ref().map_or(0, |s| s.epoch_emission),
        );

        // Calculate TES and CES once for all coordinators (base emissions)
        let tes = self.calculate_base_emmission_effective_stake(
            params.max_effective_stake,
            params.coordinator_min_active_stake,
            params.coordinator_min_activation_selfstake,
        );

        // Calculate TES and CES for season participants (season emissions distributed by effective stake)
        let mut season_tes: u64 = 0;
        let mut season_emission: u64 = 0;
        if let Some(season) = &params.season {
            season_tes = self.calculate_season_total_effective_stake(
                params.max_effective_stake,
                season,
                current_epoch,
                params.coordinator_min_active_stake,
                params.coordinator_min_activation_selfstake,
            );
            season_emission = season.epoch_emission;
        }

        // Process each coordinator iteratively to avoid large heap allocations
        for coordinator_index in 0..MAX_COORDINATORS {
            // Calculate the Coordinator Effective Stake (CES) for this coordinator for season and base emissions
            let coordinator_ces = self.calculate_coordinator_effective_stake(
                coordinator_index,
                params.max_effective_stake,
            );

            // Calculate combined emission bucket (base + season) for this coordinator
            if let Some(coordinator_emission) =
                emission_bucket::calculate_coordinator_emission_bucket(
                    self,
                    coordinator_index,
                    tes,
                    coordinator_ces,
                    season_tes,
                    season_emission,
                    &params,
                )
            {
                // Expire old emissions from fund budget that haven't been spent
                self.fund_budget[coordinator_index].expire_old_emissions()?;

                // Process checkpoints for running crunches (currently mocked)
                let epoch_checkpoints_receipt = self.process_crunch_checkpoints(
                    current_epoch,
                    coordinator_index,
                    &*params.emission_checkpoints_buffer,
                    &coordinator_emission,
                )?;

                // Combine base/season emissions with crunch checkpoint emissions
                let total_self_emission = coordinator_emission.coordinator_emission
                    + epoch_checkpoints_receipt.coordinator_emission;
                let total_other_emission = coordinator_emission.staker_emission
                    + epoch_checkpoints_receipt.staker_emission;

                // Calculate reward ratios for self and other delegators
                let self_ratio = ratio_scaled(
                    total_self_emission,
                    self.self_del_state[coordinator_index].total_delegation,
                );
                let other_ratio = ratio_scaled(
                    total_other_emission,
                    self.del_state[coordinator_index].total_delegation,
                );

                self.create_reward_events_for_coordinator(
                    self.last_updated_epoch,
                    self.last_updated_epoch + 1,
                    coordinator_index,
                    self_ratio,
                    other_ratio,
                    coordinator_emission.coordinator_emission
                        + coordinator_emission.staker_emission,
                    &*params.emission_checkpoints_buffer,
                    &coordinator_emission,
                )?;

                // Use up credits by deduct the emissions and fund used from the fund budget
                self.fund_budget[coordinator_index].deduct_balance(epoch_checkpoints_receipt)?;

                // Add emissions to the fund budget
                self.fund_budget[coordinator_index].add_emissions(
                    current_epoch,
                    0,
                    coordinator_emission.coordinator_emission,
                    coordinator_emission.staker_emission,
                )?;
            }
        }

        // Now fold the delta_delegation into the total_delegation for the next epoch
        self.advance_delta_delegation()?;

        if season_tes > 0 && season_emission > 0 {
            self.claimable_rewards += season_emission;
        }
        if tes > 0 && params.base_emission > 0 {
            self.claimable_rewards += params.base_emission;
        }

        self.num_events += epochs_passed;
        self.last_updated_epoch = current_epoch;

        Ok(())
    }

    pub fn calculate_base_emmission_effective_stake(
        &mut self,
        max_effective_stake: u64,
        min_active_stake: u64,
        min_activation_selfstake: u64,
    ) -> u64 {
        let mut tes = 0;
        for coordinator_index in 0..MAX_COORDINATORS {
            if self.coordinators[coordinator_index] == Pubkey::default() {
                continue;
            }
            if !self.is_active_coordinator(
                coordinator_index,
                min_active_stake,
                min_activation_selfstake,
            ) {
                continue;
            }
            let self_stake = self.self_del_state[coordinator_index].total_delegation;
            let other_stake = self.del_state[coordinator_index].total_delegation;
            tes += self.calculate_effective_stake(self_stake, other_stake, max_effective_stake);
        }
        tes
    }

    pub fn calculate_coordinator_effective_stake(
        &mut self,
        coordinator_index: usize,
        max_effective_stake: u64,
    ) -> u64 {
        let self_stake = self.self_del_state[coordinator_index].total_delegation;
        let other_stake = self.del_state[coordinator_index].total_delegation;
        self.calculate_effective_stake(self_stake, other_stake, max_effective_stake)
    }

    pub fn calculate_effective_stake(
        &mut self,
        self_stake: u64,
        other_stake: u64,
        max_effective_stake: u64,
    ) -> u64 {
        min(
            max_effective_stake,
            other_stake + min(self_stake, other_stake),
        )
    }

    /// Calculate TES (Total Effective Stake) for coordinators participating in a season
    /// Season emissions are distributed proportionally based on effective stake
    pub fn calculate_season_total_effective_stake(
        &mut self,
        max_effective_stake: u64,
        season: &Season,
        current_epoch: u64,
        min_active_stake: u64,
        min_activation_selfstake: u64,
    ) -> u64 {
        let mut tes = 0;
        if !season.is_active(current_epoch) {
            return tes;
        }

        // Only process coordinators that are in the season
        for &coordinator_idx in season.coordinators.iter() {
            let coordinator_index = coordinator_idx as usize;

            if self.coordinators[coordinator_index] == Pubkey::default() {
                continue;
            }

            // If a coordinator is not active, even if in season, it doesn't count towards the season effective stake
            if !self.is_active_coordinator(
                coordinator_index,
                min_active_stake,
                min_activation_selfstake,
            ) {
                continue;
            }

            let self_stake = self.self_del_state[coordinator_index].total_delegation;
            let other_stake = self.del_state[coordinator_index].total_delegation;
            tes += self.calculate_effective_stake(self_stake, other_stake, max_effective_stake);
        }

        tes
    }

    pub fn process_crunch_checkpoints(
        &mut self,
        current_epoch: u64,
        coordinator_index: usize,
        emission_checkpoints_buffer: &EmissionCheckpointsBuffer,
        coordinator_emission: &emission_bucket::EmissionBuckets,
    ) -> Result<CrunchCheckpointsReceipt> {
        let checkpoints =
            &emission_checkpoints_buffer.checkpoint_events.checkpoints[coordinator_index];

        let coordinator_crunch_fund_config: &[CoordinatorCrunchEmissionConfig;
             MAX_CRUNCHES_PER_COORDINATOR] =
            &self.coordinator_crunch_fund_config[coordinator_index];

        let mut crunch_fund_used: u64 = 0;
        let mut data_provider_fund_used: u64 = 0;
        let mut compute_provider_fund_used: u64 = 0;

        // Iterate over checkpoints in the current epoch
        for checkpoint in checkpoints.iter().filter(|c| c.epoch == current_epoch) {
            // For each checkpoint, find matching fund configs (max 5 configs)
            for fund_config in coordinator_crunch_fund_config.iter() {
                // Skip default/empty configs
                if fund_config.crunch == Pubkey::default() {
                    continue;
                }

                // Check if this config matches the checkpoint's crunch
                if fund_config.crunch == checkpoint.crunch {
                    // Allocate funds based on the configured amounts
                    let crunch_fund = fund_config.cruncher_emission_amount;
                    crunch_fund_used = crunch_fund_used
                        .checked_add(crunch_fund)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?;

                    let data_provider_fund = fund_config.dataprovider_emission_amount;
                    data_provider_fund_used = data_provider_fund_used
                        .checked_add(data_provider_fund)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?;

                    let compute_provider_fund = fund_config.compute_provider_emission_amount;
                    compute_provider_fund_used = compute_provider_fund_used
                        .checked_add(compute_provider_fund)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?;
                }
            }
        }

        let crunch_checkpoints_receipt = CrunchCheckpointsReceipt {
            coordinator_emission: coordinator_emission.coordinator_fund,
            staker_emission: coordinator_emission.staker_fund,
            crunch_funds_used: crunch_fund_used,
            data_provider_funds_used: data_provider_fund_used,
            compute_provider_funds_used: compute_provider_fund_used,
        };
        Ok(crunch_checkpoints_receipt)
    }

    pub fn advance_delta_delegation(&mut self) -> Result<()> {
        for i in 0..MAX_COORDINATORS {
            self.del_state[i] = DelegationState {
                total_delegation: (TryInto::<i64>::try_into(self.del_state[i].total_delegation)?
                    + self.del_state[i].delta_delegation)
                    .try_into()?,
                delta_delegation: 0,
            };

            self.self_del_state[i] = DelegationState {
                total_delegation: (TryInto::<i64>::try_into(
                    self.self_del_state[i].total_delegation,
                )? + self.self_del_state[i].delta_delegation)
                    .try_into()?,
                delta_delegation: 0,
            };
        }
        Ok(())
    }

    pub fn create_reward_events_for_coordinator(
        &mut self,
        epoch_from: u64,
        epoch_to: u64,
        coordinator_index: usize,
        self_reward_ratio: frac64,
        other_reward_ratio: frac64,
        total_emission: frac64,
        emission_checkpoints_buffer: &EmissionCheckpointsBuffer,
        coordinator_emission: &emission_bucket::EmissionBuckets,
    ) -> Result<()> {
        for epoch in epoch_from..epoch_to {
            let event_index = (self.num_events + epoch - self.last_updated_epoch).try_into()?;
            let event = self.get_event_mut(event_index);

            let checkpoints =
                &emission_checkpoints_buffer.checkpoint_events.checkpoints[coordinator_index];

            // Filter checkpoints for this epoch and count them
            let checkpoints_in_epoch_count =
                checkpoints.iter().filter(|c| c.epoch == epoch).count();

            let crunch_emission = coordinator_emission.crunch_fund;
            let crunch_emission_per_checkpoint = if checkpoints_in_epoch_count > 0 {
                crunch_emission
                    .checked_div(checkpoints_in_epoch_count as u64)
                    .ok_or(CoordinatorPoolError::GenericOverflow)?
            } else {
                0
            };

            // Use HashMaps to accumulate rewards across checkpoints (allocated on heap to avoid stack overflow)
            let mut cruncher_rewards_map = Box::new(HashMap::<u16, u64>::new());
            let mut data_provider_rewards_map = Box::new(HashMap::<Pubkey, u64>::new());
            let mut compute_provider_rewards_map = Box::new(HashMap::<Pubkey, u64>::new());

            // Process each checkpoint in this epoch (iterate directly to avoid stack overflow)
            for checkpoint in checkpoints.iter().filter(|c| c.epoch == epoch) {
                // Process cruncher rewards
                for cruncher_emission in checkpoint.crunchers.iter() {
                    // Skip empty entries (cruncher_index 0 with reward 0 indicates empty slot)
                    if cruncher_emission.cruncher_index == 0 && cruncher_emission.reward == 0 {
                        continue;
                    }

                    // Calculate actual reward: checkpoint_emission * reward_fraction
                    let reward_amount = (u128::from(crunch_emission_per_checkpoint)
                        * u128::from(cruncher_emission.reward)
                        / u128::from(FRAC_64_MULTIPLIER))
                    .try_into()
                    .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

                    // Accumulate rewards
                    let total = cruncher_rewards_map
                        .entry(cruncher_emission.cruncher_index)
                        .or_insert(0);
                    *total = total
                        .checked_add(reward_amount)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?;
                }

                // Process data provider rewards
                for data_provider_emission in checkpoint.data_providers.iter() {
                    // Skip empty entries (default pubkey with reward 0)
                    if data_provider_emission.data_provider == Pubkey::default()
                        && data_provider_emission.reward == 0
                    {
                        continue;
                    }

                    let reward_amount = (u128::from(crunch_emission_per_checkpoint)
                        * u128::from(data_provider_emission.reward)
                        / u128::from(FRAC_64_MULTIPLIER))
                    .try_into()
                    .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

                    let total = data_provider_rewards_map
                        .entry(data_provider_emission.data_provider)
                        .or_insert(0);
                    *total = total
                        .checked_add(reward_amount)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?;
                }

                // Process compute provider rewards
                for compute_provider_emission in checkpoint.compute_providers.iter() {
                    // Skip empty entries
                    if compute_provider_emission.compute_provider == Pubkey::default()
                        && compute_provider_emission.reward == 0
                    {
                        continue;
                    }

                    let reward_amount = (u128::from(crunch_emission_per_checkpoint)
                        * u128::from(compute_provider_emission.reward)
                        / u128::from(FRAC_64_MULTIPLIER))
                    .try_into()
                    .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

                    let total = compute_provider_rewards_map
                        .entry(compute_provider_emission.compute_provider)
                        .or_insert(0);
                    *total = total
                        .checked_add(reward_amount)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?;
                }
            }

            // Build the CrunchRewards struct from accumulated maps (on heap to avoid stack overflow)
            let mut crunch_rewards = Box::new(CrunchRewards::default());

            // Populate cruncher rewards (up to MAX_CRUNCHERS_PER_EVENT)
            let mut cruncher_idx = 0;
            for (cruncher_index, amount) in cruncher_rewards_map.iter() {
                if cruncher_idx >= crate::constants::MAX_CRUNCHERS_PER_EVENT {
                    return err!(CoordinatorPoolError::TooManyCrunchers);
                }
                crunch_rewards.crunchers[cruncher_idx] = CruncherReward {
                    cruncher_index: *cruncher_index,
                    _padding1: [0; 6],
                    amount: *amount,
                    claimed: 0,
                    _padding2: [0; 7],
                };
                cruncher_idx += 1;
            }

            // Populate data provider rewards
            let mut data_provider_idx = 0;
            for (wallet, amount) in data_provider_rewards_map.iter() {
                if data_provider_idx >= crate::constants::MAX_DATA_PROVIDERS_PER_EVENT {
                    return err!(CoordinatorPoolError::TooManyDataProviders);
                }
                crunch_rewards.data_providers[data_provider_idx] = ProviderReward {
                    wallet: *wallet,
                    amount: *amount,
                    claimed: 0,
                    _padding: [0; 7],
                };
                data_provider_idx += 1;
            }

            // Populate compute provider rewards
            let mut compute_provider_idx = 0;
            for (wallet, amount) in compute_provider_rewards_map.iter() {
                if compute_provider_idx >= crate::constants::MAX_COMPUTE_PROVIDERS_PER_EVENT {
                    return err!(CoordinatorPoolError::TooManyComputeProviders);
                }
                crunch_rewards.compute_providers[compute_provider_idx] = ProviderReward {
                    wallet: *wallet,
                    amount: *amount,
                    claimed: 0,
                    _padding: [0; 7],
                };
                compute_provider_idx += 1;
            }

            event.event_data[coordinator_index] = CoordinatorEventData {
                self_reward_ratio: self_reward_ratio,
                other_reward_ratio: other_reward_ratio,
                crunch_rewards: *crunch_rewards,
            };

            event.epoch = epoch;
            event.total_emission = total_emission;
        }
        Ok(())
    }

    pub fn add_delegation(
        &mut self,
        coordinator_owner: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator_owner)?;

        //self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;
        let (coordinator_stake_account, _) = Self::derive_coordinator_accounts(coordinator_owner);

        if stake_account_key == &coordinator_stake_account {
            self.self_del_state[index].delta_delegation += amount_i64;
        } else {
            self.del_state[index].delta_delegation += amount_i64;
        }
        Ok(())
    }

    pub fn remove_delegation(
        &mut self,
        coordinator_owner: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
        min_amount_for_coordinator: u64,
        has_active_crunch: bool,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator_owner)?;
        //self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;
        let (coordinator_stake_account, _) = Self::derive_coordinator_accounts(coordinator_owner);

        let is_self_undelegation = stake_account_key == &coordinator_stake_account;

        if is_self_undelegation {
            let self_del_before_undelegate = self.self_del_state[index]
                .total_delegation
                .checked_add_signed(self.self_del_state[index].delta_delegation)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;

            //when the coordinator undelegates self stake, we need to make sure they don't go below the min
            if has_active_crunch
                && self_del_before_undelegate
                    .checked_sub(amount)
                    .ok_or(CoordinatorPoolError::GenericOverflow)?
                    < min_amount_for_coordinator
            {
                return err!(CoordinatorPoolError::CoordinatorMinActivationAmountViolation);
            }

            self.self_del_state[index].delta_delegation -= amount_i64;
        } else {
            self.del_state[index].delta_delegation -= amount_i64;
        }

        Ok(())
    }

    pub fn assert_up_to_date(&self, current_epoch: u64) -> Result<()> {
        require_eq!(
            self.last_updated_epoch,
            current_epoch,
            CoordinatorPoolError::OutdatedCoordinatorAccounting
        );
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use {
        super::*,
        crate::constants::CRUNCH_DECIMALS_MULTIPLIER,
        crate::utils::types::FRAC_64_MULTIPLIER,
        staking::state::staking_positions_dynamic::{DynamicPositionArrayAccount, Position},
    };

    pub struct TestStakingState {
        pub stake_positions: HashMap<Pubkey, DynamicPositionArrayAccount>,
        pub stake_positions_indices: HashMap<Pubkey, u16>,
    }

    impl<'a> TestStakingState {
        pub fn new() -> Self {
            Self {
                stake_positions: HashMap::new(),
                stake_positions_indices: HashMap::new(),
            }
        }

        pub fn create_stake_account(&mut self, pubkey: Pubkey) {
            let stake_positions_account = DynamicPositionArrayAccount::default();
            self.stake_positions.insert(pubkey, stake_positions_account);
            self.stake_positions_indices.insert(pubkey, 0);
        }

        pub fn get_positions_mut(
            &mut self,
            pubkey: &Pubkey,
        ) -> Option<&mut DynamicPositionArrayAccount> {
            self.stake_positions.get_mut(pubkey)
        }

        pub fn add_stake_position(
            &mut self,
            pool_data: &mut CoordinatorPoolData,
            coordinator: &Pubkey,
            stake_account: &Pubkey,
            amount: u64,
            current_epoch: u64,
        ) -> Result<()> {
            // Add delegation to pool data
            pool_data.add_delegation(coordinator, stake_account, amount)?;

            // Get or create staking positions account
            if !self.stake_positions.contains_key(stake_account) {
                self.create_stake_account(*stake_account);
            }

            // Add position to staking account
            let index_to_write = *self.stake_positions_indices.get(stake_account).unwrap();
            if let Some(positions) = self.get_positions_mut(stake_account) {
                {
                    let mut positions_dynamic_array = positions.to_dynamic_position_array();

                    let position = Position {
                        activation_epoch: current_epoch + 1,
                        amount,
                        target_with_parameters: TargetWithParameters::CoordinatorPool {
                            coordinator: *coordinator,
                        },
                        unlocking_start: None,
                    };

                    positions_dynamic_array.write_position(index_to_write as usize, &position)?;
                }

                let index = self.stake_positions_indices.get_mut(stake_account).unwrap();
                *index = index
                    .checked_add(1)
                    .ok_or_else(|| error!(CoordinatorPoolError::GenericOverflow))?;
            }

            Ok(())
        }
    }

    fn calculate_reward_for_account(
        pool_data: &CoordinatorPoolData,
        staking_state: &mut TestStakingState,
        stake_account: &Pubkey,
        stake_positions_owner: &Pubkey,
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> u64 {
        let positions = staking_state
            .get_positions_mut(stake_account)
            .unwrap()
            .to_dynamic_position_array();
        pool_data
            .calculate_reward(
                0,
                stake_positions_owner,
                &positions,
                coordinator,
                current_epoch,
            )
            .unwrap()
    }

    #[allow(clippy::too_many_arguments)]
    fn calculate_rewards_snapshot(
        pool_data: &CoordinatorPoolData,
        staking_state: &mut TestStakingState,
        delegator_1_stake_account: &Pubkey,
        coordinator_1_stake_account: &Pubkey,
        coordinator_1_key: &Pubkey,
        delegator_2_stake_account: &Pubkey,
        coordinator_2_stake_account: &Pubkey,
        coordinator_2_key: &Pubkey,
        current_epoch: u64,
    ) -> (u64, u64, u64, u64) {
        let zero_pubkey = Pubkey::default();
        let delegator_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            delegator_1_stake_account,
            &zero_pubkey,
            coordinator_1_key,
            current_epoch,
        );
        let coordinator_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            coordinator_1_stake_account,
            coordinator_1_stake_account,
            coordinator_1_key,
            current_epoch,
        );
        let delegator_2_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            delegator_2_stake_account,
            &zero_pubkey,
            coordinator_2_key,
            current_epoch,
        );
        let coordinator_2_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            coordinator_2_stake_account,
            coordinator_2_stake_account,
            coordinator_2_key,
            current_epoch,
        );

        (
            delegator_reward,
            coordinator_reward,
            delegator_2_reward,
            coordinator_2_reward,
        )
    }

    #[test]
    #[allow(deprecated)]
    fn test_circular_events() {
        // Allocate directly on heap to avoid stack overflow (8.19 MB struct)
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };

        pool_data.get_event_mut(1).epoch = 123;
        assert_eq!(pool_data.get_event(1 + MAX_EVENTS).epoch, 123);
        assert_eq!(pool_data.get_event(2 + MAX_EVENTS).epoch, 0);
        assert_eq!(pool_data.get_event(1 + 2 * MAX_EVENTS).epoch, 123);
    }

    #[test]
    fn test_min_activation_on_undelegate() {
        // Tests minimum self-delegation requirement for coordinators
        // Allocate directly on heap to avoid stack overflow (8.19 MB struct)
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };

        let coordinator_key = Pubkey::new_unique();
        let (coordinator_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_key);
        let idx = 0;
        pool_data.coordinators[idx] = coordinator_key;
        const MIN_COORDINATOR_ACTIVATION: u64 = 100_000;
        // Test 1: without active crunch - can go below min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                950_000,
                MIN_COORDINATOR_ACTIVATION,
                false,
            )
            .is_ok(),);

        // Test 2: Above min with active crunch - cannot go below min
        pool_data.self_del_state[idx] = DelegationState {
            total_delegation: 1_000_000,
            delta_delegation: 0,
        };

        assert_eq!(
            pool_data
                .remove_delegation(
                    &coordinator_key,
                    &coordinator_stake_account,
                    900_001,
                    MIN_COORDINATOR_ACTIVATION,
                    true
                )
                .unwrap_err(),
            CoordinatorPoolError::CoordinatorMinActivationAmountViolation.into()
        );

        // Test 3: Above min with active crunch - can go to exactly min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                900_000,
                MIN_COORDINATOR_ACTIVATION,
                true
            )
            .is_ok());

        // Test 4: Only delta_delegation (pending) with active crunch - cannot go below min
        pool_data.self_del_state[idx] = DelegationState {
            total_delegation: 0,
            delta_delegation: 500_000,
        };
        assert_eq!(
            pool_data
                .remove_delegation(
                    &coordinator_key,
                    &coordinator_stake_account,
                    400_001,
                    MIN_COORDINATOR_ACTIVATION,
                    true
                )
                .unwrap_err(),
            CoordinatorPoolError::CoordinatorMinActivationAmountViolation.into()
        );

        // Test 5: Only delta_delegation with active crunch - can go to exactly min
        pool_data.self_del_state[idx].delta_delegation = 500_000;
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                400_000,
                MIN_COORDINATOR_ACTIVATION,
                true
            )
            .is_ok());
        assert_eq!(pool_data.self_del_state[idx].delta_delegation, 100_000);

        // Test 6: Mixed total + delta with active crunch - cannot go below min
        pool_data.self_del_state[idx] = DelegationState {
            total_delegation: 300_000,
            delta_delegation: 200_000, // Total: 500k
        };
        assert_eq!(
            pool_data
                .remove_delegation(
                    &coordinator_key,
                    &coordinator_stake_account,
                    400_001,
                    MIN_COORDINATOR_ACTIVATION,
                    true
                )
                .unwrap_err(),
            CoordinatorPoolError::CoordinatorMinActivationAmountViolation.into()
        );

        // Test 7: Mixed total + delta with active crunch - can go to exactly min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                400_000,
                MIN_COORDINATOR_ACTIVATION,
                true
            )
            .is_ok());
    }

    #[test]
    fn test_calculate_seasons_reward() {
        // Use Box with zeroed memory to allocate directly on heap (struct is 8.19 MB)
        // Box::new() would still construct on stack first, causing overflow
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };
        // EmissionCheckpointsBuffer is 2.76 MB - also allocate directly on heap
        let mut emission_checkpoints_buffer = unsafe {
            let layout = std::alloc::Layout::new::<EmissionCheckpointsBuffer>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut EmissionCheckpointsBuffer;
            Box::from_raw(ptr)
        };

        let mut test_staking_state = TestStakingState::new();

        ////////////////////////
        // Create coordinator 1
        ////////////////////////
        let coordinator_1_key = Pubkey::new_unique();
        let (coordinator_1_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_1_key);
        let coordinator_1_index = 123;
        pool_data.coordinators[coordinator_1_index] = coordinator_1_key;
        test_staking_state.create_stake_account(coordinator_1_stake_account);

        ////////////////////////
        // Create coordinator 2
        ////////////////////////
        let coordinator_2_key = Pubkey::new_unique();
        let (coordinator_2_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_2_key);
        let coordinator_2_index = 4;
        pool_data.coordinators[coordinator_2_index] = coordinator_2_key;
        test_staking_state.create_stake_account(coordinator_2_stake_account);
        ////////////////////////
        // Set up the stake position of the delegators
        ////////////////////////
        let delegator_1_stake_account = Pubkey::new_unique();
        let delegator_2_stake_account = Pubkey::new_unique();
        test_staking_state.create_stake_account(delegator_1_stake_account);
        test_staking_state.create_stake_account(delegator_2_stake_account);

        let epoch_emission = 1_000_000_000;
        let _tolerance = epoch_emission / 50_000; // for a 0.002% bound

        // Set up the season
        let season = Season {
            start_epoch: 0,
            end_epoch: 10,
            epoch_emission,
            coordinators: vec![coordinator_1_index as u64, coordinator_2_index as u64],
        };

        //

        /////////////////////////////////////////
        // Staking positions
        // EPOCH 0
        // - Coordinator 1
        //     - self delegation:          100,000
        //     - other delegation:         10,000
        // - Coordinator 2:
        //     - self delegation:          200,000
        //     - other delegation:         10,000
        // - Delegator 1
        //     - Coordinator 1:            10,000
        // - Delegator 2
        //     - Coordinator 2:            10,000

        // coordinator 1  total delegation: 110,000
        // coordinator 2  total delegation: 210,000

        // total other delegation: 20,000
        // total self delegation: 300,000
        // total stake: 320,000

        // EPOCH 1
        // - Coordinator 1
        //     - self delegation:          100,000
        //     - other delegation:         30,000
        // - Coordinator 2:
        //     - self delegation:          200,000
        //     - other delegation:         20,000
        // - Delegator 1
        //     - Coordinator 1:            30,000
        // - Delegator 2
        //     - Coordinator 2:            20,000
        //
        // Move delta delegations to total delegations before advancing epochs
        // pool_data.advance_delta_delegation().unwrap();

        // Coordinator 1 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &coordinator_1_stake_account,
                100_000 * CRUNCH_DECIMALS_MULTIPLIER,
                0,
            )
            .unwrap();

        // Coordinator 2 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &coordinator_2_stake_account,
                200_000 * CRUNCH_DECIMALS_MULTIPLIER,
                0,
            )
            .unwrap();

        // Delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                10_000 * CRUNCH_DECIMALS_MULTIPLIER,
                0,
            )
            .unwrap();

        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                10_000 * CRUNCH_DECIMALS_MULTIPLIER,
                0,
            )
            .unwrap();

        ////////////////////////
        // Advance the first epoch
        ////////////////////////
        let params_1 = AdvanceEpochParams {
            current_epoch: 1,
            season: Some(season.clone()),
            max_effective_stake: u64::MAX,
            base_emission: epoch_emission,
            coordinator_fund_pct: FRAC_64_MULTIPLIER / 10, // 10%
            staker_fund_pct: FRAC_64_MULTIPLIER * 9 / 10,  // 90%
            coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            emission_checkpoints_buffer: &mut *emission_checkpoints_buffer,
        };
        pool_data.advance(params_1).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 1);
        assert_eq!(pool_data.num_events, 1);

        let event_0_coordinator_1_data =
            pool_data.events[0].event_data[coordinator_1_index].clone();
        let event_0_coordinator_2_data =
            pool_data.events[0].event_data[coordinator_2_index].clone();

        msg!(
            "Coordinator 1 - self_ratio: {}, other_ratio: {}",
            event_0_coordinator_1_data.self_reward_ratio,
            event_0_coordinator_1_data.other_reward_ratio
        );
        msg!(
            "Coordinator 2 - self_ratio: {}, other_ratio: {}",
            event_0_coordinator_2_data.self_reward_ratio,
            event_0_coordinator_2_data.other_reward_ratio
        );

        assert!(
            event_0_coordinator_1_data.self_reward_ratio == 0
                || event_0_coordinator_1_data.other_reward_ratio == 0,
            "Coordinator 1 should not receive emissions, as the stake wasn't active yet"
        );
        assert!(
            event_0_coordinator_2_data.self_reward_ratio == 0
                || event_0_coordinator_2_data.other_reward_ratio == 0,
            "Coordinator 2 should not receive emissions, as the stake wasn't active yet"
        );

        // The delegation wasn't active yet, so there should be nothing claimable
        assert_eq!(pool_data.claimable_rewards, 0);
        assert_eq!(pool_data.last_updated_epoch, 1);

        // Add to delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                20_000,
                1,
            )
            .unwrap();

        //// Add to delegator 1 stake on coordinator 1
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                10_000,
                1,
            )
            .unwrap();

        ////////////////////////
        // Advance the second epoch
        ////////////////////////
        let params_2 = AdvanceEpochParams {
            current_epoch: 2,
            season: Some(season.clone()),
            max_effective_stake: u64::MAX,
            base_emission: epoch_emission,
            coordinator_fund_pct: FRAC_64_MULTIPLIER / 10, // 10%
            staker_fund_pct: FRAC_64_MULTIPLIER * 9 / 10,  // 90%
            coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            emission_checkpoints_buffer: &mut *emission_checkpoints_buffer,
        };
        pool_data.advance(params_2).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 2);
        assert_eq!(pool_data.num_events, 2);
        assert_eq!(
            pool_data.claimable_rewards,
            (epoch_emission + season.epoch_emission) * 1
        );

        let event_1_coordinator_1_data =
            pool_data.events[1].event_data[coordinator_1_index].clone();
        let event_1_coordinator_2_data =
            pool_data.events[1].event_data[coordinator_2_index].clone();

        //event 1 checks
        // With equal season distribution, both coordinators get emissions
        // (no longer proportional by stake)
        msg!(
            "Coordinator 1 - self_ratio: {}, other_ratio: {}",
            event_1_coordinator_1_data.self_reward_ratio,
            event_1_coordinator_1_data.other_reward_ratio
        );
        msg!(
            "Coordinator 2 - self_ratio: {}, other_ratio: {}",
            event_1_coordinator_2_data.self_reward_ratio,
            event_1_coordinator_2_data.other_reward_ratio
        );

        assert!(
            event_1_coordinator_1_data.self_reward_ratio > 0
                || event_1_coordinator_1_data.other_reward_ratio > 0,
            "Coordinator 1 should receive emissions"
        );
        assert!(
            event_1_coordinator_2_data.self_reward_ratio > 0
                || event_1_coordinator_2_data.other_reward_ratio > 0,
            "Coordinator 2 should receive emissions"
        );

        //////////////////////////////////////////////////////////////
        // check the claimable rewards
        // for delegator 1 and coordinator 1
        //////////////////////////////////////////////////////////////
        // check the claimable rewards
        let (delegator_reward, coordinator_reward, delegator_2_reward, coordinator_2_reward) =
            calculate_rewards_snapshot(
                &pool_data,
                &mut test_staking_state,
                &delegator_1_stake_account,
                &coordinator_1_stake_account,
                &coordinator_1_key,
                &delegator_2_stake_account,
                &coordinator_2_stake_account,
                &coordinator_2_key,
                2,
            );

        // With equal season distribution, coordinators in season should get rewards
        msg!(
            "Epoch 1 rewards - delegator: {}, coordinator: {}, delegator2: {}, coordinator2: {}",
            delegator_reward,
            coordinator_reward,
            delegator_2_reward,
            coordinator_2_reward
        );

        let total_rewards_epoch_1 =
            delegator_2_reward + coordinator_2_reward + delegator_reward + coordinator_reward;
        msg!(
            "total_rewards_epoch_1: {}, emission: {}",
            total_rewards_epoch_1,
            epoch_emission
        );

        ///////////////////////////////
        // Second Epoch
        //////////////////////////////

        let params_3 = AdvanceEpochParams {
            current_epoch: 3,
            season: Some(season.clone()),
            max_effective_stake: u64::MAX,
            base_emission: epoch_emission,
            coordinator_fund_pct: FRAC_64_MULTIPLIER / 10, // 10%
            staker_fund_pct: FRAC_64_MULTIPLIER * 9 / 10,  // 90%
            coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            emission_checkpoints_buffer: &mut *emission_checkpoints_buffer,
        };
        pool_data.advance(params_3).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 3);
        assert_eq!(pool_data.num_events, 3);
        assert_eq!(
            pool_data.claimable_rewards,
            (epoch_emission + season.epoch_emission) * 2
        );

        assert_eq!(pool_data.last_updated_epoch, 3);
        let _event_2_coordinator_1_data =
            pool_data.events[2].event_data[coordinator_1_index].clone();
        let _event_2_coordinator_2_data =
            pool_data.events[2].event_data[coordinator_2_index].clone();

        /*assert_eq!(event_1_coordinator_2_data.self_reward_ratio, 3124999998750);
        assert_eq!(event_1_coordinator_2_data.other_reward_ratio, 3124999959375);

        //event 2 checks
        assert_eq!(event_2_coordinator_1_data.self_reward_ratio, 2857142848857);
        assert_eq!(event_2_coordinator_1_data.other_reward_ratio, 2857142838571);
        assert_eq!(event_2_coordinator_2_data.self_reward_ratio, 2857142855236);
        assert_eq!(event_2_coordinator_2_data.other_reward_ratio, 2857142843188);
        //
        // total shouldl add up to 100%
        let total_reward_ratio = event_2_coordinator_1_data.self_reward_ratio
            + event_2_coordinator_1_data.other_reward_ratio
            + event_2_coordinator_2_data.self_reward_ratio
            + event_2_coordinator_2_data.other_reward_ratio;
        // Allow for small rounding errors (up to 2 parts per million)
        msg!("total_reward_ratio: {}", total_reward_ratio);

        let (
            delegator_reward_epoch_2,
            coordinator_reward_epoch_2,
            delegator_2_reward_epoch_2,
            coordinator_2_reward_epoch_2,
        ) = calculate_rewards_snapshot(
            &pool_data,
            &mut test_staking_state,
            &delegator_1_stake_account,
            &coordinator_1_stake_account,
            &coordinator_1_key,
            &delegator_2_stake_account,
            &coordinator_2_stake_account,
            &coordinator_2_key,
            3,
        );

        let delegator_reward_epoch_2_only =
            delegator_reward_epoch_2.saturating_sub(delegator_reward);
        let coordinator_reward_epoch_2_only =
            coordinator_reward_epoch_2.saturating_sub(coordinator_reward);
        let delegator_2_reward_epoch_2_only =
            delegator_2_reward_epoch_2.saturating_sub(delegator_2_reward);
        let coordinator_2_reward_epoch_2_only =
            coordinator_2_reward_epoch_2.saturating_sub(coordinator_2_reward);

        let total_rewards_epoch_2_only = delegator_reward_epoch_2_only
            + coordinator_reward_epoch_2_only
            + delegator_2_reward_epoch_2_only
            + coordinator_2_reward_epoch_2_only;

        let total_rewards = delegator_reward_epoch_2
            + coordinator_reward_epoch_2
            + delegator_2_reward_epoch_2
            + coordinator_2_reward_epoch_2;

        msg!(
            "epoch_2 only rewards: delegator={} coordinator={} delegator2={} coordinator2={}, total={}",
            delegator_reward_epoch_2_only,
            coordinator_reward_epoch_2_only,
            delegator_2_reward_epoch_2_only,
            coordinator_2_reward_epoch_2_only,
            total_rewards_epoch_2_only
        );

        assert!(total_rewards_epoch_2_only.abs_diff(epoch_emission) <= tolerance.into());*/

        // TODO: Claim and check if rewards are correct
        // TODO: what happens if no stake is set at first epoch? where do the claimable rewards go to? prob not a big issue
    }

    #[test]
    fn test_calculate_tes_and_ces() {
        let mut pool_data = setup_pool_and_delegation_for_emission_test();
        let tes = pool_data.calculate_base_emmission_effective_stake(4_000_000, 0, 0);
        let ces0 = pool_data.calculate_coordinator_effective_stake(0, 4_000_000);
        let ces1 = pool_data.calculate_coordinator_effective_stake(1, 4_000_000);
        let ces2 = pool_data.calculate_coordinator_effective_stake(2, 4_000_000);
        assert_eq!(ces0, 4_000_000);
        assert_eq!(ces1, 2_000_000);
        assert_eq!(ces2, 3_000_000);
        assert_eq!(tes, 9_000_000);
    }

    #[test]
    fn test_calculate_coordinator_emission() {
        let mut pool_data = setup_pool_and_delegation_for_emission_test();
        let tes = pool_data.calculate_base_emmission_effective_stake(4_000_000, 0, 0);
        let ces0 = pool_data.calculate_coordinator_effective_stake(0, 4_000_000);
        // Coordinator 0 has CES=4M, TES=9M, so ratio is 4/9
        // Emission for coordinator 0 should be: 100_000 * (4/9) ≈ 44,444 CRNCH
        let coordinator_emission = emission_bucket::calculate_coordinator_emission(
            tes,
            ces0,
            100_000 * CRUNCH_DECIMALS_MULTIPLIER,
        );
        assert_eq!(coordinator_emission, 44444444400);
    }

    #[test]
    fn test_calculate_coordinator_emission_logic() {
        let mut pool_data = setup_pool_and_delegation_for_emission_test();

        let tes = pool_data.calculate_base_emmission_effective_stake(4_000_000, 0, 0);
        let ces2 = pool_data.calculate_coordinator_effective_stake(2, 4_000_000);
        let ces1 = pool_data.calculate_coordinator_effective_stake(1, 4_000_000);
        let ces0 = pool_data.calculate_coordinator_effective_stake(0, 4_000_000);

        let base_emission = 100_000 * CRUNCH_DECIMALS_MULTIPLIER;

        // Coordinator 2: self_stake=1M, other_stake=2M
        // CES = 3M, TES = 9M, ratio = 3/9 = 1/3
        // Expected: 100_000 * 1/3 = 33,333 CRNCH
        let emission_2 = emission_bucket::calculate_coordinator_emission(tes, ces2, base_emission);
        assert_eq!(emission_2, 33333333300);

        // Coordinator 1: self_stake=3M, other_stake=1M
        // CES = 2M, TES = 9M, ratio = 2/9
        // Expected: 100_000 * 2/9 ≈ 22,222 CRNCH
        let emission_1 = emission_bucket::calculate_coordinator_emission(tes, ces1, base_emission);
        assert_eq!(emission_1, 22222222200);

        // Coordinator 0: self_stake=4M, other_stake=4M
        // CES = 4M (capped at max), TES = 9M, ratio = 4/9
        // Expected: 100_000 * 4/9 ≈ 44,444 CRNCH
        let emission_0 = emission_bucket::calculate_coordinator_emission(tes, ces0, base_emission);
        assert_eq!(emission_0, 44444444400);

        // Verify proportional distribution: all emissions should sum to total
        assert_eq!(emission_0 + emission_1 + emission_2, 99999999900);
    }

    fn setup_pool_and_delegation_for_emission_test() -> Box<CoordinatorPoolData> {
        // Allocate directly on heap to avoid stack overflow (8.19 MB struct)
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };

        // First coordinator goes over max effective stake
        // self=4M, other=4M -> CES=min(max_effective_stake=4M, other + min(self, other))
        // CES = min(4M, 4M + min(4M, 4M)) = min(4M, 8M) = 4M (capped at max_effective_stake)
        pool_data.coordinators[0] = Pubkey::new_unique();
        pool_data.self_del_state[0].total_delegation = 4_000_000;
        pool_data.del_state[0].total_delegation = 4_000_000;

        // First coordinator stays below max effective stake, but other stake is below self stake
        // so self stake is not entirely effective
        // self=3M, other=1M -> CES = min(4M, 1M + min(3M, 1M)) = min(4M, 2M) = 2M
        pool_data.coordinators[1] = Pubkey::new_unique();
        pool_data.self_del_state[1].total_delegation = 3_000_000;
        pool_data.del_state[1].total_delegation = 1_000_000;

        // Third coordinator: self stake is below other stake, so self stake is entirely effective
        // self=1M, other=2M -> CES = min(4M, 2M + min(1M, 2M)) = min(4M, 3M) = 3M
        pool_data.coordinators[2] = Pubkey::new_unique();
        pool_data.self_del_state[2].total_delegation = 1_000_000;
        pool_data.del_state[2].total_delegation = 2_000_000;

        pool_data
    }
}
