use integration_tests::setup::{setup, SetupProps};

#[test]
fn test_init_staking_config() {
    let props = SetupProps {
        init_config: true,
        init_target: false,
        init_mint: false,
        init_pool_data: false,
        init_publishers: false,
        reward_amount_override: None,
    };
    let _setup_result = setup(props);
    assert_eq!(1, 2);
}
