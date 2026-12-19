import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";

function AuthLoading() {
  return (
    <div className="w-full max-w-md animate-pulse space-y-4 rounded-2xl border border-border bg-card/70 p-8">
      <div className="mx-auto h-8 w-8 rounded-full bg-muted" />
      <div className="mx-auto h-5 w-40 rounded bg-muted" />
      <div className="h-11 rounded-lg bg-muted" />
      <div className="h-11 rounded-lg bg-muted" />
      <div className="h-11 rounded-lg bg-muted" />
    </div>
  );
}

export default function SignInPage() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
        <p className="max-w-md text-sm text-muted-foreground">
          Sign-in is available when Warden is configured with a Clerk application.
        </p>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(183,217,176,0.12),transparent_45%),radial-gradient(ellipse_at_bottom_right,rgba(125,170,160,0.08),transparent_40%)]" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-3xl border border-border bg-card/80 shadow-2xl shadow-black/20 backdrop-blur-xl lg:grid-cols-[1fr_0.9fr]">
        <section className="hidden flex-col justify-between border-r border-border bg-secondary/30 p-10 lg:flex">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" fill="none" className="size-5" aria-hidden="true">
                <path d="M12 3 19 6v5c0 4.7-2.8 8.1-7 10-4.2-1.9-7-5.3-7-10V6l7-3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="text-sm font-semibold tracking-[0.2em]">WARDEN</span>
          </Link>
          <div className="space-y-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">Agent security gateway</p>
            <h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Give your agents access. Keep control.</h1>
            <p className="max-w-md text-sm leading-7 text-muted-foreground">
              One place to issue capabilities, manage credentials, and see exactly what your agents are allowed to do.
            </p>
            <div className="grid gap-3 pt-3">
              {[
                ["01", "Scoped access", "Grant only the permissions an agent needs."],
                ["02", "Credential protection", "Keep application secrets behind the gateway."],
                ["03", "Auditable actions", "Trace decisions and execution outcomes."],
              ].map(([number, title, description]) => (
                <div key={number} className="flex gap-4 rounded-xl border border-border/70 bg-background/40 p-4">
                  <span className="font-mono text-xs text-primary">{number}</span>
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{title}</p>
                    <p className="text-xs leading-5 text-muted-foreground">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Private beta · Access by invitation</p>
        </section>
        <section className="flex flex-col justify-center p-6 sm:p-10">
          <div className="mb-7 lg:hidden">
            <p className="text-sm font-semibold tracking-[0.2em]">WARDEN</p>
            <p className="mt-2 text-xs text-muted-foreground">Agent security gateway</p>
          </div>
          <div className="mb-6 space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Welcome back</p>
            <h2 className="text-2xl font-semibold tracking-tight">Sign in to Warden</h2>
            <p className="text-sm text-muted-foreground">Continue to your secure workspace.</p>
          </div>
          <Suspense fallback={<AuthLoading />}>
            <SignIn
              routing="path"
              path="/sign-in"
              signUpUrl="/sign-up"
              appearance={{
                elements: {
                  rootBox: "w-full",
                  card: "w-full border-0 bg-transparent p-0 shadow-none",
                  header: "hidden",
                  footer: "hidden",
                  formButtonPrimary: "bg-primary text-primary-foreground hover:opacity-90",
                  socialButtonsBlockButton: "border-border bg-background hover:bg-secondary",
                  formFieldInput: "border-border bg-background text-foreground",
                },
              }}
            />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
