import { NextResponse, type NextRequest } from "next/server";

// The phone app (and its web preview) calls /api/worker/* from another origin.
// Workers authenticate with a bearer token, not cookies, so open CORS is safe.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
  }
  const response = NextResponse.next();
  for (const [k, v] of Object.entries(CORS_HEADERS)) response.headers.set(k, v);
  return response;
}

export const config = {
  matcher: ["/api/worker/:path*", "/api/files/:path*"],
};
