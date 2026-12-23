import { Href, router } from "expo-router";

/**
 * Back to where the person came from. After a refresh or a link opened directly there is
 * no earlier page, and "back" would do nothing: open the page they would expect instead.
 */
export function goBack(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/**
 * Where to send someone who lands on the other side of the app. Workers and management
 * have a few pages at the same address, so refreshing one of those can open the wrong side.
 */
export function pageForSide(side: "(admin)" | "(worker)", pathname: string): Href {
  const shared = /^\/(?:profile|edit-account|edit-report\/[^/]+)$/;
  return (shared.test(pathname) ? `/${side}${pathname}` : "/") as Href;
}
