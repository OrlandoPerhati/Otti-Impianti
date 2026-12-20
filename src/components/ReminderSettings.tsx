import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { Card, SecondaryButton } from "./ui";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import {
  reminderEnabled,
  enableReminder,
  disableReminder,
} from "@/lib/reminders";
export function ReminderSettings() {
  const { language, t } = useLanguage();
  const it = language === "it";
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    reminderEnabled()
      .then(setEnabled)
      .catch(() => {});
  }, []);
  async function toggle() {
    try {
      if (enabled) await disableReminder();
      else await enableReminder(it);
      setEnabled(!enabled);
      setMessage("");
    } catch (e) {
      setMessage(
        errorMessage(
          e,
          t,
          it ? "Impossibile modificare il promemoria." : "Could not change the reminder.",
        ),
      );
    }
  }
  return (
    <Card style={{ gap: 10, marginVertical: 14 }}>
      <Text style={{ fontWeight: "800" }}>
        {it ? "Promemoria report · 16:45" : "Report reminder · 16:45"}
      </Text>
      <Text>
        {Platform.OS === "web"
          ? it
            ? "Nel browser le notifiche funzionano mentre l’app è aperta."
            : "Browser notifications work while the app is open."
          : it
            ? "Notifica giornaliera anche ad app chiusa. Su Android usa l’orario del telefono; su iPhone quello italiano."
            : "Daily notification even when the app is closed. Android uses phone time; iPhone uses Italian time."}
      </Text>
      <SecondaryButton
        label={
          enabled
            ? it
              ? "Disattiva promemoria"
              : "Disable reminder"
            : it
              ? "Attiva promemoria"
              : "Enable reminder"
        }
        onPress={toggle}
      />
      {message ? <Text>{message}</Text> : null}
    </Card>
  );
}
