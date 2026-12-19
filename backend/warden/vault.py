import base64
import os
from uuid import UUID

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from warden.config import settings

CURRENT_KEY_VERSION = 1


def _get_encryption_key(key_version: int) -> bytes:
    # Rotation later: map extra versions to extra settings here.
    if key_version != CURRENT_KEY_VERSION:
        raise RuntimeError(f"Unknown key version {key_version}")

    if not settings.master_encryption_key:
        raise RuntimeError("Master encryption key is not configured")

    try:
        key = base64.b64decode(
            settings.master_encryption_key,
            validate=True,
        )
    except ValueError as exc:
        raise RuntimeError("Invalid master encryption key") from exc

    if len(key) != 32:
        raise RuntimeError("Encryption key must be 32 bytes")

    return key


def credential_aad(credential_id: UUID, agent_id: UUID) -> bytes:
    """Binds a ciphertext to one credential row and one agent."""
    return f"warden:credential:{credential_id}:{agent_id}".encode("utf-8")


def encrypt_credential(plaintext: str, aad: bytes) -> tuple[bytes, bytes]:
    key = _get_encryption_key(CURRENT_KEY_VERSION)
    nonce = os.urandom(12)

    ciphertext = AESGCM(key).encrypt(
        nonce,
        plaintext.encode("utf-8"),
        aad,
    )

    return ciphertext, nonce


def decrypt_credential(
    ciphertext: bytes,
    nonce: bytes,
    aad: bytes,
    key_version: int,
) -> str:
    key = _get_encryption_key(key_version)

    plaintext = AESGCM(key).decrypt(
        nonce,
        ciphertext,
        aad,
    )

    return plaintext.decode("utf-8")