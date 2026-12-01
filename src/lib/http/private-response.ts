import { NextResponse } from "next/server";

/** Keep responses containing check-in answers or scores out of browser/shared caches. */
export function privateNoStoreJson<T>(body: T, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "private, no-store, max-age=0");
  return NextResponse.json(body, { ...init, headers });
}
