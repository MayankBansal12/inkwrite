import { read } from "./auth";
import { isSocialProvider, type SocialProvider } from "./signInMethods";

export type DesktopFlow = {
  purpose: "desktop";
  port: number;
  nonce: string;
  challenge: string;
  provider: SocialProvider;
};

export const validToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export function validFlow(flow: DesktopFlow) {
  return flow?.purpose === "desktop" && isSocialProvider(flow.provider) &&
    validToken(flow.nonce) && validToken(flow.challenge) &&
    Number.isInteger(flow.port) && flow.port >= 1024 && flow.port <= 65535;
}

// The browser may only return a one-use authorization code to loopback.
// The verifier lives exclusively in the initiating Electron process.
export async function desktopFlow(state: string) {
  if (!state.startsWith("desktop.")) return null;
  const flow = await read<DesktopFlow>(state.slice(8)).catch(() => null);
  return flow && validFlow(flow) ? flow : null;
}
