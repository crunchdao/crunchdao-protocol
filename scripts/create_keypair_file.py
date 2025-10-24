# save as make_solana_keypair.py
import json, base58

# Base58-encoded keys
public_b58 = "8osLH9MfQUmHJioikJRT3Bzg9hdXopNGUXrAuGPVgMA"
private_b58 = "2YUNv7Tntd5m5mKGYKcFjjt8osuminYvC77Mv3gT7bd6UT9dRfmbkV6Eav3KwcsS2kQFpuAYEy54aqZH2YoDqFVW"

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
