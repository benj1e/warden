from fastapi import FastAPI, Depends


from warden.auth import get_current_capability
from warden.models import Capability


app = FastAPI(
    title="Warden",
    description="The security layer between AI agents and the applications they access.",
    version="0.1.0",
)


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/agent/me")
async def get_agent_info(
    capability: Capability = Depends(get_current_capability),
):
    return {
        "agent_id": str(capability.agent_id),
        "capability_id": str(capability.id),
    }
