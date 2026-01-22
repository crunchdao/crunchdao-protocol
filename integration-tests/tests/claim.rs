use {
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    integration_tests::{
        coordinator_helpers::instructions::approve_coordinator,
        coordinator_pool::instructions::{add_coordinator_to_pool, claim},
        setup::{setup, SetupProps},
        staking_helpers::positions::setup_stake_position,
        utils::{helpers::submit_transaction, token::create_token_account},
    },
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    std::convert::TryFrom,
};

#[tokio::test]
async fn test_claim_rejects_invalid_pool_reward_custody() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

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

    let coordinator = clone_keypair(&ctx.coordinator);
    let position = setup_stake_position(&mut ctx, &coordinator, 1_000_000).await;

    let result = claim(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &position.deposit, // wrong authority: owned by stake account owner
        &ctx.coordinator.pubkey(),
        &ctx.coordinator.pubkey(),
    )
    .await;

    let err = result.expect_err("claim should fail for invalid pool_reward_custody");
    let msg = format!("{:?}", err);
    assert!(
        msg.contains("Custom(2015)"),
        "Expected ConstraintTokenOwner (0x7df) but got {msg}"
    );
}

fn clone_keypair(keypair: &Keypair) -> Keypair {
    Keypair::try_from(&keypair.to_bytes()[..]).expect("failed to clone keypair")
}

#[tokio::test]
async fn test_claim_rejects_invalid_stake_account_custody() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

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

    let coordinator = clone_keypair(&ctx.coordinator);
    let position = setup_stake_position(&mut ctx, &coordinator, 1_000_000).await;

    let wrong_custody_account = Keypair::new();
    create_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &wrong_custody_account,
        &ctx.crnch_mint.pubkey(),
        &ctx.payer.pubkey(),
    )
    .await;
    let wrong_custody = wrong_custody_account.pubkey();

    let delegation_record = Pubkey::find_program_address(
        &[
            coordinator_pool::constants::DELEGATION_RECORD.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
            position.stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::Claim {
        payer: ctx.payer.pubkey(),
        stake_positions: position.stake_positions,
        coordinator_pool_data: ctx.pool_data_pubkey,
        pool_config: ctx.pool_config_pubkey,
        pool_reward_custody: ctx.reward_custody,
        stake_account_custody: wrong_custody,
        coordinator: ctx.coordinator.pubkey(),
        stake_account: position.stake_account,
        delegation_record,
        token_program: spl_token::ID,
        system_program: solana_sdk::system_program::ID,
    };

    let instruction = solana_sdk::instruction::Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: coordinator_pool::instruction::Claim {}.data(),
    };

    let result = submit_transaction(
        &mut ctx.banks_client,
        &[instruction],
        &ctx.payer.pubkey(),
        &[&ctx.payer],
        "ClaimWithWrongCustody",
    )
    .await;

    let err = result.expect_err("claim should fail for invalid stake_account_custody");
    let msg = format!("{:?}", err);
    assert!(
        msg.contains("Custom(2006)"),
        "Expected ConstraintSeeds (0x7d6) but got {msg}"
    );
}
