import colors from "@/constants/colors";
import { useTheme } from "@/contexts/ThemeContext";
import { useMemo } from "react";

export function useColors() {
  const { resolved } = useTheme();
  return useMemo(() => {
    const palette =
      resolved === "dark" && "dark" in colors
        ? (colors as unknown as Record<string, typeof colors.light>).dark
        : colors.light;
    return { ...palette, radius: colors.radius };
  }, [resolved]);
}
