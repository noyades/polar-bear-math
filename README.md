# Polar Bear Math

An Android side-scrolling game for primary school children. A polar bear swims, eats seals and answers math questions for grades 1 to 6.

## Install

Download `PolarBearMath.apk` from the [latest release](https://github.com/noyades/polar-bear-math/releases/latest) on an Android phone (Android 8 or newer) and tap it. Android will ask you to allow installs from your browser or file app.

## How it plays

- Drag to swim. Every 5 seals brings up a math question, and 5 right answers win the stage.
- A wrong answer brings out the stage's villain: orca, walrus, giant squid, Greenland shark or giant crab.
- Traps (nets, hooks and sea mines) appear from stage 3.
- Every 10 seals earn a bonus: a shield, fast swimming or double seals.
- After every fifth stage there is a cartoon boxing match against a parody of Donald Trump.

The game works offline, asks for no permissions and collects nothing.

## Code

The game is plain JavaScript on an HTML canvas, shown full screen by a small Java activity.

| File | What it holds |
|---|---|
| `app/src/main/assets/game.js` | The game. Rules you may want to tune are at the top. |
| `app/src/main/assets/questions.js` | Question generators for each grade |
| `app/src/main/assets/index.html` | Page layout and styles |
| `app/src/main/java/com/polarbearmath/app/MainActivity.java` | The Android window |

## Run it in a browser

    python -m http.server 8765 --directory app/src/main/assets

Then open http://localhost:8765.

## Build the app

Open the folder in Android Studio, or with JDK 17 and the Android SDK (platform 36) installed:

    ./gradlew assembleDebug

The app is written to `app/build/outputs/apk/debug/app-debug.apk` and needs Android 8 or newer.

If antivirus software scans web traffic and Gradle reports a certificate error on Windows, set `JAVA_TOOL_OPTIONS` to `-Djavax.net.ssl.trustStoreType=Windows-ROOT`.

## License

[MIT](LICENSE)
