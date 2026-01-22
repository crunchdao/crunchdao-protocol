use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::AnchorSerialize,
    solana_program_test::BanksClient,
    solana_sdk::{
        bpf_loader_upgradeable,
        instruction::{AccountMeta, Instruction},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    staking::constants::{STAKING_CONFIG_SEED, TARGET_SEED, VOTING_TARGET_SEED},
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

    // Derive the program data account (for upgradeable programs)
    let program_data =
        Pubkey::find_program_address(&[staking::ID.as_ref()], &bpf_loader_upgradeable::id()).0;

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
        AccountMeta::new(payer.pubkey(), true),
        AccountMeta::new(staking_config, false),
        AccountMeta::new(voting_target_metadata, false),
        AccountMeta::new_readonly(staking::ID, false), // program
        AccountMeta::new_readonly(program_data, false), // program_data
        AccountMeta::new_readonly(system_program::ID, false),
    ];

    // Manually build instruction data with discriminator
    // The discriminator for init_config is derived from sha256("global:init_config")[..8]
    let mut data = vec![23, 235, 115, 232, 168, 96, 1, 231]; // init_config discriminator

    // Serialize the StakingConfig using borsh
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
