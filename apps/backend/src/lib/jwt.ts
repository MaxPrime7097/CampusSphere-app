/**
 * JWT issuing and verification — API_CONTRACT §1.2.
 *
 * Claims deliberately include BOTH `user_id` (what the Django SimpleJWT tokens
 * carried, and what any surviving client code may read) and the standard `sub`.
 * Algorithm stays HS256 over SECRET_KEY, and lifetimes stay 7d / 90d, so the
 * token format is a drop-in replacement.
 */

import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { unauthenticated } from "./errors.js";

export type TokenType = "access" | "refresh";
export type AccountType = "user" | "partner";

export interface TokenClaims {
  sub: string;
  user_id: number;
  account_type?: AccountType;
  token_type: TokenType;
  jti: string;
  iat: number;
  exp: number;
}

function sign(actorId: number, type: TokenType, ttlSeconds: number, accountType: AccountType = "user"): string {
  return jwt.sign(
    {
      sub: accountType === "partner" ? `partner:${actorId}` : String(actorId),
      user_id: actorId,
      account_type: accountType,
      token_type: type,
      jti: randomUUID(),
    },
    env.secretKey,
    { algorithm: "HS256", expiresIn: ttlSeconds },
  );
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export function issueTokenPair(actorId: number, accountType: AccountType = "user"): TokenPair {
  return {
    accessToken: sign(actorId, "access", env.jwt.accessTtlSeconds, accountType),
    refreshToken: sign(actorId, "refresh", env.jwt.refreshTtlSeconds, accountType),
  };
}

export function issueAccessToken(actorId: number, accountType: AccountType = "user"): string {
  return sign(actorId, "access", env.jwt.accessTtlSeconds, accountType);
}

/** Verify and return claims, or throw a 401. Never returns a partially-trusted token. */
export function verifyToken(token: string, expected: TokenType): TokenClaims {
  let claims: TokenClaims;
  try {
    claims = jwt.verify(token, env.secretKey, { algorithms: ["HS256"] }) as TokenClaims;
  } catch (error) {
    const reason = error instanceof jwt.TokenExpiredError ? "Token has expired." : "Token is invalid.";
    throw unauthenticated(reason);
  }

  if (claims.token_type !== expected) {
    throw unauthenticated(`Expected a ${expected} token.`);
  }
  return claims;
}

/** Extract a bearer token from an Authorization header, if present and well-formed. */
export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, value] = header.split(" ");
  if (!value || scheme.toLowerCase() !== "bearer") return null;
  return value.trim() || null;
}
