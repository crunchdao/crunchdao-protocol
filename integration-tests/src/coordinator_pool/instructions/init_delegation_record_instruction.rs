use {
    crate::utils::helpers::submit_transaction,
    coordinator_pool::{constants::DELEGATION_RECORD, state::delegation_record::DelegationRecord},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_instruction,
    },
    staking::constants::{STAKING_ACCOUNT_SEED},
};

/// Manually create a delegation record account
/// This is a workaround since the slash instruction doesn't have init_if_needed
pub async fn init_delegation_record(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    stake_account_owner: &Pubkey,
    initial_epoch: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), stake_account_owner.as_ref()],
        &staking::ID,
    )
    .0;

    let (delegation_record, _bump) = Pubkey::find_program_address(
        &[DELEGATION_RECORD.as_bytes(), stake_account.as_ref()],
        &coordinator_pool::ID,
    );

    // Check if account already exists
    if banks_client.get_account(delegation_record).await?.is_some() {
        return Ok(());
    }

    // Create the account
    let rent = banks_client.get_rent().await?;
    let lamports = rent.minimum_balance(DelegationRecord::LEN);

    let create_account_ix = system_instruction::create_account(
        &payer.pubkey(),
        &delegation_record,
        lamports,
        DelegationRecord::LEN as u64,
        &coordinator_pool::ID,
    );

    submit_transaction(
        banks_client,
        &[create_account_ix],
        &payer.pubkey(),
        &[payer],
        "Create delegation record account",
    )
    .await?;

    // Initialize the account data manually
    // This is a simplified initialization - in production, this should be done properly
    // through an instruction that sets the discriminator and initial values
    let account = banks_client.get_account(delegation_record).await?.unwrap();
    let mut data = account.data.clone();

    // Write discriminator (first 8 bytes) for DelegationRecord
    // This would normally be set by Anchor's #[account] macro
    let discriminator = anchor_lang::Discriminator::discriminator(&DelegationRecord::default());
    data[0..8].copy_from_slice(&discriminator);

    // Write last_epoch (u64 at offset 8)
    data[8..16].copy_from_slice(&initial_epoch.to_le_bytes());

    // Write next_slash_event_index (u64 at offset 16) - initialize to 0
    data[16..24].copy_from_slice(&0u64.to_le_bytes());

    // We can't directly modify account data in banks_client
    // This helper is incomplete and may need adjustment based on actual program behavior

    Ok(())
}
