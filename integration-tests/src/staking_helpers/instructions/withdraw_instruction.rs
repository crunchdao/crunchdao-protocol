use {
    crate::{staking_helpers::pda as staking_pda, utils::helpers::submit_transaction},
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::STAKING_POSITIONS_SEED,
};

pub async fn withdraw(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    crnch_mint: Pubkey,
    user_wallet: &Pubkey,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let staking_config = staking_pda::staking_config_pda();
    let (staking_account, _) = staking_pda::staking_account_pda(&payer.pubkey());
    let (deposit_authority, _) = staking_pda::deposit_authority_pda(&staking_account);
    let (user_deposit, _) = staking_pda::deposit_pda(&payer.pubkey());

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
