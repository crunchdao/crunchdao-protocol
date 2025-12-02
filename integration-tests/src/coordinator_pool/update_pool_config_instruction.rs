use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

/// Helper function to execute a pool config update instruction
async fn execute_pool_config_update<T: InstructionData>(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    instruction_data: T,
    instruction_name: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let accounts = coordinator_pool::accounts::UpdateConfig {
        reward_program_authority: signer.pubkey(),
        pool_config,
        system_program: system_program::ID,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: instruction_data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        instruction_name,
    )
    .await
}

pub async fn update_base_emission(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    base_emission: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator_pool::instruction::UpdateBaseEmission { base_emission };
    execute_pool_config_update(banks_client, signer, data, "UpdateBaseEmission").await
}

pub async fn update_coordinator_min_activation_selfstake(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    coordinator_min_activation_selfstake: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator_pool::instruction::UpdateCoordinatorMinActivationSelfstake {
        coordinator_min_activation_selfstake,
    };
    execute_pool_config_update(
        banks_client,
        signer,
        data,
        "UpdateCoordinatorMinActivationSelfstake",
    )
    .await
}

pub async fn update_coordinator_min_crunch_stake(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    coordinator_min_crunch_stake: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator_pool::instruction::UpdateCoordinatorMinCrunchStake {
        coordinator_min_crunch_stake,
    };
    execute_pool_config_update(
        banks_client,
        signer,
        data,
        "UpdateCoordinatorMinCrunchStake",
    )
    .await
}

pub async fn update_coordinator_max_effective_stake(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    coordinator_max_effective_stake: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator_pool::instruction::UpdateCoordinatorMaxEffectiveStake {
        coordinator_max_effective_stake,
    };
    execute_pool_config_update(
        banks_client,
        signer,
        data,
        "UpdateCoordinatorMaxEffectiveStake",
    )
    .await
}

pub async fn update_coordinator_fund_pct(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    coordinator_fund_pct: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator_pool::instruction::UpdateCoordinatorFundPct {
        coordinator_fund_pct,
    };
    execute_pool_config_update(banks_client, signer, data, "UpdateCoordinatorFundPct").await
}

pub async fn update_staker_fund_pct(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    staker_fund_pct: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator_pool::instruction::UpdateStakerFundPct { staker_fund_pct };
    execute_pool_config_update(banks_client, signer, data, "UpdateStakerFundPct").await
}
