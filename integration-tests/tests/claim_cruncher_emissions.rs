use {
    anchor_lang::AccountSerialize,
    coordinator_pool::{
        constants::{
            ADDRESS_INDEX_MAP_ITEM_SEED, EPOCH_CLAIM_RECORD, EPOCH_CLAIM_RECORD_PROVIDER,
            MAX_EVENTS,
        },
        state::{
            address_index_map::AddressIndexMapItem,
            coordinator_pool::CoordinatorPoolData,
            epoch_claim_record::EpochClaimRecord,
            event::{
                CoordinatorEventData, CruncherClaimTarget, CruncherRewardClaim, Event,
                ProviderClaimTarget, ProviderRewardClaim,
            },
        },
        utils::clock::EPOCH_DURATION,
    },
    integration_tests::{
        coordinator_pool::instructions::{add_coordinator_to_pool, claim_cruncher_emissions},
        setup::{setup, SetupProps, TestContext},
        utils::{
            helpers::fetch_zero_copy_account,
            token::{create_associated_token_account, get_token_balance, mint_to},
        },
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        clock::Clock,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

const REWARD_EPOCH: u64 = 1;
const SECOND_REWARD_EPOCH: u64 = REWARD_EPOCH + 1;
const LAST_UPDATED_EPOCH: u64 = REWARD_EPOCH + 1;
const NUM_EVENTS: u64 = 5;
const CRUNCHER_INDEX: u32 = 0;
const REWARD_AMOUNT: u64 = 5_000_000;
const TOTAL_REWARD_AMOUNT: u64 = REWARD_AMOUNT * 2;

#[tokio::test]
async fn test_claim_crunch_emissions_transfers_cruncher_rewards() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let cruncher = Keypair::new();
    let cruncher_pubkey = cruncher.pubkey();
    let coordinator_owner = ctx.coordinator.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_owner,
    )
    .await
    .unwrap();

    fund_signer(&mut ctx, &cruncher_pubkey, 10_000_000);

    let cruncher_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &cruncher_pubkey,
        &mint_pubkey,
    )
    .await;

    let (epoch_claim_record_pubkey, map_item_pubkey, shared_bump) =
        derive_epoch_and_map_addresses(&coordinator_owner, &cruncher_pubkey);
    let epoch_claim_record = create_epoch_claim_record(
        &mut ctx,
        &coordinator_owner,
        &cruncher_pubkey,
        REWARD_EPOCH,
        Some((epoch_claim_record_pubkey, shared_bump)),
    )
    .await;
    let address_index_map_item = create_address_index_map_item(
        &mut ctx,
        &cruncher_pubkey,
        CRUNCHER_INDEX,
        (map_item_pubkey, shared_bump),
    )
    .await;

    let coordinator_index = find_coordinator_index(&mut ctx, &coordinator_owner).await;

    inject_reward_event(
        &mut ctx,
        coordinator_index,
        REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        REWARD_AMOUNT,
        RewardTarget::Cruncher {
            cruncher_index: CRUNCHER_INDEX,
        },
    )
    .await;
    inject_reward_event(
        &mut ctx,
        coordinator_index,
        SECOND_REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        REWARD_AMOUNT,
        RewardTarget::Cruncher {
            cruncher_index: CRUNCHER_INDEX,
        },
    )
    .await;

    {
        let mut snapshot = fetch_zero_copy_account::<CoordinatorPoolData>(
            &mut ctx.banks_client,
            &ctx.pool_data_pubkey,
        )
        .await;
        snapshot.last_updated_epoch = REWARD_EPOCH;
        let reward = snapshot
            .claim_emission_rewards(
                &coordinator_owner,
                &CruncherClaimTarget {
                    cruncher_index: CRUNCHER_INDEX,
                },
                REWARD_EPOCH,
                REWARD_EPOCH,
            )
            .unwrap();
        assert_eq!(reward, TOTAL_REWARD_AMOUNT);
    }

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        TOTAL_REWARD_AMOUNT,
    )
    .await;

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    assert_eq!(pool_balance_before, TOTAL_REWARD_AMOUNT);
    assert_eq!(
        get_token_balance(&mut ctx.banks_client, &cruncher_ata).await,
        0
    );

    force_epoch(&mut ctx, LAST_UPDATED_EPOCH).await;
    let clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let current_epoch = (clock.unix_timestamp.max(0) as u64) / EPOCH_DURATION;
    assert!(current_epoch > REWARD_EPOCH);

    let (epoch_claim_record_provider_pubkey, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_owner.as_ref(),
            cruncher_pubkey.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    claim_cruncher_emissions(
        &mut ctx.banks_client,
        &cruncher,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &cruncher_ata,
        &coordinator_owner,
        &epoch_claim_record,
        &epoch_claim_record_provider_pubkey,
        Some(address_index_map_item),
    )
    .await
    .unwrap();

    let cruncher_balance = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;
    assert_eq!(cruncher_balance, TOTAL_REWARD_AMOUNT);

    let pool_balance_after = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    assert_eq!(pool_balance_after, 0);

    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    let first_slot = reward_event_index(NUM_EVENTS, REWARD_EPOCH, LAST_UPDATED_EPOCH);
    let second_slot = reward_event_index(NUM_EVENTS, SECOND_REWARD_EPOCH, LAST_UPDATED_EPOCH);
    for slot in [first_slot, second_slot] {
        let recorded_reward = pool_data.events[slot].event_data[coordinator_index]
            .crunch_rewards
            .crunchers[0];
        assert_eq!(recorded_reward.amount, REWARD_AMOUNT);
        assert_eq!(recorded_reward.cruncher, CRUNCHER_INDEX);
        assert_eq!(recorded_reward.claimed, 1);
    }
}

#[tokio::test]
async fn test_claim_crunch_emissions_transfers_provider_rewards() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let provider = Keypair::new();
    let provider_pubkey = provider.pubkey();
    let coordinator_owner = ctx.coordinator.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_owner,
    )
    .await
    .unwrap();

    fund_signer(&mut ctx, &provider_pubkey, 10_000_000);

    let provider_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &provider_pubkey,
        &mint_pubkey,
    )
    .await;

    let (epoch_claim_record_provider_pubkey, epoch_claim_record_provider_bump) =
        Pubkey::find_program_address(
            &[
                EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
                coordinator_owner.as_ref(),
                provider_pubkey.as_ref(),
            ],
            &coordinator_pool::ID,
        );
    let epoch_claim_record_provider = create_epoch_claim_record_provider(
        &mut ctx,
        &coordinator_owner,
        &provider_pubkey,
        REWARD_EPOCH,
        epoch_claim_record_provider_pubkey,
        epoch_claim_record_provider_bump,
    )
    .await;

    let coordinator_index = find_coordinator_index(&mut ctx, &coordinator_owner).await;

    inject_reward_event(
        &mut ctx,
        coordinator_index,
        REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        REWARD_AMOUNT,
        RewardTarget::Provider {
            wallet: provider_pubkey,
        },
    )
    .await;
    inject_reward_event(
        &mut ctx,
        coordinator_index,
        SECOND_REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        REWARD_AMOUNT,
        RewardTarget::Provider {
            wallet: provider_pubkey,
        },
    )
    .await;

    {
        let mut snapshot = fetch_zero_copy_account::<CoordinatorPoolData>(
            &mut ctx.banks_client,
            &ctx.pool_data_pubkey,
        )
        .await;

        snapshot.last_updated_epoch = REWARD_EPOCH;
        let reward = snapshot
            .claim_emission_rewards(
                &coordinator_owner,
                &ProviderClaimTarget {
                    wallet: provider_pubkey,
                },
                REWARD_EPOCH,
                REWARD_EPOCH,
            )
            .unwrap();
        assert_eq!(reward, TOTAL_REWARD_AMOUNT);
    }

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        TOTAL_REWARD_AMOUNT,
    )
    .await;

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    assert_eq!(pool_balance_before, TOTAL_REWARD_AMOUNT);
    assert_eq!(
        get_token_balance(&mut ctx.banks_client, &provider_ata).await,
        0
    );

    force_epoch(&mut ctx, LAST_UPDATED_EPOCH).await;
    let clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let current_epoch = (clock.unix_timestamp.max(0) as u64) / EPOCH_DURATION;
    assert!(current_epoch > REWARD_EPOCH);

    let (epoch_claim_record_pubkey, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator_owner.as_ref(),
            provider_pubkey.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    claim_cruncher_emissions(
        &mut ctx.banks_client,
        &provider,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &provider_ata,
        &coordinator_owner,
        &epoch_claim_record_pubkey,
        &epoch_claim_record_provider,
        None,
    )
    .await
    .unwrap();

    let provider_balance = get_token_balance(&mut ctx.banks_client, &provider_ata).await;
    assert_eq!(provider_balance, TOTAL_REWARD_AMOUNT);

    let pool_balance_after = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    assert_eq!(pool_balance_after, 0);

    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    let first_slot = reward_event_index(NUM_EVENTS, REWARD_EPOCH, LAST_UPDATED_EPOCH);
    let second_slot = reward_event_index(NUM_EVENTS, SECOND_REWARD_EPOCH, LAST_UPDATED_EPOCH);
    for slot in [first_slot, second_slot] {
        let recorded_reward = pool_data.events[slot].event_data[coordinator_index]
            .crunch_rewards
            .data_providers[0];
        assert_eq!(recorded_reward.amount, REWARD_AMOUNT);
        assert_eq!(recorded_reward.wallet, provider_pubkey);
        assert_eq!(recorded_reward.claimed, 1);
    }
}

async fn find_coordinator_index(ctx: &mut TestContext, coordinator: &Pubkey) -> usize {
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    pool_data
        .coordinators
        .iter()
        .position(|pk| pk == coordinator)
        .expect("coordinator should exist in pool")
}

async fn create_epoch_claim_record(
    ctx: &mut TestContext,
    coordinator: &Pubkey,
    claimer: &Pubkey,
    epoch: u64,
    forced: Option<(Pubkey, u8)>,
) -> Pubkey {
    let (record_pubkey, bump) = match forced {
        Some(tuple) => tuple,
        None => Pubkey::find_program_address(
            &[
                EPOCH_CLAIM_RECORD.as_bytes(),
                coordinator.as_ref(),
                claimer.as_ref(),
            ],
            &coordinator_pool::ID,
        ),
    };

    let record = EpochClaimRecord {
        claimer: *claimer,
        last_epoch: epoch,
        bump,
    };
    let mut data = Vec::new();
    record.try_serialize(&mut data).unwrap();

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let account = Account {
        lamports: rent.minimum_balance(data.len()),
        data,
        owner: coordinator_pool::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&record_pubkey, &AccountSharedData::from(account));
    record_pubkey
}

async fn create_epoch_claim_record_provider(
    ctx: &mut TestContext,
    _coordinator: &Pubkey,
    claimer: &Pubkey,
    epoch: u64,
    record_pubkey: Pubkey,
    bump: u8,
) -> Pubkey {
    let record = EpochClaimRecord {
        claimer: *claimer,
        last_epoch: epoch,
        bump,
    };
    let mut data = Vec::new();
    record.try_serialize(&mut data).unwrap();

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let account = Account {
        lamports: rent.minimum_balance(data.len()),
        data,
        owner: coordinator_pool::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&record_pubkey, &AccountSharedData::from(account));
    record_pubkey
}

async fn create_address_index_map_item(
    ctx: &mut TestContext,
    claimer: &Pubkey,
    index: u32,
    forced: (Pubkey, u8),
) -> Pubkey {
    let (map_item_pubkey, bump) = forced;

    let map_item = AddressIndexMapItem {
        bump,
        index,
        address: *claimer,
    };

    let mut data = Vec::new();
    map_item.try_serialize(&mut data).unwrap();

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let account = Account {
        lamports: rent.minimum_balance(data.len()),
        data,
        owner: coordinator_pool::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&map_item_pubkey, &AccountSharedData::from(account));

    map_item_pubkey
}

#[derive(Clone, Copy)]
enum RewardTarget {
    Cruncher { cruncher_index: u32 },
    Provider { wallet: Pubkey },
}

fn derive_epoch_and_map_addresses(coordinator: &Pubkey, claimer: &Pubkey) -> (Pubkey, Pubkey, u8) {
    for bump in (0u8..=255).rev() {
        let bump_seed = [bump];
        let epoch_address = Pubkey::create_program_address(
            &[
                EPOCH_CLAIM_RECORD.as_bytes(),
                coordinator.as_ref(),
                claimer.as_ref(),
                &bump_seed,
            ],
            &coordinator_pool::ID,
        );
        let map_address = Pubkey::create_program_address(
            &[
                ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(),
                claimer.as_ref(),
                &bump_seed,
            ],
            &coordinator_pool::ID,
        );

        if let (Ok(epoch_pubkey), Ok(map_pubkey)) = (epoch_address, map_address) {
            return (epoch_pubkey, map_pubkey, bump);
        }
    }
    panic!("Unable to derive shared bump for epoch claim record and address index map item");
}

async fn inject_reward_event(
    ctx: &mut TestContext,
    coordinator_index: usize,
    reward_epoch: u64,
    last_updated_epoch: u64,
    num_events: u64,
    reward_amount: u64,
    reward_target: RewardTarget,
) {
    mutate_pool_data(ctx, |pool_data| {
        pool_data.last_updated_epoch = last_updated_epoch;
        let current_num_events = pool_data.num_events.max(num_events);
        pool_data.num_events = current_num_events;

        let event_slot = reward_event_index(current_num_events, reward_epoch, last_updated_epoch);
        pool_data.num_events = pool_data.num_events.max(event_slot as u64 + 1);
        pool_data.events[event_slot] = Event::default();
        let event = &mut pool_data.events[event_slot];
        event.epoch = reward_epoch;

        let event_data = &mut event.event_data[coordinator_index];
        *event_data = CoordinatorEventData::default();
        match reward_target {
            RewardTarget::Cruncher { cruncher_index } => {
                event_data.crunch_rewards.crunchers[0] = CruncherRewardClaim {
                    amount: reward_amount,
                    cruncher: cruncher_index,
                    claimed: 0,
                    _padding2: [0; 3],
                };
            }
            RewardTarget::Provider { wallet } => {
                event_data.crunch_rewards.data_providers[0] = ProviderRewardClaim {
                    amount: reward_amount,
                    wallet,
                    claimed: 0,
                    _padding: [0; 7],
                };
            }
        }
    })
    .await;
}

fn reward_event_index(num_events: u64, epoch: u64, last_updated_epoch: u64) -> usize {
    assert!(
        num_events + epoch >= last_updated_epoch,
        "invalid reward index inputs"
    );
    let index = (num_events + epoch - last_updated_epoch) as usize;
    assert!(index < MAX_EVENTS, "event index out of bounds");
    index
}

async fn mutate_pool_data<F>(ctx: &mut TestContext, mutator: F)
where
    F: FnOnce(&mut CoordinatorPoolData),
{
    let mut account = ctx
        .banks_client
        .get_account(ctx.pool_data_pubkey)
        .await
        .unwrap()
        .expect("pool data account");

    let offset = 8;
    let size = std::mem::size_of::<CoordinatorPoolData>();
    assert!(
        account.data.len() >= offset + size,
        "unexpected pool data size"
    );
    let slice = &mut account.data[offset..offset + size];
    let pool_data: &mut CoordinatorPoolData =
        unsafe { &mut *(slice.as_mut_ptr() as *mut CoordinatorPoolData) };

    mutator(pool_data);

    ctx.program_context
        .set_account(&ctx.pool_data_pubkey, &AccountSharedData::from(account));
}

fn fund_signer(ctx: &mut TestContext, signer: &Pubkey, lamports: u64) {
    let account = Account {
        lamports,
        data: vec![],
        owner: system_program::ID,
        executable: false,
        rent_epoch: 0,
    };
    ctx.program_context
        .set_account(signer, &AccountSharedData::from(account));
}

async fn force_epoch(ctx: &mut TestContext, target_epoch: u64) {
    let mut clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let seconds = (target_epoch * EPOCH_DURATION) as i64;
    clock.epoch = target_epoch;
    clock.slot = target_epoch;
    clock.unix_timestamp = seconds;
    clock.epoch_start_timestamp = seconds;
    ctx.program_context.set_sysvar(&clock);
}
