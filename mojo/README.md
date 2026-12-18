# Better BAC (Mojo)

A BAC calculator for legacy Palm/HP webOS 2.x, originally written for the Palm Pre. It is a plain Mojo application with no compile step, and it can still be packaged and installed on Lunacy, LuneOS, Luna DE, and webOS devices with [webOS SDK Redux](https://github.com/webOSArchive/webos-sdk-redux).

Prebuilt packages are in `bin/`. The current source tree builds app ID `net.snew.betterbac`, version `1.0.1`.

## Prerequisites

Install [webOS SDK Redux](https://github.com/webOSArchive/webos-sdk-redux) 0.6 or newer. It provides:

- `palm-package` to build the IPK.
- `palm-install` to install and remove apps.
- `novacom` and `novacomd` to discover and communicate with devices.
- `palm-launch` and `palm-log` for launching apps and reading logs.

SDK Redux's own prerequisites are:

- Java 8 or newer.
- A C/C++ build toolchain if you build `novacom`/`novacomd` from source.
- The libusb 0.1 compatibility API for `novacomd`. libusb 1.0 alone is not enough:
  - Debian/Ubuntu: `libusb-dev`
  - Fedora: `libusb-compat-0.1-devel`
  - Arch: `libusb-compat`
  - Void: `libusb-compat-devel`
- `adb` for Lunacy and LuneOS on Android. Luna DE does not need adb. The package is usually named `adb` on Debian/Ubuntu and `android-tools` on Fedora and Arch.

Follow the [SDK Redux installation instructions](https://github.com/webOSArchive/webos-sdk-redux#installation-all-parts) for your platform. On Linux, the all-parts installer is:

```sh
git clone https://github.com/webOSArchive/webos-sdk-redux.git
cd webos-sdk-redux
sudo ./install.sh
```

### Arch Linux

Install the prerequisites, then run the SDK Redux installer above:

```sh
sudo pacman -S --needed base-devel libusb-compat jre-openjdk android-tools
```

`android-tools` is only needed for Android devices; omit it for Luna DE or a USB webOS device.

SDK Redux is not in Arch's official repositories or the AUR. The AUR package `palm-novacom-git` is not a substitute: it contains older Open webOS connection code, does not include `palm-install` or `palm-package`, and does not provide SDK Redux's Lunacy adb support.

## Build the IPK

From the root of this checkout:

```sh
mkdir -p build
palm-package -o build src
```

With the current `src/appinfo.json`, this creates:

```text
build/net.snew.betterbac_1.0.1_all.ipk
```

The examples below call that file `$IPK`. Set it in your shell, or substitute the actual path:

```sh
IPK="$PWD/build/net.snew.betterbac_1.0.1_all.ipk"
```

If the app ID or version changes, use the filename printed by `palm-package` instead.

## Start device discovery

Make sure `novacomd` is running before using `novacom` or `palm-install`. On a systemd distribution:

```sh
sudo systemctl enable --now novacomd
```

On other systems, start it with your service manager or run `sudo novacomd` in a terminal.

## Install on Lunacy (Android)

You need a Lunacy build with novacom support, and Lunacy must be running on the Android device.

### Connect adb

For USB, enable Android's USB debugging, connect the device, and authorize the computer:

```sh
adb devices
```

For wireless debugging on Android 11 and newer, connect the phone and computer to the same Wi-Fi network:

1. Enable **Developer options → Wireless debugging** on the phone.
2. Choose **Pair device with pairing code** and run:

   ```sh
   adb pair PHONE_IP:PAIR_PORT
   ```

3. Return to the main Wireless debugging screen and use its separate **IP address & Port**:

   ```sh
   adb connect PHONE_IP:CONNECT_PORT
   adb devices
   ```

The pairing port and connection port are usually different. If the connection port changes, use the new value shown on the Wireless debugging screen.

### Install and launch

```sh
novacom -l
```

The device list should contain an `adb lunacy` entry. Then:

```sh
palm-install -d lunacy "$IPK"
palm-launch -d lunacy net.snew.betterbac
```

To follow the app's log output:

```sh
palm-log -d lunacy -f net.snew.betterbac
```

Use `palm-install` for release Lunacy builds. Lunacy's `--es install` intent is only available in debug builds.

## Install on LuneOS

Enable developer mode on the LuneOS device, connect it through adb, and confirm that `novacom -l` shows an `adb luneos` entry. Then:

```sh
palm-install -d luneos "$IPK"
palm-launch -d luneos net.snew.betterbac
```

LuneOS does not run its own device-side `novacomd`; SDK Redux's host daemon handles the connection. LuneOS may reject reinstalling a version that is already installed. Remove it first or build a higher version:

```sh
palm-install -d luneos -r net.snew.betterbac
```

## Install on Luna DE

Start Luna DE and `novacomd`. No adb connection is needed. `novacom -l` should show a `local luna-de` entry:

```sh
palm-install -d luna-de "$IPK"
palm-launch -d luna-de net.snew.betterbac
```

## Other webOS devices

Connect the device through USB/novacom, make sure `novacomd` is running, and check `novacom -l`. Then install with the appropriate device name:

```sh
palm-install -d <device> "$IPK"
```

If only one device is connected, `-d <device>` can usually be omitted.

## Troubleshooting

- **`palm-install` or `palm-package` is missing:** SDK Redux is not installed or its `bin` directory is not on `PATH`.
- **`novacom -l` shows no Lunacy/LuneOS device:** check `adb devices`, make sure Lunacy is running, and restart `novacomd` (for example, `sudo systemctl restart novacomd`).
- **`adb connect` is refused:** make sure you are using the current port from the main Wireless debugging screen, not the pairing dialog's port.
- **The tools report an unrecognized device version:** upgrade SDK Redux so its `webos-tools.jar` recognizes Lunacy or LuneOS.

## App identity and user data

`src/appinfo.json` controls the app ID and version. The app's Depot database name includes the app ID, so changing the ID starts with separate user data. In particular, the release ID `net.snew.betterbac` and the old beta ID `net.snew.betterbac-beta` install as separate apps with separate data.