import React, { useState, useEffect, useRef } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Dimensions,
  Animated,
  Vibration,
  Platform
} from 'react-native';
import MapView, { Marker, Polyline, Circle } from 'react-native-maps';
import { Magnetometer, Gyroscope, Barometer } from 'expo-sensors';
import * as Location from 'expo-location';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width, height } = Dimensions.get('window');
const PHI = 1.618033988749895;
const PHI_4 = PHI ** 4;

// ============================================================================
// METER COMPONENT
// ============================================================================
const SteampunkMeter = ({ value, anomalySize, coherence }) => {
  const spinValue = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    Animated.spring(spinValue, {
      toValue: value,
      useNativeDriver: true,
      friction: 5,
      tension: 40
    }).start();
  }, [value]);
  
  const needleRotate = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['-90deg', '90deg']
  });
  
  // Determine anomaly classification
  let anomalyClass = 'none';
  let anomalyColor = '#8b6914';
  let anomalyText = 'NO SIGNAL';
  
  if (value > 0.8) {
    anomalyClass = 'massive';
    anomalyColor = '#8b0000';
    anomalyText = 'MASSIVE';
  } else if (value > 0.6) {
    anomalyClass = 'large';
    anomalyColor = '#cd7f32';
    anomalyText = 'LARGE';
  } else if (value > 0.4) {
    anomalyClass = 'medium';
    anomalyColor = '#d4af37';
    anomalyText = 'MEDIUM';
  } else if (value > 0.2) {
    anomalyClass = 'small';
    anomalyColor = '#b87333';
    anomalyText = 'SMALL';
  }
  
  return (
    <View style={styles.meterContainer}>
      <View style={styles.meterFace}>
        <View style={styles.meterTicks}>
          {[0, 0.25, 0.5, 0.75, 1].map((tick, i) => (
            <View
              key={i}
              style={[
                styles.meterTick,
                { transform: [{ rotate: `${-90 + tick * 180}deg` }] }
              ]}
            />
          ))}
        </View>
        <Animated.View
          style={[
            styles.meterNeedle,
            { transform: [{ rotate: needleRotate }] }
          ]}
        />
        <View style={styles.meterCenter} />
      </View>
      
      <View style={[styles.anomalyIndicator, { backgroundColor: anomalyColor }]}>
        <Text style={styles.anomalyText}>{anomalyText}</Text>
      </View>
      
      <Text style={styles.coherenceText}>
        φ-Coherence: {(coherence * 100).toFixed(1)}%
      </Text>
    </View>
  );
};

// ============================================================================
// COMPASS COMPONENT
// ============================================================================
const SteampunkCompass = ({ heading }) => {
  const rotateAnim = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    Animated.spring(rotateAnim, {
      toValue: heading,
      useNativeDriver: true,
      friction: 8,
      tension: 40
    }).start();
  }, [heading]);
  
  const rotate = rotateAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg']
  });
  
  return (
    <View style={styles.compassContainer}>
      <View style={styles.compassFace}>
        <Animated.View style={[styles.compassRose, { transform: [{ rotate }] }]}>
          <Text style={styles.compassNorth}>N</Text>
          <Text style={styles.compassEast}>E</Text>
          <Text style={styles.compassSouth}>S</Text>
          <Text style={styles.compassWest}>W</Text>
        </Animated.View>
        <View style={styles.compassCenter} />
      </View>
      <Text style={styles.compassHeading}>{Math.round(heading)}°</Text>
    </View>
  );
};

// ============================================================================
// MAIN APP
// ============================================================================
export default function App() {
  const [magnetometerData, setMagnetometerData] = useState({ x: 0, y: 0, z: 0 });
  const [location, setLocation] = useState(null);
  const [heading, setHeading] = useState(0);
  const [signalStrength, setSignalStrength] = useState(0);
  const [coherence, setCoherence] = useState(0);
  const [anomalySize, setAnomalySize] = useState('none');
  const [isScanning, setIsScanning] = useState(true);
  const [detections, setDetections] = useState([]);
  const [path, setPath] = useState([]);
  const [weather, setWeather] = useState({ temp: '--', condition: 'loading' });
  const [sound, setSound] = useState(null);
  
  const detectionSound = useRef(null);
  const scanInterval = useRef(null);
  
  // Load sound
  useEffect(() => {
    const loadSound = async () => {
      const { sound } = await Audio.Sound.createAsync(
        require('./assets/beep.wav'),
        { shouldPlay: false }
      );
      detectionSound.current = sound;
    };
    loadSound();
    
    return () => {
      if (detectionSound.current) {
        detectionSound.current.unloadAsync();
      }
    };
  }, []);
  
  // Request permissions
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 1 },
          (loc) => {
            setLocation(loc.coords);
            setPath(prev => [...prev, loc.coords]);
          }
        );
      }
      
      Magnetometer.setUpdateInterval(100);
      Magnetometer.addListener(data => {
        setMagnetometerData(data);
        
        // Calculate heading from magnetometer
        let heading = Math.atan2(data.y, data.x) * 180 / Math.PI;
        if (heading < 0) heading += 360;
        setHeading(heading);
        
        // Calculate signal strength (φ-weighted)
        const magnitude = Math.sqrt(data.x**2 + data.y**2 + data.z**2);
        const rawSignal = Math.min(1, magnitude / 100);
        const phiWeighted = rawSignal * Math.abs(Math.sin(rawSignal * PHI * Math.PI));
        setSignalStrength(phiWeighted);
        setCoherence(phiWeighted / PHI_4);
        
        // Detect anomaly
        if (phiWeighted > 0.5 && isScanning) {
          // Play sound
          if (detectionSound.current) {
            detectionSound.current.replayAsync();
          }
          
          // Haptic feedback
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          
          // Add detection
          const detection = {
            id: Date.now(),
            lat: location?.latitude,
            lng: location?.longitude,
            strength: phiWeighted,
            timestamp: Date.now(),
            coherence: coherence
          };
          setDetections(prev => [...prev, detection]);
          
          // Save to cache
          saveDetectionToCache(detection);
        }
      });
      
      // Gyroscope for additional sensitivity
      Gyroscope.setUpdateInterval(100);
      Gyroscope.addListener(gyro => {
        // Use gyro for motion compensation
      });
      
      // Barometer for altitude
      Barometer.addListener(baro => {
        // Log pressure for depth estimation
      });
    })();
    
    return () => {
      Magnetometer.removeAllListeners();
      Gyroscope.removeAllListeners();
      Barometer.removeAllListeners();
      if (scanInterval.current) clearInterval(scanInterval.current);
    };
  }, [isScanning]);
  
  // Save detection to cache
  const saveDetectionToCache = async (detection) => {
    try {
      const cached = await AsyncStorage.getItem('detections');
      const detections = cached ? JSON.parse(cached) : [];
      detections.push(detection);
      await AsyncStorage.setItem('detections', JSON.stringify(detections.slice(-1000)));
    } catch (e) {}
  };
  
  // Export data
  const exportData = async () => {
    const data = {
      timestamp: Date.now(),
      detections: detections,
      path: path,
      settings: { sensitivity: 0.8, threshold: 0.5 }
    };
    
    const filename = `detection_export_${Date.now()}.json`;
    const path = `${FileSystem.documentDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(path, JSON.stringify(data, null, 2));
    return path;
  };
  
  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>⚙️ STEAMPUNK DETECTOR ⚙️</Text>
        <View style={styles.headerStats}>
          <Text style={styles.statsText}>📡 {detections.length} targets</Text>
          <Text style={styles.statsText}>🗺️ {Math.round((path.length || 0) * 0.5)}m</Text>
        </View>
      </View>
      
      {/* Map View */}
      <View style={styles.mapContainer}>
        {location && (
          <MapView
            style={styles.map}
            region={{
              latitude: location.latitude,
              longitude: location.longitude,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01
            }}
            showsUserLocation={true}
            followsUserLocation={true}
          >
            {/* Path */}
            {path.length > 1 && (
              <Polyline
                coordinates={path}
                strokeColor="#d4af37"
                strokeWidth={3}
                lineDashPattern={[5, 5]}
              />
            )}
            
            {/* Detection markers */}
            {detections.map(det => (
              <Marker
                key={det.id}
                coordinate={{ latitude: det.lat, longitude: det.lng }}
                pinColor={det.strength > 0.8 ? 'red' : det.strength > 0.6 ? 'orange' : 'yellow'}
              >
                <View style={styles.marker}>
                  <Text style={styles.markerText}>⚡</Text>
                </View>
              </Marker>
            ))}
          </MapView>
        )}
      </View>
      
      {/* Meter and Compass Row */}
      <View style={styles.instrumentsRow}>
        <SteampunkMeter
          value={signalStrength}
          anomalySize={anomalySize}
          coherence={coherence}
        />
        <SteampunkCompass heading={heading} />
      </View>
      
      {/* Status Bar */}
      <View style={styles.statusBar}>
        <View style={styles.statusItem}>
          <Text style={styles.statusLabel}>φ-COHERENCE</Text>
          <Text style={styles.statusValue}>{(coherence * 100).toFixed(1)}%</Text>
        </View>
        <View style={styles.statusItem}>
          <Text style={styles.statusLabel}>SIGNAL</Text>
          <Text style={styles.statusValue}>{(signalStrength * 100).toFixed(0)}%</Text>
        </View>
        <View style={styles.statusItem}>
          <Text style={styles.statusLabel}>ALT</Text>
          <Text style={styles.statusValue}>{location?.altitude ? `${Math.round(location.altitude)}m` : '--'}</Text>
        </View>
      </View>
      
      {/* Control Buttons */}
      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.controlBtn, isScanning && styles.controlBtnActive]}
          onPress={() => setIsScanning(!isScanning)}
        >
          <Text style={styles.controlBtnText}>
            {isScanning ? '🔍 SCANNING' : '⏸️ PAUSED'}
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.controlBtn}
          onPress={exportData}
        >
          <Text style={styles.controlBtnText}>💾 EXPORT</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.controlBtn}
          onPress={() => {
            setDetections([]);
            setPath([]);
            AsyncStorage.removeItem('detections');
          }}
        >
          <Text style={styles.controlBtnText}>🗑️ CLEAR</Text>
        </TouchableOpacity>
      </View>
      
      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          φ⁴ = {PHI_4.toFixed(6)} | Anomaly detection active
        </Text>
      </View>
    </SafeAreaView>
  );
}

// ============================================================================
// STYLES
// ============================================================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1208',
  },
  header: {
    padding: 16,
    backgroundColor: '#2c1e0f',
    borderBottomWidth: 2,
    borderBottomColor: '#d4af37',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#d4af37',
    letterSpacing: 2,
  },
  headerStats: {
    flexDirection: 'row',
    gap: 12,
  },
  statsText: {
    color: '#b87333',
    fontSize: 12,
  },
  mapContainer: {
    height: height * 0.35,
    margin: 12,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#d4af37',
  },
  map: {
    flex: 1,
  },
  marker: {
    backgroundColor: '#d4af37',
    borderRadius: 20,
    padding: 4,
    borderWidth: 1,
    borderColor: '#8b0000',
  },
  markerText: {
    fontSize: 12,
  },
  instrumentsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 16,
  },
  meterContainer: {
    alignItems: 'center',
    width: width * 0.5,
  },
  meterFace: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#2c1e0f',
    borderWidth: 4,
    borderColor: '#d4af37',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  meterTicks: {
    position: 'absolute',
    width: 120,
    height: 120,
  },
  meterTick: {
    position: 'absolute',
    width: 2,
    height: 15,
    backgroundColor: '#d4af37',
    left: 60,
    top: 0,
  },
  meterNeedle: {
    position: 'absolute',
    width: 4,
    height: 70,
    backgroundColor: '#cd7f32',
    borderRadius: 2,
    top: 15,
    left: 73,
  },
  meterCenter: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#d4af37',
  },
  anomalyIndicator: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 20,
  },
  anomalyText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  coherenceText: {
    marginTop: 8,
    color: '#d4af37',
    fontSize: 12,
  },
  compassContainer: {
    alignItems: 'center',
    width: width * 0.35,
  },
  compassFace: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#2c1e0f',
    borderWidth: 3,
    borderColor: '#d4af37',
    justifyContent: 'center',
    alignItems: 'center',
  },
  compassRose: {
    width: 80,
    height: 80,
    justifyContent: 'center',
    alignItems: 'center',
  },
  compassNorth: {
    position: 'absolute',
    top: 0,
    color: '#8b0000',
    fontWeight: 'bold',
  },
  compassEast: {
    position: 'absolute',
    right: 0,
    color: '#d4af37',
  },
  compassSouth: {
    position: 'absolute',
    bottom: 0,
    color: '#b87333',
  },
  compassWest: {
    position: 'absolute',
    left: 0,
    color: '#d4af37',
  },
  compassCenter: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#d4af37',
  },
  compassHeading: {
    marginTop: 8,
    color: '#d4af37',
    fontSize: 16,
    fontWeight: 'bold',
  },
  statusBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 12,
    backgroundColor: '#2c1e0f',
    marginHorizontal: 12,
    borderRadius: 8,
    marginVertical: 8,
  },
  statusItem: {
    alignItems: 'center',
  },
  statusLabel: {
    color: '#b87333',
    fontSize: 10,
  },
  statusValue: {
    color: '#d4af37',
    fontSize: 18,
    fontWeight: 'bold',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  controlBtn: {
    flex: 1,
    backgroundColor: '#3d2a1a',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d4af37',
  },
  controlBtnActive: {
    backgroundColor: '#8b0000',
    borderColor: '#d4af37',
  },
  controlBtnText: {
    color: '#d4af37',
    fontWeight: 'bold',
  },
  footer: {
    padding: 12,
    alignItems: 'center',
  },
  footerText: {
    color: '#b87333',
    fontSize: 10,
  },
});
