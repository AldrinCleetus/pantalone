import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import "../config/env.js";
import { db, pool, schema } from "../db/index.js";

function parseArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

async function promptIfMissing(
  rl: readline.Interface,
  label: string,
  value?: string,
): Promise<string> {
  if (value && value.trim().length > 0) return value.trim();
  const answer = await rl.question(label);
  return answer.trim();
}

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    const usernameRaw = await promptIfMissing(rl, "Admin username: ", parseArg("--username"));
    const emailRaw = await promptIfMissing(rl, "Admin email: ", parseArg("--email"));
    const nameRaw = await promptIfMissing(
      rl,
      "Display name (e.g. Store Owner): ",
      parseArg("--name") ?? "Store Owner",
    );
    const passwordRaw = await promptIfMissing(
      rl,
      "Admin password (min 12 chars): ",
      parseArg("--password"),
    );

    const username = usernameRaw.toLowerCase();
    const email = emailRaw.toLowerCase();

    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      throw new Error("Username must be 3-30 lowercase alphanumeric or underscore characters.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    if (passwordRaw.length < 12) {
      throw new Error("Admin password must be at least 12 characters long.");
    }

    const passwordHash = await hashPassword(passwordRaw);

    await db.transaction(async (tx) => {
      const [existingByEmail] = await tx
        .select()
        .from(schema.user)
        .where(eq(schema.user.email, email))
        .limit(1);

      if (existingByEmail) {
        throw new Error(`A user with email "${email}" already exists.`);
      }

      const [existingByUsername] = await tx
        .select()
        .from(schema.user)
        .where(eq(schema.user.username, username))
        .limit(1);

      if (existingByUsername) {
        throw new Error(`A user with username "${username}" already exists.`);
      }

      const userId = crypto.randomUUID();
      const accountId = crypto.randomUUID();

      await tx.insert(schema.user).values({
        id: userId,
        name: nameRaw || "Store Owner",
        email,
        emailVerified: true,
        username,
        displayUsername: usernameRaw,
        role: "admin",
      });

      await tx.insert(schema.account).values({
        id: accountId,
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      });
    });

    console.log(`Created admin user "${username}" (${email}).`);
  } finally {
    rl.close();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to create admin user:", err instanceof Error ? err.message : err);
  process.exit(1);
});
