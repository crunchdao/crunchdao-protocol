use {
    crate::{constants::MAX_EVENTS, utils::types::frac64},
    anchor_lang::prelude::*,
    staking::state::{DynamicPositionArray, PositionState, TargetWithParameters},
    std::convert::TryInto,
};

use super::CoordinatorPoolData;

impl CoordinatorPoolData {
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
                event.y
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
}

#[cfg(test)]
mod tests {

    use super::super::rest::tests::TestStakingState;
    use super::*;
    use crate::{
        state::{
            coordinator_pool::{AdvanceEpochParams, DelegationState},
            event::Event,
            season::Season,
        },
        utils::types::{CRUNCH_DECIMALS_MULTIPLIER, FRAC_64_MULTIPLIER, FRAC_64_MULTIPLIER_U128},
    };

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
    fn test_calculate_seasons_reward() {
        let mut pool_data = Box::new(CoordinatorPoolData::default());

        let mut test_staking_state = TestStakingState::new();

        // Create coordinator 1
        let coordinator_1_key = Pubkey::new_unique();
        let (coordinator_1_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_1_key);
        let coordinator_1_index = 123;
        pool_data.coordinators[coordinator_1_index] = coordinator_1_key;
        test_staking_state.create_stake_account(coordinator_1_stake_account);

        // Create coordinator 2
        let coordinator_2_key = Pubkey::new_unique();
        let (coordinator_2_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_2_key);
        let coordinator_2_index = 4;
        pool_data.coordinators[coordinator_2_index] = coordinator_2_key;
        test_staking_state.create_stake_account(coordinator_2_stake_account);

        // Set up the stake position of the delegators
        let delegator_1_stake_account = Pubkey::new_unique();
        let delegator_2_stake_account = Pubkey::new_unique();
        test_staking_state.create_stake_account(delegator_1_stake_account);
        test_staking_state.create_stake_account(delegator_2_stake_account);

        let epoch_emission = 1000_000_000;
        let tolerance = epoch_emission / 50_000; // for a 0.002% bound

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
                100_000,
                0,
            )
            .unwrap();

        // Coordinator 2 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &coordinator_2_stake_account,
                200_000,
                0,
            )
            .unwrap();

        // Delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                10_000,
                0,
            )
            .unwrap();

        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                10_000,
                0,
            )
            .unwrap();

        // advance the epoch
        pool_data
            .advance(AdvanceEpochParams {
                current_epoch: 1,
                season: season.clone(),
                max_effective_stake: u64::MAX,
                base_emission: epoch_emission,
                coordinator_fund_pct: 10 * FRAC_64_MULTIPLIER,
                staker_fund_pct: 90 * FRAC_64_MULTIPLIER,
                coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
                coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            })
            .unwrap();
        assert_eq!(pool_data.last_updated_epoch, 1);
        assert_eq!(pool_data.num_events, 1);
        assert_eq!(pool_data.claimable_rewards, epoch_emission);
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

        pool_data
            .advance(AdvanceEpochParams {
                current_epoch: 2,
                season: season.clone(),
                max_effective_stake: u64::MAX,
                base_emission: epoch_emission,
                coordinator_fund_pct: 10 * FRAC_64_MULTIPLIER,
                staker_fund_pct: 90 * FRAC_64_MULTIPLIER,
                coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
                coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            })
            .unwrap();
        assert_eq!(pool_data.last_updated_epoch, 2);
        assert_eq!(pool_data.num_events, 2);
        assert_eq!(pool_data.claimable_rewards, epoch_emission * 2);

        let event_1_coordinator_1_data =
            pool_data.events[1].event_data[coordinator_1_index].clone();
        let event_1_coordinator_2_data =
            pool_data.events[1].event_data[coordinator_2_index].clone();

        //event 1 checks
        /*assert_eq!(event_1_coordinator_1_data.self_reward_ratio, 3124999999687);
        assert_eq!(event_1_coordinator_1_data.other_reward_ratio, 3124999968750);

        // total should add up to 100%
        let total_reward_ratio = event_1_coordinator_1_data.self_reward_ratio
            + event_1_coordinator_1_data.other_reward_ratio
            + event_1_coordinator_2_data.self_reward_ratio
            + event_1_coordinator_2_data.other_reward_ratio;

        msg!("total_reward_ratio: {}", total_reward_ratio);
        // Allow for small rounding errors (up to 2 parts per million)
        //assert!(total_reward_ratio, );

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

        assert_eq!(delegator_reward, 31249999);
        assert_eq!(coordinator_reward, 312499996);

        assert_eq!(delegator_2_reward, 31249999);
        assert_eq!(coordinator_2_reward, 624999991);

        let total_rewards_epoch_1 =
            delegator_2_reward + coordinator_2_reward + delegator_reward + coordinator_reward;
        msg!(
            "total_rewards_epoch_1: {}, emission: {}",
            total_rewards_epoch_1,
            epoch_emission
        );
        assert!(total_rewards_epoch_1.abs_diff(epoch_emission) <= tolerance.into());

        ///////////////////////////////
        // Second Epoch
        //////////////////////////////

        pool_data
            .advance(AdvanceEpochParams {
                current_epoch: 3,
                season: season.clone(),
                max_effective_stake: 1000000,
                base_emission: epoch_emission,
                coordinator_fund_pct: 10 * FRAC_64_MULTIPLIER,
                staker_fund_pct: 90 * FRAC_64_MULTIPLIER,
                coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
                coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            })
            .unwrap();
        assert_eq!(pool_data.last_updated_epoch, 3);
        assert_eq!(pool_data.num_events, 3);
        assert_eq!(pool_data.claimable_rewards, epoch_emission * 3);

        assert_eq!(pool_data.last_updated_epoch, 3);
        let event_2_coordinator_1_data =
            pool_data.events[2].event_data[coordinator_1_index].clone();
        let event_2_coordinator_2_data =
            pool_data.events[2].event_data[coordinator_2_index].clone();

        assert_eq!(event_1_coordinator_2_data.self_reward_ratio, 3124999998750);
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

        assert!(total_rewards_epoch_2_only.abs_diff(epoch_emission) <= tolerance.into());

        // TODO: Claim and check if rewards are correct
        // TODO: what happens if no stake is set at first epoch? where do the claimable rewards go to? prob not a big issue */
    }

    #[test]
    fn test_global_ratio_calculation_with_real_world_values() {
        // These values are from the actual advance_epoch logs:
        // Program logged: "advance: current_epoch=20406, last_updated_epoch=20405, total_stake_of_epoch=7500046500003, season_emission=1000000000"
        // Program logged: "Coordinator 1: self_del=0, other_del=2500003000000, total=2500003000000, self_delta=0, other_delta=0"
        // Program logged: "Coordinator 1: global_self_ratio=0, global_other_ratio=0, epoch_emission=1000000000"
        // Program logged: "Coordinator 2: self_del=0, other_del=5000043500003, total=5000043500003, self_delta=0, other_delta=0"
        // Program logged: "Coordinator 2: global_self_ratio=0, global_other_ratio=0, epoch_emission=1000000000"

        let total_stake_of_epoch = 7_500_046_500_003u64;
        let coord1_self_del = 0u64;
        let coord1_other_del = 2_500_003_000_000u64;
        let coord1_total = coord1_self_del + coord1_other_del;

        let coord1_global_self_ratio = CoordinatorPoolData::calculate_global_self_ratio(
            coord1_self_del,
            coord1_total,
            total_stake_of_epoch,
        );

        let coord1_global_other_ratio = CoordinatorPoolData::calculate_global_other_ratio(
            coord1_other_del,
            coord1_total,
            total_stake_of_epoch,
        );

        // Coordinator 2: ~5 CRNCH (5,000.0435 CRNCH = 5,000,043,500,003 lamports)
        let coord2_self_del = 0u64;
        let coord2_other_del = 5_000_043_500_003u64;
        let coord2_total = coord2_self_del + coord2_other_del;

        let coord2_global_self_ratio = CoordinatorPoolData::calculate_global_self_ratio(
            coord2_self_del,
            coord2_total,
            total_stake_of_epoch,
        );

        let coord2_global_other_ratio = CoordinatorPoolData::calculate_global_other_ratio(
            coord2_other_del,
            coord2_total,
            total_stake_of_epoch,
        );

        // Print the results for debugging
        msg!("=== Real-world ratio calculation test ===");
        msg!(
            "Total stake: {} lamports (~{} CRNCH)",
            total_stake_of_epoch,
            total_stake_of_epoch / 1_000_000_000
        );
        msg!("");
        msg!(
            "Coordinator 1: {} lamports (~{} CRNCH)",
            coord1_total,
            coord1_total / 1_000_000_000
        );
        msg!("  global_self_ratio: {}", coord1_global_self_ratio);
        msg!("  global_other_ratio: {}", coord1_global_other_ratio);
        msg!("");
        msg!(
            "Coordinator 2: {} lamports (~{} CRNCH)",
            coord2_total,
            coord2_total / 1_000_000_000
        );
        msg!("  global_self_ratio: {}", coord2_global_self_ratio);
        msg!("  global_other_ratio: {}", coord2_global_other_ratio);
        msg!("");

        // The current implementation results in 0 for all ratios due to precision loss
        // This demonstrates the bug where FRAC_64_MULTIPLIER (1_000_000) is too small
        // to handle lamport-scale delegation amounts
        assert_eq!(
            coord1_global_self_ratio, 0,
            "Expected 0 due to precision loss bug"
        );
        assert_eq!(
            coord1_global_other_ratio, 133332,
            "Increase precision reward rate per token scaled by FRAC_64_MULTIPLIER"
        );
        assert_eq!(
            coord2_global_self_ratio, 0,
            "Expected 0 because coord2_self_del is 0"
        );
        assert_eq!(
            coord2_global_other_ratio, 133332,
            "Increase precision reward rate per token scaled by FRAC_64_MULTIPLIER"
        );

        // To fix this, FRAC_64_MULTIPLIER would need to be increased from 1_000_000
        // to something like 1_000_000_000_000_000 (10^15) to maintain precision
        // with lamport-scale numbers (billions of lamports)

        msg!("WARNING: All ratios are 0 due to precision loss!");
        msg!("This is a critical bug - no rewards will be distributed!");
        msg!(
            "FRAC_64_MULTIPLIER ({}) is too small for lamport amounts",
            FRAC_64_MULTIPLIER
        );
    }
}
