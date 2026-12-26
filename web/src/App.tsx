import { Route, Switch } from "wouter";
import { Shell } from "./components/Shell";
import { Home } from "./screens/Home";
import { NotBuilt } from "./screens/NotBuilt";
import { SplitBill } from "./screens/SplitBill";
import { StartSplit } from "./screens/StartSplit";

const notBuilt = {
  "/add": "Add entry",
  "/speak": "Add by voice",
  "/entries": "Entries",
  "/analytics": "Analytics",
  "/groups": "Groups",
  "/accounts": "Accounts",
  "/recurring": "Recurring",
  "/goals": "Goals",
  "/categories": "Categories",
  "/settings": "Settings",
};

export function App() {
  return (
    <Shell>
      <Switch>
        <Route path="/">
          <Home />
        </Route>
        <Route path="/split">
          <StartSplit />
        </Route>
        <Route path="/split/:id">{({ id }) => <SplitBill key={id} id={id} />}</Route>
        {Object.entries(notBuilt).map(([path, name]) => (
          <Route key={path} path={path}>
            <NotBuilt name={name} />
          </Route>
        ))}
        <Route>
          <NotBuilt name="Page not found" message="There’s nothing at this address." />
        </Route>
      </Switch>
    </Shell>
  );
}
