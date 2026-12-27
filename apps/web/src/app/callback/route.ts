import { desktopFlow } from "@/cloud/desktopAuth";
import { getWorkOS, saveSession } from "@workos-inc/authkit-nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { isSocialProvider } from "@/cloud/signInMethods";
import { destination, read, redirectUri, methodCookie, methodOptions, type Flow } from "@/cloud/auth";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const desktop = await desktopFlow(params.get("state") || "");
  if (desktop) {
    const url = new URL("http://127.0.0.1:" + desktop.port + "/" + desktop.nonce);
    if (code) url.searchParams.set("code", code);
    const response = NextResponse.redirect(url);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  const flow = await read<Flow>(request.cookies.get("ink-login")?.value || "").catch(() => null);
  const next = destination(flow?.next);
  let success = false;
  if (code && flow?.codeVerifier && flow.state === params.get("state")) {
    try {
      const auth = await getWorkOS().userManagement.authenticateWithCode({
        code,
        codeVerifier: flow.codeVerifier,
      });
      await saveSession(auth, request);
      success = true;
    } catch {
      /* Never include OAuth details in the URL or logs. */
    }
  }
  const response = NextResponse.redirect(new URL(success ? next : next + "?signin=retry", redirectUri));
  if (success) {
    response.cookies.delete("ink-challenge");
    if (isSocialProvider(flow?.provider)) response.cookies.set(methodCookie, flow.provider, methodOptions);
  }
  response.cookies.delete("ink-login");
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
