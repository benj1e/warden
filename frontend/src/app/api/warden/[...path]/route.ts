import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";

const API_URL = process.env.WARDEN_API_URL ?? "http://localhost:8000";
const AUTH_PROVIDER = process.env.WARDEN_AUTH_PROVIDER ?? "local";
const ADMIN_KEY = process.env.WARDEN_ADMIN_API_KEY ?? "";

async function proxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const url = new URL(`/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`, API_URL);

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  if (AUTH_PROVIDER === "clerk") {
    const session = await auth();
    if (!session.userId) {
      return NextResponse.json({ detail: "Authentication required" }, { status: 401 });
    }
    const token = await session.getToken();
    if (!token) {
      return NextResponse.json({ detail: "Unable to obtain an authentication token" }, { status: 401 });
    }
    headers.set("Authorization", `Bearer ${token}`);
  } else if (AUTH_PROVIDER === "local") {
    if (!ADMIN_KEY) {
      return NextResponse.json({ detail: "Local admin key is not configured" }, { status: 503 });
    }
    headers.set("X-Admin-Key", ADMIN_KEY);
  } else {
    return NextResponse.json({ detail: "Unsupported authentication provider" }, { status: 503 });
  }

  const hasBody = !["GET", "HEAD"].includes(request.method);
  const response = await fetch(url, {
    method: request.method,
    headers,
    body: hasBody ? await request.text() : undefined,
    cache: "no-store",
    redirect: "manual",
  });

  const responseHeaders = new Headers();
  const responseContentType = response.headers.get("content-type");
  if (responseContentType) responseHeaders.set("content-type", responseContentType);
  responseHeaders.set("cache-control", "no-store");

  return new NextResponse(response.status === 204 ? null : response.body, {
    status: response.status,
    headers: responseHeaders,
  });
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE };
