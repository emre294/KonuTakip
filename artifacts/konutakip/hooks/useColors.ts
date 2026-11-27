import colors from "@/constants/colors";
import { useTheme } from "@/contexts/ThemeContext";
import { useMemo } from "react";

export function useColors() {
  const { resolved, premiumGold } = useTheme();
  return useMemo(() => {
    const palette =
      resolved === "dark" && "dark" in colors
        ? (colors as unknown as Record<string, typeof colors.light>).dark
        : colors.light;
    const gold = resolved === "dark" ? "#F2D69B" : "#805512";
    const goldBorder = resolved === "dark" ? "#8A704A" : "#D7BB83";
    const goldTint = resolved === "dark" ? "#2E2630" : "#FFF3D9";
    const goldGradient: readonly [string, string] = resolved === "dark" ? ["#121C38", "#32273B"] : ["#FFF8E9", "#F4E4C7"];
    const themed = premiumGold ? {
      ...palette,
      background: resolved === "dark" ? "#0A1327" : "#FBF7EF",
      card: resolved === "dark" ? "#151E34" : "#FFFCF7",
      surface: resolved === "dark" ? "#101A31" : "#FAF0DA",
      border: goldBorder,
    } : palette;
    return { ...themed, radius: colors.radius, premiumGold, gold, goldBorder, goldTint, goldGradient };
  }, [resolved, premiumGold]);
}
