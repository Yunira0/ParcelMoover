import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import request from "supertest";

vi.mock("../../lib/prisma", () => ({
  default: {
    users: {
      findFirst: vi.fn().mockResolvedValue({
        id: "user-1",
        full_name: "Test User",
        email: "test@example.com",
        phone: null,
        status: "active",
        must_change_password: false,
        user_roles: [{ roles: { code: "vendor" } }],
      }),
    },
  },
  pool: {},
}));
vi.mock("../../lib/tokenRevocation", () => ({
  isTokenRevoked: vi.fn().mockResolvedValue(false),
  isIssuedBeforeUserRevocation: vi.fn().mockResolvedValue(false),
}));
vi.mock("../../services/analytics/track", () => ({
  recordUserActivity: vi.fn(),
}));

import { authMiddleware } from "../auth.middleware";
import { csrfProtection } from "../csrf.middleware";
import { ACCESS_TOKEN_AUDIENCE, JWT_ISSUER } from "../../utils/jwtConfig";

const handler = vi.fn((_req: express.Request, res: express.Response) => {
  res.status(201).json({ success: true });
});

function makeApp() {
  const app = express();
  app.use(cookieParser());
  app.post("/orders", authMiddleware, csrfProtection, handler);
  return app;
}

function csrfCookieFrom(res: request.Response): string {
  const cookies = res.headers["set-cookie"] as unknown as string[];
  const cookie = cookies.find((c) => c.startsWith("csrfToken="));
  expect(cookie).toBeDefined();
  return cookie!.split(";")[0]!.slice("csrfToken=".length);
}

describe("session that lost its CSRF cookie", () => {
  let accessCookie: string;

  beforeEach(() => {
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.CSRF_SECRET = "test-csrf-secret";
    handler.mockClear();
    const accessToken = jwt.sign({ id: "user-1", jti: "jti-1" }, "test-jwt-secret", {
      issuer: JWT_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    accessCookie = `accessToken=${accessToken}`;
  });

  it("rejects the write without running the handler, then accepts the replay with the reissued token", async () => {
    const app = makeApp();

    const rejected = await request(app).post("/orders").set("Cookie", accessCookie).send({});
    expect(rejected.status).toBe(403);
    expect(rejected.body.message).toBe("Invalid CSRF Token");
    expect(handler).not.toHaveBeenCalled();

    const csrfToken = csrfCookieFrom(rejected);
    const replay = await request(app)
      .post("/orders")
      .set("Cookie", `${accessCookie}; csrfToken=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken)
      .send({});
    expect(replay.status).toBe(201);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("still rejects a request that has the cookie but not the header", async () => {
    const app = makeApp();
    const first = await request(app).post("/orders").set("Cookie", accessCookie).send({});
    const csrfToken = csrfCookieFrom(first);

    const forged = await request(app)
      .post("/orders")
      .set("Cookie", `${accessCookie}; csrfToken=${csrfToken}`)
      .send({});

    expect(forged.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
});
