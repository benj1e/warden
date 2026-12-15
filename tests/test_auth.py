from warden.auth import generate_token, hash_token


def test_generated_tokens_are_unique():
    token_one = generate_token()
    token_two = generate_token()

    assert token_one != token_two


def test_tokens_are_hashed_consistently():
    token = generate_token()

    assert hash_token(token) == hash_token(token)
    assert hash_token(token) != token
