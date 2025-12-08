use anchor_lang::prelude::*;

//300 is about the max number of crunchers that can be created for a crunch
//otherwise the account will exceed the max size of 10240
const MAX_CRUNCHERS_PER_CRUNCH: u16 = 300;

use crate::constants::MAX_CRUNCH_NAME_LENGTH;

use super::CoordinatorConfig;

#[account]
#[derive(InitSpace)]
pub struct CrunchRegistrationState {
    pub bump: u8,
    pub crunch: Pubkey,
    pub next_index: u16,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CrunchState {
    Created,
    Started,
    Ended,
    MarginPaidout,
    Drained,
}

#[account]
#[derive(InitSpace)]
pub struct Crunch {
    pub coordinator: Pubkey,
    pub bump: u8,
    pub reward_vault_authority_bump: u8,
    pub reward_vault: Pubkey,
    pub reward_vault_bump: u8,
    pub state: CrunchState,
    pub last_checkpoint_index: u16,
    pub max_models_per_cruncher: u8,
    pub payout_amount: u64,

    #[max_len(45)]
    pub coordinator_node_ip: String, // using type safe didn't work, we need to validate the ip address when we store
    #[max_len(MAX_CRUNCH_NAME_LENGTH)]
    pub name: String,
    #[max_len(MAX_CRUNCHERS_PER_CRUNCH)]
    //crunchers vec is deprecated, is not being filled in register.
    //same info is available through CheckpointClaimRecord
    pub crunchers: Vec<Pubkey>,
}

impl Crunch {
    pub fn calculate_burn_payout(&self, payout: u64, burn_margin_percentage: u8) -> u64 {
        payout.checked_mul(burn_margin_percentage as u64).unwrap() / 100
    }

    pub fn calculate_foundation_payout(
        &self,
        payout: u64,
        foundation_margin_percentage: u8,
    ) -> u64 {
        payout
            .checked_mul(foundation_margin_percentage as u64)
            .unwrap()
            / 100
    }

    pub fn calculate_total_margins(&self, config: &CoordinatorConfig) -> u64 {
        let burn_marging_percentage = config.burn_margin_percentage;
        let foundation_marging_percentage = config.foundation_margin_percentage;
        self.calculate_burn_payout(self.payout_amount, burn_marging_percentage)
            + self.calculate_foundation_payout(self.payout_amount, foundation_marging_percentage)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calculate_burn_payout() {
        let crunch = Crunch {
            payout_amount: 100,
            coordinator: Pubkey::default(),
            last_checkpoint_index: 0,
            bump: 0,
            reward_vault_authority_bump: 0,
            reward_vault: Pubkey::default(),
            reward_vault_bump: 0,
            state: CrunchState::Created,
            coordinator_node_ip: String::default(),
            name: String::default(),
            crunchers: Vec::new(),
            max_models_per_cruncher: 2,
        };
        let burn_margin_percentage = 10;
        assert_eq!(
            crunch.calculate_burn_payout(100, burn_margin_percentage),
            10
        );
    }

    #[test]
    fn test_calculate_foundation_payout() {
        let crunch = Crunch {
            payout_amount: 100,
            coordinator: Pubkey::default(),
            last_checkpoint_index: 0,
            bump: 0,
            reward_vault_authority_bump: 0,
            reward_vault: Pubkey::default(),
            reward_vault_bump: 0,
            state: CrunchState::Created,
            coordinator_node_ip: String::default(),
            name: String::default(),
            crunchers: Vec::new(),
            max_models_per_cruncher: 2,
        };
        let foundation_margin_percentage = 10;
        assert_eq!(
            crunch.calculate_foundation_payout(100, foundation_margin_percentage),
            10
        );
    }
}
