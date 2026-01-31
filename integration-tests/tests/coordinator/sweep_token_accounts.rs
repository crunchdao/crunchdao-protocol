use {
    integration_tests::{
        coordinator_helpers::{
            crunch_helpers::setup_funded_started_crunch, instructions::sweep_token_accounts,
        },
        setup::{setup, SetupProps},
        utils::token::{create_manual_token_account, get_token_balance, mint_to},
    },
    solana_sdk::{pubkey::Pubkey, signature::Signer},
};

#[tokio::test]
async fn test_sweep_token_accounts_success() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let crunch_info = setup_funded_started_crunch(&mut ctx, "test-crunch", 1_000_000_000).await;

    // Create manual token accounts owned by reward_vault_authority
    let manual_account_1 = create_manual_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &crunch_info.reward_vault_authority,
    )
    .await;

    let manual_account_2 = create_manual_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &crunch_info.reward_vault_authority,
    )
    .await;

    // Mint tokens to manual accounts
    let amount_1 = 500_000_000;
    let amount_2 = 300_000_000;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &manual_account_1,
        amount_1,
    )
    .await;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &manual_account_2,
        amount_2,
    )
    .await;

    // Record balances before sweep
    let manual_1_balance_before = get_token_balance(&mut ctx.banks_client, &manual_account_1).await;
    let manual_2_balance_before = get_token_balance(&mut ctx.banks_client, &manual_account_2).await;
    let vault_balance_before =
        get_token_balance(&mut ctx.banks_client, &crunch_info.reward_vault).await;

    assert_eq!(manual_1_balance_before, amount_1);
    assert_eq!(manual_2_balance_before, amount_2);

    // Sweep tokens from first account
    sweep_token_accounts(
        &mut ctx.banks_client,
        &ctx.coordinator,
        "test-crunch",
        ctx.crnch_mint.pubkey(),
        manual_account_1,
    )
    .await
    .unwrap();

    // Sweep tokens from second account
    sweep_token_accounts(
        &mut ctx.banks_client,
        &ctx.coordinator,
        "test-crunch",
        ctx.crnch_mint.pubkey(),
        manual_account_2,
    )
    .await
    .unwrap();

    // Verify balances after sweep
    let manual_1_balance_after = get_token_balance(&mut ctx.banks_client, &manual_account_1).await;
    let manual_2_balance_after = get_token_balance(&mut ctx.banks_client, &manual_account_2).await;
    let vault_balance_after =
        get_token_balance(&mut ctx.banks_client, &crunch_info.reward_vault).await;

    assert_eq!(manual_1_balance_after, 0);
    assert_eq!(manual_2_balance_after, 0);
    assert_eq!(
        vault_balance_after,
        vault_balance_before + amount_1 + amount_2
    );
}

#[tokio::test]
async fn test_sweep_token_accounts_skips_zero_balance() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let crunch_info = setup_funded_started_crunch(&mut ctx, "test-crunch", 1_000_000_000).await;

    // Create empty manual token account
    let manual_account_empty = create_manual_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &crunch_info.reward_vault_authority,
    )
    .await;

    // Sweep should fail with zero balance account
    let result = sweep_token_accounts(
        &mut ctx.banks_client,
        &ctx.coordinator,
        "test-crunch",
        ctx.crnch_mint.pubkey(),
        manual_account_empty,
    )
    .await;

    assert!(result.is_err());
}
