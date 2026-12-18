import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppComfort } from "./AppComfort";
import { ThemeProvider } from "./Theme";
import "./styles.css";
import "./theme.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <AppComfort>
        <App />
      </AppComfort>
    </ThemeProvider>
  </React.StrictMode>,
);
