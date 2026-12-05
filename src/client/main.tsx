import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app.tsx";

import "allo-font/friendly";

import "@fontsource/mali/latin-700.css";
import "@fontsource/yellowtail/latin-400.css";
import "./styles.css";

const root = document.querySelector("#root");

if (!root) {
  throw new Error("The page is missing its #root element.");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
