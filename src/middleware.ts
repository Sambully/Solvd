import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/tests(.*)",
  "/analytics(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  const { userId, redirectToSignIn } = await auth();

  // If user is already logged in and opens the app/website at '/', redirect straight to dashboard
  if (userId && req.nextUrl.pathname === "/") {
    const dashboardUrl = new URL("/dashboard", req.url);
    return NextResponse.redirect(dashboardUrl);
  }

  // Protected routes: send signed-out visitors to the sign-in page.
  // NOTE: do NOT use `auth.protect()` here — when the session cannot be read
  // (e.g. the Clerk dev-browser handshake fails on a deployed domain) it
  // rewrites to a bare 404 instead of redirecting, which looks like a broken
  // login rather than a signed-out state.
  if (isProtectedRoute(req) && !userId) {
    return redirectToSignIn({ returnBackUrl: req.url });
  }
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
