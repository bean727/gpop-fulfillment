export type WorkspaceTheme = {
  id: string;
  name: string;
  description: string;
  accent: string;
  glow: string;
  light: string[];
  dark: string[];
  design: {
    radius: string;
    control: string;
    font: string;
    heading: string;
    space: string;
    shadow: string;
  };
};
declare global {
  var GPOPThemes:
    | {
        themes: WorkspaceTheme[];
        get: (id: string) => WorkspaceTheme;
        apply: (doc: Document, id: string, mode: string) => WorkspaceTheme;
      }
    | undefined;
}
export const workspaceThemes = globalThis.GPOPThemes?.themes || [];
export function validSkin(value: unknown): string {
  return workspaceThemes.some((theme) => theme.id === value)
    ? String(value)
    : "classic";
}
export function savedSkin(): string {
  try {
    return validSkin(localStorage.getItem("gpop-workspace-theme"));
  } catch {
    return "classic";
  }
}
