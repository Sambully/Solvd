import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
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

/**
 * Resolves the signed-in Clerk user to our own User row.
 *
 * PERF: this runs on essentially every authenticated page, so the common path
 * (an existing user) must not make a network call to Clerk. `auth()` reads the
 * session JWT locally and is free; `currentUser()` additionally calls Clerk's
 * Backend API over the network. We therefore use `auth()` for the id and only
 * reach for `currentUser()` when we actually need the profile — i.e. the first
 * time we see this user and have to create their row.
 *
 * Trade-off: profile changes made in Clerk (e.g. a renamed Google account) are
 * no longer copied across on every request. If that becomes important, handle
 * it with a Clerk `user.updated` webhook rather than by paying for a Clerk API
 * round trip on every page load.
 *
 * Note the deliberately narrow try/catch blocks: only database calls may raise
 * DatabaseUnavailableError. A Clerk failure must not be reported as a database
 * outage, or we are back to misattributing one subsystem's failure to another.
 */
export const getOrCreateUser = cache(async () => {
  const { userId } = await auth();

  // Genuinely signed out — this is the ONLY case that yields `null`.
  if (!userId) return null;

  // 1. Fast path: indexed lookup on clerkId, no Clerk API call.
  let existing;
  try {
    existing = await prisma.user.findUnique({ where: { clerkId: userId } });
  } catch (err) {
    console.error("Database unreachable while loading user", userId, err);
    throw new DatabaseUnavailableError(err);
  }
  if (existing) return existing;

  // 2. First time we have seen this user: fetch their profile from Clerk.
  //    Deliberately outside the database try/catch above.
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const email = clerkUser.emailAddresses[0]?.emailAddress ?? "";
  const name = clerkUser.fullName ?? clerkUser.firstName ?? "Student";

  // 3. Create the row, tolerating a race with a concurrent first request.
  try {
    return await prisma.user.create({
      data: { clerkId: userId, email, name },
    });
  } catch {
    try {
      return await prisma.user.upsert({
        where: { clerkId: userId },
        update: { email, name },
        create: { clerkId: userId, email, name },
      });
    } catch (err) {
      console.error("Database unreachable while creating user", userId, err);
      throw new DatabaseUnavailableError(err);
    }
  }
});
