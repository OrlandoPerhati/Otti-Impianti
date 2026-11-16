export async function reminderEnabled() {
  return localStorage.getItem("otti-reminder") === "true";
}
export async function enableReminder(it: boolean) {
  if (!("Notification" in window))
    throw new Error(
      it
        ? "Questo browser non supporta notifiche. Il promemoria resta visibile nell’app."
        : "This browser does not support notifications. The in-app reminder remains available.",
    );
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      it
        ? "Consenti le notifiche nel browser."
        : "Allow notifications in your browser.",
    );
  localStorage.setItem("otti-reminder", "true");
}
export async function disableReminder() {
  localStorage.removeItem("otti-reminder");
}
