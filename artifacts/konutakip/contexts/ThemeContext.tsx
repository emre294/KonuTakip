import { useBilling } from "./BillingContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  premiumGold: boolean;
  setPremiumGold: (enabled: boolean) => void;
  setPreference: (p: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: "dark",
  resolved: "dark",
  premiumGold: false,
  setPremiumGold: () => {},
  setPreference: () => {},
});

const PREMIUM_GOLD_KEY = "konutakip_premium_gold_v1";
const THEME_KEY = "konutakip_theme_v1";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { adFree } = useBilling();
  const [goldPreference, setGoldPreference] = useState(false);
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("dark");

  useEffect(() => {
    void AsyncStorage.getItem(PREMIUM_GOLD_KEY).then((value) => setGoldPreference(value === "1")).catch(() => {});
    AsyncStorage.getItem(THEME_KEY).then((val) => {
      if (val === "light" || val === "dark" || val === "system") {
        setPreferenceState(val);
      }
    });
  }, []);

  function setPreference(p: ThemePreference) {
    setPreferenceState(p);
    AsyncStorage.setItem(THEME_KEY, p);
  }

  function setPremiumGold(enabled: boolean) {
    if (!adFree) return;
    setGoldPreference(enabled);
    void AsyncStorage.setItem(PREMIUM_GOLD_KEY, enabled ? "1" : "0").catch(() => {});
  }

  const resolved: ResolvedTheme =
    preference === "system"
      ? systemScheme === "dark" ? "dark" : "light"
      : preference;

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference, premiumGold: adFree === true && goldPreference, setPremiumGold }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
