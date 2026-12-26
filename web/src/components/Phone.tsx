import type { ReactNode } from "react";

/** The app is one phone-sized column. On a wide screen it sits in the middle of the desk. */
export function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh items-center justify-center desk:bg-desk">
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-background sideways:flex-row desk:h-[min(56rem,100dvh-3rem)] desk:w-105 desk:rounded-[2.75rem] desk:shadow-phone">
        {children}
      </div>
    </div>
  );
}
