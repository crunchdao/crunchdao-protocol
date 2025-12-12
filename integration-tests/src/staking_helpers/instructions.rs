use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction, instruction::Instruction, pubkey::Pubkey,
        signature::Keypair, signer::Signer, system_instruction, system_program,
    },
    staking::{
        constants::{
            DEPOSIT_AUTHORITY_SEED, DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED,
            STAKING_POSITIONS_SEED, TARGET_SEED, VOTING_TARGET_SEED,
        },
        state::PositionData,
    },
};

/// Initialize staking config
///
/// This creates the staking config account and voting target metadata account.
/// The staking config is required by coordinator-pool's initialize_pool instruction.
///
/// Account structure:
/// - signer: The payer and initial staking admin authority
/// - config: Staking config PDA (to be created)
/// - voting_target_metadata: Voting target metadata PDA (to be created)
/// - system_program: System program
pub async fn init_staking_config(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    crnch_mint: Pubkey,
    pool_authority: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    // Derive PDAs
    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let voting_target_metadata = Pubkey::find_program_address(
        &[TARGET_SEED.as_bytes(), VOTING_TARGET_SEED.as_bytes()],
        &staking::ID,
    )
    .0;

    // Create a dummy governance realm for testing
    // In production, this would be the actual Solana governance realm
    let crnch_governance_realm = Pubkey::new_unique();

    // Build the StakingConfig parameter
    let config_data = staking::state::StakingConfig {
        bump: 0, // Will be set by the program
        crnch_mint,
        staking_admin_authority: payer.pubkey(),
        proposed_staking_admin_authority: None,
        pool_authority,
        crnch_governance_realm,
    };

    // Build the accounts
    let accounts = vec![
        solana_sdk::instruction::AccountMeta::new(payer.pubkey(), true),
        solana_sdk::instruction::AccountMeta::new(staking_config, false),
        solana_sdk::instruction::AccountMeta::new(voting_target_metadata, false),
        solana_sdk::instruction::AccountMeta::new_readonly(system_program::ID, false),
    ];

    // Manually build instruction data with discriminator
    // The discriminator for init_config is derived from sha256("global:init_config")[..8]
    let mut data = vec![23, 235, 115, 232, 168, 96, 1, 231]; // init_config discriminator

    // Serialize the StakingConfig using borsh
    use anchor_lang::AnchorSerialize;
    config_data.serialize(&mut data).unwrap();

    // Build the instruction
    let instruction = Instruction {
        program_id: staking::ID,
        accounts,
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Init staking config",
    )
    .await
}

/// Create a stake account for a user
///
/// This creates the user's staking account, deposit ATA, and positions account.
/// The positions account is derived using create_with_seed and must be zero-initialized.
///
/// Account structure:
/// - payer: The user creating their stake account (signer)
/// - config: Staking config PDA
/// - crunch_mint: CRNCH mint
/// - deposit_authority: Deposit authority PDA
/// - user_deposit: User deposit ATA (to be created)
/// - staking_account: Staking account PDA (to be created)
/// - stake_account_positions: Positions account (derived with create_with_seed)
/// - system_program: System program
/// - token_program: Token program
pub async fn create_stake_account(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    crnch_mint: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    // Derive PDAs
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

    // Derive the positions account address using create_with_seed
    // This matches what the staking program expects
    let positions_pubkey =
        Pubkey::create_with_seed(&payer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    // First, create the positions account (zero-initialized)
    // Size needs to match what the program expects for PositionData
    let initial_capacity: usize = 8;
    let positions_size =
        PositionData::LEN + staking::state::POSITION_BUFFER_SIZE * initial_capacity;
    let rent = banks_client.get_rent().await?;
    let lamports = rent.minimum_balance(positions_size);

    let create_positions_ix = system_instruction::create_account_with_seed(
        &payer.pubkey(),
        &positions_pubkey,
        &payer.pubkey(),
        STAKING_POSITIONS_SEED,
        lamports,
        positions_size as u64,
        &staking::ID,
    );

    submit_transaction(
        banks_client,
        &[create_positions_ix],
        &payer.pubkey(),
        &[payer],
        "Create positions account",
    )
    .await?;

    // Build the accounts using Anchor's ToAccountMetas trait
    use anchor_lang::ToAccountMetas;
    let accounts = staking::accounts::CreateStakeAccount {
        payer: payer.pubkey(),
        config: staking_config,
        crunch_mint: crnch_mint,
        deposit_authority,
        user_deposit,
        staking_account,
        stake_account_positions: positions_pubkey,
        rent: solana_sdk::sysvar::rent::ID,
        token_program: spl_token::ID,
        system_program: solana_sdk::system_program::ID,
    };

    // Use Anchor's InstructionData trait to get the correct discriminator and data
    use anchor_lang::InstructionData;
    let data = staking::instruction::CreateStakeAccount {}.data();

    // Build the instruction
    let instruction = Instruction {
        program_id: staking::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Create stake account",
    )
    .await
}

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
