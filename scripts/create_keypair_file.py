# save as make_solana_keypair.py
import json, base58
import os, sys

# Base58-encoded keys
public_b58 = "2Vqdmtn4rLx6TkQ1S2NuniaM7EteMce7LE1hAG96mta9"
# Get private key from environment variable or command-line argument
if len(sys.argv) > 1:
    private_b58 = sys.argv[1]
elif "SOLANA_PRIVATE_KEY_B58" in os.environ:
    private_b58 = os.environ["SOLANA_PRIVATE_KEY_B58"]
else:
    print("❌ Error: Private key not provided. Set SOLANA_PRIVATE_KEY_B58 env variable or pass as first command-line argument.")
    sys.exit(1)

# Decode from base58 to bytes
pub_bytes = base58.b58decode(public_b58)
priv_bytes = base58.b58decode(private_b58)

# Sanity check
print("Public key bytes:", len(pub_bytes))   # expect 32
print("Private key bytes:", len(priv_bytes)) # expect 64

# Solana keypair format: 64 integers (0–255)
keypair = list(priv_bytes)

# Write to id.json
with open("id.json", "w") as f:
    json.dump(keypair, f)

print("✅ Wrote id.json (Solana-compatible keypair)")
