import { Program } from "@coral-xyz/anchor";
import { Keypair } from "@solana/web3.js";
import { createHash } from "crypto";
import { loadKeypair } from "@crunchdao/shared-cli";
import {
  requestAirdrop,
  registerCoordinator,
  approveCoordinator,
  getCoordinatorAddress,
  getCoordinatorCertificateAddress,
} from "@crunchdao/sdk";
import { Coordinator } from "@crunchdao/programs";
import { setupProgram } from "./spec.utils";

import { setLevel } from "loglevel";
setLevel("warn");

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const COORDINATOR_KEYPAIR = loadKeypair("./accounts/coordinator.json");

describe("Coordinator Certificate", () => {
  let adminProgram: Program<Coordinator>;
  let coordinatorProgram: Program<Coordinator>;

  beforeAll(async () => {
    adminProgram = await setupProgram(AUTHORITY_KEYPAIR);
    coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);

    await requestAirdrop(adminProgram.provider.connection, AUTHORITY_KEYPAIR.publicKey, 100);
    await requestAirdrop(adminProgram.provider.connection, COORDINATOR_KEYPAIR.publicKey, 100);

    // Ensure coordinator is registered and approved
    const coordinatorAddress = getCoordinatorAddress(COORDINATOR_KEYPAIR.publicKey);
    const existing = await coordinatorProgram.account.coordinator.fetchNullable(coordinatorAddress);
    if (!existing) {
      await registerCoordinator(coordinatorProgram, "TestCoordinator");
      await approveCoordinator(adminProgram, COORDINATOR_KEYPAIR.publicKey);
    } else if (Object.keys(existing.state)[0] !== "approved") {
      await approveCoordinator(adminProgram, COORDINATOR_KEYPAIR.publicKey);
    }
  });

  function hashCertPubkey(derBase64: string): number[] {
    const buffer = Buffer.from(derBase64, "base64");
    const hash = createHash("sha256").update(buffer).digest();
    return Array.from(hash);
  }

  function hashToHex(certHash: number[]): string {
    return Buffer.from(certHash).toString("hex");
  }

  // Sample DER-encoded RSA public key (base64) for testing
  const SAMPLE_CERT_PUBKEY =
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtgjEMdqz/OZT8Esxp+Jm+rPpFb7hAOC4t+cXD/p/LNlMXxYun2xHS+HpTrN5ZC75R0mXBgcjRVOkQz9KOLwno3XAlo2kjVqEzXlOMQCslZcpRQn2o2rVphdUR0zZdxfIdNfFXnn1xt7T5J6VOjwdn2ujaYBp1LioWxAxAenuZmXIJycIN/M16Vf44EOVJL7ZYQnjtuwyQBGd7dwtYMv+++oFUmyCsKqUGDmMceb4T034VzmP+YLHZ2EFZG2wgT6X00ZYjMHGV8ofMatefw5jIJXP4aviFi14h4B9PepD+bwJ9ZBgKRPf7kzZ6FVN13wPHFyQP+wo0iJjHJDrVknepwIDAQAB";

  // A different RSA public key for rotation testing
  const SAMPLE_CERT_PUBKEY_2 =
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0Z3VS5JJcds3xfn/ygWelz+JbHtbKf1yPmHGNNzYSBaGP3A8HBIa9kXg7FYJxDh2P1GZPnGBFkIGPGBFxLJPBUaYNqOhTNLiGfzRUDAo7RMHP2kz3CBBPaGYCJaZ4q4b0tUBGHJM3QDANyGBsmKcMoH0aFoTGDkWVifSee4M/nMbFSVFaFysh3IQIN9OYNMF/TMyp1TTEV2iMxhWYq3TGzXoBVljrjnqL21gxZ5LoQrALfNahqTKZNmqQCG6Bs4LCKM/FNxmN6oLi9riYz6Ius03aA6m8z1EHIqIm/mRY7WaADaVJoal/4y0Bv/ALDJBi0wFFbKs4FehQ5K/cwIDAQAB";

  it("should set primary certificate hash", async () => {
    const certHash = hashCertPubkey(SAMPLE_CERT_PUBKEY);

    await coordinatorProgram.methods.setCoordinatorCertificate(certHash, 0).rpc();

    // Fetch and verify
    const certAddress = getCoordinatorCertificateAddress(COORDINATOR_KEYPAIR.publicKey);
    const cert = await coordinatorProgram.account.coordinatorCertificate.fetch(certAddress);

    expect(cert.coordinator.toBase58()).toEqual(COORDINATOR_KEYPAIR.publicKey.toBase58());
    expect(hashToHex(cert.certHash)).toEqual(hashToHex(certHash));
    expect(cert.primaryUpdatedAt.toNumber()).toBeGreaterThan(0);
    // Secondary should be all zeros
    expect(hashToHex(cert.certHashSecondary)).toEqual(Buffer.alloc(32).toString("hex"));
  });

  it("should set secondary certificate hash for rotation", async () => {
    const certHash2 = hashCertPubkey(SAMPLE_CERT_PUBKEY_2);

    await coordinatorProgram.methods.setCoordinatorCertificate(certHash2, 1).rpc();

    // Fetch and verify both are set
    const certAddress = getCoordinatorCertificateAddress(COORDINATOR_KEYPAIR.publicKey);
    const cert = await coordinatorProgram.account.coordinatorCertificate.fetch(certAddress);

    const primaryHash = hashCertPubkey(SAMPLE_CERT_PUBKEY);
    expect(hashToHex(cert.certHash)).toEqual(hashToHex(primaryHash));
    expect(hashToHex(cert.certHashSecondary)).toEqual(hashToHex(certHash2));
    expect(cert.secondaryUpdatedAt.toNumber()).toBeGreaterThan(0);
  });

  it("should rotate primary certificate", async () => {
    // Set a new primary cert
    const newCertHash = hashCertPubkey(SAMPLE_CERT_PUBKEY_2);

    await coordinatorProgram.methods.setCoordinatorCertificate(newCertHash, 0).rpc();

    const certAddress = getCoordinatorCertificateAddress(COORDINATOR_KEYPAIR.publicKey);
    const cert = await coordinatorProgram.account.coordinatorCertificate.fetch(certAddress);

    // Primary should now be the new cert
    expect(hashToHex(cert.certHash)).toEqual(hashToHex(newCertHash));
  });

  it("should reject all-zeros cert hash", async () => {
    const zeroHash = new Array(32).fill(0);

    await expect(
      coordinatorProgram.methods.setCoordinatorCertificate(zeroHash, 0).rpc()
    ).rejects.toThrow();
  });

  it("should reject invalid slot", async () => {
    const certHash = hashCertPubkey(SAMPLE_CERT_PUBKEY);

    await expect(
      coordinatorProgram.methods.setCoordinatorCertificate(certHash, 2).rpc()
    ).rejects.toThrow();
  });

  it("should reject non-coordinator-owner from setting certificate", async () => {
    const certHash = hashCertPubkey(SAMPLE_CERT_PUBKEY);

    // Admin program has AUTHORITY_KEYPAIR as signer, not the coordinator owner.
    // The constraint check on coordinator PDA will fail.
    const randomKeypair = Keypair.generate();
    await requestAirdrop(adminProgram.provider.connection, randomKeypair.publicKey, 100);
    const randomProgram = await setupProgram(randomKeypair);
    await expect(
      randomProgram.methods.setCoordinatorCertificate(certHash, 0).rpc()
    ).rejects.toThrow();
  });

  it("should allow fetching certificate with fetchNullable for non-existent account", async () => {
    const randomWallet = Keypair.generate().publicKey;
    const certAddress = getCoordinatorCertificateAddress(randomWallet);
    const cert = await coordinatorProgram.account.coordinatorCertificate.fetchNullable(certAddress);
    expect(cert).toBeNull();
  });
});
