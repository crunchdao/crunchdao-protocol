use {
    anchor_lang::{InstructionData, ToAccountMetas},
    integration_tests::{
        setup::{setup, SetupProps, TestContext},
        utils::helpers::submit_transaction,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        account::AccountSharedData,
        clock::Slot,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    std::convert::{TryFrom, TryInto},
};

#[tokio::test]
async fn test_reset_hotkey_initializes_and_rotates() {
    let mut ctx = setup_reset_hotkey_test().await;

    let first_hotkey = Pubkey::new_unique();
    invoke_reset_hotkey(&mut ctx, first_hotkey)
        .await
        .expect("initial hotkey reset should succeed");
    ctx.warp();

    let first_state = fetch_hotkey_state(&mut ctx).await;
    assert_eq!(first_state.owner, ctx.signer_pubkey());
    assert_eq!(first_state.hotkey, first_hotkey);

    let second_hotkey = Pubkey::new_unique();
    invoke_reset_hotkey(&mut ctx, second_hotkey)
        .await
        .expect("second reset should succeed");
    ctx.warp();

    let second_state = fetch_hotkey_state(&mut ctx).await;
    assert_eq!(second_state.owner, ctx.signer_pubkey());
    assert_ne!(
        second_state.hotkey, first_hotkey,
        "hotkey should rotate on subsequent reset"
    );
    assert_eq!(second_state.hotkey, second_hotkey);
}

#[tokio::test]
async fn test_reset_hotkey_rejects_owner_mismatch() {
    let mut ctx = setup_reset_hotkey_test().await;

    let initial_hotkey = Pubkey::new_unique();
    invoke_reset_hotkey(&mut ctx, initial_hotkey)
        .await
        .expect("initial hotkey reset should succeed");

    let tampered_owner = Pubkey::new_unique();
    corrupt_hotkey_owner(&mut ctx, tampered_owner).await;
    ctx.warp();

    let tampered_state = fetch_hotkey_state(&mut ctx).await;
    assert_eq!(tampered_state.owner, tampered_owner);
    assert_ne!(
        tampered_state.owner,
        ctx.signer_pubkey(),
        "tampered owner should differ from signer"
    );
    let result = invoke_reset_hotkey(&mut ctx, Pubkey::new_unique()).await;
    let err = result.expect_err("reset_hotkey should reject tampered owner");
    let msg = format!("{err:?}");
    assert!(
        msg.contains("Custom(2501)"),
        "expected RequireEq (Custom(2501)) violation, got {msg}"
    );
}

async fn invoke_reset_hotkey(
    ctx: &mut ResetHotkeyTestContext,
    hotkey: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let signer = ctx.signer();
    let payer = ctx.payer();
    let smp_hotkey_pubkey = derive_smp_hotkey_address(&signer.pubkey());

    let accounts = coordinator::accounts::ResetHotkey {
        signer: signer.pubkey(),
        payer: payer.pubkey(),
        smp_hotkey: smp_hotkey_pubkey,
        system_program: solana_sdk::system_program::ID,
    };

    let data = coordinator::instruction::ResetHotkey { hotkey }.data();

    let instruction = solana_sdk::instruction::Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        ctx.banks_client(),
        &[instruction],
        &payer.pubkey(),
        &[&payer, &signer],
        "ResetHotkey",
    )
    .await
}

async fn fetch_hotkey_state(ctx: &mut ResetHotkeyTestContext) -> HotkeyState {
    let signer_pubkey = ctx.signer_pubkey();
    let smp_hotkey = derive_smp_hotkey_address(&signer_pubkey);
    let account = ctx
        .banks_client()
        .get_account(smp_hotkey)
        .await
        .unwrap()
        .expect("smp hotkey account should exist");

    HotkeyState::from_bytes(&account.data)
}

async fn corrupt_hotkey_owner(ctx: &mut ResetHotkeyTestContext, new_owner: Pubkey) {
    let signer_pubkey = ctx.signer_pubkey();
    let smp_hotkey_pubkey = derive_smp_hotkey_address(&signer_pubkey);

    let mut account = ctx
        .banks_client()
        .get_account(smp_hotkey_pubkey)
        .await
        .unwrap()
        .expect("smp hotkey account should exist");

    account.data[8..40].copy_from_slice(new_owner.as_ref());

    ctx.program_context()
        .set_account(&smp_hotkey_pubkey, &AccountSharedData::from(account));
}

fn derive_smp_hotkey_address(signer: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[
            coordinator::constants::SMP_HOTKEY.as_bytes(),
            signer.as_ref(),
        ],
        &coordinator::ID,
    )
    .0
}

#[derive(Clone, Copy)]
struct HotkeyState {
    owner: Pubkey,
    hotkey: Pubkey,
}

impl HotkeyState {
    fn from_bytes(data: &[u8]) -> Self {
        let owner = Pubkey::new_from_array(data[8..40].try_into().unwrap());
        let hotkey = Pubkey::new_from_array(data[40..72].try_into().unwrap());
        Self { owner, hotkey }
    }
}

struct ResetHotkeyTestContext {
    context: TestContext,
    next_slot: Slot,
}

async fn setup_reset_hotkey_test() -> ResetHotkeyTestContext {
    let context = setup(SetupProps {
        init_coordinator_pool: false,
        init_coordinator: false,
        init_staking: false,
        init_mint: false,
    })
    .await;

    ResetHotkeyTestContext {
        context,
        next_slot: 2,
    }
}

impl ResetHotkeyTestContext {
    fn warp(&mut self) {
        self.context
            .program_context
            .warp_to_slot(self.next_slot)
            .expect("failed to warp slot");
        self.next_slot += 1;
    }

    fn signer_pubkey(&self) -> Pubkey {
        self.context.coordinator.pubkey()
    }

    fn signer(&self) -> Keypair {
        clone_keypair(&self.context.coordinator)
    }

    fn payer(&self) -> Keypair {
        clone_keypair(&self.context.payer)
    }

    fn banks_client(&mut self) -> &mut BanksClient {
        &mut self.context.banks_client
    }

    fn program_context(&mut self) -> &mut solana_program_test::ProgramTestContext {
        &mut self.context.program_context
    }
}

fn clone_keypair(keypair: &Keypair) -> Keypair {
    Keypair::try_from(&keypair.to_bytes()[..]).expect("failed to clone keypair")
}
