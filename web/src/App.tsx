import { Route, Switch } from "wouter";

import { JoinPage } from "./account/JoinPage";
import { SettingsPage } from "./account/SettingsPage";
import { WelcomePage } from "./account/WelcomePage";
import { GroupPage } from "./group/GroupPage";
import { SettlePage } from "./group/SettlePage";
import { FriendPage } from "./home/FriendPage";
import { HomePage } from "./home/HomePage";
import { Ledger } from "./home/Ledger";
import { HomeProvider, useHome } from "./ledger";
import { ScanPage } from "./scan/ScanPage";
import { useSettings } from "./settings";
import { SplitPage } from "./split/SplitPage";
import { NotFound } from "./ui/NotFound";
import { NoticesProvider } from "./ui/notices";
import { Opening } from "./ui/Page";

const LEDGER = /^\/(?:$|(?:groups|friends|settings)(?:\/|$))/;

/** The page takes the whole window, and only what's inside it scrolls. The voice goes under it, or beside it where there's room. */
export function App() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden beside:flex-row">
      <NoticesProvider>
        <HomeProvider waiting={(problem, retry) => <Opening problem={problem} onRetry={retry} />}>
          <Switch>
            <Route path={LEDGER}>
              <Welcomed />
            </Route>
            <Route path="/scan">
              <ScanPage group={new URLSearchParams(location.search).get("group") ?? undefined} />
            </Route>
            <Route path="/split/:id">{({ id }) => <SplitPage key={id} id={id} />}</Route>
            <Route path="/join/:token">{({ token }) => <JoinPage key={token} token={token} />}</Route>
            <Route>
              <main className="flex-1">
                <NotFound />
              </main>
            </Route>
          </Switch>
        </HomeProvider>
      </NoticesProvider>
    </div>
  );
}

/** Who owes whom, once they've said who they are or skipped that. */
function Welcomed() {
  const { me } = useHome();
  const { welcomed } = useSettings();
  if (!welcomed && !me.name) return <WelcomePage />;
  return (
    <Ledger>
      <Switch>
        <Route path="/">
          <HomePage tab="friends" />
        </Route>
        <Route path="/groups">
          <HomePage tab="groups" />
        </Route>
        <Route path="/friends/:id">{({ id }) => <FriendPage key={id} id={id} />}</Route>
        <Route path="/groups/:id">{({ id }) => <GroupPage key={id} id={id} />}</Route>
        <Route path="/groups/:id/settle">{({ id }) => <SettlePage key={id} id={id} />}</Route>
        <Route path="/settings">
          <SettingsPage />
        </Route>
        <Route>
          <NotFound />
        </Route>
      </Switch>
    </Ledger>
  );
}
