import { type ReactNode, useEffect } from "react";

/** The dark screen a bill is photographed on, and then read on. */
export function Viewfinder({ header, children, panel }: { header: ReactNode; children: ReactNode; panel: ReactNode }) {
  useEffect(() => {
    // The bar at the top of a phone's browser goes dark with it
    const bar = document.querySelector('meta[name="theme-color"]');
    const before = bar?.getAttribute("content") ?? "";
    bar?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--voice"));
    return () => bar?.setAttribute("content", before);
  }, []);

  return (
    <main className="flex h-full w-full flex-col bg-voice text-on-voice beside:flex-row">
      <div className="relative min-h-0 flex-1 overflow-hidden bg-voice-raised">
        {children}
        <header className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex h-11 items-center justify-between gap-3">
          {header}
        </header>
      </div>
      <div className="relative flex-none px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] beside:w-88 beside:self-center">{panel}</div>
    </main>
  );
}

/** Four corners around where the bill goes. */
export function Corners({ children }: { children?: ReactNode }) {
  const corner = "absolute size-11 border-brand";
  return (
    <div className="pointer-events-none absolute inset-x-9 top-20 bottom-7 flex items-center justify-center">
      <span className={`${corner} top-0 left-0 rounded-tl-[1.25rem] border-t-5 border-l-5`} />
      <span className={`${corner} top-0 right-0 rounded-tr-[1.25rem] border-t-5 border-r-5`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-[1.25rem] border-b-5 border-l-5`} />
      <span className={`${corner} right-0 bottom-0 rounded-br-[1.25rem] border-r-5 border-b-5`} />
      {children}
    </div>
  );
}
