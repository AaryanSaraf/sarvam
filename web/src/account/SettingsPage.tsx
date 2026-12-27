import { Pencil } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "wouter";
import { ledgerChanged } from "@shared/ledger";
import { attempt, deleteMe } from "@shared/server";

import { useAbout } from "../home/about";
import { useHome, useMe } from "../ledger";
import { forgetPhotos } from "../scan/photo";
import { changeSettings, type Settings, useSettings } from "../settings";
import { row } from "../ui/buttons";
import { Face } from "../ui/Face";
import { Choice, DeleteButton } from "../ui/forms";
import { useNotices } from "../ui/notices";
import { Header, useGo, useTitle } from "../ui/Page";
import { useIsWide } from "../ui/useMedia";
import { YouSheet } from "./YouSheet";

export function SettingsPage() {
  const go = useGo();
  const { toast, ask } = useNotices();
  const { muted, theme } = useSettings();
  const { me, friends } = useHome();
  const face = useMe();
  const [editing, setEditing] = useState(false);
  const connected = friends.filter((friend) => friend.on_paisay && friend.mine);
  useTitle("Settings");
  const [first] = friends;
  // On a phone there's no room for a microphone that isn't about anything here
  useAbout({ known: friends, examples: [`auto के 120, ${first?.called ?? "Rahul"} के साथ`], example: `Auto 120, with ${first?.called ?? "Rahul"}`, isQuiet: !useIsWide() });

  async function forgetEverything() {
    const problem = await attempt(deleteMe);
    if (problem) return toast({ text: problem });
    forgetPhotos();
    changeSettings({ welcomed: false });
    go("/", { replace: true });
    ledgerChanged();
  }
  const askToForget = () =>
    ask({
      title: "Delete everything?",
      text: "Your bills, friends, groups and what everyone owes are deleted from PaiSay. Connected friends keep what they added themselves. This can’t be undone.",
      no: "Keep it",
      yes: "Delete everything",
      onYes: forgetEverything,
    });

  return (
    <>
      <Header title="Settings" back={{ to: "/" }} isHere />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-5 pb-16 wide:px-8">
          <button type="button" onClick={() => setEditing(true)} className={`${row} -mx-2 flex min-h-19 w-[calc(100%+1rem)] items-center gap-3.5 px-2`}>
            <Face person={face} className="size-14" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.3125rem]/7 font-bold">{me.name ?? "Add a username"}</span>
              <span className="block truncate text-muted">{me.upi_id ?? "No UPI ID yet"}</span>
            </span>
            <span className="sr-only">. Change it</span>
            <Pencil className="size-5 text-muted" aria-hidden="true" />
          </button>

          <div className="mt-5 space-y-6">
            <Choice<Settings["theme"]>
              label="Theme"
              options={{ device: "Same as this device", light: "Light", dark: "Dark" }}
              value={theme}
              onChange={(theme) => changeSettings({ theme })}
            />
            <Choice
              label="PaiSay’s replies"
              options={{ aloud: "Read aloud", shown: "Only show them" }}
              value={muted ? "shown" : "aloud"}
              onChange={(how) => changeSettings({ muted: how === "shown" })}
            />
          </div>

          <Section title="Connected friends">
            {connected.length ? (
              <ul>
                {connected.map((friend) => (
                  <li key={friend.id} className="border-b border-line last:border-0">
                    <Link href={`/friends/${friend.id}`} state={{ from: "/settings" }} className={`${row} flex min-h-15 items-center gap-3.5`}>
                      <Face person={friend} className="size-10" />
                      <span className="min-w-0 flex-1 truncate text-lg font-semibold">{friend.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">Nobody yet. Open a friend to invite them.</p>
            )}
          </Section>

          <Section title="What PaiSay keeps">
            <div className="max-w-[65ch] space-y-2.5 text-pretty text-muted">
              <p>
                What you say, type or photograph goes to Sarvam AI to be understood. PaiSay doesn’t keep recordings or photos. It keeps your bills, your friends’ names, your UPI ID and
                the words you last said on Home and on each bill.
              </p>
              <p>Connected friends see your username, your picture and the expenses you’re both on.</p>
            </div>
          </Section>

          <Section title="This account">
            <p className="mb-2.5 max-w-[65ch] text-pretty text-muted">It’s only in this browser for now. If you clear its data, you can’t get back into it.</p>
            <DeleteButton onClick={askToForget}>Delete everything</DeleteButton>
          </Section>
        </div>
      </div>
      {editing && <YouSheet onClose={() => setEditing(false)} />}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-lg/6 font-semibold">{title}</h2>
      {children}
    </section>
  );
}
