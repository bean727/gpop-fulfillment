import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import {AccessibilityProvider} from "./Accessibility";
import { AppComfort } from "./AppComfort";
import { ThemeProvider } from "./Theme";
import "./styles.css";
import "./theme.css";
import "./workspaceThemes.css";
import './convenience.css';
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <AppComfort>
        <AccessibilityProvider><App /></AccessibilityProvider>
      </AppComfort>
    </ThemeProvider>
  </React.StrictMode>,
);
