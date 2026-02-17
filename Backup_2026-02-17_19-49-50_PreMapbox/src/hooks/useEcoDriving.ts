import { useState, useRef, useCallback, useEffect } from 'react';
import { Accelerometer, Gyroscope } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─────────────────────────────────────────────────────────────────────────────
// Eco Driving Behaviour Monitor
// ─────────────────────────────────────────────────────────────────────────────
// Monitors driving behaviour using phone sensors:
// • Accelerometer → harsh acceleration, braking, cornering g-forces
// • GPS Speed → speeding, speed consistency, fuel-efficient speed range
// • Idling detection → stationary with engine "on" (shift active)
// • Gyroscope → phone stability / erratic movement patterns
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY = '@eco_driving_v1';
const STORAGE_KEY_HISTORY = '@eco_driving_history_v1';

// ─── Detection Thresholds ───
// Acceleration thresholds (in g-force, 1g ≈ 9.81 m/s²)
// Phone is typically mounted, so we measure in the forward/lateral axes
const HARSH_ACCEL_THRESHOLD_G = 0.35;    // Harsh acceleration (forward)
const HARSH_BRAKE_THRESHOLD_G = 0.45;    // Harsh braking (forward, negative)
const HARSH_CORNER_THRESHOLD_G = 0.40;   // Sharp cornering (lateral)
const EXTREME_EVENT_THRESHOLD_G = 0.70;  // Extreme event (any axis)

// Minimum time between events to avoid double-counting (ms)
const EVENT_COOLDOWN_MS = 3000;

// Speed thresholds
const ECO_SPEED_MIN_KMH = 40;   // Below this = urban, ok
const ECO_SPEED_MAX_KMH = 90;   // Above this = less fuel-efficient for buses
const SPEEDING_THRESHOLD_KMH = 5; // km/h over limit to count as speeding

// Idling threshold
const IDLE_SPEED_THRESHOLD_KMH = 3;  // Below this = idling
const IDLE_WARNING_MS = 2 * 60 * 1000; // 2 minutes of idle = warning

// Sensor update interval
const SENSOR_UPDATE_INTERVAL_MS = 100; // 10 Hz

// Score weights (must sum to 1.0)
// NOTE: Idling is tracked as informational only — NOT scored.
// A phone cannot detect engine state, so penalizing idle time
// would unfairly punish drivers waiting at bus stops, layovers, etc.
const SCORE_WEIGHTS = {
  acceleration: 0.25,
  braking: 0.30,
  cornering: 0.25,
  speed: 0.20,
};

// ─── Types ───
export interface DrivingEvent {
  id: string;
  type: 'harsh_accel' | 'harsh_brake' | 'harsh_corner' | 'extreme_event' | 'speeding' | 'long_idle';
  timestamp: number;
  magnitude: number;       // g-force or km/h
  speedAtEvent: number;    // km/h
  latitude?: number;
  longitude?: number;
  description: string;
  severity: 'mild' | 'moderate' | 'severe';
}

export interface EcoScoreBreakdown {
  acceleration: number;    // 0-100
  braking: number;         // 0-100
  cornering: number;       // 0-100
  speed: number;           // 0-100
  idling: number;          // 0-100
  overall: number;         // 0-100 weighted
}

export interface EcoTripSummary {
  id: string;
  date: string;            // YYYY-MM-DD
  startTime: number;
  endTime: number;
  durationMs: number;
  distanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  score: EcoScoreBreakdown;
  events: DrivingEvent[];
  totalHarshAccel: number;
  totalHarshBrake: number;
  totalHarshCorner: number;
  totalSpeedingEvents: number;
  totalIdleTimeMs: number;
  ecoSpeedPercentage: number;  // % of time in eco speed range
}

export interface EcoStats {
  // Lifetime stats
  totalTrips: number;
  totalDistanceKm: number;
  totalDrivingTimeMs: number;
  lifetimeAvgScore: number;
  bestScore: number;
  bestScoreDate: string;
  
  // Trends (last 7 days)
  weeklyAvgScore: number;
  weeklyTrend: 'improving' | 'declining' | 'stable';
  weeklyScores: { date: string; score: number }[];
  
  // Event totals
  totalHarshAccel: number;
  totalHarshBrake: number;
  totalHarshCorner: number;
  totalSpeedingEvents: number;
}

// ─── Utility ───
const generateId = () => `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

const getSeverity = (magnitude: number, threshold: number): 'mild' | 'moderate' | 'severe' => {
  const ratio = magnitude / threshold;
  if (ratio >= 2.0) return 'severe';
  if (ratio >= 1.4) return 'moderate';
  return 'mild';
};

/**
 * Eco Driving Behaviour Monitor
 * Uses phone accelerometer + GPS to score driving quality.
 */
export const useEcoDriving = (
  speedRef: React.MutableRefObject<number>,
  locationRef: React.MutableRefObject<any>,
  isNavigatingRef: React.MutableRefObject<boolean>,
) => {
  // ─── State ───
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [currentScore, setCurrentScore] = useState<EcoScoreBreakdown>({
    acceleration: 100, braking: 100, cornering: 100, speed: 100, idling: 100, overall: 100,
  });
  const [events, setEvents] = useState<DrivingEvent[]>([]);
  const [tripSummary, setTripSummary] = useState<EcoTripSummary | null>(null);
  const [ecoStats, setEcoStats] = useState<EcoStats | null>(null);
  const [tripHistory, setTripHistory] = useState<EcoTripSummary[]>([]);
  const [showEcoScreen, setShowEcoScreen] = useState(false);
  
  // Live indicators
  const [currentGForce, setCurrentGForce] = useState({ x: 0, y: 0, z: 0 });
  const [isHarshEvent, setIsHarshEvent] = useState(false);
  const [lastEventType, setLastEventType] = useState<string | null>(null);

  // ─── Refs ───
  const monitoringRef = useRef(false);
  const eventsRef = useRef<DrivingEvent[]>([]);
  const tripStartRef = useRef(0);
  const lastEventTimeRef = useRef(0);
  
  // Sensor subscriptions
  const accelSubRef = useRef<any>(null);
  const gyroSubRef = useRef<any>(null);
  
  // Running averages for calibration
  const baselineRef = useRef({ x: 0, y: 0, z: 0 });
  const calibrationSamplesRef = useRef(0);
  const isCalibrated = useRef(false);
  
  // Speed tracking
  const speedSamplesRef = useRef<number[]>([]);
  const maxSpeedRef = useRef(0);
  const ecoSpeedSamplesRef = useRef(0);
  const totalSpeedSamplesRef = useRef(0);
  const lastSpeedRef = useRef(0);
  const speedingStartRef = useRef<number | null>(null);
  
  // Idling tracking
  const idleStartRef = useRef<number | null>(null);
  const totalIdleTimeRef = useRef(0);
  const idleEventLoggedRef = useRef(false);
  
  // Distance tracking
  const lastLocationRef = useRef<{ lat: number; lon: number } | null>(null);
  const totalDistanceRef = useRef(0);
  
  // Event counters for scoring
  const harshAccelCountRef = useRef(0);
  const harshBrakeCountRef = useRef(0);
  const harshCornerCountRef = useRef(0);
  const speedingCountRef = useRef(0);
  
  // Smoothing for accelerometer
  const smoothedAccelRef = useRef({ x: 0, y: 0, z: 0 });
  const ACCEL_SMOOTH_ALPHA = 0.3;

  // ─── Persistence ───
  const loadHistory = useCallback(async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY_HISTORY);
      if (data) {
        const parsed = JSON.parse(data);
        setTripHistory(parsed.trips || []);
        if (parsed.stats) {
          setEcoStats(parsed.stats);
        }
      }
    } catch (e) {
      console.warn('Failed to load eco driving history:', e);
    }
  }, []);

  const saveHistory = useCallback(async (trips: EcoTripSummary[], stats: EcoStats) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify({ trips, stats }));
    } catch (e) {
      console.warn('Failed to save eco driving history:', e);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // ─── Haversine distance (meters) ───
  const calcDistanceM = useCallback((lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }, []);

  // ─── Add event helper ───
  const addEvent = useCallback((event: DrivingEvent) => {
    eventsRef.current.push(event);
    setEvents([...eventsRef.current]);
    setIsHarshEvent(true);
    setLastEventType(event.type);
    
    // Flash effect — clear after 2s
    setTimeout(() => {
      setIsHarshEvent(false);
      setLastEventType(null);
    }, 2000);
  }, []);

  // ─── Calculate live score ───
  const calculateScore = useCallback((): EcoScoreBreakdown => {
    const drivingTimeMin = Math.max(1, (Date.now() - tripStartRef.current) / 60000);
    
    // Acceleration score: penalize per harsh accel event per hour
    const accelPerHour = (harshAccelCountRef.current / drivingTimeMin) * 60;
    const accelScore = Math.max(0, Math.min(100, 100 - accelPerHour * 15));
    
    // Braking score: penalize per harsh brake event per hour (stricter)
    const brakePerHour = (harshBrakeCountRef.current / drivingTimeMin) * 60;
    const brakeScore = Math.max(0, Math.min(100, 100 - brakePerHour * 18));
    
    // Cornering score: penalize per harsh corner event per hour
    const cornerPerHour = (harshCornerCountRef.current / drivingTimeMin) * 60;
    const cornerScore = Math.max(0, Math.min(100, 100 - cornerPerHour * 15));
    
    // Speed score: based on eco speed range percentage + speeding events
    const ecoPercent = totalSpeedSamplesRef.current > 0
      ? (ecoSpeedSamplesRef.current / totalSpeedSamplesRef.current) * 100
      : 100;
    const speedPenalty = speedingCountRef.current * 5;
    const speedScore = Math.max(0, Math.min(100, ecoPercent - speedPenalty));
    
    // Idling: tracked for info only — does NOT affect score
    // (Phone cannot detect engine state; penalizing idle time
    // would unfairly hurt drivers waiting at stops/layovers)
    const idlePercent = drivingTimeMin > 0
      ? (totalIdleTimeRef.current / (drivingTimeMin * 60000)) * 100
      : 0;
    const idleScore = Math.max(0, Math.min(100, 100 - idlePercent * 2));
    
    // Weighted overall — idle excluded from score
    const overall = Math.round(
      accelScore * SCORE_WEIGHTS.acceleration +
      brakeScore * SCORE_WEIGHTS.braking +
      cornerScore * SCORE_WEIGHTS.cornering +
      speedScore * SCORE_WEIGHTS.speed
    );

    return {
      acceleration: Math.round(accelScore),
      braking: Math.round(brakeScore),
      cornering: Math.round(cornerScore),
      speed: Math.round(speedScore),
      idling: Math.round(idleScore),
      overall,
    };
  }, []);

  // ─── Process accelerometer data ───
  const processAccelerometer = useCallback(({ x, y, z }: { x: number; y: number; z: number }) => {
    if (!monitoringRef.current) return;

    // Exponential smoothing
    smoothedAccelRef.current = {
      x: ACCEL_SMOOTH_ALPHA * x + (1 - ACCEL_SMOOTH_ALPHA) * smoothedAccelRef.current.x,
      y: ACCEL_SMOOTH_ALPHA * y + (1 - ACCEL_SMOOTH_ALPHA) * smoothedAccelRef.current.y,
      z: ACCEL_SMOOTH_ALPHA * z + (1 - ACCEL_SMOOTH_ALPHA) * smoothedAccelRef.current.z,
    };

    const sx = smoothedAccelRef.current.x;
    const sy = smoothedAccelRef.current.y;
    const sz = smoothedAccelRef.current.z;

    // Calibration: first 3 seconds, capture baseline (gravity + mount angle)
    if (!isCalibrated.current) {
      calibrationSamplesRef.current += 1;
      const n = calibrationSamplesRef.current;
      baselineRef.current = {
        x: baselineRef.current.x + (sx - baselineRef.current.x) / n,
        y: baselineRef.current.y + (sy - baselineRef.current.y) / n,
        z: baselineRef.current.z + (sz - baselineRef.current.z) / n,
      };
      if (n >= 30) { // 3 seconds at 10 Hz
        isCalibrated.current = true;
        console.log('📱 Accelerometer calibrated:', baselineRef.current);
      }
      return;
    }

    // Remove gravity/mount baseline
    const dx = sx - baselineRef.current.x;
    const dy = sy - baselineRef.current.y;
    const dz = sz - baselineRef.current.z;

    // Update live g-force display
    setCurrentGForce({ x: dx, y: dy, z: dz });

    const now = Date.now();
    const currentSpeed = speedRef.current;

    // Only process events when actually moving (avoids false positives while stationary)
    if (currentSpeed < 8) return;

    // Check cooldown
    if (now - lastEventTimeRef.current < EVENT_COOLDOWN_MS) return;

    const loc = locationRef.current;
    const lat = loc?.coords?.latitude;
    const lon = loc?.coords?.longitude;

    // Forward/backward acceleration (typically Y axis when phone mounted vertically)
    // Lateral (cornering) is typically X axis
    // We check both orientations and use the larger signal
    const forwardG = Math.max(Math.abs(dy), Math.abs(dz));
    const lateralG = Math.abs(dx);
    const totalG = Math.sqrt(dx * dx + dy * dy + dz * dz);

    // Extreme event (any direction)
    if (totalG >= EXTREME_EVENT_THRESHOLD_G) {
      const event: DrivingEvent = {
        id: generateId(),
        type: 'extreme_event',
        timestamp: now,
        magnitude: totalG,
        speedAtEvent: currentSpeed,
        latitude: lat,
        longitude: lon,
        description: `Extreme g-force: ${totalG.toFixed(2)}g at ${currentSpeed.toFixed(0)} km/h`,
        severity: 'severe',
      };
      addEvent(event);
      lastEventTimeRef.current = now;
      harshAccelCountRef.current += 1;
      harshBrakeCountRef.current += 1;
      console.log(`🔴 EXTREME EVENT: ${totalG.toFixed(2)}g`);
      return;
    }

    // Harsh braking (forward deceleration)
    if (forwardG >= HARSH_BRAKE_THRESHOLD_G && (dy < -0.2 || dz < -0.2)) {
      const event: DrivingEvent = {
        id: generateId(),
        type: 'harsh_brake',
        timestamp: now,
        magnitude: forwardG,
        speedAtEvent: currentSpeed,
        latitude: lat,
        longitude: lon,
        description: `Hard braking: ${forwardG.toFixed(2)}g at ${currentSpeed.toFixed(0)} km/h`,
        severity: getSeverity(forwardG, HARSH_BRAKE_THRESHOLD_G),
      };
      addEvent(event);
      lastEventTimeRef.current = now;
      harshBrakeCountRef.current += 1;
      console.log(`🟡 HARSH BRAKE: ${forwardG.toFixed(2)}g`);
      return;
    }

    // Harsh acceleration (forward)
    if (forwardG >= HARSH_ACCEL_THRESHOLD_G && (dy > 0.2 || dz > 0.2)) {
      const event: DrivingEvent = {
        id: generateId(),
        type: 'harsh_accel',
        timestamp: now,
        magnitude: forwardG,
        speedAtEvent: currentSpeed,
        latitude: lat,
        longitude: lon,
        description: `Hard acceleration: ${forwardG.toFixed(2)}g at ${currentSpeed.toFixed(0)} km/h`,
        severity: getSeverity(forwardG, HARSH_ACCEL_THRESHOLD_G),
      };
      addEvent(event);
      lastEventTimeRef.current = now;
      harshAccelCountRef.current += 1;
      console.log(`🟡 HARSH ACCEL: ${forwardG.toFixed(2)}g`);
      return;
    }

    // Sharp cornering (lateral)
    if (lateralG >= HARSH_CORNER_THRESHOLD_G) {
      const event: DrivingEvent = {
        id: generateId(),
        type: 'harsh_corner',
        timestamp: now,
        magnitude: lateralG,
        speedAtEvent: currentSpeed,
        latitude: lat,
        longitude: lon,
        description: `Sharp turn: ${lateralG.toFixed(2)}g at ${currentSpeed.toFixed(0)} km/h`,
        severity: getSeverity(lateralG, HARSH_CORNER_THRESHOLD_G),
      };
      addEvent(event);
      lastEventTimeRef.current = now;
      harshCornerCountRef.current += 1;
      console.log(`🟡 HARSH CORNER: ${lateralG.toFixed(2)}g`);
      return;
    }
  }, [addEvent]);

  // ─── Speed & Idle monitoring (called every second by external tick or internal) ───
  const tickEco = useCallback(() => {
    if (!monitoringRef.current) return;

    const now = Date.now();
    const currentSpeed = speedRef.current;
    const loc = locationRef.current;

    // Track speed samples
    if (currentSpeed > 3) {
      speedSamplesRef.current.push(currentSpeed);
      totalSpeedSamplesRef.current += 1;
      
      if (currentSpeed >= ECO_SPEED_MIN_KMH && currentSpeed <= ECO_SPEED_MAX_KMH) {
        ecoSpeedSamplesRef.current += 1;
      }
      
      if (currentSpeed > maxSpeedRef.current) {
        maxSpeedRef.current = currentSpeed;
      }
    }

    // Track distance
    if (loc?.coords && currentSpeed > 3) {
      const { latitude, longitude } = loc.coords;
      if (lastLocationRef.current) {
        const dist = calcDistanceM(
          lastLocationRef.current.lat, lastLocationRef.current.lon,
          latitude, longitude
        );
        if (dist > 1 && dist < 500) { // sanity check: 1m - 500m per second
          totalDistanceRef.current += dist;
        }
      }
      lastLocationRef.current = { lat: latitude, lon: longitude };
    }

    // Idle detection
    if (currentSpeed < IDLE_SPEED_THRESHOLD_KMH) {
      if (!idleStartRef.current) {
        idleStartRef.current = now;
        idleEventLoggedRef.current = false;
      }
      const idleDur = now - idleStartRef.current;
      totalIdleTimeRef.current += 1000; // 1 second

      if (idleDur >= IDLE_WARNING_MS && !idleEventLoggedRef.current) {
        idleEventLoggedRef.current = true;
        addEvent({
          id: generateId(),
          type: 'long_idle',
          timestamp: now,
          magnitude: idleDur / 1000,
          speedAtEvent: currentSpeed,
          latitude: loc?.coords?.latitude,
          longitude: loc?.coords?.longitude,
          description: `Idling for ${Math.floor(idleDur / 60000)} min`,
          severity: 'mild',
        });
      }
    } else {
      idleStartRef.current = null;
    }

    // Update score every 5 seconds
    if (now % 5000 < 1100) {
      const score = calculateScore();
      setCurrentScore(score);
    }

    lastSpeedRef.current = currentSpeed;
  }, [addEvent, calculateScore, calcDistanceM]);

  // ─── Start Monitoring ───
  const startMonitoring = useCallback(async () => {
    if (monitoringRef.current) return;

    monitoringRef.current = true;
    setIsMonitoring(true);
    tripStartRef.current = Date.now();
    
    // Reset all counters
    eventsRef.current = [];
    setEvents([]);
    speedSamplesRef.current = [];
    maxSpeedRef.current = 0;
    ecoSpeedSamplesRef.current = 0;
    totalSpeedSamplesRef.current = 0;
    harshAccelCountRef.current = 0;
    harshBrakeCountRef.current = 0;
    harshCornerCountRef.current = 0;
    speedingCountRef.current = 0;
    totalDistanceRef.current = 0;
    totalIdleTimeRef.current = 0;
    lastLocationRef.current = null;
    idleStartRef.current = null;
    lastEventTimeRef.current = 0;
    isCalibrated.current = false;
    calibrationSamplesRef.current = 0;
    baselineRef.current = { x: 0, y: 0, z: 0 };
    smoothedAccelRef.current = { x: 0, y: 0, z: 0 };
    setCurrentScore({ acceleration: 100, braking: 100, cornering: 100, speed: 100, idling: 100, overall: 100 });
    setTripSummary(null);

    // Start accelerometer
    try {
      const available = await Accelerometer.isAvailableAsync();
      if (available) {
        Accelerometer.setUpdateInterval(SENSOR_UPDATE_INTERVAL_MS);
        accelSubRef.current = Accelerometer.addListener(processAccelerometer);
        console.log('📱 Accelerometer started for eco driving');
      } else {
        console.warn('⚠️ Accelerometer not available on this device');
      }
    } catch (e) {
      console.warn('Failed to start accelerometer:', e);
    }

    // Start gyroscope (for additional stability detection)
    try {
      const available = await Gyroscope.isAvailableAsync();
      if (available) {
        Gyroscope.setUpdateInterval(SENSOR_UPDATE_INTERVAL_MS);
        // We don't actively process gyroscope data yet, but it's available for future
        console.log('📱 Gyroscope available for eco driving');
      }
    } catch (e) {
      // Gyroscope is optional
    }

    console.log('🌿 Eco driving monitoring started');
  }, [processAccelerometer]);

  // ─── Stop Monitoring & Generate Summary ───
  const stopMonitoring = useCallback(async () => {
    if (!monitoringRef.current) return;

    monitoringRef.current = false;
    setIsMonitoring(false);

    // Remove sensor listeners
    if (accelSubRef.current) {
      accelSubRef.current.remove();
      accelSubRef.current = null;
    }
    if (gyroSubRef.current) {
      gyroSubRef.current.remove();
      gyroSubRef.current = null;
    }

    const now = Date.now();
    const duration = now - tripStartRef.current;
    const finalScore = calculateScore();
    setCurrentScore(finalScore);

    const avgSpeed = speedSamplesRef.current.length > 0
      ? speedSamplesRef.current.reduce((a, b) => a + b, 0) / speedSamplesRef.current.length
      : 0;

    const ecoPercent = totalSpeedSamplesRef.current > 0
      ? (ecoSpeedSamplesRef.current / totalSpeedSamplesRef.current) * 100
      : 0;

    const summary: EcoTripSummary = {
      id: generateId(),
      date: new Date().toISOString().split('T')[0],
      startTime: tripStartRef.current,
      endTime: now,
      durationMs: duration,
      distanceKm: totalDistanceRef.current / 1000,
      avgSpeedKmh: avgSpeed,
      maxSpeedKmh: maxSpeedRef.current,
      score: finalScore,
      events: [...eventsRef.current],
      totalHarshAccel: harshAccelCountRef.current,
      totalHarshBrake: harshBrakeCountRef.current,
      totalHarshCorner: harshCornerCountRef.current,
      totalSpeedingEvents: speedingCountRef.current,
      totalIdleTimeMs: totalIdleTimeRef.current,
      ecoSpeedPercentage: ecoPercent,
    };

    setTripSummary(summary);

    // Update history (keep last 30 trips)
    const updatedTrips = [summary, ...tripHistory].slice(0, 30);
    setTripHistory(updatedTrips);

    // Update stats
    const allTrips = updatedTrips;
    const last7Days = new Date();
    last7Days.setDate(last7Days.getDate() - 7);
    const recentTrips = allTrips.filter(t => new Date(t.date) >= last7Days);

    const weeklyAvg = recentTrips.length > 0
      ? recentTrips.reduce((sum, t) => sum + t.score.overall, 0) / recentTrips.length
      : finalScore.overall;

    // Daily scores for chart
    const dailyScores: { date: string; score: number }[] = [];
    const scoresByDate = new Map<string, number[]>();
    for (const trip of recentTrips) {
      if (!scoresByDate.has(trip.date)) scoresByDate.set(trip.date, []);
      scoresByDate.get(trip.date)!.push(trip.score.overall);
    }
    for (const [date, scores] of scoresByDate) {
      dailyScores.push({
        date,
        score: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      });
    }
    dailyScores.sort((a, b) => a.date.localeCompare(b.date));

    // Determine trend
    let trend: 'improving' | 'declining' | 'stable' = 'stable';
    if (dailyScores.length >= 2) {
      const recent = dailyScores[dailyScores.length - 1].score;
      const older = dailyScores[0].score;
      if (recent - older >= 3) trend = 'improving';
      else if (older - recent >= 3) trend = 'declining';
    }

    const bestTrip = allTrips.reduce((best, t) =>
      t.score.overall > best.score.overall ? t : best, allTrips[0]);

    const stats: EcoStats = {
      totalTrips: allTrips.length,
      totalDistanceKm: allTrips.reduce((sum, t) => sum + t.distanceKm, 0),
      totalDrivingTimeMs: allTrips.reduce((sum, t) => sum + t.durationMs, 0),
      lifetimeAvgScore: Math.round(allTrips.reduce((sum, t) => sum + t.score.overall, 0) / allTrips.length),
      bestScore: bestTrip.score.overall,
      bestScoreDate: bestTrip.date,
      weeklyAvgScore: Math.round(weeklyAvg),
      weeklyTrend: trend,
      weeklyScores: dailyScores,
      totalHarshAccel: allTrips.reduce((sum, t) => sum + t.totalHarshAccel, 0),
      totalHarshBrake: allTrips.reduce((sum, t) => sum + t.totalHarshBrake, 0),
      totalHarshCorner: allTrips.reduce((sum, t) => sum + t.totalHarshCorner, 0),
      totalSpeedingEvents: allTrips.reduce((sum, t) => sum + t.totalSpeedingEvents, 0),
    };

    setEcoStats(stats);
    await saveHistory(updatedTrips, stats);

    console.log(`🌿 Eco driving monitoring stopped. Score: ${finalScore.overall}/100`);
  }, [calculateScore, tripHistory, saveHistory]);

  // ─── Tick interval ───
  useEffect(() => {
    if (!isMonitoring) return;
    const interval = setInterval(tickEco, 1000);
    return () => clearInterval(interval);
  }, [isMonitoring, tickEco]);

  // ─── Cleanup on unmount ───
  useEffect(() => {
    return () => {
      if (accelSubRef.current) accelSubRef.current.remove();
      if (gyroSubRef.current) gyroSubRef.current.remove();
    };
  }, []);

  return {
    // State
    isMonitoring,
    currentScore,
    events,
    tripSummary,
    ecoStats,
    tripHistory,
    showEcoScreen,
    currentGForce,
    isHarshEvent,
    lastEventType,

    // Actions
    startMonitoring,
    stopMonitoring,
    setShowEcoScreen,
  };
};
