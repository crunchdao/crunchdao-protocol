from cryptography.hazmat.primitives.asymmetric import ed25519
from cryptography.hazmat.primitives import serialization

# Generate a private key
private_key = ed25519.Ed25519PrivateKey.generate()
public_key = private_key.public_key()

# Convert to raw bytes
private_bytes = private_key.private_bytes(
    encoding=serialization.Encoding.Raw,
    format=serialization.PrivateFormat.Raw,
    encryption_algorithm=serialization.NoEncryption()
)

public_bytes = public_key.public_bytes(
    encoding=serialization.Encoding.Raw,
    format=serialization.PublicFormat.Raw
)

# Convert to HEX
private_hex = private_bytes.hex()
public_hex = public_bytes.hex()

print("Private Key (HEX):", private_hex)
print("Public Key (HEX):", public_hex)

# Message to sign
message = b"6jXxwH2ZJvhikUxRbhDJatCJXj2bEfJeHt6ezTCdwbLY:sumission_1:resource_1:1739347515"

# Sign the message
signature = private_key.sign(message)

# Convert the signature to a hex-encoded string
signature_hex = signature.hex()

print("Signature (HEX):", signature_hex)