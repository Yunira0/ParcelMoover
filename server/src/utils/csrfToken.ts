import { Response } from "express";
import jwt from "jsonwebtoken";
import { CSRF_TOKEN_AUDIENCE, JWT_ALGORITHM, JWT_ISSUER } from "./jwtConfig";

export function signCsrfToken(userId: string): string {
  const secret = process.env.CSRF_SECRET;
  if (!secret) {
    throw new Error("CSRF_SECRET is not set");
  }
  return jwt.sign({ sub: userId }, secret, {
    expiresIn: "7d",
    algorithm: JWT_ALGORITHM,
    issuer: JWT_ISSUER,
    audience: CSRF_TOKEN_AUDIENCE,
  });
}

export function setCsrfCookie(res: Response, csrfToken: string) {
  res.cookie("csrfToken", csrfToken, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}
