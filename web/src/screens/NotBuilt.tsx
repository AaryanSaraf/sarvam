import { Link } from "wouter";

/** Stands in for screens that don't exist yet, so every link goes somewhere. */
export function NotBuilt({ name, message = "This screen isn’t built yet." }: { name: string; message?: string }) {
  return (
    <div className="py-20 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
      <p className="mt-2 text-lg text-muted">{message}</p>
      <Link href="/" className="mt-6 inline-flex h-12 items-center rounded-full bg-raised px-6 font-medium">
        Back to Home
      </Link>
    </div>
  );
}
