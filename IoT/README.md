# Puriva ESP32 Project

Proyek monitoring sensor dan kontrol relay menggunakan ESP32 dengan PlatformIO.

## Hardware

- **ESP32 Dev Board**
- **Sensor MQ8** (Analog: GPIO34, Digital: GPIO27)
- **Sensor MQ6** (Analog: GPIO35, Digital: GPIO26)
- **Sensor MQ3** (Analog: GPIO32, Digital: GPIO25)
- **DHT11** (GPIO15)
- **Relay 1** (GPIO14)
- **Relay 3** (GPIO4)

## Konfigurasi

1. Edit `src/main.cpp` untuk mengubah:
   - WiFi SSID dan Password
   - Firebase API Key dan Database URL

## Library Dependencies

- Firebase ESP Client
- DHT Sensor Library
- Adafruit Sensor

## Build & Upload

```bash
# Build project
pio run

# Upload ke ESP32
pio run -t upload

# Monitor serial
pio device monitor
```

## Struktur Proyek

```
Puriva/
├── platformio.ini    # Konfigurasi PlatformIO
├── src/
│   └── main.cpp      # Kode utama
└── README.md         # Dokumentasi
```

