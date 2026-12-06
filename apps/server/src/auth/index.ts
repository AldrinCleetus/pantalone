import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { env } from "../config/env.js";
import { db, schema } from "../db/index.js";

export const isGoogleAuthConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const trustedOrigins = Array.from(
  new Set([env.PUBLIC_BASE_URL.replace(/\/+$/, ""), env.BETTER_AUTH_URL.replace(/\/+$/, "")]),
);

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  socialProviders: isGoogleAuthConfigured
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : undefined,
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      disableImplicitLinking: false,
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "customer",
        input: false,
      },
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/username": { window: 300, max: 5 },
      "/sign-in/email": { window: 300, max: 5 },
      "/sign-in/social": { window: 60, max: 15 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          return {
            data: {
              ...newUser,
              role: "customer",
            },
          };
        },
      },
    },
    account: {
      create: {
        before: async (newAccount) => {
          if (newAccount.providerId === "google") {
            const [existing] = await db
              .select({ role: schema.user.role })
              .from(schema.user)
              .where(eq(schema.user.id, newAccount.userId))
              .limit(1);

            if (existing?.role === "admin") {
              throw new APIError("FORBIDDEN", {
                message: "Admin accounts cannot sign in with Google.",
              });
            }
          }
          return { data: newAccount };
        },
      },
    },
  },
  plugins: [username()],
});
