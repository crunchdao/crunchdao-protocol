mod helpers;
use anchor_lang::prelude::Pubkey;
use helpers::init_pool_data;

#[test]
fn test_undelegate_and_slash_of_preunlocking_amount() {
    let current_epoch = 0;
    let coordinator = Pubkey::new_unique();
    let stake_account = Pubkey::new_unique();
    let amount_to_delegate = 1000;

    let mut pool = init_pool_data();

    // Setup the pool with 1000 total_delegation on coordinator
    let coordinator_index = pool.add_coordinator(coordinator.clone()).unwrap();
    assert!(pool
        .add_delegation(
            &coordinator,
            &stake_account,
            amount_to_delegate,
            current_epoch
        )
        .is_ok());
    assert!(pool.advance_delta_delegation().is_ok());

    assert_eq!(
        pool.del_state[coordinator_index].total_delegation,
        amount_to_delegate
    );

    let amount_to_undelegate: u64 = 1000;
    assert!(pool
        .remove_delegation(
            &coordinator,
            &stake_account,
            amount_to_undelegate,
            10,
            false,
            pool.last_updated_epoch,
        )
        .is_ok());

    assert_eq!(
        pool.del_state[coordinator_index].delta_delegation,
        -1 * amount_to_undelegate as i64
    );

    let preunlocking_amount_to_slash = 500;
    assert!(pool
        .apply_slash(
            &coordinator,
            &stake_account,
            200,
            preunlocking_amount_to_slash,
            pool.last_updated_epoch,
        )
        .is_ok());

    assert_eq!(
        pool.del_state[coordinator_index].delta_delegation,
        -1 * (amount_to_undelegate - preunlocking_amount_to_slash) as i64
    );
}
