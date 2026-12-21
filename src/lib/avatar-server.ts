import "server-only";
import { createHmac } from "node:crypto";
import { dicebearEndpoint } from "./avatar";

export function dicebearAvatar(email: string, secret: string) {
  const seed = createHmac("sha256", secret).update(`cirkit-avatar:${email.trim().toLowerCase()}`).digest("hex").slice(0, 32);
  return `${dicebearEndpoint()}?seed=${seed}`;
}
