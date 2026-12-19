from pydantic_settings import BaseSettings, SettingsConfigDict
from dotenv import find_dotenv


class Settings(BaseSettings):
    database_url: str
    master_encryption_key: str | None = None
    admin_api_key: str | None = None
    auth_provider: str = "local"
    clerk_issuer: str | None = None
    clerk_jwks_url: str | None = None
    clerk_audience: str | None = None

    model_config = SettingsConfigDict(
        env_file=find_dotenv(),
        extra="ignore",
    )


settings = Settings()  # type: ignore
