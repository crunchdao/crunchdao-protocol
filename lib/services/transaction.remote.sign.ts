import { assert } from "console";

export const createRemoteSigner = (hostname: string) => {
  const signRemote = async (wireTransaction: Buffer<ArrayBufferLike>) => {
    const response = await fetch(`${hostname}/transactions/sign-tx`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction: wireTransaction.toString("base64"),
      }),
    });
    assert(response.ok, "Failed to sign transaction");
    return (await response.json()) as { signedTransaction: string };
  };

  return signRemote;
};
