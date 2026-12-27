import { createHash } from "node:crypto";
import { getWorkOS, saveSession } from "@workos-inc/authkit-nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { seal, redirectUri, methodCookie, methodOptions } from "@/cloud/auth";
import { desktopFlow, validFlow, validToken, type DesktopFlow } from "@/cloud/desktopAuth";

export async function POST(request: NextRequest) {
  const reject = () => new NextResponse(null, { status: 400 });
  if (request.headers.get("content-type") !== "application/json" ||
      request.headers.get("x-inkwrite-desktop") !== "1" ||
      request.headers.has("origin")) return reject();
  const body = await request.json().catch(() => null);
  if (!body || !process.env.WORKOS_CLIENT_ID) return reject();
  const headers = { "Cache-Control": "no-store" };
  if (body.action === "start") {
    const { port, nonce, challenge, provider } = body;
    const flow: DesktopFlow = { purpose: "desktop", port, nonce, challenge, provider };
    if (!validFlow(flow)) return reject();
    const state = "desktop." + await seal(flow);
    // In development the web callback can point to an older hosted preview.
    // Use the registered local callback for the local Electron/server pair.
    const callback = process.env.INKWRITE_DESKTOP_CALLBACK ||
      (process.env.NODE_ENV === "development" && process.env.WORKOS_API_KEY?.startsWith("sk_test_")
        && request.headers.get("host") === "127.0.0.1:3001"
        ? "http://localhost:3001/callback" : redirectUri);
    const url = getWorkOS().userManagement.getAuthorizationUrl({
      clientId: process.env.WORKOS_CLIENT_ID,
      provider, redirectUri: callback, state, codeChallenge: challenge, codeChallengeMethod: "S256",
    });
    return NextResponse.json({ url, state }, { headers });
  }
  if (body.action !== "finish" || typeof body.state !== "string" ||
      !validToken(body.verifier) || typeof body.code !== "string" || !body.code) return reject();
  const flow = await desktopFlow(body.state);
  if (!flow || createHash("sha256").update(body.verifier).digest("base64url") !== flow.challenge) return reject();
  try {
    const auth = await getWorkOS().userManagement.authenticateWithCode({
      code: body.code, codeVerifier: body.verifier,
    });
    await saveSession(auth, request);
    const response = NextResponse.json({ ok: true }, { headers });
    response.cookies.set(methodCookie, flow.provider, methodOptions);
    response.cookies.delete("ink-challenge");
    return response;
  } catch {
    return reject();
  }
}
