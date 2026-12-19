import os

from warden_sdk import WardenClient, WardenError


def main() -> None:
    base_url = os.getenv("WARDEN_API_URL", "http://localhost:8000")
    token = os.getenv("WARDEN_CAPABILITY_TOKEN")

    if not token:
        raise SystemExit("Set WARDEN_CAPABILITY_TOKEN to an active capability token.")

    with WardenClient(base_url, token) as warden:
        identity = warden.get_agent()
        print(f"Connected to agent {identity['agent_id']}")
        print(f"Capability: {identity['capability_id']}")

        print("\n1. Read a customer (expected: allowed)")
        result = warden.execute("crm.get_customer", {"customer_id": 1})
        print(result["result"])

        print("\n2. Update a customer (expected: permission denied)")
        try:
            warden.execute(
                "crm.update_customer_email",
                {"customer_id": 1, "email": "changed@example.com"},
            )
        except WardenError as error:
            if error.status_code != 403:
                raise
            print(f"Correctly denied ({error.status_code}): {error.detail}")
        else:
            raise SystemExit("Unexpected result: the write operation was allowed.")

        print("\n3. Attempt a write through a read-only operation (expected: browser blocked)")
        try:
            warden.execute(
                "crm.demo_blocked_write",
                {"customer_id": 1, "email": "blocked@example.com"},
            )
        except WardenError as error:
            if error.status_code != 403:
                raise
            print(f"Correctly blocked ({error.status_code}): {error.detail}")
        else:
            raise SystemExit("Unexpected result: the browser write was not blocked.")


if __name__ == "__main__":
    main()
