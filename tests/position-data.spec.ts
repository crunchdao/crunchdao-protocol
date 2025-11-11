import type { BN, Program } from "@coral-xyz/anchor";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";

import { CoordinatorPool } from "@crunchdao/programs";
import { processPositions } from "@crunchdao/sdk/utils/position-data";

const createCoordinatorPoolProgramSpy = () => {
  const calls: Array<{ index: number; amount: BN }> = [];
  const accountCoordinators: PublicKey[] = [];

  const program = {
    methods: {
      undelegate: (index: number, amount: BN) => {
        calls.push({ index, amount });
        return {
          accounts: ({ coordinator }: { coordinator: PublicKey }) => {
            accountCoordinators.push(coordinator);
            return {
              instruction: () =>
                Promise.resolve(
                  new TransactionInstruction({
                    keys: [],
                    programId: coordinator,
                    data: Buffer.alloc(0),
                  })
                ),
            };
          },
        };
      },
    },
  } as unknown as Program<CoordinatorPool>;

  return { program, calls, accountCoordinators };
};

describe("processPositions", () => {
  const coordinator = new PublicKey("Cn8gkgmdWFhLekCXQSw93iJkw2HKhGn6Q1U9sLZXnABC");

  it("unstakes full request across multiple positions", async () => {
    const { program, calls, accountCoordinators } = createCoordinatorPoolProgramSpy();
    const instructionPromises: Promise<TransactionInstruction>[] = [];

    const remaining = processPositions({
      stakePositionsAddress: PublicKey.default,
      positions: [
        { position: { amount: 60n } as any, index: 0 },
        { position: { amount: 100n } as any, index: 1 },
      ],
      stateName: "ACTIVE",
      amountToUnstake: 120n,
      instructionPromises,
      coordinator,
      coordinatorPoolProgram: program,
    });

    expect(remaining).toBe(0n);
    expect(instructionPromises).toHaveLength(2);
    expect(calls.map(({ index }) => index)).toEqual([0, 1]);
    expect(calls.map(({ amount }) => amount.toString())).toEqual(["60", "60"]);
    expect(accountCoordinators.map((pk) => pk.toBase58())).toEqual(
      Array(2).fill(coordinator.toBase58())
    );
    const resolvedInstructions = await Promise.all(instructionPromises);
    expect(resolvedInstructions).toHaveLength(2);
  });

  it("returns remaining amount when positions are insufficient", () => {
    const { program, calls } = createCoordinatorPoolProgramSpy();
    const instructionPromises: Promise<TransactionInstruction>[] = [];

    const remaining = processPositions({
      stakePositionsAddress: PublicKey.default,
      positions: [{ position: { amount: 40n } as any, index: 5 }],
      stateName: "WARMUP",
      amountToUnstake: 100n,
      instructionPromises,
      coordinator,
      coordinatorPoolProgram: program,
    });

    expect(remaining).toBe(60n);
    expect(instructionPromises).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].index).toBe(5);
    expect(calls[0].amount.toString()).toBe("40");
  });
});
