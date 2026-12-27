import { Link } from "wouter";
import { mainButton } from "../components/buttons";
import { Coin } from "../components/Coin";

export function NotFound({ title, message }: { title: string; message: string }) {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
      <Coin mood="quiet" className="mb-4 size-16" />
      <h1 className="text-[1.75rem]/8.5 font-bold tracking-tight text-balance">{title}</h1>
      <p className="mb-6 text-lg/6.5 text-balance text-muted">{message}</p>
      <Link href="/" className={mainButton}>
        Scan a bill
      </Link>
    </main>
  );
}
