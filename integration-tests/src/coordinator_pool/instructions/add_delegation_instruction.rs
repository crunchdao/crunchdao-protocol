use {
    crate::{
        coordinator_pool::pda as pool_pda, staking_helpers::pda as staking_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    staking::constants::STAKING_POSITIONS_SEED,
};

/// Add delegation to a coordinator
///
/// Account structure:
/// - signer: The delegator
/// - coordinator_pool_data: Pool data account
/// - pool_config: Pool config PDA
/// - coordinator: The coordinator being delegated to
/// - config_account: Staking config PDA
/// - stake_account: Staking account PDA (from staking program)
/// - stake_positions: Positions account (from staking program)
/// - user_deposit: User deposit ATA (from staking program)
/// - staking_program: Staking program
pub async fn add_delegation(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config = pool_pda::pool_config_pda();
    let staking_config = staking_pda::staking_config_pda();
    let (stake_account, _) = staking_pda::staking_account_pda(&signer.pubkey());

    let stake_positions =
        Pubkey::create_with_seed(&signer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let (user_deposit, _) = staking_pda::deposit_pda(&signer.pubkey());

    let accounts = coordinator_pool::accounts::Delegate {
        signer: signer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        pool_config,
        coordinator: *coordinator,
        config_account: staking_config,
        stake_account,
        stake_positions,
        stake_account_custody: user_deposit,
        staking_program: staking::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::Delegate { amount };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    // Add compute budget instruction to increase compute units
    // The staking program's create_position/close_position instruction (nested) requires significant compute
    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &signer.pubkey(),
        &[signer],
        "Delegate",
    )
    .await
}
