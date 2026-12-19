import { NextRequest, NextResponse } from "next/server";

// Server-side proxy so the admin key never reaches the browser.
const API_URL = process.env.WARDEN_API_URL ?? "http://localhost:8000";
const ADMIN_KEY = process.env.WARDEN_ADMIN_API_KEY ?? "";

async function proxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const url = `${API_URL}/${path.join("/")}${request.nextUrl.search}`;

  const headers = new Headers({ "X-Admin-Key": ADMIN_KEY });
  const contentType = request.headers.get("content-type");
  const authorization = request.headers.get("authorization");
  if (contentType) headers.set("content-type", contentType);
  if (authorization) headers.set("authorization", authorization);

  const hasBody = !["GET", "HEAD"].includes(request.method);

  const response = await fetch(url, {
    method: request.method,
    headers,
    body: hasBody ? await request.text() : undefined,
    cache: "no-store",
  });

  return new NextResponse(response.status === 204 ? null : response.body, {
    status: response.status,
    headers: {
      "content-type": response.headers.get("content-type") ?? "application/json",
    },
  });
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE };