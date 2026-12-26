import { CalendarClock, ChevronLeft, ChevronRight, Eye, EyeOff, Landmark, ReceiptText, Target, Wallet } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { MonthChart } from "../components/MonthChart";
import { categoryIcon, Faces, IconTile, Row, Section } from "../components/parts";
import { SpendingRing } from "../components/SpendingRing";
import { rupees } from "../money";
import {
  addMonths,
  daysIn,
  type Entry,
  inMonth,
  type Month,
  monthName,
  monthOf,
  received,
  spent,
  spentByCategory,
  spentByDay,
} from "../month";
import { accounts, due, entries, goal, groups, today } from "../sample";

export function Home() {
  const [month, setMonth] = useState(monthOf(today));
  const inView = inMonth(entries, month);
  const owed = groups.reduce((sum, group) => sum + group.balance, 0);

  return (
    <>
      <h1 className="sr-only">Home</h1>
      <TopCard month={month} onMonth={setMonth} balance={accounts.reduce((sum, a) => sum + a.balance, owed)} />
      <Link
        href="/split"
        className="mt-3 flex h-14 items-center gap-3 rounded-full bg-raised px-5 text-lg font-medium lg:hidden"
      >
        <ReceiptText className="size-5" strokeWidth={1.75} aria-hidden="true" />
        Split a bill
        <ChevronRight className="ml-auto size-5 text-muted" aria-hidden="true" />
      </Link>
      <div className="mt-6 grid gap-x-14 gap-y-10 lg:grid-cols-[1.45fr_1fr]">
        <div className="space-y-10">
          <MoneyIn moneyIn={received(inView)} out={spent(inView)} />
          <Section title="Recent entries" to="/entries">
            <ul>
              {entries.slice(0, 5).map((entry) => (
                <EntryRow key={entry.id} entry={entry} />
              ))}
            </ul>
          </Section>
          <Section title="Groups" to="/groups">
            <ul>
              {groups.map((group) => (
                <Row
                  key={group.name}
                  start={<Faces people={group.people} />}
                  name={group.name}
                  detail={`You, ${group.people.join(", ")}`}
                  end={<GroupBalance balance={group.balance} />}
                />
              ))}
            </ul>
          </Section>
        </div>
        <div className="space-y-10">
          <Section title="Accounts" to="/accounts">
            <ul>
              {accounts.map((account) => (
                <Row
                  key={account.name}
                  start={<IconTile icon={account.kind === "Cash" ? Wallet : Landmark} />}
                  name={account.name}
                  end={rupees(account.balance)}
                />
              ))}
            </ul>
          </Section>
          <Section title="Coming up" to="/recurring">
            <ul>
              {due.map((bill) => (
                <Row
                  key={bill.name}
                  start={<IconTile icon={CalendarClock} />}
                  name={bill.name}
                  detail={`Due ${dayName(bill.date)}`}
                  end={rupees(bill.amount)}
                />
              ))}
            </ul>
          </Section>
          <Section title="Spending" to="/analytics">
            {spent(inView) > 0 ? (
              <SpendingRing parts={spentByCategory(inView)} />
            ) : (
              <p className="text-muted">Nothing spent in {monthName(month)}.</p>
            )}
          </Section>
          <Section title="Goals" to="/goals">
            <Goal />
          </Section>
        </div>
      </div>
    </>
  );
}

function TopCard({ month, onMonth, balance }: { month: Month; onMonth: (month: Month) => void; balance: number }) {
  const [hidden, setHidden] = useState(false);
  const [picked, setPicked] = useState<number>();
  const days = spentByDay(entries, month);
  const current = monthOf(today);
  const isCurrent = month.year === current.year && month.month === current.month;
  const todayDay = isCurrent ? Number(today.slice(8, 10)) : undefined;
  const amount = picked ? (days[picked - 1] ?? 0) : days.reduce((a, b) => a + b, 0);

  function step(by: number) {
    setPicked(undefined);
    onMonth(addMonths(month, by));
  }

  return (
    <section aria-label="This month" className="rounded-sheet bg-well p-5 lg:p-7">
      <div className="flex items-center gap-1">
        <Link href="/accounts" className="flex h-11 items-center gap-2 rounded-full text-muted hover:text-text">
          Balance
          <span className="font-medium text-text">{hidden ? "₹ ••••" : rupees(balance)}</span>
        </Link>
        <button
          type="button"
          onClick={() => setHidden(!hidden)}
          aria-label={hidden ? "Show balance" : "Hide balance"}
          className="flex size-11 items-center justify-center rounded-full text-muted hover:text-text"
        >
          {hidden ? <EyeOff className="size-5" strokeWidth={1.75} /> : <Eye className="size-5" strokeWidth={1.75} />}
        </button>
      </div>
      <div className="mt-2 flex items-end justify-between gap-4">
        <div>
          <p className="text-muted">
            {picked ? `Spent on ${picked} ${monthName(month)}` : `Spent in ${monthName(month)}`}
          </p>
          <p className="text-6xl/none font-medium tracking-tight tabular-nums lg:text-7xl/none">{rupees(amount)}</p>
        </div>
        <div className="flex">
          <MonthButton label="Previous month" onClick={() => step(-1)} icon={ChevronLeft} />
          <MonthButton label="Next month" onClick={() => step(1)} disabled={isCurrent} icon={ChevronRight} />
        </div>
      </div>
      <div className="mt-6">
        <MonthChart
          month={month}
          days={days}
          until={todayDay ?? daysIn(month)}
          today={todayDay}
          picked={picked}
          onPick={setPicked}
        />
      </div>
    </section>
  );
}

function MonthButton({
  label,
  onClick,
  disabled,
  icon: Icon,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  icon: typeof ChevronLeft;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 items-center justify-center rounded-full hover:bg-raised disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon className="size-5" />
    </button>
  );
}

function MoneyIn({ moneyIn, out }: { moneyIn: number; out: number }) {
  const left = moneyIn - out;
  return (
    <dl className="flex justify-between">
      <div>
        <dt className="text-muted">Money in</dt>
        <dd className="text-2xl font-medium tracking-tight">{rupees(moneyIn)}</dd>
      </div>
      <div className="text-right">
        <dt className="text-muted">{left < 0 ? "Spent over what came in" : "Left from what came in"}</dt>
        <dd className={`text-2xl font-medium tracking-tight ${left < 0 ? "text-money-owed" : ""}`}>
          {rupees(Math.abs(left))}
        </dd>
      </div>
    </dl>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  const isIncome = entry.kind === "income";
  const share = entry.share === undefined ? "" : `, your share ${rupees(entry.share)}`;
  return (
    <Row
      start={<IconTile icon={categoryIcon(entry.category)} />}
      name={entry.name}
      detail={`${dayName(entry.date)}, ${entry.group ?? entry.account}${share}`}
      end={
        <span className={isIncome ? "text-money-in" : undefined}>
          {isIncome && "+"}
          {rupees(entry.amount)}
        </span>
      }
    />
  );
}

function GroupBalance({ balance }: { balance: number }) {
  if (balance === 0) return <span className="text-muted">Settled</span>;
  return (
    <>
      <span className={`block text-sm/5 font-normal ${balance > 0 ? "text-money-in" : "text-money-owed"}`}>
        {balance > 0 ? "You get back" : "You owe"}
      </span>
      {rupees(Math.abs(balance))}
    </>
  );
}

function Goal() {
  const done = Math.floor((goal.saved / goal.target) * 100);
  return (
    <div className="flex items-center gap-4 pt-1">
      <IconTile icon={Target} />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-4 text-lg/6 font-medium">
          <p className="truncate">{goal.name}</p>
          <p>{rupees(goal.saved)}</p>
        </div>
        <div
          role="progressbar"
          aria-label={`Saved for ${goal.name}`}
          aria-valuenow={done}
          className="my-2 h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <div className="h-full rounded-full bg-text" style={{ width: `${done}%` }} />
        </div>
        <p className="text-sm text-muted">
          of {rupees(goal.target)} by {dayName(goal.by)}
        </p>
      </div>
    </div>
  );
}

function dayName(date: string): string {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === -1) return "Yesterday";
  return new Date(`${date}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
