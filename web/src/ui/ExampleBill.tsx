import { Faces } from "./Face";

const you = { id: "me", name: "You", face: "crop", colour: 1 } as const;
const rahul = { id: "p2", name: "Rahul", face: "beard", colour: 2 } as const;
const priya = { id: "p3", name: "Priya", face: "long", colour: 3 } as const;
const karan = { id: "p4", name: "Karan", face: "curls", colour: 4 } as const;

export const table = [you, rahul, priya, karan];
const lines = [
  { width: "w-28", people: table },
  { width: "w-36", people: [rahul] },
  { width: "w-20", people: [you, priya] },
  { width: "w-24", people: [karan] },
];

/** A bill without words, with faces landing on it: what PaiSay does. */
export function ExampleBill({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`w-66 rounded-2xl bg-sheet px-4 py-1.5 shadow-paper ${className}`}>
      {lines.map(({ width, people }, i) => (
        <div key={width} className="flex h-11.5 items-center justify-between border-b border-dashed border-tear last:border-0">
          <span className={`h-2.5 rounded-full bg-line ${width}`} />
          <Faces people={people} className="size-7" after={300 + i * 350} />
        </div>
      ))}
    </div>
  );
}
