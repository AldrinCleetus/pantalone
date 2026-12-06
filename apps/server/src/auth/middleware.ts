import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { storeConfig } from "../config/store.js";
import { auth } from "./index.js";

export interface AuthSessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  username?: string | null;
}

export interface AuthContext {
  user: AuthSessionUser;
  sessionId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authContext?: AuthContext | null;
    }
  }
}

const allowedOrigins = new Set(
  [storeConfig.baseUrl, env.BETTER_AUTH_URL.replace(/\/+$/, "")].map((url) => {
    try {
      return new URL(url).origin;
    } catch {
      return url;
    }
  }),
);

export async function attachSession(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (result?.user && result?.session) {
      const ctx: AuthContext = {
        user: {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          image: result.user.image ?? null,
          role: typeof result.user.role === "string" ? result.user.role : "customer",
          username:
            "username" in result.user && typeof result.user.username === "string"
              ? result.user.username
              : null,
        },
        sessionId: result.session.id,
      };
      req.authContext = ctx;
      res.locals.currentUser = ctx.user;
    } else {
      req.authContext = null;
      res.locals.currentUser = null;
    }
  } catch (err) {
    console.error("Failed to load auth session:", err);
    req.authContext = null;
    res.locals.currentUser = null;
  }

  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.authContext) {
    res.status(401).json({
      error: {
        code: "UNAUTHORIZED",
        message: "Sign in required.",
      },
    });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");

  if (!req.authContext) {
    res.status(401).json({
      error: {
        code: "UNAUTHORIZED",
        message: "Admin authentication required.",
      },
    });
    return;
  }

  if (req.authContext.user.role !== "admin") {
    res.status(403).json({
      error: {
        code: "FORBIDDEN",
        message: "Admin access only.",
      },
    });
    return;
  }

  next();
}

export function requireSameOrigin(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }

  const originHeader = req.get("origin");
  if (originHeader) {
    if (!allowedOrigins.has(originHeader)) {
      res.status(403).json({
        error: {
          code: "FORBIDDEN_ORIGIN",
          message: "Cross-origin write request rejected.",
        },
      });
      return;
    }
    next();
    return;
  }

  const refererHeader = req.get("referer");
  if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (allowedOrigins.has(refOrigin)) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
  }

  res.status(403).json({
    error: {
      code: "MISSING_ORIGIN",
      message: "Origin header required for write requests.",
    },
  });
}
