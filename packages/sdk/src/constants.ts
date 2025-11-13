import { Program } from "@coral-xyz/anchor";
import { AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorIDL, Coordinator } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";

export const programId = CoordinatorIDL.address;

export const getCoordinatorProgram = (provider: AnchorProvider) => {
  return new Program<Coordinator>(CoordinatorIDL, provider);
};

//Shared instance of the governance program
//Even with the correct default ID, **many DAOs deploy their own instance** of the governance program
//(as the docs say: “Organizations can also deploy their own custom instance if they wish.”) :contentReference[oaicite:4]{index=4}
export const GOVERNANCE_ADDRESS = new PublicKey("GovER5Lthms3bLBqWub97yVrMmEogzX7xNjdXpPPCVZw");

const ONE_MINUTE_IN_SECONDS = 60n;
const ONE_HOUR_IN_SECONDS = 60n * ONE_MINUTE_IN_SECONDS;
const ONE_DAY_IN_SECONDS = 24n * ONE_HOUR_IN_SECONDS;
//const ONE_WEEK_IN_SECONDS = 7n * ONE_DAY_IN_SECONDS;
export const ONE_YEAR_IN_SECONDS = 365n * ONE_DAY_IN_SECONDS;

export const EPOCH_DURATION = ONE_DAY_IN_SECONDS;
