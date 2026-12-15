import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from warden.config import settings


def _get_encryption_key() -> bytes:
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


def encrypt_credential(plaintext: str) -> tuple[bytes, bytes]:
    key = _get_encryption_key()
    nonce = os.urandom(12)

    ciphertext = AESGCM(key).encrypt(
        nonce,
        plaintext.encode("utf-8"),
        None,
    )

    return ciphertext, nonce


def decrypt_credential(ciphertext: bytes, nonce: bytes) -> str:
    key = _get_encryption_key()

    plaintext = AESGCM(key).decrypt(
        nonce,
        ciphertext,
        None,
    )

    return plaintext.decode("utf-8")
