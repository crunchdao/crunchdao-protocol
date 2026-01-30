use {
    crate::{shared_helpers::pda as shared_pda, utils::helpers::submit_transaction},
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::associated_token::get_associated_token_address,
    coordinator_pool::constants::{
        COORDINATOR_POOL_CONFIG, CRUNCH_MODEL_CLAIM_RECORD_SEED, CRUNCH_MODEL_POOL_SEED,
        DEPOSIT_SEED,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    spl_token::ID as TOKEN_PROGRAM_ID,
    staking::constants::{DEPOSIT_AUTHORITY_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED},
};

pub async fn claim_model_rewards(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    crunch: &Pubkey,
    cruncher_wallet: &Pubkey,
    crnch_mint: &Pubkey,
    slash_custody: &Pubkey,
    stake_positions: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let (cruncher_pda, _) = shared_pda::cruncher_pda(cruncher_wallet);

    let model_rewards_claim_record = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_CLAIM_RECORD_SEED.as_bytes(),
            crunch.as_ref(),
            cruncher_pda.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    // Fetch the claim record (now initialized during first stake)
    let claim_record_data = banks_client
        .get_account(model_rewards_claim_record)
        .await?
        .ok_or("Model rewards claim record not found")?;

    // CrunchModelRewardsClaimRecord layout:
    // - Bytes 0-7: discriminator
    // - Bytes 8-39: cruncher_wallet (Pubkey, 32 bytes)
    // - Bytes 40-47: last_epoch (u64)
    // - Byte 48: bump (u8)
    let last_epoch = u64::from_le_bytes([
        claim_record_data.data[40],
        claim_record_data.data[41],
        claim_record_data.data[42],
        claim_record_data.data[43],
        claim_record_data.data[44],
        claim_record_data.data[45],
        claim_record_data.data[46],
        claim_record_data.data[47],
    ]);

    let next_epoch = last_epoch + 1;

    let crunch_model_rewards = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SEED.as_bytes(),
            crunch.as_ref(),
            &next_epoch.to_le_bytes(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let payout_claim_record = shared_pda::checkpoint_claim_record_pda(crunch, &cruncher_pda).0;

    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let pool_reward_custody = get_associated_token_address(&pool_config, crnch_mint);

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let deposit_authority = Pubkey::find_program_address(
        &[DEPOSIT_AUTHORITY_SEED.as_bytes(), stake_account.as_ref()],
        &staking::ID,
    )
    .0;

    let deposit_custody = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::ClaimModelRewards {
        signer: signer.pubkey(),
        crunch: *crunch,
        cruncher: cruncher_pda,
        crunch_model_rewards,
        model_rewards_claim_record,
        payout_claim_record,
        pool_config,
        pool_reward_custody,
        staking_config,
        stake_account,
        stake_positions: *stake_positions,
        stake_account_owner: signer.pubkey(),
        deposit_authority,
        deposit_custody,
        slash_custody: *slash_custody,
        staking_program: staking::ID,
        system_program: system_program::ID,
        token_program: TOKEN_PROGRAM_ID,
    };

    let data = coordinator_pool::instruction::ClaimModelRewards {};

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &signer.pubkey(),
        &[signer],
        "ClaimModelRewards",
    )
    .await
}
