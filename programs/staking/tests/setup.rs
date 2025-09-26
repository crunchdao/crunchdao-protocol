
pub struct SetupResult {
    pub svm: litesvm::LiteSVM
}

pub fn setup(props: SetupProps) -> SetupResult {
    let mut svm = litesvm::LiteSVM::new();

    // Add programs
    svm.add_program_from_file(staking::ID, "../../../target/deploy/staking.so")
        .unwrap();

    SetupResult {
        svm
    }
}