const { validateReleaseEnvironment } = require("./scripts/release-check.cjs");

module.exports = ({ config }) => {
  const isRelease =
    process.env.EAS_BUILD_PROFILE === "production" ||
    process.env.OTTI_RELEASE_CHECK === "true";
  if (isRelease) validateReleaseEnvironment(process.env);
  return {
    ...config,
    version: "1.0.0",
    runtimeVersion: { policy: "fingerprint" },
    updates: {
      ...config.updates,
      url: `https://u.expo.dev/${config.extra.eas.projectId}`,
      enabled: true,
      checkAutomatically: "ON_LOAD",
      // Start from the installed/cached version immediately, including offline.
      fallbackToCacheTimeout: 0,
      useEmbeddedUpdate: true,
    },
    userInterfaceStyle: "light",
    icon: "./assets/store/icon.png",
    ios: { ...config.ios, usesAppleSignIn: true, buildNumber: config.ios?.buildNumber || "1" },
    android: {
      ...config.android,
      softwareKeyboardLayoutMode: "resize",
      versionCode: config.android?.versionCode || 1,
      adaptiveIcon: {
        foregroundImage: "./assets/store/adaptive-foreground.png",
        backgroundColor: "#071728",
      },
      blockedPermissions: [
        ...new Set([
          ...(config.android?.blockedPermissions || []),
          "android.permission.RECORD_AUDIO",
        ]),
      ],
    },
    web: { ...config.web, favicon: "./assets/store/favicon.png" },
    plugins: [
      ...(config.plugins || []).filter(plugin => !["expo-secure-store", "expo-apple-authentication", "expo-web-browser"].includes(Array.isArray(plugin) ? plugin[0] : plugin)),
      ["expo-secure-store", { configureAndroidBackup: true }],
      "expo-apple-authentication",
      "expo-web-browser",
    ].map((plugin) => {
      if (Array.isArray(plugin) && plugin[0] === "expo-image-picker") {
        return [
          plugin[0],
          {
            ...plugin[1],
            microphonePermission: false,
            photosPermission:
              "Otti Impianti accede alle foto selezionate per allegarle ai rapporti di lavoro e alle ricevute dei materiali.",
            cameraPermission:
              "Otti Impianti usa la fotocamera per fotografare lavori eseguiti e ricevute dei materiali.",
          },
        ];
      }
      return plugin;
    }),
  };
};
