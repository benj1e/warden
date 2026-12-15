from warden.vault import encrypt_credential, decrypt_credential


def test_encrypt_and_decrypt_credential():
    secret = "crm-password-123"

    ciphertext, nonce = encrypt_credential(secret)

    assert ciphertext != secret.encode()
    assert decrypt_credential(ciphertext, nonce) == secret
