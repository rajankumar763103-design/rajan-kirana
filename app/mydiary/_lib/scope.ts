import { createHash } from "node:crypto";

export function snapshotScope(url: string, user: string) {
  return createHash("sha256")
    .update(url)
    .update("\0")
    .update(user)
    .digest("hex");
}
