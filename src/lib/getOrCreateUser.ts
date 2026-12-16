import { cache } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

/**
 * Thrown when the user is genuinely authenticated but the database cannot be
 * reached. This MUST stay distinct from `getOrCreateUser()` returning `null`:
 * `null` means "no signed-in user", and callers turn that into a redirect to
 * /sign-in. Conflating the two makes a database outage look like a logged-out
 * session — the user signs in successfully, then gets bounced back to the
 * sign-in page with no indication that anything is actually broken.
 */
export class DatabaseUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("The database is currently unreachable.");
    this.name = "DatabaseUnavailableError";
    this.cause = cause;
  }
}

export const getOrCreateUser = cache(async () => {
  const clerkUser = await currentUser();

  // Genuinely signed out — this is the ONLY case that yields `null`.
  if (!clerkUser) return null;

  const email = clerkUser.emailAddresses[0]?.emailAddress ?? "";
  const name = clerkUser.fullName ?? clerkUser.firstName ?? "Student";

  try {
    // 1. Ultra-fast indexed read path (avoids write lock delays on Supabase pooler)
    const existing = await prisma.user.findUnique({
      where: { clerkId: clerkUser.id },
    });

    if (existing) {
      // If user details changed, update without blocking
      if (existing.email !== email || existing.name !== name) {
        prisma.user
          .update({
            where: { id: existing.id },
            data: { email, name },
          })
          .catch(() => {});
      }
      return existing;
    }

    // 2. Only create if user is newly signing up
    const newUser = await prisma.user.create({
      data: { clerkId: clerkUser.id, email, name },
    });
    return newUser;
  } catch (firstErr) {
    // Fallback upsert: covers a race where the row appeared between the read
    // and the create above.
    try {
      return await prisma.user.upsert({
        where: { clerkId: clerkUser.id },
        update: { email, name },
        create: { clerkId: clerkUser.id, email, name },
      });
    } catch (err) {
      // The user IS signed in; the database is the thing that failed. Throw so
      // callers surface a real error instead of a misleading sign-in redirect.
      console.error(
        "Database unreachable while loading user",
        clerkUser.id,
        err ?? firstErr
      );
      throw new DatabaseUnavailableError(err ?? firstErr);
    }
  }
});
