
from fastapi import FastAPI

app = FastAPI(
    title="Warden",
    description="The security layer between AI agents and the applications they access.",
    version="0.1.0",
)


@app.get("/health")
async def health_check():
    return {"status": "healthy"}
