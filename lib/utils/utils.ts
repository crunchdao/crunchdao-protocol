export const usdcInLowestDenomination = (payoutAmount: number) => payoutAmount * 10 ** 6;

export const usdcInLowestDenominationToNumber = (payoutAmount: number) => payoutAmount / 10 ** 6;

export const isAccountDoesNotExistError = (error: any): boolean => {
  return error instanceof Error && error.message.includes("Account does not exist");
};
