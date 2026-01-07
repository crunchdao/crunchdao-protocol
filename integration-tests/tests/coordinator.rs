use {
    anchor_lang::prelude::*,
    coordinator::{
        constants::{CONFIG_SEED, CRUNCH_SEED},
        errors::ErrorCode,
    },
    integration_tests::{
        assert_anchor_error,
        coordinator_helpers::instructions::{
            accept_coordinator_authority, approve_coordinator, coordinator_foundation_takeover,
            create_crunch, init_coordinator_config, propose_coordinator_authority,
            register_coordinator, reject_coordinator, start_crunch, update_burn_margin_percentage,
            update_burn_wallet, update_foundation_margin_percentage, update_foundation_wallet,
        },
        coordinator_pool::instructions::{add_coordinator_to_pool, add_delegation},
        setup::{setup, SetupProps, TestContext},
        staking_helpers::{instructions::create_stake_account, positions::sync_pool_epoch},
        utils::{
            helpers::{fetch_account_data, submit_transaction},
            token::{create_associated_token_account, mint_to},
        },
    },
    shared::{
        coordinator::{Coordinator as CoordinatorAccount, CoordinatorState},
        crunch::CrunchState,
    },
    solana_program_test::BanksClient,
    solana_sdk::signature::{Keypair, Signer},
    spl_token,
    staking::constants::DEPOSIT_SEED,
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq)]
struct CoordinatorConfigAccount {
    pub bump: u8,
    pub coordinator_admin_authority: Pubkey,
    pub proposed_coordinator_admin_authority: Option<Pubkey>,
    pub reward_program_authority: Pubkey,
    pub slash_custody: Pubkey,
    pub usdc_mint: Pubkey,
    pub burn_margin_percentage: u8,
    pub foundation_margin_percentage: u8,
    pub foundation_wallet: Pubkey,
    pub burn_wallet: Pubkey,
    pub claim_expiry_seconds: u32,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq)]
struct CrunchAccount {
    pub coordinator: Pubkey,
    pub bump: u8,
    pub reward_vault_authority_bump: u8,
    pub reward_vault: Pubkey,
    pub reward_vault_bump: u8,
    pub state: CrunchState,
    pub last_checkpoint_index: u16,
    pub max_models_per_cruncher: u8,
    pub payout_amount: u64,
    pub coordinator_node_ip: String,
    pub name: String,
    pub crunchers: Vec<Pubkey>,
}

fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0
}

fn crunch_pda(name: &str) -> Pubkey {
    Pubkey::find_program_address(&[CRUNCH_SEED.as_bytes(), name.as_bytes()], &coordinator::ID).0
}

fn deserialize_account<T: AnchorDeserialize>(data: &[u8]) -> T {
    let mut slice = &data[8..];
    T::deserialize(&mut slice).expect("failed to deserialize account")
}

async fn fetch_config(banks_client: &mut BanksClient) -> CoordinatorConfigAccount {
    let account = banks_client
        .get_account(config_pda())
        .await
        .expect("account request failed")
        .expect("config not found");
    deserialize_account(&account.data)
}

async fn fetch_crunch(banks_client: &mut BanksClient, name: &str) -> CrunchAccount {
    let account = banks_client
        .get_account(crunch_pda(name))
        .await
        .expect("account request failed")
        .expect("crunch not found");
    deserialize_account(&account.data)
}

#[tokio::test]
async fn test_config_management_workflow() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: false,
        init_coordinator: false,
        init_staking: false,
        init_mint: true,
    })
    .await;

    init_coordinator_config(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    let mut config = fetch_config(&mut ctx.banks_client).await;
    assert_eq!(config.coordinator_admin_authority, ctx.payer.pubkey());
    assert_eq!(config.usdc_mint, ctx.crnch_mint.pubkey());
    assert_eq!(config.burn_margin_percentage, 5);
    assert_eq!(config.foundation_margin_percentage, 5);
    assert_eq!(config.foundation_wallet, ctx.payer.pubkey());
    assert_eq!(config.burn_wallet, ctx.payer.pubkey());
    assert!(config.proposed_coordinator_admin_authority.is_none());

    // Propose a new admin and ensure it is stored.
    propose_coordinator_authority(&mut ctx.banks_client, &ctx.payer, ctx.coordinator.pubkey())
        .await
        .unwrap();
    config = fetch_config(&mut ctx.banks_client).await;
    assert_eq!(
        config.proposed_coordinator_admin_authority,
        Some(ctx.coordinator.pubkey())
    );

    // Only the proposed admin can accept.
    let err = accept_coordinator_authority(&mut ctx.banks_client, &ctx.payer).await;
    assert_anchor_error!(err, ErrorCode::OnlyProposedAdminCanAccept);

    accept_coordinator_authority(&mut ctx.banks_client, &ctx.coordinator)
        .await
        .unwrap();

    // Former admin may no longer manage config updates.
    let err =
        propose_coordinator_authority(&mut ctx.banks_client, &ctx.payer, ctx.payer.pubkey()).await;
    assert_anchor_error!(err, ErrorCode::OnlyAdminAllowed);

    let err = update_burn_margin_percentage(&mut ctx.banks_client, &ctx.payer, 9).await;
    assert_anchor_error!(err, ErrorCode::OnlyAdminAllowed);

    let err = update_foundation_margin_percentage(&mut ctx.banks_client, &ctx.payer, 9).await;
    assert_anchor_error!(err, ErrorCode::OnlyAdminAllowed);

    let err =
        update_foundation_wallet(&mut ctx.banks_client, &ctx.payer, ctx.coordinator.pubkey()).await;
    assert_anchor_error!(err, ErrorCode::OnlyAdminAllowed);

    let err = update_burn_wallet(&mut ctx.banks_client, &ctx.payer, ctx.coordinator.pubkey()).await;
    assert_anchor_error!(err, ErrorCode::OnlyAdminAllowed);

    // Transfer the admin role back to the payer.
    propose_coordinator_authority(&mut ctx.banks_client, &ctx.coordinator, ctx.payer.pubkey())
        .await
        .unwrap();
    accept_coordinator_authority(&mut ctx.banks_client, &ctx.payer)
        .await
        .unwrap();

    // Update configuration with the correct authority.
    let new_burn_wallet = Pubkey::new_unique();
    update_burn_wallet(&mut ctx.banks_client, &ctx.payer, new_burn_wallet)
        .await
        .unwrap();

    let new_foundation_wallet = Pubkey::new_unique();
    update_foundation_wallet(&mut ctx.banks_client, &ctx.payer, new_foundation_wallet)
        .await
        .unwrap();

    update_foundation_margin_percentage(&mut ctx.banks_client, &ctx.payer, 7)
        .await
        .unwrap();
    let err = update_foundation_margin_percentage(&mut ctx.banks_client, &ctx.payer, 11).await;
    assert_anchor_error!(err, ErrorCode::InvalidFoundationMarginPercentage);

    update_burn_margin_percentage(&mut ctx.banks_client, &ctx.payer, 3)
        .await
        .unwrap();
    let err = update_burn_margin_percentage(&mut ctx.banks_client, &ctx.payer, 11).await;
    assert_anchor_error!(err, ErrorCode::InvalidBurnMarginPercentage);

    config = fetch_config(&mut ctx.banks_client).await;
    assert_eq!(config.coordinator_admin_authority, ctx.payer.pubkey());
    assert_eq!(config.burn_margin_percentage, 3);
    assert_eq!(config.foundation_margin_percentage, 7);
    assert_eq!(config.foundation_wallet, new_foundation_wallet);
    assert_eq!(config.burn_wallet, new_burn_wallet);

    // Reset to defaults for future tests.
    update_burn_wallet(&mut ctx.banks_client, &ctx.payer, ctx.payer.pubkey())
        .await
        .unwrap();
    update_foundation_wallet(&mut ctx.banks_client, &ctx.payer, ctx.payer.pubkey())
        .await
        .unwrap();
    update_foundation_margin_percentage(&mut ctx.banks_client, &ctx.payer, 5)
        .await
        .unwrap();
    update_burn_margin_percentage(&mut ctx.banks_client, &ctx.payer, 5)
        .await
        .unwrap();
}

async fn prepare_self_stake(ctx: &mut TestContext, stake_amount: u64, coordinator: Pubkey) {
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
        &ctx.pool_data_pubkey,
        &coordinator,
        stake_amount,
    )
    .await
    .unwrap();
}

async fn deposit_into_reward_vault(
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

    submit_transaction(
        banks_client,
        &[transfer_ix],
        &source_owner.pubkey(),
        &[source_owner],
        "Deposit rewards",
    )
    .await
    .unwrap();
}

#[tokio::test]
async fn test_coordinator_lifecycle_and_rejection_flow() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    init_coordinator_config(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    // Register the admin as a coordinator to enable foundation takeovers.
    let admin_coordinator = register_coordinator(
        &mut ctx.banks_client,
        &ctx.payer,
        "Authority Coordinator".into(),
    )
    .await
    .unwrap();
    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.payer.pubkey())
        .await
        .unwrap();

    // Register the test coordinator.
    let coordinator_name = "Integration Coordinator".to_string();
    let coordinator = register_coordinator(
        &mut ctx.banks_client,
        &ctx.coordinator,
        coordinator_name.clone(),
    )
    .await
    .unwrap();

    let coordinator_account: CoordinatorAccount =
        fetch_account_data(&mut ctx.banks_client, &coordinator).await;
    assert!(coordinator_account.state == CoordinatorState::Pending);
    assert_eq!(coordinator_account.owner, ctx.coordinator.pubkey());
    assert_eq!(coordinator_account.name, coordinator_name);

    // Pending coordinators cannot create crunches.
    let crunch_name = "test coordinator rejection".to_string();
    let result = create_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        ctx.crnch_mint.pubkey(),
        crunch_name.clone(),
        100_000_000,
        2,
    )
    .await;
    assert_anchor_error!(result, ErrorCode::OnlyApprovedCoordinatorsAllowed);

    // Approve and add to the coordinator pool.
    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .unwrap();

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    prepare_self_stake(&mut ctx, 500_000_000, coordinator).await;

    // Create a crunch successfully.
    create_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        ctx.crnch_mint.pubkey(),
        crunch_name.clone(),
        100_000_000,
        2,
    )
    .await
    .unwrap();

    let mut crunch_account = fetch_crunch(&mut ctx.banks_client, &crunch_name).await;
    assert_eq!(crunch_account.coordinator, coordinator);
    assert_eq!(crunch_account.state, CrunchState::Created);

    // Reject the coordinator and take over the crunch as the admin.
    reject_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .unwrap();

    let coordinator_account: CoordinatorAccount =
        fetch_account_data(&mut ctx.banks_client, &coordinator).await;
    assert!(coordinator_account.state == CoordinatorState::Rejected);

    coordinator_foundation_takeover(&mut ctx.banks_client, &ctx.payer, &crunch_name)
        .await
        .unwrap();

    crunch_account = fetch_crunch(&mut ctx.banks_client, &crunch_name).await;
    assert_eq!(crunch_account.coordinator, admin_coordinator);

    // Rejected coordinators can still deposit reward funds.
    deposit_into_reward_vault(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.coordinator,
        &ctx.crnch_mint.pubkey(),
        &crunch_account.reward_vault,
        1_000_000_000,
    )
    .await;

    // Starting the crunch with the rejected coordinator now fails.
    let err = start_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_name,
        ctx.crnch_mint.pubkey(),
    )
    .await;
    assert!(
        matches!(&err, Err(e) if e.to_string().contains("2001")),
        "Expected ConstraintHasOne (2001) but got {:?}",
        err
    );

    // The admin-controlled coordinator can start the crunch.
    start_crunch(
        &mut ctx.banks_client,
        &ctx.payer,
        &crunch_name,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    let crunch_account = fetch_crunch(&mut ctx.banks_client, &crunch_name).await;
    assert_eq!(crunch_account.state, CrunchState::Started);
}
#[path = "coordinator/crunch_models_migrate.rs"]
mod crunch_models_migrate;
#[path = "coordinator/upsert_models.rs"]
mod upsert_models;
#[path = "coordinator/upsert_models_zero_copy.rs"]
mod upsert_models_zero_copy;
