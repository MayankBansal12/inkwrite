import { test, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { signInChoices } from "../src/cloud/signInMethods";
import { GET as begin } from "../src/app/sign-in/route";
import { GET as callback } from "../src/app/callback/route";

const { session, exchange } = vi.hoisted(() => {
  process.env.WORKOS_COOKIE_PASSWORD = crypto.randomUUID();
  process.env.WORKOS_CLIENT_ID = "client_test";
  process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI = "https://inkwrite.example.test/callback";
  return { session: vi.fn(), exchange: vi.fn() };
});
vi.mock("server-only", () => ({}));
vi.mock("@/cloud/desktopAuth", () => import("../src/cloud/desktopAuth"));
vi.mock("@/cloud/auth", () => import("../src/cloud/auth"));
vi.mock("@/cloud/signInMethods", () => import("../src/cloud/signInMethods"));
vi.mock("@workos-inc/authkit-nextjs", () => ({
  getWorkOS: () => ({
    userManagement: {
      getAuthorizationUrl: () => "https://api.workos.com/",
      getAuthorizationUrlWithPKCE: async () => ({
        state: "test-state",
        codeVerifier: "verifier",
        url: "https://api.workos.com/",
      }),
      authenticateWithCode: exchange,
    },
  }),
  saveSession: session,
}));

beforeEach(() => vi.resetAllMocks());

test("provider preference never hides Apple or promotes GitHub", () => {
  expect(signInChoices("unknown")).toEqual({
    first: "GoogleOAuth",
    second: "AppleOAuth",
    more: "GitHubOAuth",
    last: undefined,
  });
  expect(signInChoices("GitHubOAuth")).toEqual({
    first: "GoogleOAuth",
    second: "AppleOAuth",
    more: "GitHubOAuth",
    last: "GitHubOAuth",
  });
});

async function attempt(query: string) {
  const start = await begin(
    new Request("https://inkwrite.example.test/sign-in?provider=AppleOAuth&next=/docs/share123"),
  );
  expect(start.cookies.has("ink-last-method")).toBe(false);
  const request = new NextRequest("https://inkwrite.example.test/callback?" + query);
  request.cookies.set("ink-login", start.cookies.get("ink-login")!.value);
  request.cookies.set("ink-last-method", "email");
  return callback(request);
}

test("only the provider from the completed login is remembered", async () => {
  const response = await attempt("state=test-state&code=test&provider=GitHubOAuth");
  expect(exchange).toHaveBeenCalledWith({ code: "test", codeVerifier: "verifier" });
  expect(session).toHaveBeenCalledTimes(1);
  expect(response.cookies.get("ink-last-method")).toMatchObject({
    value: "AppleOAuth",
    httpOnly: true,
    secure: true,
    maxAge: 180 * 86400,
  });
  expect(response.headers.get("location")).toBe("https://inkwrite.example.test/docs/share123");
});

test("cancellations and login failures leave the previous preference alone", async () => {
  for (const query of ["error=access_denied&state=test-state", "code=test&state=invalid"]) {
    const response = await attempt(query);
    expect(response.cookies.has("ink-last-method")).toBe(false);
    expect(response.headers.get("location")).toBe("https://inkwrite.example.test/docs/share123?signin=retry");
  }
  expect(exchange).not.toHaveBeenCalled();
  session.mockRejectedValueOnce(new Error("Session failed"));
  const failed = await attempt("state=test-state&code=test");
  expect(failed.cookies.has("ink-last-method")).toBe(false);
});

test("desktop authorization requires a matching verifier and only redirects to loopback", async () => {
  const { POST } = await import("../src/app/desktop/session/route");
  const { createHash } = await import("node:crypto");
  const verifier = "V".repeat(43), nonce = "N".repeat(43);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const start = { action: "start", nonce, challenge, provider: "AppleOAuth", port: 58403 };
  const send = (payload: object, headers = {}) => POST(new NextRequest("https://inkwrite.example.test/desktop/session", {
    method: "POST", headers: { "content-type": "application/json", "x-inkwrite-desktop": "1", ...headers },
    body: JSON.stringify(payload),
  }));
  expect((await send(start, { origin: "https://external.example" })).status).toBe(400);
  expect((await send({ ...start, port: 80 })).status).toBe(400);
  expect((await send({ ...start, nonce: "../" })).status).toBe(400);
  expect((await send({ ...start, provider: "other" })).status).toBe(400);
  const { state } = await (await send(start)).json();
  const back = await callback(new NextRequest("https://inkwrite.example.test/callback?code=test&state=" + encodeURIComponent(state)));
  expect(back.headers.get("location")).toBe("http://127.0.0.1:58403/" + nonce + "?code=test");
  expect(back.headers.get("set-cookie")).toBeNull();
  const finish = { action: "finish", code: "test", state, verifier };
  expect((await send({ ...finish, verifier: nonce })).status).toBe(400);
  expect((await send({ ...finish, state: "desktop.invalid" })).status).toBe(400);
  expect(exchange).not.toHaveBeenCalled();
  exchange.mockResolvedValueOnce({ user: { id: "mock" } });
  expect((await send(finish)).status).toBe(200);
  expect(exchange).toHaveBeenCalledWith({ code: "test", codeVerifier: verifier });
  expect(session).toHaveBeenCalledTimes(1);
});
