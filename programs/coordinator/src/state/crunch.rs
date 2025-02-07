use anchor_lang::prelude::*;

const MAX_CRUNCHERS_PER_CRUNCH: u8 = 10;
use super::CoordinatorConfig;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CrunchState {
    Created,
    Started,
    Ended,
    LeaderboardUploaded,
    Distributed,
    MarginPaidout
}

#[account]
#[derive(InitSpace)]
pub struct Crunch {
    pub owner: Pubkey,
    pub bump: u8,
    pub reward_vault_authority_bump: u8,
    pub reward_vault: Pubkey,
    pub reward_vault_bump: u8,
    pub current_main: Pubkey, //this field is unused, we should remove it later
    pub state: CrunchState,
    pub last_payout_checkpoint_index: u16,
    pub max_models_per_cruncher: u8,
    pub payout_amount: u32,

    #[max_len(45)]
    pub coordinator_node_ip: String, // using type safe didn't work, we need to validate the ip address when we store
    #[max_len(32)]
    pub name: String,
    #[max_len(64)]
    pub description: String,
    #[max_len(MAX_CRUNCHERS_PER_CRUNCH)]
    pub crunchers: Vec<Pubkey>,
}

impl Crunch {
    pub fn calculate_burn_payout(&self, payout: u32, burn_margin_percentage: u8) -> u32 {
        payout.checked_mul(burn_margin_percentage as u32).unwrap() / 100
    }

    pub fn calculate_foundation_payout(&self, payout: u32, foundation_margin_percentage: u8) -> u32 {
        payout.checked_mul(foundation_margin_percentage as u32).unwrap() / 100
    }

    pub fn calculate_total_margins(&self, config: &CoordinatorConfig) -> u32 {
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
        let crunch = Crunch { payout_amount: 100, owner: Pubkey::default(), last_payout_checkpoint_index: 0, bump: 0, reward_vault_authority_bump: 0, reward_vault: Pubkey::default(), reward_vault_bump: 0, current_main: Pubkey::default(), state: CrunchState::Created, coordinator_node_ip: String::default(),  name: String::default(), description: String::default(), crunchers: Vec::new(), max_models_per_cruncher: 2 };
        let burn_margin_percentage = 10;
        assert_eq!(crunch.calculate_burn_payout(100, burn_margin_percentage), 10);
    }

    #[test]
    fn test_calculate_foundation_payout() {
        let crunch = Crunch { payout_amount: 100, owner: Pubkey::default(), last_payout_checkpoint_index: 0, bump: 0, reward_vault_authority_bump: 0, reward_vault: Pubkey::default(), reward_vault_bump: 0, current_main: Pubkey::default(), state: CrunchState::Created, coordinator_node_ip: String::default(), name: String::default(), description: String::default(), crunchers: Vec::new(), max_models_per_cruncher: 2 };
        let foundation_margin_percentage = 10;
        assert_eq!(crunch.calculate_foundation_payout(100, foundation_margin_percentage), 10);
    }
}   
