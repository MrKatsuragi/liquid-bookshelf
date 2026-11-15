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
# Something on this PC keeps marking new build folders read-only, and Gradle then can't clear them ("Unable to delete").
[ -d app/build ] && powershell.exe -NoProfile -Command "Get-ChildItem -Recurse -Force -Directory app/build | Where-Object { \$_.Attributes -band [IO.FileAttributes]::ReadOnly } | ForEach-Object { \$_.Attributes = \$_.Attributes -band (-bnot [IO.FileAttributes]::ReadOnly) }" || true
if [ -f gradlew ]; then ./gradlew "${@:-assembleRelease}"; else "$T"/gradle-*/bin/gradle "${@:-assembleRelease}"; fi

if [ $# -eq 0 ]; then
  out="$HOME/Documents/liquid-bookshelf-apk"
  mkdir -p "$out"
  # APK_VERSION=v3.1 bash android/build.sh picks the name; otherwise the next free whole number.
  if [ -n "${APK_VERSION:-}" ]; then
    name="$APK_VERSION"
    if [ -e "$out/liquid-bookshelf-$name.apk" ]; then echo "liquid-bookshelf-$name.apk already exists; pick another APK_VERSION." >&2; exit 1; fi
  else
    n=2
    while [ -e "$out/liquid-bookshelf-v$n.apk" ]; do n=$((n + 1)); done
    name="v$n"
  fi
  cp app/build/outputs/apk/release/app-release.apk "$out/liquid-bookshelf-$name.apk"
  echo "Copied to $out/liquid-bookshelf-$name.apk"
fi
