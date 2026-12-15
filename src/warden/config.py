from pydantic_settings import BaseSettings, SettingsConfigDict
from dotenv import find_dotenv


class Settings(BaseSettings):
    database_url: str

    model_config = SettingsConfigDict(
        env_file=find_dotenv(),
        extra="ignore",
    )


settings = Settings()  # type: ignore
