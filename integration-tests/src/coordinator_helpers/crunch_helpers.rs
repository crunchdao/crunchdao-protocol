use {
    crate::{
        coordinator_helpers::instructions::{
            approve_coordinator, create_crunch, init_coordinator_config, register_coordinator,
            start_crunch,
        },
        coordinator_pool::instructions::{add_coordinator_to_pool, add_delegation},
        setup::TestContext,
        staking_helpers::{instructions::create_stake_account, positions::sync_pool_epoch},
        utils::token::{create_associated_token_account, mint_to},
    },
    coordinator::constants::{CRUNCH_AUTHORITY_SEED, CRUNCH_VAULT_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        transaction::Transaction,
    },
    staking::constants::DEPOSIT_SEED,
};

/// Prepare self-stake for a coordinator to meet minimum requirements
pub async fn prepare_coordinator_self_stake(
    ctx: &mut TestContext,
    stake_amount: u64,
    coordinator_pda: Pubkey,
) {
    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    let deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &deposit,
        stake_amount,
    )
    .await;

    sync_pool_epoch(ctx).await;

    add_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data.pubkey(),
        &coordinator_pda,
        stake_amount,
    )
    .await
    .unwrap();
}

/// Deposit tokens into a crunch reward vault
pub async fn deposit_into_crunch_vault(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    source_owner: &Keypair,
    mint: &Pubkey,
    destination: &Pubkey,
    amount: u64,
) {
    let ata =
        create_associated_token_account(banks_client, payer, &source_owner.pubkey(), mint).await;
    mint_to(banks_client, payer, mint, &ata, amount).await;

    let transfer_ix = spl_token::instruction::transfer(
        &spl_token::ID,
        &ata,
        destination,
        &source_owner.pubkey(),
        &[],
        amount,
    )
    .unwrap();

    let recent_blockhash = banks_client.get_latest_blockhash().await.unwrap();
    let transaction = Transaction::new_signed_with_payer(
        &[transfer_ix],
        Some(&source_owner.pubkey()),
        &[source_owner],
        recent_blockhash,
    );

    banks_client.process_transaction(transaction).await.unwrap();
}

/// Helper struct containing all relevant pubkeys for a started crunch
pub struct StartedCrunchInfo {
    pub crunch_pda: Pubkey,
    pub reward_vault: Pubkey,
    pub reward_vault_authority: Pubkey,
    pub coordinator_pda: Pubkey,
}

/// Setup a complete funded and started crunch for testing
/// This handles: coordinator registration, approval, pool addition, staking, crunch creation, funding, and starting
pub async fn setup_funded_started_crunch(
    ctx: &mut TestContext,
    crunch_name: &str,
    payout_amount: u64,
) -> StartedCrunchInfo {
    // Initialize coordinator config
    init_coordinator_config(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    // Register and approve coordinator
    let coordinator_pda = register_coordinator(
        &mut ctx.banks_client,
        &ctx.coordinator,
        "test-coord".to_string(),
    )
    .await
    .unwrap();

    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .unwrap();

    // Add coordinator to pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data.pubkey(),
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Prepare self stake
    prepare_coordinator_self_stake(ctx, 500_000_000, coordinator_pda).await;

    // Create crunch
    create_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data.pubkey(),
        ctx.crnch_mint.pubkey(),
        crunch_name.to_string(),
        payout_amount,
        10,
    )
    .await
    .unwrap();

    // Derive crunch-related PDAs
    let crunch_pda =
        Pubkey::find_program_address(&[b"crunch", crunch_name.as_bytes()], &coordinator::ID).0;

    let reward_vault_authority = Pubkey::find_program_address(
        &[CRUNCH_AUTHORITY_SEED.as_bytes(), crunch_pda.as_ref()],
        &coordinator::ID,
    )
    .0;

    let reward_vault = Pubkey::find_program_address(
        &[CRUNCH_VAULT_SEED.as_bytes(), crunch_pda.as_ref()],
        &coordinator::ID,
    )
    .0;

    // Fund the reward vault
    deposit_into_crunch_vault(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.coordinator,
        &ctx.crnch_mint.pubkey(),
        &reward_vault,
        payout_amount,
    )
    .await;

    // Start the crunch
    start_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_name,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    StartedCrunchInfo {
        crunch_pda,
        reward_vault,
        reward_vault_authority,
        coordinator_pda,
    }
}
