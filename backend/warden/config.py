from dotenv import find_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    master_encryption_key: str | None = None
    admin_api_key: str | None = None
    auth_provider: str = "local"
    clerk_issuer: str | None = None
    clerk_jwks_url: str | None = None
    clerk_audience: str | None = None
    clerk_authorized_party: str | None = None
    mock_crm_origin: str = "http://localhost:8001"

    model_config = SettingsConfigDict(
        env_file=find_dotenv(),
        extra="ignore",
    )


settings = Settings()  # type: ignore
