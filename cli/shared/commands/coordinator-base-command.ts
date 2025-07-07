import * as anchor from "@coral-xyz/anchor";
import { BaseCommand } from "./base-command";
import { Coordinator } from "../../../target/types/coordinator";

export class CoordinatorBaseCommand extends BaseCommand {
  protected program: anchor.Program<Coordinator>;

  constructor(options: { network?: string; wallet?: string; loglevel?: string }) {
    super(options);
    this.program = anchor.workspace.Coordinator as anchor.Program<Coordinator>;
  }
}