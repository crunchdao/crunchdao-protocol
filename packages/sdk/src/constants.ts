import { Program } from "@coral-xyz/anchor";
import { AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorIDL, Coordinator } from "@crunchdao/programs";

export const programId = CoordinatorIDL.address;

export const getCoordinatorProgram = (provider: AnchorProvider) => {
  return new Program<Coordinator>(CoordinatorIDL, provider);
};

const ONE_MINUTE_IN_SECONDS = 60n;
const ONE_HOUR_IN_SECONDS = 60n * ONE_MINUTE_IN_SECONDS;
const ONE_DAY_IN_SECONDS = 24n * ONE_HOUR_IN_SECONDS;
//const ONE_WEEK_IN_SECONDS = 7n * ONE_DAY_IN_SECONDS;
export const ONE_YEAR_IN_SECONDS = 365n * ONE_DAY_IN_SECONDS;

export const EPOCH_DURATION = ONE_DAY_IN_SECONDS;
