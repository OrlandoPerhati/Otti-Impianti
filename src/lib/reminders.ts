import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { TranslatedError } from "./errorMessages";
const ID = "otti-daily-report-reminder";
export async function reminderEnabled() {
  return (await Notifications.getAllScheduledNotificationsAsync()).some(
    (n) => n.identifier === ID,
  );
}
export async function enableReminder(it: boolean) {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("reports", {
      name: "Report",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted)
    throw new TranslatedError(
      it
        ? "Consenti le notifiche nelle impostazioni del telefono."
        : "Allow notifications in your phone settings.",
    );
  await Notifications.cancelScheduledNotificationAsync(ID);
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: "Otti Impianti",
      body: it
        ? "Ricordati di completare i report della giornata."
        : "Remember to complete your daily reports.",
      data: { screen: "report" },
    },
    trigger:
      Platform.OS === "ios"
        ? {
            type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
            hour: 16,
            minute: 45,
            timezone: "Europe/Rome",
            repeats: true,
          }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: 16,
            minute: 45,
            channelId: "reports",
          },
  });
}
export async function disableReminder() {
  await Notifications.cancelScheduledNotificationAsync(ID);
}
