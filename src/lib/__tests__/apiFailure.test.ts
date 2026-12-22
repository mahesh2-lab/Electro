import { expect, it } from "vitest";
import { withApiFailure } from "../apiFailure";

it("keeps expected status codes and response bodies", async () => {
  const handler = withApiFailure(async () => Response.json({ error: "Invalid input" }, { status: 400 }), "Unavailable.");
  const response = await handler();
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Invalid input" });
});

it("contains unexpected failures without exposing details or permitting caching", async () => {
  const handler = withApiFailure(async (request: Request) => { throw new Error(`private details ${request.method}`); }, "Try again later.");
  const response = await handler(new Request("http://localhost"));
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ error: "Try again later." });
});
