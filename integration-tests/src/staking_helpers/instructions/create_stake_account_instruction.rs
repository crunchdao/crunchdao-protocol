use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_instruction,
    },
    staking::{
        constants::{
            DEPOSIT_AUTHORITY_SEED, DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED,
            STAKING_POSITIONS_SEED,
        },
        state::PositionData,
    },
};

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

    // This matches what the staking program expects
    let positions_pubkey =
        Pubkey::create_with_seed(&payer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    // Check if positions account already exists
    let positions_exists = banks_client.get_account(positions_pubkey).await?.is_some();

    if !positions_exists {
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
    }

    // Build the accounts using Anchor's ToAccountMetas trait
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
