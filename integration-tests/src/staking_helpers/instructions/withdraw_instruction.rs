use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::{
        DEPOSIT_AUTHORITY_SEED, DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED,
        STAKING_POSITIONS_SEED,
    },
};

pub async fn withdraw(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    crnch_mint: Pubkey,
    user_wallet: &Pubkey,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let staking_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let deposit_authority = Pubkey::find_program_address(
        &[DEPOSIT_AUTHORITY_SEED.as_bytes(), staking_account.as_ref()],
        &staking::ID,
    )
    .0;

    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(&payer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let accounts = staking::accounts::Withdraw {
        payer: payer.pubkey(),
        staking_config,
        stake_positions,
        crunch_mint: crnch_mint,
        deposit_authority,
        user_deposit,
        user_wallet: *user_wallet,
        staking_account,
        token_program: spl_token::ID,
    };

    let data = staking::instruction::Withdraw { amount }.data();
    let instruction = Instruction {
        program_id: staking::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &payer.pubkey(),
        &[payer],
        "Withdraw stake",
    )
    .await
}
