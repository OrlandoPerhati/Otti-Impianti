import React, { useEffect, useState } from "react";
import { Platform, Pressable } from "react-native";
import { AppText as Text, TextTone } from "@/components/AppText";
import { router, useFocusEffect } from "expo-router";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { supabase, demoMode } from "@/lib/supabase";
import { businessDateISO } from "@/lib/date";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";

export function ReportReminder() {
  const { colors } = useTheme();

  const { user } = useAuth();
  const { language } = useLanguage();
  const [due, setDue] = useState(false);
  useFocusEffect(
    React.useCallback(() => {
      let alive = true;
      async function check() {
        const time = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Europe/Rome",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(new Date());
        if (time < "16:45" || !user || demoMode) {
          if (alive) setDue(false);
          return;
        }
        const { data, error } = await supabase
          .from("daily_reports")
          .select("id,status")
          .eq("worker_id", user.id)
          .eq("work_date", businessDateISO())
          .is("deleted_at", null);
        if (alive && !error) {
          const needed =
            !data?.length ||
            data.some((r) => r.status === "draft" || r.status === "rejected");
          setDue(needed);
          if (
            needed &&
            Platform.OS === "web" &&
            typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            localStorage.getItem("otti-reminder") === "true"
          ) {
            const key = `otti-reminded-${user.id}-${businessDateISO()}`;
            if (!localStorage.getItem(key)) {
              new Notification("Otti Impianti", {
                body:
                  language === "it"
                    ? "Completa i report della giornata."
                    : "Complete your daily reports.",
              });
              localStorage.setItem(key, "1");
            }
          }
        }
      }
      void check();
      const timer = setInterval(check, 60000);
      return () => {
        alive = false;
        clearInterval(timer);
      };
    }, [user?.id, language]),
  );
  if (!due) return null;
  return (
    <TextTone tone="surface"><Pressable
      accessibilityRole="button"
      onPress={() => router.navigate("/(worker)/(tabs)/report")}
      style={{
        backgroundColor: colors.orangeSoft,
        padding: 12,
        borderRadius: 12,
      }}
    >
      <Text style={{ color: colors.text }}>
        {language === "it"
          ? "16:45 · Ricordati di completare e inviare i report di oggi."
          : "16:45 · Remember to complete and submit today’s reports."}
      </Text>
    </Pressable></TextTone>
  );
}
