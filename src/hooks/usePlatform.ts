import { useEffect, useState } from "react";
import { platform as getOsPlatform } from "@tauri-apps/plugin-os";
import type { PlatformKind } from "../types";

export function usePlatform() {
  const [platformKind, setPlatformKind] = useState<PlatformKind>("macos");
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    try {
      const detected = getOsPlatform();
      if (
        detected === "macos" ||
        detected === "windows" ||
        detected === "android" ||
        detected === "ios" ||
        detected === "linux"
      ) {
        setPlatformKind(detected);
      }
    } catch {
      const ua = navigator.userAgent.toLowerCase();
      if (ua.includes("android")) setPlatformKind("android");
      else if (ua.includes("iphone") || ua.includes("ipad"))
        setPlatformKind("ios");
      else if (ua.includes("win")) setPlatformKind("windows");
      else setPlatformKind("macos");
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => setIsNarrowViewport(e.matches);
    setIsNarrowViewport(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isMobileOs = platformKind === "android" || platformKind === "ios";

  return {
    platformKind,
    isMobileOs,
    isCompactLayout: isMobileOs || isNarrowViewport,
  };
}
