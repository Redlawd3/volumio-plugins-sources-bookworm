# HTTP Caller for Volumio

A lightweight User Interface plugin for **Volumio 3** that lets you trigger up to **12 customizable HTTP `GET` or `POST` requests** directly from Volumio's Browse menu or automatically when playback starts, pauses, or stops.

Ideal for controlling smart plugs, amplifiers, relay boards (ESP8266/ESP32, Shelly, Tasmota), WLED lighting, or Home Assistant webhooks alongside your music.

---

## Features

* **Up to 12 Custom HTTP Buttons:** Configure up to 12 independent network commands with custom labels.
* **Clean Browse Menu:** Appears as a customizable source in Volumio's Browse screen (supporting both **List** and **Grid** views). Disabled buttons are automatically hidden.
* **`GET` & `POST` Support:** Send standard `GET` URLs (e.g., `http://192.168.1`) or `POST` requests with custom **JSON payloads** (`Content-Type: application/json`).
* **Playback Auto-Triggers:** Automatically fire any configured button when Volumio transitions to **Play**, **Pause**, or **Stop**—perfect for powering external amplifiers or speakers on and off automatically.
* **Live UI Feedback:** Displays success or error toast notifications in Volumio whenever a call completes or fails.

---

## Installation

### From Volumio Plugin Store
1. Open Volumio's web UI and go to **Plugins** -> **Search Plugins** -> **User Interface**.
2. Find **HTTP Caller** and click **Install**.
3. Enable the plugin under **Installed Plugins**.

---

## Configuration

1. Go to **Plugins** -> **Installed Plugins** -> **HTTP Caller** -> **Settings**.
2. **Browse Menu Title:** Set the name shown in Volumio's main Browse screen (defaults to `HTTP Caller`).
3. **Configure Buttons (1–12):**
   * **Enable Button X:** Toggle on to reveal configuration options and display the button in the Browse menu.
   * **Label:** The display name shown in the Browse menu (e.g., `Amp Power On`).
   * **Trigger:** Choose when the request should run:
     * *Manual Click Only* (only runs when clicked in the Browse menu)
     * *Auto-Trigger on Play*
     * *Auto-Trigger on Pause*
     * *Auto-Trigger on Stop*
   * **Method:** Select `GET` or `POST`.
   * **URL:** Enter the full endpoint URL (e.g., `http://192.168.1`).
   * **JSON Payload** *(POST only)*: Optional valid JSON body (e.g., `{"entity_id": "switch.amplifier"}`).
4. Click **Save**.

---

## Troubleshooting

* **Toast shows `Invalid JSON payload`:** Ensure your `POST` body uses valid double-quoted JSON syntax (e.g., `{"state": "on"}`).
* **Toast shows `timeout of 5000ms exceeded` or `ECONNREFUSED`:** Verify that the target device is powered on, reachable on the same local network as Volumio, and listening on the specified IP/port.
* **View Plugin Logs:** Run `sudo journalctl -u volumio -f | grep HTTPCaller` over SSH to monitor requests and responses in real time.

---

## License

MIT License
