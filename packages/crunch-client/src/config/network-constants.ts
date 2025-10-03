import { PublicKey } from "@solana/web3.js";

export type NetworkConstants = {
  MULTISIG_ADDRESS: PublicKey | null;
  MULTISIG_VAULT: PublicKey | null;
  CRNCH_TOKEN: PublicKey;
  USDC_TOKEN: PublicKey;
  GOVERNANCE_ADDRESS: PublicKey;
  STAKING_ADDRESS: PublicKey;
};

const NETWORK_CONSTANTS: Record<string, NetworkConstants> = {
  mainnet: {
    MULTISIG_ADDRESS: new PublicKey("7K1DxKE638H43tzRg9rUCAhkhvDWZ8XLaDCgLAMCAcax"),
    MULTISIG_VAULT: new PublicKey("GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg"),
    CRNCH_TOKEN: new PublicKey("92yPc4VbwdrHo67eMAZfXS7PqvTEfbTQjogBnhVCqSkz"),
    USDC_TOKEN: new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
    GOVERNANCE_ADDRESS: new PublicKey("GovER5Lthms3bLBqWub97yVrMmEogzX7xNjdXpPPCVZw"),
    STAKING_ADDRESS: new PublicKey("H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc"), 
  },
  devnet: {
    MULTISIG_ADDRESS: new PublicKey("3SHcgiWakTgqbSR7GjvGjC1CmvEfDsreHRvvJjNCmW3E"),
    MULTISIG_VAULT: new PublicKey("CfXdyjEe8uRwxYfuPbpYjUCRMENgxC67GFhGCKaiprnQ"),
    CRNCH_TOKEN: new PublicKey("C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC"),
    USDC_TOKEN: new PublicKey("B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy"),
    GOVERNANCE_ADDRESS: new PublicKey("GovER5Lthms3bLBqWub97yVrMmEogzX7xNjdXpPPCVZw"),
    STAKING_ADDRESS: new PublicKey("H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc"),
  },
  localnet: {
    MULTISIG_ADDRESS: null,
    MULTISIG_VAULT: null,
    CRNCH_TOKEN: new PublicKey("7xuuBso1daCzwfLTLZXHconfRM5XrpdjnoqMGJABjZa8"),
    USDC_TOKEN: new PublicKey("2tZtnL8SK1S7FGhqbgc6SyMRSKeVxXypRzBSybEG79Et"),
    GOVERNANCE_ADDRESS: new PublicKey("GovER5Lthms3bLBqWub97yVrMmEogzX7xNjdXpPPCVZw"),
    STAKING_ADDRESS: new PublicKey("H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc"),
  },
} as const;

export const getNetworkConstants = (network: string): NetworkConstants => {
  return NETWORK_CONSTANTS[network];
};
