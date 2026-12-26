import { Route, Switch } from "wouter";
import { Phone } from "./components/Phone";
import { NotFound } from "./screens/NotFound";
import { Scan } from "./screens/Scan";
import { SplitBill } from "./screens/SplitBill";

export function App() {
  return (
    <Phone>
      <Switch>
        <Route path="/">
          <Scan />
        </Route>
        <Route path="/split/:id">{({ id }) => <SplitBill key={id} id={id} />}</Route>
        <Route>
          <NotFound title="Page not found" message="There’s nothing at this address." />
        </Route>
      </Switch>
    </Phone>
  );
}
