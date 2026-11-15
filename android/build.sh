#!/usr/bin/env bash
# Builds the signed release APK:  bash android/build.sh   ->  android/app/build/outputs/apk/release/app-release.apk
# A release build is also copied to ~/Documents/liquid-bookshelf-apk/ as liquid-bookshelf-vN.apk with the next free N,
# so every build to test has its own name (v1 was the first native build, liquid-bookshelf-native-4.0.3.apk).
# Toolchain (JDK 17, Android SDK, Gradle, signing key) lives in ~/android-toolchain, outside the repo.
set -euo pipefail
cd "$(dirname "$0")"
T="${ANDROID_TOOLCHAIN:-$HOME/android-toolchain}"
export JAVA_HOME="$(cygpath -w "$(echo "$T"/jdk/jdk-*)")"
# Java's local pipes break when the temp path contains a space (the Windows user name), so point them elsewhere.
mkdir -p /c/Users/Public/lb-gradle-tmp
export JAVA_TOOL_OPTIONS='-Djdk.net.unixdomain.tmpdir=C:\Users\Public\lb-gradle-tmp'
if [ -f gradlew ]; then ./gradlew "${@:-assembleRelease}"; else "$T"/gradle-*/bin/gradle "${@:-assembleRelease}"; fi

if [ $# -eq 0 ]; then
  out="$HOME/Documents/liquid-bookshelf-apk"
  mkdir -p "$out"
  n=2
  while [ -e "$out/liquid-bookshelf-v$n.apk" ]; do n=$((n + 1)); done
  cp app/build/outputs/apk/release/app-release.apk "$out/liquid-bookshelf-v$n.apk"
  echo "Copied to $out/liquid-bookshelf-v$n.apk"
fi
