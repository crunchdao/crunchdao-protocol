use {
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    integration_tests::{
        coordinator_pool::{
            claim_instruction::claim,
            instructions::{add_coordinator_to_pool, add_delegation},
        },
        setup::{setup, SetupProps, TestContext},
        staking_helpers::instructions::create_stake_account,
        utils::{
            helpers::submit_transaction,
            token::{create_token_account, mint_to},
        },
    },
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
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

struct StakePosition {
    deposit: Pubkey,
    stake_account: Pubkey,
    stake_positions: Pubkey,
}

async fn setup_stake_position(
    ctx: &mut TestContext,
    staker: &Keypair,
    amount: u64,
) -> StakePosition {
    create_stake_account(&mut ctx.banks_client, staker, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    let deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), staker.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), staker.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(&staker.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)
            .expect("stake positions");

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &deposit,
        amount,
    )
    .await;

    add_delegation(
        &mut ctx.banks_client,
        staker,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        amount,
    )
    .await
    .unwrap();

    StakePosition {
        deposit,
        stake_account,
        stake_positions,
    }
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
        pool_reward_custody: ctx.slash_custody,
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
