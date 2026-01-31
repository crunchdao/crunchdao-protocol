use {
    super::event::{CoordinatorEventData, Event},
    crate::{
        constants::{EPOCH_DRAIN_RATE, MAX_COORDINATORS, MAX_CRUNCHES_PER_COORDINATOR, MAX_EVENTS},
        errors::CoordinatorPoolError,
        state::{
            emission_bucket,
            emission_checkpoint::{
                EmissionCheckpoint, EmissionCheckpointsBuffer, MAX_CHECKPOINTS_PER_COORDINATOR,
            },
            emission_rewards,
            event::ClaimTarget,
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
pub struct CrunchFundConfig {
    pub cruncher_pct: u64,         // Percentage in FRAC_64 format (0-100%)
    pub dataprovider_pct: u64,     // Percentage in FRAC_64 format (0-100%)
    pub compute_provider_pct: u64, // Percentage in FRAC_64 format (0-100%)
    pub crunch: Pubkey,
}

impl Default for CrunchFundConfig {
    fn default() -> Self {
        Self {
            cruncher_pct: FRAC_64_MULTIPLIER, // 100% to crunchers by default
            dataprovider_pct: 0,              // 0% to data providers
            compute_provider_pct: 0,          // 0% to compute providers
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
            coordinator_pct: 200_000_000,
            staker_pct: 300_000_000,
            crunch_fund_pct: 500_000_000,
        }
    }
}

pub struct CrunchCheckpointsReceipt {
    pub coordinator_emission: u64,
    pub staker_emission: u64,
    pub cruncher_funds_used: u64,
    pub data_provider_funds_used: u64,
    pub compute_provider_funds_used: u64,
}

impl CrunchCheckpointsReceipt {
    pub fn total_delegation_emissions(&self) -> u64 {
        self.coordinator_emission + self.staker_emission
    }
    pub fn total_crunch_emissions(&self) -> u64 {
        self.cruncher_funds_used + self.data_provider_funds_used + self.compute_provider_funds_used
    }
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
        [[CrunchFundConfig; MAX_CRUNCHES_PER_COORDINATOR]; MAX_COORDINATORS],
    pub fund_budget: [FundBudget; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
    pub num_slash_events: [u64; MAX_COORDINATORS],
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
            coordinator_crunch_fund_config: [[CrunchFundConfig::default();
                MAX_CRUNCHES_PER_COORDINATOR];
                MAX_COORDINATORS],
            fund_budget: [FundBudget::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
            num_slash_events: [0; MAX_COORDINATORS],
        }
    }
}

impl CoordinatorPoolData {
    pub fn is_coordinator_stake_account(coordinator: &Pubkey, stake_account: &Pubkey) -> bool {
        let (coordinator_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(coordinator);
        coordinator_stake_account == *stake_account
    }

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

    pub fn get_last_event(&self) -> &Event {
        // unwrap is safe because index is always in bounds
        self.events
            .get((self.num_events - 1) as usize % MAX_EVENTS)
            .unwrap()
    }

    pub fn add_coordinator(&mut self, coordinator: Pubkey) -> Result<usize> {
        // Check if coordinator already exists
        for i in 0..MAX_COORDINATORS {
            if self.coordinators[i] == coordinator {
                return Ok(i as usize);
            }
        }

        // Find first empty slot (Pubkey::default() represents empty)
        for i in 0..MAX_COORDINATORS {
            if self.coordinators[i] == Pubkey::default() {
                self.coordinators[i] = coordinator;
                msg!("Added coordinator {} at index {}", coordinator, i);
                return Ok(i as usize);
            }
        }
        err!(CoordinatorPoolError::TooManyCoordinator)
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
                // Skip positions that are not locked or pre-unlocking
                match position_state {
                    PositionState::LOCKED | PositionState::PREUNLOCKING => {}
                    PositionState::UNLOCKED | PositionState::LOCKING | PositionState::UNLOCKING => {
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

        let epoch_advance_from = self.last_updated_epoch;
        let epoch_advance_to = epoch_advance_from + 1;
        msg!(
            "advance: epoch_to_advance_from={}, epoch_to_advance_to={}, base_emission={}, season_emission={}",
            epoch_advance_from,
            epoch_advance_to,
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
        if let Some(season) = &params.season {
            season_tes = self.calculate_season_total_effective_stake(
                params.max_effective_stake,
                season,
                epoch_advance_from,
                params.coordinator_min_active_stake,
                params.coordinator_min_activation_selfstake,
            );
        }

        let mut total_self_emission = 0;
        let mut total_other_emission = 0;
        let mut total_crunch_emissions = 0;
        let mut total_expired = 0u64;

        let event_index: usize = self.num_events.try_into()?;
        let event = self.get_event_mut(event_index);

        //reset current event
        *event = Event::default();
        event.epoch = epoch_advance_from;

        // Process each coordinator iteratively to avoid large heap allocations
        for coordinator_index in 0..MAX_COORDINATORS {
            if self.coordinators[coordinator_index] == Pubkey::default() {
                continue;
            }

            // Calculate the Coordinator Effective Stake (CES) for this coordinator for season and base emissions
            let coordinator_ces = self.calculate_coordinator_effective_stake(
                coordinator_index,
                params.max_effective_stake,
            );

            // Expire old emissions from fund budget that haven't been spent
            let expired =
                self.fund_budget[coordinator_index].expire_old_emissions(epoch_advance_to)?;
            total_expired += expired;

            // Calculate combined emission bucket (base + season) for this coordinator
            if let Some(coordinator_emission) =
                emission_bucket::calculate_coordinator_emission_bucket(
                    self,
                    coordinator_index,
                    tes,
                    coordinator_ces,
                    season_tes,
                    params.season.clone(),
                    &params,
                )?
            {
                let checkpoints = &params
                    .emission_checkpoints_buffer
                    .checkpoint_events
                    .checkpoints[coordinator_index];

                let (epoch_checkpoints_receipt, epoch_emission_rewards) = self
                    .process_crunch_checkpoints(
                        coordinator_index,
                        epoch_advance_from,
                        &checkpoints,
                    )?;

                // Combine base/season emissions with crunch checkpoint emissions
                let coordinator_self_emission = coordinator_emission.coordinator_emission
                    + epoch_checkpoints_receipt.coordinator_emission;
                let coordinator_other_emission = coordinator_emission.staker_emission
                    + epoch_checkpoints_receipt.staker_emission;

                // Add emissions to the total emissions
                total_self_emission += coordinator_self_emission;
                total_other_emission += coordinator_other_emission;
                total_crunch_emissions += epoch_checkpoints_receipt.total_crunch_emissions();

                // Calculate reward ratios for self and other delegators
                let self_ratio = ratio_scaled(
                    coordinator_self_emission,
                    self.self_del_state[coordinator_index].total_delegation,
                )?;
                let other_ratio = ratio_scaled(
                    coordinator_other_emission,
                    self.del_state[coordinator_index].total_delegation,
                )?;

                // Create reward event data for this coordinator's epoch emissions
                self.create_reward_events_for_coordinator(
                    coordinator_index,
                    self_ratio,
                    other_ratio,
                    &epoch_emission_rewards,
                )?;

                msg!(
                    "advance coordinator_index={}, coordinator_emission={}, staker_emission={}, epoch_emission_rewards crunch fund used={}, coordinator receipt emission={}, staker receipt emission={}, total_expired={}",
                    coordinator_index,
                    coordinator_self_emission,
                    coordinator_other_emission,
                    epoch_checkpoints_receipt.total_crunch_emissions(),
                    epoch_checkpoints_receipt.coordinator_emission,
                    epoch_checkpoints_receipt.staker_emission,
                    expired,
                );

                // Add emissions to the fund budget
                self.fund_budget[coordinator_index].add_emissions(
                    epoch_advance_to,
                    coordinator_emission.crunch_fund,
                    coordinator_emission.coordinator_fund,
                    coordinator_emission.staker_fund,
                )?;

                // Use up credits by deduct the emissions and fund used from the fund budget
                self.fund_budget[coordinator_index].deduct_balance(epoch_checkpoints_receipt)?;
            }
        }

        // Now fold the delta_delegation into the total_delegation for the next epoch
        self.advance_delta_delegation()?;

        let total_epoch_emissions =
            total_self_emission + total_other_emission + total_crunch_emissions;

        msg!(
            "total_epoch_emissions: {}, total_expired: {}",
            total_epoch_emissions,
            total_expired
        );

        let event = self.get_event_mut(event_index);
        event.total_emission = total_epoch_emissions;

        params.emission_checkpoints_buffer.last_processed_epoch = epoch_advance_from;

        self.claimable_rewards = self
            .claimable_rewards
            .checked_add(total_epoch_emissions)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;
        self.num_events += 1;
        self.last_updated_epoch = epoch_advance_to;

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
        coordinator_index: usize,
        epoch_to_process: u64,
        checkpoints: &[EmissionCheckpoint; MAX_CHECKPOINTS_PER_COORDINATOR],
    ) -> Result<(CrunchCheckpointsReceipt, emission_rewards::EpochRewards)> {
        let checkpoints_in_epoch_count = checkpoints
            .iter()
            .filter(|c| c.epoch == epoch_to_process)
            .count();

        // Drain delegator and coordinator emissions first from the respective fund budget
        let coordinator_emission = if checkpoints_in_epoch_count > 0 {
            ((self.fund_budget[coordinator_index].coordinator_balance as u128)
                * (EPOCH_DRAIN_RATE as u128)
                / FRAC_64_MULTIPLIER as u128) as u64
        } else {
            0
        };

        let staker_emission = if checkpoints_in_epoch_count > 0 {
            ((self.fund_budget[coordinator_index].delegator_balance) as u128
                * (EPOCH_DRAIN_RATE as u128)
                / (FRAC_64_MULTIPLIER as u128)) as u64
        } else {
            0
        };

        // Drain crunch fund using the same drain rate mechanism
        let crunch_fund_drained = if checkpoints_in_epoch_count > 0 {
            ((self.fund_budget[coordinator_index].crunch_balance as u128)
                * (EPOCH_DRAIN_RATE as u128)
                / (FRAC_64_MULTIPLIER as u128)) as u64
        } else {
            0
        };

        let coordinator_crunch_fund_config: &[CrunchFundConfig; MAX_CRUNCHES_PER_COORDINATOR] =
            &self.coordinator_crunch_fund_config[coordinator_index];

        let epoch_emission_rewards = emission_rewards::calculate_epoch_rewards(
            epoch_to_process,
            checkpoints,
            coordinator_crunch_fund_config,
            crunch_fund_drained,
        )?;

        let crunch_checkpoints_receipt = CrunchCheckpointsReceipt {
            coordinator_emission: coordinator_emission,
            staker_emission: staker_emission,
            cruncher_funds_used: epoch_emission_rewards.cruncher_fund_used,
            data_provider_funds_used: epoch_emission_rewards.data_provider_fund_used,
            compute_provider_funds_used: epoch_emission_rewards.compute_provider_fund_used,
        };
        Ok((crunch_checkpoints_receipt, epoch_emission_rewards))
    }

    pub fn advance_delta_delegation(&mut self) -> Result<()> {
        for i in 0..MAX_COORDINATORS {
            let del_total = self.del_state[i].total_delegation as i128;
            let del_delta = self.del_state[i].delta_delegation as i128;
            let del_new_total = del_total
                .checked_add(del_delta)
                .ok_or(CoordinatorPoolError::DelegationOverflow)?;

            require!(
                del_new_total >= 0,
                CoordinatorPoolError::DelegationUnderflow
            );
            require!(
                del_new_total <= u64::MAX as i128,
                CoordinatorPoolError::DelegationOverflow
            );

            self.del_state[i] = DelegationState {
                total_delegation: del_new_total.try_into()?,
                delta_delegation: 0,
            };

            let self_total = self.self_del_state[i].total_delegation as i128;
            let self_delta = self.self_del_state[i].delta_delegation as i128;
            let self_new_total = self_total
                .checked_add(self_delta)
                .ok_or(CoordinatorPoolError::DelegationOverflow)?;

            require!(
                self_new_total >= 0,
                CoordinatorPoolError::DelegationUnderflow
            );
            require!(
                self_new_total <= u64::MAX as i128,
                CoordinatorPoolError::DelegationOverflow
            );

            self.self_del_state[i] = DelegationState {
                total_delegation: self_new_total.try_into()?,
                delta_delegation: 0,
            };
        }
        Ok(())
    }

    /// Apply slash to coordinator's delegation pool
    ///
    /// **Important:** This modifies `total_delegation` immediately in the current epoch,
    /// unlike `add_delegation`/`remove_delegation` which modify `delta_delegation` for
    /// next epoch. This ensures slashed stake stops earning rewards immediately.
    ///
    /// We do NOT modify `delta_delegation` because:
    /// - Pending delegations should not be penalized for past misbehavior
    /// - Only active stake at time of slash should be affected
    /// - Matches Pyth's approach (immediate effect on total_delegation)
    pub fn apply_slash(
        &mut self,
        coordinator: &Pubkey,
        stake_account_key: &Pubkey,
        locked_slashed: u64,
        preunlocking_slashed: u64,
        current_epoch: u64,
    ) -> Result<()> {
        self.assert_up_to_date(current_epoch)?;

        let coordinator_index = self.get_coordinator_index(coordinator)?;

        // Derive coordinator's stake account (1-to-1 relationship)
        let (coordinator_stake_account, _) = Self::derive_coordinator_accounts(coordinator);

        // Determine if self-stake or other-stake, so is this the coordinator that gets slashed or a delegator
        let del_state = if stake_account_key == &coordinator_stake_account {
            &mut self.self_del_state[coordinator_index]
        } else {
            &mut self.del_state[coordinator_index]
        };

        // Immediately reduce active delegation, so rewards stop accruing right away
        let total_slash = locked_slashed
            .checked_add(preunlocking_slashed)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        del_state.total_delegation = del_state
            .total_delegation
            .checked_sub(total_slash)
            .ok_or(CoordinatorPoolError::GenericUnderflow)?;

        // Also reduce delta_delegation by preunlocking amount to prevent double-counting.
        // When positions are slashed while PREUNLOCKING, they contribute to both the current
        // total_delegation (which we just reduced) and the pending delta_delegation.
        // We must reduce delta too, otherwise the slash would be partially reversed when
        // delta is applied at epoch end.
        let preunlock_i64 = i64::try_from(preunlocking_slashed)
            .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

        del_state.delta_delegation = del_state
            .delta_delegation
            .checked_add(preunlock_i64)
            .ok_or(CoordinatorPoolError::GenericUnderflow)?;

        Ok(())
    }

    pub fn create_reward_events_for_coordinator(
        &mut self,
        coordinator_index: usize,
        self_reward_ratio: frac64,
        other_reward_ratio: frac64,
        epoch_emission_rewards: &emission_rewards::EpochRewards,
    ) -> Result<()> {
        let event_index = self.num_events.try_into()?;
        let event = self.get_event_mut(event_index);

        event.event_data[coordinator_index] = CoordinatorEventData {
            self_reward_ratio: self_reward_ratio,
            other_reward_ratio: other_reward_ratio,
            crunch_rewards: epoch_emission_rewards.to_crunch_rewards()?,
        };
        Ok(())
    }

    pub fn add_delegation(
        &mut self,
        coordinator_owner: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
        current_epoch: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator_owner)?;

        self.assert_up_to_date(current_epoch)?;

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
        current_epoch: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator_owner)?;
        self.assert_up_to_date(current_epoch)?;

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

    pub fn has_active_crunche(&self, coordinator: &Pubkey) -> Result<bool> {
        let idx = self.get_coordinator_index(coordinator)?;
        Ok(self.coordinator_crunch_fund_config[idx]
            .iter()
            .any(|config| config.crunch != Pubkey::default()))
    }

    pub fn set_crunch_fund_config(
        &mut self,
        coordinator: &Pubkey,
        crunch: &Pubkey,
        cruncher_pct: u64,
        dataprovider_pct: u64,
        compute_provider_pct: u64,
    ) -> Result<()> {
        // Validate that percentages sum to 100%
        let total_pct = cruncher_pct
            .checked_add(dataprovider_pct)
            .and_then(|sum| sum.checked_add(compute_provider_pct))
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        require_eq!(
            total_pct,
            FRAC_64_MULTIPLIER,
            CoordinatorPoolError::InvalidEmissionPercentage
        );

        // Find the coordinator's index in the pool
        let coordinator_index = self.get_coordinator_index(&coordinator)?;

        // Find the crunch index for this coordinator or find an empty slot
        let mut crunch_index: Option<usize> = None;
        let mut empty_slot: Option<usize> = None;

        for i in 0..crate::constants::MAX_CRUNCHES_PER_COORDINATOR {
            let config = self.coordinator_crunch_fund_config[coordinator_index][i];

            // Check if this crunch already exists
            if config.crunch == *crunch {
                crunch_index = Some(i);
                break;
            }

            // Keep track of the first empty slot
            if empty_slot.is_none() && config.crunch == Pubkey::default() {
                empty_slot = Some(i);
            }
        }

        // If crunch doesn't exist, use the empty slot
        let index_to_use = if let Some(idx) = crunch_index {
            idx
        } else if let Some(idx) = empty_slot {
            idx
        } else {
            return err!(CoordinatorPoolError::MaxCrunchSlotsReached);
        };

        // Update the coordinator's crunch emission config
        self.coordinator_crunch_fund_config[coordinator_index][index_to_use] = CrunchFundConfig {
            cruncher_pct,
            dataprovider_pct,
            compute_provider_pct,
            crunch: *crunch,
        };
        Ok(())
    }

    pub fn claim_emission_rewards<T: ClaimTarget>(
        &mut self,
        coordinator: &Pubkey,
        target: &T,
        from_epoch: u64,
        current_epoch: u64,
    ) -> Result<u64> {
        self.assert_up_to_date(current_epoch)?;
        let coordinator_index = self.get_coordinator_index(&coordinator)?;

        let mut last_event_index: usize = self.num_events.try_into()?;
        let mut reward: u64 = 0;
        loop {
            if usize::try_from(self.num_events)? == last_event_index + MAX_EVENTS {
                break;
            }
            match last_event_index {
                0 => break,
                _ => last_event_index -= 1,
            }

            let event = self.get_event_mut(last_event_index);
            if event.epoch < from_epoch {
                break;
            }

            reward += target.claim_from_event(event, coordinator_index);
        }
        Ok(reward)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use {
        super::*,
        crate::constants::{
            CRUNCH_DECIMALS_MULTIPLIER, MAX_CRUNCHERS_PER_EVENT, MAX_DATA_PROVIDERS_PER_EVENT,
        },
        crate::state::event::{
            CrunchRewards, CruncherClaimTarget, CruncherRewardClaim, ProviderClaimTarget,
            ProviderRewardClaim,
        },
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
            pool_data.add_delegation(coordinator, stake_account, amount, current_epoch)?;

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
        let current_epoch = pool_data.last_updated_epoch;
        // Test 1: without active crunch - can go below min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                950_000,
                MIN_COORDINATOR_ACTIVATION,
                false,
                current_epoch,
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
                    true,
                    current_epoch,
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
                true,
                current_epoch,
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
                    true,
                    current_epoch,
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
                true,
                current_epoch,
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
                    true,
                    current_epoch,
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
                true,
                current_epoch,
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
        let c_1_ix = 26;
        pool_data.coordinators[c_1_ix] = coordinator_1_key;

        let test_coordinator_emission_config = CoordinatorEmissionConfig {
            coordinator_pct: 500_000_000,
            staker_pct: 400_000_000,
            crunch_fund_pct: 100_000_000,
        };
        pool_data.coordinator_emissions_config[c_1_ix] = test_coordinator_emission_config;
        test_staking_state.create_stake_account(coordinator_1_stake_account);

        ////////////////////////
        // Create coordinator 2
        ////////////////////////
        let coordinator_2_key = Pubkey::new_unique();
        let (coordinator_2_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_2_key);
        let c_2_ix = 4;
        pool_data.coordinators[c_2_ix] = coordinator_2_key;
        pool_data.coordinator_emissions_config[c_2_ix] = test_coordinator_emission_config;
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
            coordinators: vec![c_1_ix as u64, c_2_ix as u64],
        };

        //

        /////////////////////////////////////////
        // Staking positions
        // EPOCH 0
        // - Coordinator 1
        //     - self delegation:          100,000
        //     - other delegation:         100,000
        // - Coordinator 2:
        //     - self delegation:          200,000
        //     - other delegation:         50,000
        // - Delegator 1
        //     - Coordinator 1:            100,000
        // - Delegator 2
        //     - Coordinator 2:            50,000

        // coordinator 1  total delegation: 200,000 | CES: 100,000
        // coordinator 2  total delegation: 250,000 | CES: 50,000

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
                50_000 * CRUNCH_DECIMALS_MULTIPLIER,
                0,
            )
            .unwrap();

        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                100_000 * CRUNCH_DECIMALS_MULTIPLIER,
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

        let event_0_coordinator_1_data = pool_data.events[0].event_data[c_1_ix].clone();
        let event_0_coordinator_2_data = pool_data.events[0].event_data[c_2_ix].clone();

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

        // check funds, nothing should be there yet
        assert_eq!(pool_data.fund_budget[c_1_ix].total_balance(), 0);
        assert_eq!(pool_data.fund_budget[c_2_ix].total_balance(), 0);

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
        assert_eq!(pool_data.claimable_rewards, 980_000_001);

        let event_1_coordinator_1_data = pool_data.events[1].event_data[c_1_ix].clone();
        let event_1_coordinator_2_data = pool_data.events[1].event_data[c_2_ix].clone();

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

        // check funds
        // coordinator 1  total delegation: 110,000
        // coordinator 2  total delegation: 210,000
        //
        // TODO manually verify if these amounts are correct
        assert_eq!(pool_data.fund_budget[c_1_ix].total_balance(), 679999997);
        assert_eq!(pool_data.fund_budget[c_2_ix].total_balance(), 339999998);
        assert_eq!(pool_data.fund_budget[c_1_ix].crunch_balance, 133333333);
        assert_eq!(pool_data.fund_budget[c_1_ix].coordinator_balance, 66666666);
        assert_eq!(pool_data.fund_budget[c_1_ix].delegator_balance, 479999998);
        assert_eq!(pool_data.fund_budget[c_2_ix].crunch_balance, 66666666);
        assert_eq!(pool_data.fund_budget[c_2_ix].coordinator_balance, 33333333);
        assert_eq!(pool_data.fund_budget[c_2_ix].delegator_balance, 239999999);
        assert_eq!(pool_data.fund_budget[c_2_ix].num_events, 1);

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

        let _coordinator_1_funds_before = pool_data.fund_budget[c_1_ix];
        let _coordinator_2_funds_before = pool_data.fund_budget[c_2_ix];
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
        assert_eq!(pool_data.claimable_rewards, 1960000001);

        assert_eq!(pool_data.last_updated_epoch, 3);
        let event_2_coordinator_1_data = pool_data.events[2].event_data[c_1_ix].clone();
        let event_2_coordinator_2_data = pool_data.events[2].event_data[c_2_ix].clone();

        // check funds
        assert_eq!(pool_data.fund_budget[c_1_ix].total_balance(), 1359_999_915);
        assert_eq!(pool_data.fund_budget[c_2_ix].total_balance(), 680_000_076);
        assert_eq!(pool_data.fund_budget[c_1_ix].crunch_balance, 266_666_650);
        assert_eq!(
            pool_data.fund_budget[c_1_ix].coordinator_balance,
            133_333_324
        );
        assert_eq!(pool_data.fund_budget[c_1_ix].delegator_balance, 959_999_941);
        assert_eq!(pool_data.fund_budget[c_2_ix].crunch_balance, 133_333_348);
        assert_eq!(
            pool_data.fund_budget[c_2_ix].coordinator_balance,
            66_666_674
        );
        assert_eq!(pool_data.fund_budget[c_2_ix].delegator_balance, 48_0000_054);
        assert_eq!(pool_data.fund_budget[c_2_ix].num_events, 2);
        assert_eq!(event_1_coordinator_2_data.self_reward_ratio, 1500000);
        assert_eq!(event_1_coordinator_2_data.other_reward_ratio, 533_333);

        //event 2 checks
        assert_eq!(event_2_coordinator_1_data.self_reward_ratio, 5_999_999);
        // other_ratio mirrors the same math for delegators: staker_emission / delegated_stake scaled by FRAC_64.
        assert_eq!(event_2_coordinator_1_data.other_reward_ratio, 533_333);
        assert_eq!(event_2_coordinator_2_data.self_reward_ratio, 1_500_000);
        assert_eq!(event_2_coordinator_2_data.other_reward_ratio, 533_333);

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

        let _total_rewards = delegator_reward_epoch_2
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

        // TODO: Claim and check if rewards are correct
        // TODO: what happens if no stake is set at first epoch? where do the claimable rewards go to? prob not a big issue
    }

    #[test]
    fn test_claim_emission_reward() {
        let current_epoch = 0;
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };
        let coordinator_key = Pubkey::new_unique();
        let coordinator_index = 0;
        pool_data.coordinators[coordinator_index] = coordinator_key;

        let epoch = 0;
        let cruncher_index = 10;
        let cruncher_claim_target = CruncherClaimTarget { cruncher_index };
        let reward = pool_data
            .claim_emission_rewards(
                &coordinator_key,
                &cruncher_claim_target,
                epoch,
                current_epoch,
            )
            .unwrap();
        assert_eq!(reward, 0, "no events setup, should have 0 reward");

        let mut cruncher_rewards = [CruncherRewardClaim::default(); MAX_CRUNCHERS_PER_EVENT];
        cruncher_rewards[0] = CruncherRewardClaim {
            amount: 100,
            cruncher: cruncher_index,
            claimed: 0,
            _padding2: [0; 3],
        };

        let provider_wallet = Pubkey::new_unique();
        let mut data_provider_rewards =
            [ProviderRewardClaim::default(); MAX_DATA_PROVIDERS_PER_EVENT];
        let mut compute_provider_rewards =
            [ProviderRewardClaim::default(); MAX_DATA_PROVIDERS_PER_EVENT];

        data_provider_rewards[0] = ProviderRewardClaim {
            amount: 100,
            wallet: Pubkey::new_unique(),
            claimed: 0,
            _padding: [0; 7],
        };
        compute_provider_rewards[0] = ProviderRewardClaim {
            amount: 400,
            wallet: Pubkey::new_unique(),
            claimed: 0,
            _padding: [0; 7],
        };

        data_provider_rewards[1] = ProviderRewardClaim {
            amount: 400,
            wallet: provider_wallet,
            claimed: 0,
            _padding: [0; 7],
        };
        compute_provider_rewards[1] = ProviderRewardClaim {
            amount: 1400,
            wallet: provider_wallet,
            claimed: 0,
            _padding: [0; 7],
        };

        let crunch_rewards = CrunchRewards {
            crunchers: cruncher_rewards,
            data_providers: data_provider_rewards,
            compute_providers: compute_provider_rewards,
        };

        let mut event_data = [CoordinatorEventData::default(); MAX_COORDINATORS];
        event_data[coordinator_index] = CoordinatorEventData {
            self_reward_ratio: 0,
            other_reward_ratio: 0,
            crunch_rewards,
        };

        let reward_event = Event {
            epoch: 0,
            total_emission: 100,
            extra_space: [0; 7],
            event_data: event_data,
        };
        pool_data.events[0] = reward_event;
        pool_data.num_events = 1;

        let target_cruncher = CruncherClaimTarget { cruncher_index };
        let reward = pool_data
            .claim_emission_rewards(&coordinator_key, &target_cruncher, epoch, current_epoch)
            .unwrap();
        assert_eq!(reward, 100, "should get the amount");

        let reward = pool_data
            .claim_emission_rewards(&coordinator_key, &target_cruncher, epoch, current_epoch)
            .unwrap();
        assert_eq!(reward, 0, "should return 0, because already claimed");

        let target_povider = ProviderClaimTarget {
            wallet: provider_wallet,
        };
        let reward_provider = pool_data
            .claim_emission_rewards(&coordinator_key, &target_povider, epoch, current_epoch)
            .unwrap();
        assert_eq!(
            reward_provider, 1800,
            "should get the reward for the coordinator {}",
            coordinator_key
        );

        let compute_provider_rewards = pool_data.events[0].event_data[0]
            .crunch_rewards
            .compute_providers;
        let data_provider_rewards = pool_data.events[0].event_data[0]
            .crunch_rewards
            .data_providers;

        let count_compute_provider_not_claimed = compute_provider_rewards
            .iter()
            .filter(|r| r.claimed == 0)
            .count();
        assert!(
            count_compute_provider_not_claimed > 0,
            "some rewards should not be claimed"
        );

        let count_data_provider_not_claimed = data_provider_rewards
            .iter()
            .filter(|r| r.claimed == 0)
            .count();
        assert!(
            count_data_provider_not_claimed > 0,
            "some rewards should not be claimed"
        );

        let count_compute_provider_claimed = compute_provider_rewards
            .iter()
            .filter(|r| r.claimed > 0)
            .count();

        let count_data_provider_claimed = data_provider_rewards
            .iter()
            .filter(|r| r.claimed > 0)
            .count();
        assert_eq!(
            count_compute_provider_claimed + count_data_provider_claimed,
            2,
            "one reward for compute and one for data should be claimed"
        )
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
        )
        .unwrap();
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
        let emission_2 =
            emission_bucket::calculate_coordinator_emission(tes, ces2, base_emission).unwrap();
        assert_eq!(emission_2, 33333333300);

        // Coordinator 1: self_stake=3M, other_stake=1M
        // CES = 2M, TES = 9M, ratio = 2/9
        // Expected: 100_000 * 2/9 ≈ 22,222 CRNCH
        let emission_1 =
            emission_bucket::calculate_coordinator_emission(tes, ces1, base_emission).unwrap();
        assert_eq!(emission_1, 22222222200);

        // Coordinator 0: self_stake=4M, other_stake=4M
        // CES = 4M (capped at max), TES = 9M, ratio = 4/9
        // Expected: 100_000 * 4/9 ≈ 44,444 CRNCH
        let emission_0 =
            emission_bucket::calculate_coordinator_emission(tes, ces0, base_emission).unwrap();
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

    #[test]
    fn test_apply_slash() {
        // Allocate directly on heap to avoid stack overflow (~1 MB struct)
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };

        // Create a coordinator
        let coordinator_key = Pubkey::new_unique();
        let coordinator_index = 0;
        pool_data.coordinators[coordinator_index] = coordinator_key;

        // Set initial delegation amounts
        pool_data.self_del_state[coordinator_index].total_delegation = 1000;
        pool_data.self_del_state[coordinator_index].delta_delegation = -200;
        pool_data.del_state[coordinator_index].total_delegation = 2000;
        pool_data.del_state[coordinator_index].delta_delegation = 4000;

        // Derive coordinator's stake account (for self-stake)
        let (coordinator_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_key);

        // Create another stake account (for other-stake)
        let other_stake_account = Pubkey::new_unique();

        // Test 1: Slash self-stake (using coordinator's stake account)
        pool_data
            .apply_slash(&coordinator_key, &coordinator_stake_account, 200, 100, 0)
            .unwrap();

        assert_eq!(
            pool_data.self_del_state[coordinator_index].total_delegation, 700,
            "Self-stake should be reduced from 1000 to 700, both locked and preunlocked should be slashed right away"
        );
        assert_eq!(
            pool_data.self_del_state[coordinator_index].delta_delegation, -100,
            "Self-stake delta delegation should be reduced from 200 to 100 to prevent double counting"
        );
        assert_eq!(
            pool_data.del_state[coordinator_index].total_delegation, 2000,
            "Other-stake should remain unchanged at 2000"
        );

        // Test 2: Slash other-stake (using different stake account)
        pool_data
            .apply_slash(&coordinator_key, &other_stake_account, 400, 100, 0)
            .unwrap();

        assert_eq!(
            pool_data.self_del_state[coordinator_index].total_delegation, 700,
            "Self-stake should remain unchanged at 700"
        );
        assert_eq!(
            pool_data.del_state[coordinator_index].total_delegation, 1500,
            "Other-stake should be reduced from 2000 to 1500"
        );

        // Test 3: Slash self-stake again
        pool_data
            .apply_slash(&coordinator_key, &coordinator_stake_account, 100, 100, 0)
            .unwrap();

        assert_eq!(
            pool_data.self_del_state[coordinator_index].total_delegation, 500,
            "Self-stake should be reduced from 700 to 500"
        );
        assert_eq!(
            pool_data.del_state[coordinator_index].total_delegation, 1500,
            "Other-stake should remain unchanged at 1500"
        );
    }

    fn create_emission_checkpoint_buffer() -> EmissionCheckpointsBuffer {
        EmissionCheckpointsBuffer {
            last_processed_epoch: 0,
            checkpoint_events: crate::state::emission_checkpoint::EmissionCheckpointEvent {
                checkpoint_counts: [0; MAX_COORDINATORS],
                checkpoints: unsafe { std::mem::zeroed() },
            },
        }
    }

    fn frac_percentage(percentage: u64) -> frac64 {
        percentage * FRAC_64_MULTIPLIER / 100 as frac64
    }

    #[test]
    fn calculate_season_emission_against_locked_coordinator() {
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };

        let coordinator0_key = Pubkey::new_unique();
        let coordinator1_key = Pubkey::new_unique();

        let coordinator_index_0 = 0;

        let coordinator_min_activation_selfstake = 10;
        let coordinator_min_active_stake = 20;

        let coordinator_emission_config = CoordinatorEmissionConfig {
            coordinator_pct: frac_percentage(30),
            staker_pct: frac_percentage(30),
            crunch_fund_pct: frac_percentage(40),
        };
        //setup 2 coordinator that are both active,
        //self_stake > coordinator_min_activation_selfstake
        //del_stake > coordinator_min_active_stake
        pool_data.coordinators[coordinator_index_0] = coordinator0_key;
        pool_data.self_del_state[coordinator_index_0] = DelegationState {
            total_delegation: coordinator_min_activation_selfstake + 1,
            delta_delegation: 0,
        };
        pool_data.del_state[coordinator_index_0] = DelegationState {
            total_delegation: coordinator_min_active_stake + 1,
            delta_delegation: 0,
        };
        pool_data.coordinator_emissions_config[coordinator_index_0] = coordinator_emission_config;
        assert!(pool_data.is_active_coordinator(
            coordinator_index_0,
            coordinator_min_active_stake,
            coordinator_min_activation_selfstake
        ));

        let coordinator_index_1 = 1;
        pool_data.coordinators[coordinator_index_1] = coordinator1_key;
        pool_data.self_del_state[coordinator_index_1] = DelegationState {
            total_delegation: coordinator_min_activation_selfstake + 1,
            delta_delegation: 0,
        };
        pool_data.del_state[coordinator_index_1] = DelegationState {
            total_delegation: coordinator_min_active_stake + 1,
            delta_delegation: 0,
        };
        pool_data.coordinator_emissions_config[coordinator_index_1] = coordinator_emission_config;
        assert!(pool_data.is_active_coordinator(
            coordinator_index_1,
            coordinator_min_active_stake,
            coordinator_min_activation_selfstake
        ));

        let mut locked_coordinators = Vec::new();
        locked_coordinators.push(coordinator_index_1 as u64);

        let current_epoch = 1;
        let _epoch_emission = 1000;
        let max_effective_stake = 500;
        let coordinator_fund_pct = 10 * FRAC_64_MULTIPLIER / 100;
        let staker_fund_pct = 50 * FRAC_64_MULTIPLIER / 100;
        let season_emission = 10_000;

        let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();

        let season = Season {
            start_epoch: 0,
            end_epoch: 10,
            epoch_emission: season_emission,
            coordinators: locked_coordinators,
        };

        let base_total_effective_stake = pool_data.calculate_base_emmission_effective_stake(
            max_effective_stake,
            coordinator_min_active_stake,
            coordinator_min_activation_selfstake,
        );
        let coordinator_effective_stake_0 = pool_data
            .calculate_coordinator_effective_stake(coordinator_index_0, max_effective_stake);
        let coordinator_effective_stake_1 = pool_data
            .calculate_coordinator_effective_stake(coordinator_index_1, max_effective_stake);
        let season_total_effective_stake = pool_data.calculate_season_total_effective_stake(
            max_effective_stake,
            &season,
            current_epoch,
            coordinator_min_active_stake,
            coordinator_min_activation_selfstake,
        );

        let base_emission = 1_000;
        let params = AdvanceEpochParams {
            base_emission: base_emission,
            current_epoch,
            season: Some(season),
            max_effective_stake,
            coordinator_fund_pct,
            staker_fund_pct,
            coordinator_min_activation_selfstake,
            coordinator_min_active_stake,
            emission_checkpoints_buffer: &mut emission_checkpoints_buffer,
        };
        let bucket_coordinator_0 = emission_bucket::calculate_coordinator_emission_bucket(
            &pool_data,
            coordinator_index_0,
            base_total_effective_stake,
            coordinator_effective_stake_0,
            season_total_effective_stake,
            params.season.clone(),
            &params,
        )
        .unwrap()
        .unwrap();

        let bucket_coordinator_1 = emission_bucket::calculate_coordinator_emission_bucket(
            &pool_data,
            coordinator_index_1,
            base_total_effective_stake,
            coordinator_effective_stake_1,
            season_total_effective_stake,
            params.season.clone(),
            &params,
        )
        .unwrap()
        .unwrap();

        // coordinator_index_1 is in the season
        assert!(
            bucket_coordinator_1.coordinator_emission > bucket_coordinator_0.coordinator_emission
        );

        let claimable_before = pool_data.claimable_rewards;
        let _ = pool_data.advance(params);

        let last_event = pool_data.events[0];
        let _coordinator_0_event_data = last_event.event_data[coordinator_index_0];
        let coordinator_0_total_emission =
            bucket_coordinator_0.coordinator_emission + bucket_coordinator_0.staker_emission;

        let _coordinator_1_event_data = last_event.event_data[coordinator_index_1];
        let coordinator_1_total_emission =
            bucket_coordinator_1.coordinator_emission + bucket_coordinator_1.staker_emission;

        let total_emission = coordinator_0_total_emission + coordinator_1_total_emission;
        msg!(
            "total_emission_coordinator 0 = {}, total_emission_coordinator 1 = {}",
            coordinator_0_total_emission,
            coordinator_1_total_emission,
        );
        assert_eq!(pool_data.events[0].total_emission, total_emission);
        assert_eq!(
            pool_data.claimable_rewards - claimable_before,
            pool_data.events[0].total_emission
        );
    }

    const DEFAULT_MAX_EFFECTIVE_STAKE: u64 = 1000;
    const DEFAULT_COORDINATOR_FUND_PCT: u64 = 10;
    const DEFAULT_STAKER_FUND_PCT: u64 = 10;
    const DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE: u64 = 100;
    const DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE: u64 = 100;
    const DEFAULT_BASE_EMISSION: u64 = 100_000;
    const DEFAULT_SEASON_EMISSION: u64 = 200_000;

    fn init_pool_data() -> Box<CoordinatorPoolData> {
        let pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };
        pool_data
    }

    fn create_current_season(current_epoch: u64) -> Season {
        Season {
            start_epoch: current_epoch - 1,
            end_epoch: current_epoch + 2,
            epoch_emission: DEFAULT_SEASON_EMISSION,
            coordinators: Vec::new(),
        }
    }

    fn add_active_coordinator(
        pool_data: &mut CoordinatorPoolData,
        coordinator_index: usize,
    ) -> Pubkey {
        let coordinator_key = Pubkey::new_unique();
        // Set up active coordinator
        pool_data.coordinators[coordinator_index] = coordinator_key;
        pool_data.self_del_state[coordinator_index].total_delegation =
            2 * DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE;
        pool_data.del_state[coordinator_index].total_delegation =
            2 * DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE;
        pool_data.coordinator_emissions_config[coordinator_index] = CoordinatorEmissionConfig {
            coordinator_pct: frac_percentage(40),
            staker_pct: frac_percentage(50),
            crunch_fund_pct: frac_percentage(10),
        };
        coordinator_key
    }

    fn create_advance_params<'a>(
        epoch: u64,
        season: Season,
        emission_checkpoints_buffer: &'a mut EmissionCheckpointsBuffer,
    ) -> AdvanceEpochParams<'a> {
        AdvanceEpochParams {
            base_emission: DEFAULT_BASE_EMISSION,
            current_epoch: epoch,
            season: Some(season),
            max_effective_stake: DEFAULT_MAX_EFFECTIVE_STAKE,
            coordinator_fund_pct: DEFAULT_COORDINATOR_FUND_PCT,
            staker_fund_pct: DEFAULT_STAKER_FUND_PCT,
            coordinator_min_activation_selfstake: DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE,
            coordinator_min_active_stake: DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE,
            emission_checkpoints_buffer,
        }
    }

    #[test]
    fn assert_advance_moves_last_updated_epoch_by_one() {
        let current_epoch = 10;
        let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();
        let season = create_current_season(current_epoch);

        let params = create_advance_params(
            current_epoch,
            season.clone(),
            &mut emission_checkpoints_buffer,
        );

        let mut pool_data: Box<CoordinatorPoolData> = init_pool_data();

        let coordinator_index = 0;
        add_active_coordinator(&mut pool_data, coordinator_index);
        let from_epoch = 4;
        pool_data.last_updated_epoch = from_epoch;

        let _ = pool_data.advance(params);

        assert_eq!(from_epoch + 1, pool_data.last_updated_epoch);
        assert_eq!(pool_data.get_last_event().epoch, from_epoch);

        let fund_budget_event = pool_data.fund_budget[0];
        assert_eq!(fund_budget_event.num_events, 1);
        assert_eq!(fund_budget_event.events[0].epoch, from_epoch + 1); //the fund budget epch was set to current_epoch earlier
    }

    #[test]
    fn test_advance_errors_when_already_up_to_date() {
        let current_epoch = 10;
        let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();
        let season = create_current_season(current_epoch);

        let mut pool_data = init_pool_data();
        let from_epoch = 7;
        pool_data.last_updated_epoch = from_epoch;

        for _ in 0..3 {
            let params = create_advance_params(
                current_epoch,
                season.clone(),
                &mut emission_checkpoints_buffer,
            );
            let _ = pool_data.advance(params);
        }

        assert_eq!(from_epoch + 3, pool_data.last_updated_epoch);

        let params = create_advance_params(
            current_epoch,
            season.clone(),
            &mut emission_checkpoints_buffer,
        );
        let result = pool_data.advance(params);
        assert_eq!(
            result.unwrap_err(),
            CoordinatorPoolError::PoolDataAlreadyUpToDate.into()
        )
    }

    #[test]
    fn test_advance_does_not_deduct_expired_from_claimable_rewards() {
        let mut pool_data = unsafe {
            let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
            let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
            Box::from_raw(ptr)
        };

        let coordinator_key = Pubkey::new_unique();
        let coordinator_index = 0;
        pool_data.coordinators[coordinator_index] = coordinator_key;

        // Set up active coordinator
        pool_data.self_del_state[coordinator_index].total_delegation = 100;
        pool_data.del_state[coordinator_index].total_delegation = 100;
        pool_data.coordinator_emissions_config[coordinator_index] = CoordinatorEmissionConfig {
            coordinator_pct: frac_percentage(40),
            staker_pct: frac_percentage(50),
            crunch_fund_pct: frac_percentage(10),
        };

        let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();

        // Advance 52 times to fill the circular buffer
        for epoch in 1..=52 {
            let params = AdvanceEpochParams {
                current_epoch: epoch,
                season: None,
                max_effective_stake: 1000,
                base_emission: 1000,
                coordinator_fund_pct: frac_percentage(10),
                staker_fund_pct: frac_percentage(50),
                coordinator_min_activation_selfstake: 10,
                coordinator_min_active_stake: 10,
                emission_checkpoints_buffer: &mut emission_checkpoints_buffer,
            };
            let _ = pool_data.advance(params);
        }

        let claimable_after_52 = pool_data.claimable_rewards;
        assert_eq!(claimable_after_52, 52 * 610); // 31720

        // Advance one more time (53rd) - this should expire the oldest event
        let params = AdvanceEpochParams {
            current_epoch: 53,
            season: None,
            max_effective_stake: 1000,
            base_emission: 1000,
            coordinator_fund_pct: frac_percentage(10),
            staker_fund_pct: frac_percentage(50),
            coordinator_min_activation_selfstake: 10,
            coordinator_min_active_stake: 10,
            emission_checkpoints_buffer: &mut emission_checkpoints_buffer,
        };
        let _ = pool_data.advance(params);

        // AUDIT-33 FIX: Each advance adds 610 to claimable_rewards and 390 to fund_budget
        // On 53rd advance: +610 claimable (expired funds do NOT reduce claimable_rewards)
        // The 390 expired from fund_budget, but those funds were never added to claimable_rewards
        // because they never drained (expiration happens before draining)
        // Expected: 31720 + 610 = 32330
        assert_eq!(pool_data.claimable_rewards, 32330);
        assert_eq!(
            pool_data.claimable_rewards,
            claimable_after_52 + 610,
            "claimable_rewards should increase by emissions, expired funds should NOT be subtracted"
        );
    }
}
