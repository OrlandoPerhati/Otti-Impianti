import { RefObject, useEffect, useState } from "react";
import { Platform, View } from "react-native";

/**
 * True once the element is on the screen or about to scroll into it, so that a long page of
 * photos does not download them all at once. Where the browser can't tell, it is true at once.
 */
export function useNearScreen(ref: RefObject<View | null>, wait: boolean) {
  const [near, setNear] = useState(
    !wait || Platform.OS !== "web" || typeof IntersectionObserver === "undefined",
  );

  useEffect(() => {
    // On the web a View is its page element.
    const element = ref.current as unknown as Element | null;
    if (near || !element) return;
    // The margin only works on the box that scrolls, which is not the page itself.
    let root = element.parentElement;
    while (root && !/auto|scroll/.test(getComputedStyle(root).overflowY)) root = root.parentElement;
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((entry) => entry.isIntersecting)) setNear(true); },
      { root, rootMargin: "300px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, ref]);

  return near;
}
