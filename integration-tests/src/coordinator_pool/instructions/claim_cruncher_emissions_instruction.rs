use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    coordinator_pool::{accounts::ClaimCrunchEmissions, constants::ADDRESS_INDEX_MAP_ITEM_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

pub async fn claim_cruncher_emissions(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    pool_config_pubkey: &Pubkey,
    pool_reward_custody: &Pubkey,
    epoch_emission_custody: &Pubkey,
    coordinator: &Pubkey,
    epoch_claim_record: &Pubkey,
    epoch_claim_record_provider: &Pubkey,
    address_index_map_item_override: Option<Pubkey>,
) -> Result<(), Box<dyn std::error::Error>> {
    let (derived_map_item_pubkey, _) = Pubkey::find_program_address(
        &[
            ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(),
            payer.pubkey().as_ref(),
        ],
        &coordinator_pool::ID,
    );

    let target_map_item_pubkey = address_index_map_item_override.unwrap_or(derived_map_item_pubkey);

    let epoch_claim_record_maybe = if banks_client
        .get_account(*epoch_claim_record)
        .await?
        .is_some()
    {
        Some(*epoch_claim_record)
    } else {
        None
    };

    let epoch_claim_record_provider_maybe = if banks_client
        .get_account(*epoch_claim_record_provider)
        .await?
        .is_some()
    {
        Some(*epoch_claim_record_provider)
    } else {
        None
    };

    let address_index_map_item = if banks_client
        .get_account(target_map_item_pubkey)
        .await?
        .is_some()
    {
        Some(target_map_item_pubkey)
    } else {
        None
    };

    let accounts = ClaimCrunchEmissions {
        payer: payer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        pool_config: *pool_config_pubkey,
        pool_reward_custody: *pool_reward_custody,
        epoch_emission_custody: *epoch_emission_custody,
        coordinator: *coordinator,
        epoch_claim_record_maybe,
        epoch_claim_record_provider_maybe,
        address_index_map_item,
        token_program: spl_token::ID,
    };

    let data = coordinator_pool::instruction::ClaimCrunchEmissions {};

    let account_metas = accounts.to_account_metas(None);

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: account_metas,
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Claim cruncher emissions",
    )
    .await
}
