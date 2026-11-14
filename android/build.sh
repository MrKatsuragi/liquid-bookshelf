#!/usr/bin/env bash
# Builds the signed release APK:  bash android/build.sh   ->  android/app/build/outputs/apk/release/app-release.apk
# Toolchain (JDK 17, Android SDK, Gradle, signing key) lives in ~/android-toolchain, outside the repo.
set -euo pipefail
cd "$(dirname "$0")"
T="${ANDROID_TOOLCHAIN:-$HOME/android-toolchain}"
export JAVA_HOME="$(cygpath -w "$(echo "$T"/jdk/jdk-*)")"
# Java's local pipes break when the temp path contains a space (the Windows user name), so point them elsewhere.
mkdir -p /c/Users/Public/lb-gradle-tmp
export JAVA_TOOL_OPTIONS='-Djdk.net.unixdomain.tmpdir=C:\Users\Public\lb-gradle-tmp'
if [ -f gradlew ]; then ./gradlew "${@:-assembleRelease}"; else "$T"/gradle-*/bin/gradle "${@:-assembleRelease}"; fi
