#include <Arduino.h>
#include <WiFi.h>
#include <Firebase_ESP_Client.h>
#include "DHT.h"

// ================= WIFI =================
#define WIFI_SSID "enumatechz"
#define WIFI_PASSWORD "3numaTechn0l0gy"

// ================= FIREBASE =================
#define API_KEY "AIzaSyB1iOId8A34Bg-Gp6FIcMcckF6932Dh9O4"
#define DATABASE_URL "https://puriva-id-default-rtdb.asia-southeast1.firebasedatabase.app"
#define DATABASE_SECRET "o8WO2FKOAncvWzl79FLR88ent0tx7a7JRRVfQOPl"
#define USER_EMAIL "esp32@puriva.com"
#define USER_PASSWORD "puriva123456"

// ================= PIN =================
#define MQ8_ANALOG   34
#define MQ6_ANALOG   35
#define MQ3_ANALOG   32

#define MQ8_DIGITAL  27
#define MQ6_DIGITAL  26
#define MQ3_DIGITAL  25

#define DHTPIN       15
#define DHTTYPE      DHT11

#define RELAY1_PIN   14  // Fan Cooling
#define RELAY3_PIN   4   // UV Light

// ================= OBJECT =================
DHT dht(DHTPIN, DHTTYPE);
FirebaseData fbdo;
FirebaseData relay1Stream;  // Stream untuk Relay 1
FirebaseData relay3Stream;  // Stream untuk Relay 3
FirebaseAuth auth;
FirebaseConfig config;

// ================= TIMER =================
unsigned long lastSend = 0;
unsigned long lastRelayCheck = 0;

// ================= RELAY STATE =================
bool relay1State = false;  // Fan Cooling
bool relay3State = false;  // UV Light
bool streamInitialized = false;

void setup() {
  Serial.begin(115200);

  pinMode(MQ8_DIGITAL, INPUT);
  pinMode(MQ6_DIGITAL, INPUT);
  pinMode(MQ3_DIGITAL, INPUT);

  pinMode(RELAY1_PIN, OUTPUT);
  pinMode(RELAY3_PIN, OUTPUT);

  digitalWrite(RELAY1_PIN, HIGH); // Relay OFF (umumnya aktif LOW)
  digitalWrite(RELAY3_PIN, HIGH);

  dht.begin();

  // ================= WIFI =================
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(500);
  }
  Serial.println("\nWiFi Connected");
  Serial.println(WiFi.localIP());

  // ================= FIREBASE =================
  config.api_key = API_KEY;
  config.database_url = DATABASE_URL;
  
  // Gunakan email dan password untuk autentikasi
  // Ini akan membuat token otomatis
  auth.user.email = USER_EMAIL;
  auth.user.password = USER_PASSWORD;
  
  // Optional: Set timeout
  config.timeout.serverResponse = 10 * 1000;
  config.timeout.socketConnection = 10 * 1000;
  
  // Callback untuk sign in
  config.token_status_callback = nullptr;
  
  Serial.println("Initializing Firebase...");
  Serial.printf("API Key: %s\n", API_KEY);
  Serial.printf("Database URL: %s\n", DATABASE_URL);
  Serial.printf("User Email: %s\n", USER_EMAIL);
  
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);

  // Tunggu koneksi Firebase dengan timeout
  Serial.print("Connecting to Firebase");
  unsigned long firebaseTimeout = millis();
  bool firebaseConnected = false;
  
  while (!Firebase.ready() && (millis() - firebaseTimeout < 10000)) {
    Serial.print(".");
    delay(500);
    
    // Cek error
    if (fbdo.errorReason() != "") {
      Serial.printf("\nFirebase Error: %s\n", fbdo.errorReason().c_str());
    }
  }
  
  if (Firebase.ready()) {
    Serial.println("\n✓ Firebase Connected!");
    firebaseConnected = true;
  } else {
    Serial.println("\n✗ Firebase Connection Failed!");
    Serial.println("Check your API Key and Database URL");
    Serial.printf("API Key: %s\n", API_KEY);
    Serial.printf("Database URL: %s\n", DATABASE_URL);
  }

  // Set default relay state di Firebase (sesuai struktur root/relay1 dan root/relay3)
  if (firebaseConnected) {
    // Inisialisasi Relay 1 (Fan Cooling)
    Firebase.RTDB.setBool(&fbdo, "/relay1/state", false);
    Firebase.RTDB.setString(&fbdo, "/relay1/name", "Fan Cooling");
    Serial.println("✓ Relay 1 (Fan Cooling) initialized");
    
    // Inisialisasi Relay 3 (UV Light)
    Firebase.RTDB.setBool(&fbdo, "/relay3/state", false);
    Firebase.RTDB.setString(&fbdo, "/relay3/name", "UV Light");
    Serial.println("✓ Relay 3 (UV Light) initialized");
    
    // Setup stream listener untuk Relay 1 (real-time updates)
    if (!Firebase.RTDB.beginStream(&relay1Stream, "/relay1/state")) {
      Serial.printf("⚠ Stream Relay 1 begin error: %s\n", relay1Stream.errorReason().c_str());
    } else {
      Serial.println("✓ Relay 1 stream listener started");
    }
    
    // Setup stream listener untuk Relay 3 (real-time updates)
    if (!Firebase.RTDB.beginStream(&relay3Stream, "/relay3/state")) {
      Serial.printf("⚠ Stream Relay 3 begin error: %s\n", relay3Stream.errorReason().c_str());
    } else {
      Serial.println("✓ Relay 3 stream listener started");
    }
    
    streamInitialized = true;
    Serial.println("Firebase initialized!");
  } else {
    Serial.println("⚠ Firebase not connected - skipping initialization");
  }
}

void loop() {
  // ================= CHECK RELAY COMMAND (menggunakan stream listener untuk real-time) =================
  if (Firebase.ready() && streamInitialized) {
    // Handle stream untuk Relay 1 (Fan Cooling)
    if (Firebase.RTDB.readStream(&relay1Stream)) {
      if (relay1Stream.streamAvailable()) {
        if (relay1Stream.dataType() == "boolean") {
          bool newState = relay1Stream.boolData();
          if (newState != relay1State) {
            relay1State = newState;
            digitalWrite(RELAY1_PIN, relay1State ? LOW : HIGH);
            Serial.printf("✓ Relay 1 (Fan Cooling): %s (from stream)\n", relay1State ? "ON" : "OFF");
          }
        }
      }
    } else {
      // Stream error atau timeout, reconnect
      if (relay1Stream.streamTimeout()) {
        Serial.println("⚠ Relay 1 stream timeout, reconnecting...");
        if (!Firebase.RTDB.beginStream(&relay1Stream, "/relay1/state")) {
          Serial.printf("⚠ Relay 1 stream begin error: %s\n", relay1Stream.errorReason().c_str());
        } else {
          Serial.println("✓ Relay 1 stream reconnected");
        }
      } else if (relay1Stream.errorReason() != "") {
        Serial.printf("⚠ Relay 1 stream error: %s\n", relay1Stream.errorReason().c_str());
      }
    }

    // Handle stream untuk Relay 3 (UV Light)
    if (Firebase.RTDB.readStream(&relay3Stream)) {
      if (relay3Stream.streamAvailable()) {
        if (relay3Stream.dataType() == "boolean") {
          bool newState = relay3Stream.boolData();
          if (newState != relay3State) {
            relay3State = newState;
            digitalWrite(RELAY3_PIN, relay3State ? LOW : HIGH);
            Serial.printf("✓ Relay 3 (UV Light): %s (from stream)\n", relay3State ? "ON" : "OFF");
          }
        }
      }
    } else {
      // Stream error atau timeout, reconnect
      if (relay3Stream.streamTimeout()) {
        Serial.println("⚠ Relay 3 stream timeout, reconnecting...");
        if (!Firebase.RTDB.beginStream(&relay3Stream, "/relay3/state")) {
          Serial.printf("⚠ Relay 3 stream begin error: %s\n", relay3Stream.errorReason().c_str());
        } else {
          Serial.println("✓ Relay 3 stream reconnected");
        }
      } else if (relay3Stream.errorReason() != "") {
        Serial.printf("⚠ Relay 3 stream error: %s\n", relay3Stream.errorReason().c_str());
      }
    }
  } else if (Firebase.ready() && !streamInitialized) {
    // Jika Firebase ready tapi stream belum diinisialisasi, coba inisialisasi ulang
    if (millis() - lastRelayCheck > 5000) {
      lastRelayCheck = millis();
      Serial.println("🔄 Reinitializing streams...");
      
      if (!Firebase.RTDB.beginStream(&relay1Stream, "/relay1/state")) {
        Serial.printf("⚠ Stream Relay 1 begin error: %s\n", relay1Stream.errorReason().c_str());
      } else {
        Serial.println("✓ Relay 1 stream listener restarted");
      }
      
      if (!Firebase.RTDB.beginStream(&relay3Stream, "/relay3/state")) {
        Serial.printf("⚠ Stream Relay 3 begin error: %s\n", relay3Stream.errorReason().c_str());
      } else {
        Serial.println("✓ Relay 3 stream listener restarted");
      }
      
      streamInitialized = true;
    }
  }

  // ================= SEND SENSOR DATA (setiap 3 detik) =================
  if (millis() - lastSend > 3000 && Firebase.ready()) {
    lastSend = millis();

    // ================= SENSOR READ =================
    int mq8A = analogRead(MQ8_ANALOG);
    int mq6A = analogRead(MQ6_ANALOG);
    int mq3A = analogRead(MQ3_ANALOG);

    int mq8D = digitalRead(MQ8_DIGITAL);
    int mq6D = digitalRead(MQ6_DIGITAL);
    int mq3D = digitalRead(MQ3_DIGITAL);

    float hum = dht.readHumidity();
    float temp = dht.readTemperature();

    // ================= SEND TO FIREBASE (Tanpa Duplikasi) =================
    
    // Kirim data sensor - struktur sederhana
    Firebase.RTDB.setInt(&fbdo, "/sensor/mq8/analog", mq8A);
    Firebase.RTDB.setInt(&fbdo, "/sensor/mq8/digital", mq8D);
    Firebase.RTDB.setInt(&fbdo, "/sensor/mq6/analog", mq6A);
    Firebase.RTDB.setInt(&fbdo, "/sensor/mq6/digital", mq6D);
    Firebase.RTDB.setInt(&fbdo, "/sensor/mq3/analog", mq3A);
    Firebase.RTDB.setInt(&fbdo, "/sensor/mq3/digital", mq3D);
    Firebase.RTDB.setFloat(&fbdo, "/sensor/dht/temperature", temp);
    Firebase.RTDB.setFloat(&fbdo, "/sensor/dht/humidity", hum);
    
    // JANGAN tulis kembali state relay ke Firebase di sini!
    // ESP32 hanya membaca dari Firebase, tidak menulis state relay kembali
    // Ini untuk mencegah ESP32 menimpa perubahan yang dibuat oleh web
    // State relay hanya ditulis oleh web, ESP32 hanya membaca dan mengikuti
    
    Serial.println("✓ Data sent to Firebase");

    // ================= SERIAL DEBUG =================
    Serial.println("=== DATA ===");
    Serial.printf("MQ8 A:%d D:%d\n", mq8A, mq8D);
    Serial.printf("MQ6 A:%d D:%d\n", mq6A, mq6D);
    Serial.printf("MQ3 A:%d D:%d\n", mq3A, mq3D);
    Serial.printf("Temp: %.1f | Hum: %.1f\n", temp, hum);
    Serial.printf("Relay 1 (Fan Cooling): %s\n", relay1State ? "ON" : "OFF");
    Serial.printf("Relay 3 (UV Light): %s\n", relay3State ? "ON" : "OFF");
    Serial.println("============");
  }
}

