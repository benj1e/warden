from __future__ import annotations

from typing import Any

import httpx


class WardenError(Exception):
    """An error returned by the Warden API."""

    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(f"Warden returned {status_code}: {detail}")


class WardenClient:
    """Small synchronous client for an agent's Warden capability."""

    def __init__(
        self,
        base_url: str,
        capability_token: str,
        *,
        timeout: float = 30.0,
        transport: httpx.BaseTransport | None = None,
    ):
        if not base_url.strip():
            raise ValueError("base_url is required")
        if not capability_token.strip():
            raise ValueError("capability_token is required")

        self._http = httpx.Client(
            base_url=base_url.rstrip("/"),
            headers={"Authorization": f"Bearer {capability_token}"},
            timeout=timeout,
            transport=transport,
        )

    def get_agent(self) -> dict[str, str]:
        """Return the agent and capability IDs associated with this token."""
        return self._request("GET", "/agent/me")

    def execute(
        self,
        operation: str,
        params: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Execute a registered operation using this capability's permissions."""
        if not operation.strip():
            raise ValueError("operation is required")

        return self._request(
            "POST",
            "/executions",
            json={"operation": operation, "params": params or {}},
        )

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> WardenClient:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def _request(self, method: str, path: str, **kwargs: Any) -> dict[str, Any]:
        try:
            response = self._http.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            raise WardenError(0, "Could not connect to Warden") from exc

        try:
            body = response.json()
        except ValueError:
            body = {}

        if not response.is_success:
            detail = body.get("detail", "Request failed") if isinstance(body, dict) else "Request failed"
            raise WardenError(response.status_code, str(detail))

        if not isinstance(body, dict):
            raise WardenError(response.status_code, "Unexpected response from Warden")

        return body
