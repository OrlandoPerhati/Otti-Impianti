import { Alert as NativeAlert, AlertButton, AlertOptions, Platform } from "react-native";

/**
 * Use this instead of React Native's Alert. On web, react-native-web's
 * Alert.alert does nothing, so messages silently disappeared and actions behind
 * a confirm button (such as deleting a report) could never run in the browser.
 *
 * Phones keep the native Alert. On web: a message with no Cancel button uses the
 * browser's alert(); a message with Cancel plus one action uses confirm(), where
 * OK runs the action. Dialogs needing several actions besides Cancel should use
 * AppDialog instead (on web, OK would run the last action).
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
    if (Platform.OS !== "web") {
      NativeAlert.alert(title, message, buttons, options);
      return;
    }
    const text = message ? `${title}\n\n${message}` : title;
    const cancel = buttons?.find((button) => button.style === "cancel");
    const actions = (buttons ?? []).filter((button) => button !== cancel);
    if (!cancel || actions.length === 0) {
      window.alert(text);
      (actions[0] ?? cancel)?.onPress?.();
      return;
    }
    if (window.confirm(text)) actions[actions.length - 1].onPress?.();
    else cancel.onPress?.();
  },
};
