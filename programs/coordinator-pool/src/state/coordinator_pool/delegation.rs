use {crate::errors::CoordinatorPoolError, anchor_lang::prelude::*, std::convert::TryInto};

use super::CoordinatorPoolData;

impl CoordinatorPoolData {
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
}
