import os
import re

def find_errors_in_ts_files(error_codes):
    unused_errors = set(error_codes)
    ts_files = [f for f in os.listdir("../tests/") if f.endswith(".ts")]
    
    for ts_file in ts_files:
        with open("../tests/%s" % ts_file, "r", encoding="utf-8") as file:
            lines = file.readlines()
            for line_number, line in enumerate(lines, start=1):
                for error in error_codes:
                    if error in line:
                        print(f"Found '{error}' in {ts_file} at line {line_number}")
                        if error in unused_errors:
                            unused_errors.remove(error)
    
    print("\nErrors not found in any file:")
    for error in unused_errors:
        print(error)

if __name__ == "__main__":
    error_codes = [
        "OnlyAdminCanUpdateAuthority",
        "OnlyOwnerCanApproveCoordinator",
        "OnlyOwnerCanRegisterCoordinator",
        "OnlyApprovedCoordinatorsCanCreateCrunch",
        "CruncherNotRegisteredForCrunch",
        "CruncherAlreadyHasMaxModels",
        "ModelIndexOutOfBounds",
        "OnlyAdminCanEndTheCrunch",
        "InvalidCrunchStateToEnd",
        "OnlyAdminCanPayoutMargin",
        "InvalidCrunchStateToPayoutMargin",
        "OnlyAdminCanStartTheCrunch",
        "InvalidCrunchStateToStart",
        "RewardVaultInsufficientFunds",
        "CrunchNotDistributed",
        "OnlyAdminCanWithdrawUsdcTheCrunch",
        "ModelToUpdateNotFound",
        "OnlyCrunchOwnerCanManagePayoutCheckpoint",
        "TooManyPrizes",
        "InvalidCheckpointInterval",
        "InvalidPriceIndex",
        "InvalidCheckpointStatus",
        "PrizeAlreadyProcessed",
        "InvalidModelId",
        "PreviousCheckpointNotFinished",
        "InvalidPreviousCheckpointIndex"
    ]
    
    find_errors_in_ts_files(error_codes)
