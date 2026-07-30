// If you need dynamic config (e.g., from environment variables)
export default {
  expo: {
    name: process.env.APP_NAME || "Steampunk Detector",
    slug: "steampunk-detector",
    version: process.env.APP_VERSION || "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "dark",
    splash: {
      image: "./assets/splash.png",
      resizeMode: "contain",
      backgroundColor: "#1a1208"
    },
    assetBundlePatterns: ["**/*"],
    ios: {
      supportsTablet: true,
      bundleIdentifier: "com.steampunk.detector"
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#1a1208"
      },
      package: "com.steampunk.detector",
      versionCode: 1,
      permissions: [
        "ACCESS_FINE_LOCATION",
        "ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION"
      ]
    },
    plugins: [
      [
        "expo-location",
        {
          "locationAlwaysAndWhenInUsePermission": "Allow Steampunk Detector to use your location for mapping detections."
        }
      ],
      [
        "expo-sensors",
        {
          "magnetometerPermission": "Allow Steampunk Detector to access the magnetometer for metal detection."
        }
      ]
    ],
    extra: {
      eas: {
        projectId: process.env.EAS_PROJECT_ID || "your-project-id-here"
      }
    }
  }
};
