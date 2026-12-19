def get_owner_id() -> str:
    """Who is calling the management API.

    Placeholder until step 3, when this reads the verified Clerk user ID
    from the request. Every route that touches an owned resource depends
    on this function, so swapping the source of identity is a one-file change.
    """
    return DEV_OWNER_ID


DEV_OWNER_ID = "local-dev-user"