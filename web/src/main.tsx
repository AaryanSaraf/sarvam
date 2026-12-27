import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { talkTo } from "@shared/server";

import "./styles/index.css";
import { App } from "./App";

talkTo(location.origin);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
