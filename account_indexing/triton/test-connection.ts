import Client from "@triton-one/yellowstone-grpc";
import * as dotenv from "dotenv";

dotenv.config();

async function main() {
  const endpoint = process.env.ENDPOINT!;
  const xToken = process.env.TOKEN;

  console.log(`Connecting to: ${endpoint}\n`);

  const client = new Client(endpoint, xToken, undefined);

  try {
    await client.connect();
    console.log("✅ Connected successfully!\n");

    const version = await client.getVersion();
    console.log("Server version:", JSON.stringify(version, null, 2));

    const slot = await client.getSlot();
    console.log(`\nCurrent slot: ${slot}`);

    const blockHeight = await client.getBlockHeight();
    console.log(`Block height: ${blockHeight}`);

    console.log("\n📝 Note: This endpoint supports real-time streaming via Yellowstone gRPC.");
    console.log("For historical transaction queries by slot range, you may need:");
    console.log("1. Old Faithful specific client/proto files");
    console.log("2. Or use RPC methods for historical lookups");

  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

main();
