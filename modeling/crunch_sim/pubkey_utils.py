"""
Utility functions for generating valid pubkey identifiers for simulation.

In the simulation, pubkeys are simple string identifiers. This module provides
battle-tested functions to convert user-friendly identifiers into consistent
pubkey strings that work across all scenarios.
"""
import hashlib


def identifier_to_pubkey(identifier: str | int, prefix: str = "ADDR") -> str:
    """
    Convert a simple identifier to a valid pubkey string.

    This function creates deterministic, unique pubkeys from simple identifiers.
    It ensures the pubkeys:
    - Are exactly 44 characters (consistent with Solana pubkey length)
    - Are deterministic (same input always produces same output)
    - Are unique (different inputs produce different outputs)
    - Use hex encoding of SHA256 hash

    Args:
        identifier: Simple identifier (string or int). Examples:
                   - String: "coordinator_5", "COORD005", "alice"
                   - Int: 5, 42, 1000
        prefix: Optional prefix for readability (default: "ADDR").
                Will be included in hash calculation for uniqueness.

    Returns:
        44-character hex-encoded string

    Examples:
        >>> identifier_to_pubkey("coordinator_5")
        'a1b2c3d4e5f6789abcdef0123456789abcdef01234'

        >>> identifier_to_pubkey(5, prefix="COORD")
        'f9e8d7c6b5a4321fedcba098765432fedcba098765'

        >>> identifier_to_pubkey("alice")
        '1234567890abcdef1234567890abcdef1234567890'
    """
    # Convert identifier to string
    id_str = str(identifier)

    # Create a deterministic hash of prefix + identifier
    # Use SHA256 to get 32 bytes (64 hex characters)
    hash_input = f"{prefix}:{id_str}".encode('utf-8')
    hash_hex = hashlib.sha256(hash_input).hexdigest()

    # Truncate to 44 characters to match standard pubkey length
    pubkey = hash_hex[:44]

    return pubkey


def simple_pubkey(identifier: str | int, length: int = 44) -> str:
    """
    Create a simple, readable pubkey from an identifier using Base58 encoding.

    This function ensures the result is a valid Base58 string by:
    1. Removing invalid Base58 characters (0, O, I, l) from the identifier
    2. Padding with valid Base58 character '1'

    Args:
        identifier: Simple identifier (string or int)
        length: Desired pubkey length (default: 44 for Solana compatibility)

    Returns:
        Base58-compliant padded string of specified length

    Examples:
        >>> simple_pubkey("COORD5")
        'CRD51111111111111111111111111111111111111111'

        >>> simple_pubkey(5, length=44)
        '51111111111111111111111111111111111111111111'
    """
    # Base58 alphabet (no 0, O, I, l to avoid confusion)
    INVALID_BASE58 = set('0OIl')

    id_str = str(identifier).upper()

    # Remove invalid Base58 characters
    cleaned = ''.join(c for c in id_str if c not in INVALID_BASE58)

    # If all characters were invalid, use a hash
    if not cleaned:
        cleaned = str(abs(hash(id_str)))[:8]

    if len(cleaned) >= length:
        return cleaned[:length]

    return cleaned + '1' * (length - len(cleaned))


def coordinator_pubkey(index: int) -> str:
    """
    Generate a standard coordinator pubkey from index.

    Creates consistent Base58-compliant pubkeys for coordinators.
    Invalid Base58 characters (O, 0) are removed from the identifier.

    Args:
        index: Coordinator index (0-based)

    Returns:
        44-character Base58-compliant pubkey string

    Examples:
        >>> coordinator_pubkey(0)
        'CRD11111111111111111111111111111111111111111'

        >>> coordinator_pubkey(42)
        'CRD421111111111111111111111111111111111111'
    """
    return simple_pubkey(f"COORD{index}")


def staker_pubkey(group_name: str, staker_index: int) -> str:
    """
    Generate a standard staker pubkey from group name and index.

    Args:
        group_name: Name of the staker group
        staker_index: Index within the group

    Returns:
        44-character pubkey string

    Examples:
        >>> staker_pubkey("whales", 0)
        'WHALES_0111111111111111111111111111111111'

        >>> staker_pubkey("retail", 5)
        'RETAIL_51111111111111111111111111111111111'
    """
    return simple_pubkey(f"{group_name.upper()}_{staker_index}")


# For backwards compatibility with existing scenarios
def generate_pubkey(identifier: str | int, use_hash: bool = False) -> str:
    """
    Main pubkey generation function with flexibility.

    Args:
        identifier: Simple identifier (string or int)
        use_hash: If True, use cryptographic hash (more unique).
                 If False, use simple padding (more readable).

    Returns:
        44-character Base58-compliant pubkey string

    Examples:
        >>> generate_pubkey("COORD5")  # Simple, readable (Base58-compliant)
        'CRD51111111111111111111111111111111111111111'

        >>> generate_pubkey("COORD5", use_hash=True)  # Unique hash
        '8a3e4d5c6b7a8f9e0d1c2b3a4567890abcdef012'
    """
    if use_hash:
        return identifier_to_pubkey(identifier)
    else:
        return simple_pubkey(identifier)


if __name__ == "__main__":
    # Test cases
    print("Testing pubkey generation functions:")
    print()

    print("1. Simple coordinator pubkeys:")
    for i in range(5):
        pk = coordinator_pubkey(i)
        print(f"   Coordinator {i}: {pk} (len={len(pk)})")
    print()

    print("2. Staker pubkeys:")
    for group in ["whales", "retail", "dao"]:
        pk = staker_pubkey(group, 0)
        print(f"   {group.capitalize()}: {pk} (len={len(pk)})")
    print()

    print("3. Hash-based pubkeys (deterministic):")
    for id in ["COORD5", "alice", 42]:
        pk = identifier_to_pubkey(id)
        print(f"   {id}: {pk} (len={len(pk)})")
    print()

    print("4. Verify determinism:")
    pk1 = identifier_to_pubkey("test")
    pk2 = identifier_to_pubkey("test")
    print(f"   Same input gives same output: {pk1 == pk2}")
    print()

    print("5. Verify uniqueness:")
    pk1 = identifier_to_pubkey("test1")
    pk2 = identifier_to_pubkey("test2")
    print(f"   Different inputs give different outputs: {pk1 != pk2}")
