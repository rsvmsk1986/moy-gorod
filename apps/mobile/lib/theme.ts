import { useColorScheme } from "react-native";

export function useTheme() {
  const dark = useColorScheme() === "dark";
  return {
    dark,
    bg: dark ? "#141416" : "#ffffff",
    ink: dark ? "#ececef" : "#1b1b1f",
    mut: dark ? "#a5a5ae" : "#5d5d66",
    line: dark ? "#2d2d33" : "#e3e3e7",
    soft: dark ? "#1d1d21" : "#f4f4f6",
    red: dark ? "#ff5a6e" : "#c8102e",
    redbg: dark ? "#9e0c24" : "#c8102e",
    ok: dark ? "#4cc38a" : "#18794e",
  };
}
export type Theme = ReturnType<typeof useTheme>;
