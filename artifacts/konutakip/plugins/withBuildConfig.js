const { withAppBuildGradle, withProjectBuildGradle } = require("expo/config-plugins");

/**
 * Keep BuildConfig generation enabled for the generated Android app module.
 *
 * Expo regenerates the android directory during prebuild, so this must live
 * in app configuration rather than only in android/app/build.gradle.
 */
module.exports = function withBuildConfig(config) {
  config = withProjectBuildGradle(config, (modConfig) => {
    const marker = "// KonuTakip Windows CMake staging";
    if (modConfig.modResults.language !== "groovy" || modConfig.modResults.contents.includes(marker)) {
      return modConfig;
    }
    const windowsStaging = `
${marker}
if (System.getProperty("os.name").startsWith("Windows")) {
    def nativeRoot = new File(System.getProperty("java.io.tmpdir"), "kt-cxx/" + Integer.toHexString(rootDir.absolutePath.hashCode()))
    subprojects { nativeProject ->
        ["com.android.application", "com.android.library"].each { pluginId ->
            nativeProject.plugins.withId(pluginId) {
                nativeProject.androidComponents.finalizeDsl { androidDsl ->
                    if (pluginId == "com.android.application" || androidDsl.externalNativeBuild.cmake.path != null) {
                        androidDsl.externalNativeBuild.cmake.buildStagingDirectory = new File(nativeRoot, nativeProject.name)
                        androidDsl.defaultConfig.externalNativeBuild.cmake.arguments(
                            "-DCMAKE_JOB_POOLS=kt_compile=2;kt_link=1",
                            "-DCMAKE_JOB_POOL_COMPILE=kt_compile",
                            "-DCMAKE_JOB_POOL_LINK=kt_link"
                        )
                    }
                }
            }
        }
    }
}
`;
    // React Native's root plugin evaluates :app, so register the hooks first.
    const rootPlugin = /^apply plugin: ["']expo-root-project["']/m;
    if (!rootPlugin.test(modConfig.modResults.contents)) {
      throw new Error("Expo root plugin could not be located in android/build.gradle.");
    }
    modConfig.modResults.contents = modConfig.modResults.contents.replace(
      rootPlugin,
      (line) => windowsStaging + "\n" + line,
    );
    return modConfig;
  });

  return withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== "groovy") {
      throw new Error(
        "KonuTakip requires the Android app Gradle file to use Groovy syntax.",
      );
    }

    if (!modConfig.modResults.contents.includes('"konutakipAdMobBanner"')) {
      modConfig.modResults.contents += `
tasks.matching { it.name.startsWith("createBundle") && it.name.endsWith("JsAndAssets") }.configureEach {
    inputs.property("konutakipAiFeaturesEnabled", providers.environmentVariable("EXPO_PUBLIC_AI_FEATURES_ENABLED").orElse("false"))
    inputs.property("konutakipAdMobAppId", providers.environmentVariable("ADMOB_ANDROID_APP_ID").orElse(""))
    inputs.property("konutakipAdMobBanner", providers.environmentVariable("EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID").orElse(""))
}
`;
    }

    const contents = modConfig.modResults.contents;
    if (/buildFeatures\s*\{[\s\S]*?\bbuildConfig\s+true\b[\s\S]*?\}/.test(contents)) {
      return modConfig;
    }

    const namespace = /^(\s*namespace\s+['"]com\.KonuTakip\.app['"][ \t]*\r?\n)/m;
    if (!namespace.test(contents)) {
      throw new Error("Android namespace could not be located in app/build.gradle.");
    }
    modConfig.modResults.contents = contents.replace(
      namespace,
      "$1    buildFeatures {\n        buildConfig true\n    }\n",
    );
    return modConfig;
  });
};