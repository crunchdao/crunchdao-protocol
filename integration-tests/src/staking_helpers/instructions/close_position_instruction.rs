use {
    crate::{
        setup::TestContext, staking_helpers::pda as staking_pda, utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::state::TargetWithParameters,
};

pub async fn close_position(
    ctx: &mut TestContext,
    user: &Keypair,
    stake_positions_pubkey: &Pubkey,
    index: u8,
    target_with_parameters: TargetWithParameters,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let (stake_account, _) = staking_pda::staking_account_pda(&user.pubkey());
    let config = staking_pda::staking_config_pda();

    let accounts = staking::accounts::ClosePosition {
        user_key: user.pubkey(),
        stake_positions: *stake_positions_pubkey,
        stake_account,
        config,
        target_account: None,
        pool_authority: Some(ctx.pool_config_pubkey),
        system_program: solana_sdk::system_program::ID,
    };

    let data = staking::instruction::ClosePosition {
        index,
        target_with_parameters,
        amount,
    }
    .data();

    let instruction = Instruction {
        program_id: staking::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        &mut ctx.banks_client,
        &[instruction],
        &ctx.payer.pubkey(),
        &[&ctx.payer, user],
        "close_position",
    )
    .await
}
