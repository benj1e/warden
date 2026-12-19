from uuid import uuid4

import pytest
from cryptography.exceptions import InvalidTag

from warden.vault import (
    CURRENT_KEY_VERSION,
    credential_aad,
    decrypt_credential,
    encrypt_credential,
)


def test_encrypt_and_decrypt_credential():
    secret = "crm-password-123"
    aad = credential_aad(uuid4(), uuid4())

    ciphertext, nonce = encrypt_credential(secret, aad)

    assert ciphertext != secret.encode()
    assert decrypt_credential(ciphertext, nonce, aad, CURRENT_KEY_VERSION) == secret


def test_decrypt_fails_with_wrong_aad():
    ciphertext, nonce = encrypt_credential("secret", credential_aad(uuid4(), uuid4()))

    with pytest.raises(InvalidTag):
        decrypt_credential(
            ciphertext, nonce, credential_aad(uuid4(), uuid4()), CURRENT_KEY_VERSION
        )


def test_unknown_key_version_is_rejected():
    with pytest.raises(RuntimeError):
        decrypt_credential(b"x", b"y" * 12, b"", 99)