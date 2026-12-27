import { Link } from "wouter";

import { mainButton } from "./buttons";
import { Coin } from "./Coin";
import { useTitle } from "./Page";

export function NotFound() {
  useTitle("Page not found");
  return (
    <div className="flex h-full flex-1 flex-col items-center justify-center gap-2 px-8 text-center">
      <Coin mood="quiet" className="mb-4 size-16" />
      <h1 className="text-[1.75rem]/8.5 font-bold tracking-tight text-balance">Page not found</h1>
      <p className="mb-6 text-lg/6.5 text-balance text-muted">There’s nothing at this address.</p>
      <Link href="/" className={`${mainButton} max-w-72`}>
        Go to the start
      </Link>
    </div>
  );
}
