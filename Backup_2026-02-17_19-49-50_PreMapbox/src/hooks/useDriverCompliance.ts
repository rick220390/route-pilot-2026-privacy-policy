import { useState, useRef, useCallback, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─────────────────────────────────────────────────────────────────────────────
// EU Regulation (EC) No 561/2006 — Driver Hours & Rest Rules
// ─────────────────────────────────────────────────────────────────────────────
// • Max continuous driving: 4h 30m → then 45 min break (or split 15+30)
// • Max daily driving: 9h (extendable to 10h TWICE per calendar week)
// • Max weekly driving: 56h
// • Max bi-weekly (fortnight) driving: 90h
// • Min daily rest: 11h (reducible to 9h THREE times between weekly rests)
// • Min weekly rest: 45h (reducible to 24h every other week, must compensate)
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY = '@driver_compliance_v1';
const TOMTOM_API_KEY = 'L6ZN5CVCs5Mni6HgwXUTyWzwo2B1tINM';

// ─── Smart Driving Detection ───
// Speed threshold: bus must exceed this to count as driving (km/h)
// 12 km/h filters out walking (3-6), jogging (8-10), and GPS drift
const DRIVING_SPEED_THRESHOLD = 12;
// How many consecutive seconds speed must be above threshold before counting as "driving"
const SUSTAINED_DRIVING_SECONDS = 5;
// GPS accuracy gate: ignore speed readings when accuracy is worse than this (meters)
const MAX_GPS_ACCURACY_FOR_DRIVING = 30;
// Minimum distance (meters) that must be covered in the sustained window to confirm driving
const MIN_DISTANCE_FOR_DRIVING = 30;
// How long stationary before we consider it a "break" (ms) — 3 minutes
const BREAK_DETECTION_THRESHOLD_MS = 3 * 60 * 1000;
// Minimum break duration to count as a valid 561/2006 break segment (ms)
const MIN_VALID_BREAK_MS = 15 * 60 * 1000; // 15 minutes (split break minimum)
// Full break requirement
const FULL_BREAK_MS = 45 * 60 * 1000; // 45 minutes

// ─── EU 561/2006 Limits (in milliseconds) ───
const MAX_CONTINUOUS_DRIVING_MS = 4.5 * 60 * 60 * 1000;  // 4h 30m
const MAX_DAILY_DRIVING_MS      = 9   * 60 * 60 * 1000;  // 9h
const MAX_DAILY_EXTENDED_MS     = 10  * 60 * 60 * 1000;  // 10h (twice/week)
const MAX_WEEKLY_DRIVING_MS     = 56  * 60 * 60 * 1000;  // 56h
const MAX_BIWEEKLY_DRIVING_MS   = 90  * 60 * 60 * 1000;  // 90h
const MIN_DAILY_REST_MS         = 11  * 60 * 60 * 1000;  // 11h
const MIN_DAILY_REST_REDUCED_MS = 9   * 60 * 60 * 1000;  // 9h (3x per week)
const MIN_WEEKLY_REST_MS        = 45  * 60 * 60 * 1000;  // 45h
const MIN_WEEKLY_REST_REDUCED_MS= 24  * 60 * 60 * 1000;  // 24h (every other week)

// Warning thresholds — how far before limit to warn
const CONTINUOUS_WARNING_BEFORE_MS = 30 * 60 * 1000; // 30 min before 4h30
const DAILY_WARNING_BEFORE_MS     = 60 * 60 * 1000;  // 1h before 9h

export interface DrivingSegment {
  startTime: number;
  endTime: number | null; // null = currently driving
}

export interface BreakSegment {
  startTime: number;
  endTime: number | null; // null = currently on break
  duration: number;        // ms (live-updated if endTime is null)
  isValid: boolean;        // >= 15 min
  isFull: boolean;         // >= 45 min
}

export interface DailyRecord {
  date: string;            // YYYY-MM-DD
  drivingMs: number;
  extendedDay: boolean;    // used 10h extension
  reducedRest: boolean;    // used 9h rest
  segments: DrivingSegment[];
  breaks: BreakSegment[];
}

// Activity state: finer-grained than just driving/not-driving
export type DriverActivityState = 'driving' | 'stopped' | 'on_break';

export interface ComplianceStatus {
  // Current session
  shiftActive: boolean;
  shiftStartTime: number | null;
  
  // Activity state (3-state: driving / stopped / on_break)
  activityState: DriverActivityState;
  
  // Real-time counters
  continuousDrivingMs: number;
  dailyDrivingMs: number;
  weeklyDrivingMs: number;
  biweeklyDrivingMs: number;
  
  // Break tracking
  currentBreakMs: number;         // How long current break has been
  accumulatedBreakMs: number;     // Break time since last driving period start (for split breaks)
  splitBreakFirstPart: boolean;   // Already took ≥15 min first part of split break
  
  // Limits
  dailyLimitMs: number;           // 9h or 10h depending on extensions used
  extendedDaysThisWeek: number;   // Max 2
  reducedRestsThisWeek: number;   // Max 3
  
  // Warnings
  warningLevel: 'none' | 'info' | 'warning' | 'urgent' | 'violation';
  warningMessage: string;
  timeUntilBreakRequired: number; // ms until mandatory break
  timeUntilDailyLimit: number;    // ms until daily limit
  
  // Rest stop intelligence
  suggestedRestStop: RestStopSuggestion | null;
  nearbyRestStops: RestStopSuggestion[];
}

export interface RestStopSuggestion {
  name: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  etaMinutes: number;
  reason: string;         // "Break required in 25 min — this stop is 21 min away"
  urgency: 'suggestion' | 'recommended' | 'urgent';
}

export interface WeeklyRecord {
  weekStart: string;       // ISO date of Monday
  dailyRecords: DailyRecord[];
  totalDrivingMs: number;
  extendedDaysUsed: number;
  reducedRestsUsed: number;
}

/**
 * EU 561/2006 Driver Compliance System
 * Tracks driving hours, breaks, and rest periods with legal accuracy.
 * Only active when shift is started in bus mode.
 */
export const useDriverCompliance = (
  isBusMode: boolean,
  locationRef: React.MutableRefObject<any>,
  speedRef: React.MutableRefObject<number>,
  calculateDistance: (lat1: number, lon1: number, lat2: number, lon2: number) => number,
  isNavigatingRef?: React.MutableRefObject<boolean>,
) => {
  // ─── Core State ───
  const [shiftActive, setShiftActive] = useState(false);
  const [shiftStartTime, setShiftStartTime] = useState<number | null>(null);
  const [continuousDrivingMs, setContinuousDrivingMs] = useState(0);
  const [dailyDrivingMs, setDailyDrivingMs] = useState(0);
  const [weeklyDrivingMs, setWeeklyDrivingMs] = useState(0);
  const [biweeklyDrivingMs, setBiweeklyDrivingMs] = useState(0);
  const [currentBreakMs, setCurrentBreakMs] = useState(0);
  const [accumulatedBreakMs, setAccumulatedBreakMs] = useState(0);

  // 3-state activity tracking: driving / stopped / on_break
  const [activityState, setActivityState] = useState<DriverActivityState>('stopped');
  const activityStateRef = useRef<DriverActivityState>('stopped');
  // "Still driving?" prompt
  const [showStillDrivingPrompt, setShowStillDrivingPrompt] = useState(false);
  const stillDrivingPromptShownRef = useRef(false);
  // Track if driver confirmed "still driving" during a stopped period
  const driverConfirmedTrafficRef = useRef(false);

  // Driving/stationary detection
  const isDrivingRef = useRef(false);
  const lastDrivingTimestampRef = useRef(0);
  const stationaryStartRef = useRef<number | null>(null);
  const drivingSessionStartRef = useRef<number | null>(null);

  // Smart driving detection — sustained speed + distance confirmation
  const consecutiveAboveThresholdRef = useRef(0);
  const drivingConfirmedRef = useRef(false);
  const sustainedStartLocationRef = useRef<{ lat: number; lon: number } | null>(null);

  // Break tracking
  const splitBreakFirstPartRef = useRef(false);
  const accumulatedBreakMsRef = useRef(0);
  const breakStartTimeRef = useRef<number | null>(null);

  // Daily tracking
  const continuousDrivingMsRef = useRef(0);
  const dailyDrivingMsRef = useRef(0);
  const dailyDrivingAtLastCheckRef = useRef(0);

  // Week tracking
  const extendedDaysThisWeekRef = useRef(0);
  const reducedRestsThisWeekRef = useRef(0);

  // Segments
  const [drivingSegments, setDrivingSegments] = useState<DrivingSegment[]>([]);
  const [breakSegments, setBreakSegments] = useState<BreakSegment[]>([]);
  const drivingSegmentsRef = useRef<DrivingSegment[]>([]);
  const breakSegmentsRef = useRef<BreakSegment[]>([]);

  // Warning state
  const [warningLevel, setWarningLevel] = useState<'none' | 'info' | 'warning' | 'urgent' | 'violation'>('none');
  const [warningMessage, setWarningMessage] = useState('');
  const [timeUntilBreakRequired, setTimeUntilBreakRequired] = useState(MAX_CONTINUOUS_DRIVING_MS);
  const [timeUntilDailyLimit, setTimeUntilDailyLimit] = useState(MAX_DAILY_DRIVING_MS);

  // Rest stop suggestions
  const [suggestedRestStop, setSuggestedRestStop] = useState<RestStopSuggestion | null>(null);
  const [nearbyRestStops, setNearbyRestStops] = useState<RestStopSuggestion[]>([]);
  const lastRestStopSearchRef = useRef(0);

  // Historical data
  const [weeklyRecord, setWeeklyRecord] = useState<WeeklyRecord | null>(null);
  const [todayRecord, setTodayRecord] = useState<DailyRecord | null>(null);

  // Compliance panel visibility
  const [showCompliancePanel, setShowCompliancePanel] = useState(false);
  const [showComplianceDetail, setShowComplianceDetail] = useState(false);
  const [showEndShiftConfirm, setShowEndShiftConfirm] = useState(false);

  // ─── Persistence ───
  const saveComplianceData = useCallback(async () => {
    try {
      const data = {
        shiftActive,
        shiftStartTime,
        continuousDrivingMs: continuousDrivingMsRef.current,
        dailyDrivingMs: dailyDrivingMsRef.current,
        weeklyDrivingMs,
        biweeklyDrivingMs,
        extendedDaysThisWeek: extendedDaysThisWeekRef.current,
        reducedRestsThisWeek: reducedRestsThisWeekRef.current,
        drivingSegments: drivingSegmentsRef.current,
        breakSegments: breakSegmentsRef.current,
        splitBreakFirstPart: splitBreakFirstPartRef.current,
        accumulatedBreakMs: accumulatedBreakMsRef.current,
        lastSaved: Date.now(),
        todayDate: new Date().toISOString().split('T')[0],
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save compliance data:', e);
    }
  }, [shiftActive, shiftStartTime, weeklyDrivingMs, biweeklyDrivingMs]);

  const loadComplianceData = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (!stored) return;
      const data = JSON.parse(stored);

      // Check if same day — if new day, reset daily counters but keep weekly
      const today = new Date().toISOString().split('T')[0];
      const isSameDay = data.todayDate === today;

      if (isSameDay && data.shiftActive) {
        // Restore shift state
        setShiftActive(true);
        setShiftStartTime(data.shiftStartTime);
        continuousDrivingMsRef.current = data.continuousDrivingMs || 0;
        dailyDrivingMsRef.current = data.dailyDrivingMs || 0;
        setContinuousDrivingMs(data.continuousDrivingMs || 0);
        setDailyDrivingMs(data.dailyDrivingMs || 0);
        setWeeklyDrivingMs(data.weeklyDrivingMs || 0);
        setBiweeklyDrivingMs(data.biweeklyDrivingMs || 0);
        drivingSegmentsRef.current = data.drivingSegments || [];
        breakSegmentsRef.current = data.breakSegments || [];
        setDrivingSegments(data.drivingSegments || []);
        setBreakSegments(data.breakSegments || []);
        splitBreakFirstPartRef.current = data.splitBreakFirstPart || false;
        accumulatedBreakMsRef.current = data.accumulatedBreakMs || 0;
        extendedDaysThisWeekRef.current = data.extendedDaysThisWeek || 0;
        reducedRestsThisWeekRef.current = data.reducedRestsThisWeek || 0;
        console.log('✅ Restored compliance data from same-day save');
      } else if (!isSameDay) {
        // New day: keep weekly totals, reset daily
        setWeeklyDrivingMs(prev => prev + (data.dailyDrivingMs || 0));
        
        // Check if new week (Monday)
        const dayOfWeek = new Date().getDay(); // 0=Sun, 1=Mon
        if (dayOfWeek === 1) {
          // It's Monday — reset weekly counters
          setWeeklyDrivingMs(0);
          setBiweeklyDrivingMs(prev => prev + (data.weeklyDrivingMs || 0));
          extendedDaysThisWeekRef.current = 0;
          reducedRestsThisWeekRef.current = 0;
          console.log('📅 New week detected — reset weekly counters');
        }
        console.log('📅 New day detected — daily counters reset, weekly preserved');
      }
    } catch (e) {
      console.warn('Failed to load compliance data:', e);
    }
  }, []);

  // Load on mount
  useEffect(() => {
    loadComplianceData();
  }, []);

  // Auto-save every 30 seconds when shift is active
  useEffect(() => {
    if (!shiftActive) return;
    const interval = setInterval(saveComplianceData, 30000);
    return () => clearInterval(interval);
  }, [shiftActive, saveComplianceData]);

  // ─── Shift Management ───
  const startShift = useCallback(() => {
    const now = Date.now();
    setShiftActive(true);
    setShiftStartTime(now);
    isDrivingRef.current = false;
    activityStateRef.current = 'stopped';
    setActivityState('stopped');
    stillDrivingPromptShownRef.current = false;
    driverConfirmedTrafficRef.current = false;
    setShowStillDrivingPrompt(false);
    stationaryStartRef.current = now;
    drivingSessionStartRef.current = null;
    continuousDrivingMsRef.current = 0;
    dailyDrivingMsRef.current = 0;
    setContinuousDrivingMs(0);
    setDailyDrivingMs(0);
    setCurrentBreakMs(0);
    setAccumulatedBreakMs(0);
    accumulatedBreakMsRef.current = 0;
    splitBreakFirstPartRef.current = false;
    breakStartTimeRef.current = null;
    setWarningLevel('none');
    setWarningMessage('');
    setSuggestedRestStop(null);
    setNearbyRestStops([]);
    drivingSegmentsRef.current = [];
    breakSegmentsRef.current = [];
    setDrivingSegments([]);
    setBreakSegments([]);
    console.log('🟢 Shift started — EU 561/2006 compliance tracking active');
  }, []);

  const endShift = useCallback(async () => {
    const now = Date.now();

    // Close any open driving segment
    if (isDrivingRef.current && drivingSegmentsRef.current.length > 0) {
      const last = drivingSegmentsRef.current[drivingSegmentsRef.current.length - 1];
      if (last.endTime === null) {
        last.endTime = now;
      }
    }

    // Close any open break segment
    if (breakStartTimeRef.current && breakSegmentsRef.current.length > 0) {
      const last = breakSegmentsRef.current[breakSegmentsRef.current.length - 1];
      if (last.endTime === null) {
        last.endTime = now;
        last.duration = now - last.startTime;
      }
    }

    // Save final state
    const todayData: DailyRecord = {
      date: new Date().toISOString().split('T')[0],
      drivingMs: dailyDrivingMsRef.current,
      extendedDay: dailyDrivingMsRef.current > MAX_DAILY_DRIVING_MS,
      reducedRest: false,
      segments: [...drivingSegmentsRef.current],
      breaks: [...breakSegmentsRef.current],
    };
    setTodayRecord(todayData);

    setShiftActive(false);
    setShiftStartTime(null);
    isDrivingRef.current = false;
    activityStateRef.current = 'stopped';
    setActivityState('stopped');
    drivingConfirmedRef.current = false;
    consecutiveAboveThresholdRef.current = 0;
    sustainedStartLocationRef.current = null;
    stillDrivingPromptShownRef.current = false;
    driverConfirmedTrafficRef.current = false;
    setShowStillDrivingPrompt(false);
    setWarningLevel('none');
    setWarningMessage('');
    setSuggestedRestStop(null);

    await saveComplianceData();
    console.log('🔴 Shift ended — total driving today:', formatTime(dailyDrivingMsRef.current));
  }, [saveComplianceData]);

  // ─── Core Monitoring Loop (called every second when shift is active) ───
  // How long stopped before showing "Still driving?" prompt (not navigating)
  const STOPPED_PROMPT_DELAY_MS = 60 * 1000; // 60 seconds
  // How long stopped while navigating before asking (traffic tolerance)
  const TRAFFIC_TOLERANCE_MS = 3 * 60 * 1000; // 3 minutes

  const tickCompliance = useCallback(() => {
    if (!shiftActive) return;

    const now = Date.now();
    const currentSpeed = speedRef.current;
    const wasDriverDriving = isDrivingRef.current;
    const prevActivity = activityStateRef.current;
    const loc = locationRef.current;
    const gpsAccuracy = loc?.coords?.accuracy ?? 999;
    const isOnRoute = isNavigatingRef?.current ?? false;

    // ── Smart Driving Detection (3-layer confirmation) ──
    const speedIsReliable = gpsAccuracy <= MAX_GPS_ACCURACY_FOR_DRIVING;
    const speedAboveThreshold = speedIsReliable && currentSpeed >= DRIVING_SPEED_THRESHOLD;

    if (speedAboveThreshold) {
      consecutiveAboveThresholdRef.current += 1;

      if (consecutiveAboveThresholdRef.current === 1 && loc?.coords) {
        sustainedStartLocationRef.current = {
          lat: loc.coords.latitude,
          lon: loc.coords.longitude,
        };
      }

      if (!drivingConfirmedRef.current && consecutiveAboveThresholdRef.current >= SUSTAINED_DRIVING_SECONDS) {
        let distanceMet = true;
        if (sustainedStartLocationRef.current && loc?.coords) {
          const dist = calculateDistance(
            sustainedStartLocationRef.current.lat,
            sustainedStartLocationRef.current.lon,
            loc.coords.latitude,
            loc.coords.longitude,
          );
          distanceMet = dist >= MIN_DISTANCE_FOR_DRIVING;
        }

        if (distanceMet) {
          drivingConfirmedRef.current = true;
          console.log(`✅ Driving confirmed: ${consecutiveAboveThresholdRef.current}s sustained, speed ${currentSpeed.toFixed(1)} km/h, accuracy ${gpsAccuracy.toFixed(0)}m`);
        }
      }
    } else {
      consecutiveAboveThresholdRef.current = 0;
      sustainedStartLocationRef.current = null;
    }

    const shouldBeDriving = drivingConfirmedRef.current && speedAboveThreshold;

    // ── State Machine: driving → stopped → on_break ──
    if (shouldBeDriving) {
      // === DRIVING ===
      if (prevActivity !== 'driving') {
        // Transition TO driving from stopped/break
        activityStateRef.current = 'driving';
        setActivityState('driving');
        isDrivingRef.current = true;
        drivingSessionStartRef.current = now;
        stillDrivingPromptShownRef.current = false;
        driverConfirmedTrafficRef.current = false;
        setShowStillDrivingPrompt(false);

        // Close any open break
        if (breakStartTimeRef.current) {
          const breakDuration = now - breakStartTimeRef.current;
          const lastBreak = breakSegmentsRef.current[breakSegmentsRef.current.length - 1];
          if (lastBreak && lastBreak.endTime === null) {
            lastBreak.endTime = now;
            lastBreak.duration = breakDuration;
            lastBreak.isValid = breakDuration >= MIN_VALID_BREAK_MS;
            lastBreak.isFull = breakDuration >= FULL_BREAK_MS;
          }

          // Split break logic
          if (breakDuration >= FULL_BREAK_MS) {
            continuousDrivingMsRef.current = 0;
            accumulatedBreakMsRef.current = 0;
            splitBreakFirstPartRef.current = false;
            console.log('✅ Full 45-min break completed — continuous driving reset');
          } else if (breakDuration >= MIN_VALID_BREAK_MS) {
            accumulatedBreakMsRef.current += breakDuration;
            if (!splitBreakFirstPartRef.current && breakDuration >= 15 * 60 * 1000) {
              splitBreakFirstPartRef.current = true;
              console.log('📝 Split break part 1 recorded (≥15 min)');
            }
            if (splitBreakFirstPartRef.current && accumulatedBreakMsRef.current >= FULL_BREAK_MS) {
              continuousDrivingMsRef.current = 0;
              accumulatedBreakMsRef.current = 0;
              splitBreakFirstPartRef.current = false;
              console.log('✅ Split break completed (15+30) — continuous driving reset');
            }
          }

          breakStartTimeRef.current = null;
          setCurrentBreakMs(0);
        }

        // Open new driving segment
        drivingSegmentsRef.current.push({ startTime: now, endTime: null });
        console.log(`🚗 Driving state activated (speed ${currentSpeed.toFixed(1)} km/h)`);
      }

      // Accumulate driving time (only in DRIVING state)
      lastDrivingTimestampRef.current = now;
      stationaryStartRef.current = null;
      continuousDrivingMsRef.current += 1000;
      dailyDrivingMsRef.current += 1000;

    } else if (prevActivity === 'driving' || prevActivity === 'stopped') {
      // === STOPPED or transitioning out of driving ===

      if (prevActivity === 'driving' && !speedAboveThreshold) {
        // Just stopped — immediately stop counting driving time
        stationaryStartRef.current = now;
        activityStateRef.current = 'stopped';
        setActivityState('stopped');
        stillDrivingPromptShownRef.current = false;
        driverConfirmedTrafficRef.current = false;
        console.log('⏹️ Stopped (speed dropped below threshold)');
      }

      // How long have we been stopped?
      const stoppedDuration = stationaryStartRef.current ? now - stationaryStartRef.current : 0;

      if (activityStateRef.current === 'stopped') {
        // ── Smart "Still driving?" logic ──
        // If navigating: assume traffic, count as driving time for longer
        if (isOnRoute && driverConfirmedTrafficRef.current) {
          // Driver said "still driving" — count this stopped time as driving (traffic)
          continuousDrivingMsRef.current += 1000;
          dailyDrivingMsRef.current += 1000;
        } else if (isOnRoute && stoppedDuration >= TRAFFIC_TOLERANCE_MS && !stillDrivingPromptShownRef.current) {
          // Navigating but stopped 3+ min — ask
          stillDrivingPromptShownRef.current = true;
          setShowStillDrivingPrompt(true);
          console.log('❓ Stopped 3 min while navigating — asking driver');
        } else if (!isOnRoute && stoppedDuration >= STOPPED_PROMPT_DELAY_MS && !stillDrivingPromptShownRef.current) {
          // NOT navigating and stopped 60s — ask
          stillDrivingPromptShownRef.current = true;
          setShowStillDrivingPrompt(true);
          console.log('❓ Stopped 60s without navigation — asking driver');
        }

        // ── Auto-transition to on_break after 3 min (regardless) ──
        // Unless driver confirmed traffic
        if (stoppedDuration >= BREAK_DETECTION_THRESHOLD_MS && !driverConfirmedTrafficRef.current) {
          // Transition: stopped → on_break
          activityStateRef.current = 'on_break';
          setActivityState('on_break');
          isDrivingRef.current = false;
          setShowStillDrivingPrompt(false);

          // Close driving segment (retroactively to when we stopped)
          const lastDriving = drivingSegmentsRef.current[drivingSegmentsRef.current.length - 1];
          if (lastDriving && lastDriving.endTime === null) {
            lastDriving.endTime = stationaryStartRef.current!;
          }

          // Open break segment
          breakStartTimeRef.current = stationaryStartRef.current!;
          breakSegmentsRef.current.push({
            startTime: stationaryStartRef.current!,
            endTime: null,
            duration: stoppedDuration,
            isValid: false,
            isFull: false,
          });

          // Reset driving confirmation
          drivingConfirmedRef.current = false;
          consecutiveAboveThresholdRef.current = 0;
          sustainedStartLocationRef.current = null;
          console.log('⏸️ On break (stationary ≥ 3 min)');
        }
      }

      // NOTE: In 'stopped' state, driving time does NOT accumulate
      // (unless driver confirmed traffic while navigating)
    }

    // ── Update break duration if on break ──
    if (breakStartTimeRef.current) {
      const breakDur = now - breakStartTimeRef.current;
      setCurrentBreakMs(breakDur);
      const lastBreak = breakSegmentsRef.current[breakSegmentsRef.current.length - 1];
      if (lastBreak && lastBreak.endTime === null) {
        lastBreak.duration = breakDur;
        lastBreak.isValid = breakDur >= MIN_VALID_BREAK_MS;
        lastBreak.isFull = breakDur >= FULL_BREAK_MS;
      }
    }

    // ── Calculate time until limits ──
    const dailyLimit = extendedDaysThisWeekRef.current < 2 ? MAX_DAILY_EXTENDED_MS : MAX_DAILY_DRIVING_MS;
    const timeToBreak = Math.max(0, MAX_CONTINUOUS_DRIVING_MS - continuousDrivingMsRef.current);
    const timeToDaily = Math.max(0, dailyLimit - dailyDrivingMsRef.current);

    // ── Determine warning level ──
    let newLevel: typeof warningLevel = 'none';
    let newMessage = '';

    if (continuousDrivingMsRef.current >= MAX_CONTINUOUS_DRIVING_MS) {
      newLevel = 'violation';
      newMessage = '⛔ VIOLATION: Exceeded 4h 30m continuous driving! Stop immediately for a 45-min break.';
    } else if (dailyDrivingMsRef.current >= dailyLimit) {
      newLevel = 'violation';
      newMessage = `⛔ VIOLATION: Exceeded ${dailyLimit === MAX_DAILY_EXTENDED_MS ? '10h' : '9h'} daily driving limit! End driving immediately.`;
    } else if (timeToBreak <= 5 * 60 * 1000 && isDrivingRef.current) {
      // 5 minutes or less until break required
      newLevel = 'urgent';
      newMessage = `🔴 Break required in ${Math.ceil(timeToBreak / 60000)} min! Find a rest stop NOW.`;
    } else if (timeToDaily <= 30 * 60 * 1000 && isDrivingRef.current) {
      newLevel = 'urgent';
      newMessage = `🔴 Daily limit in ${Math.ceil(timeToDaily / 60000)} min. Plan to end driving soon.`;
    } else if (timeToBreak <= CONTINUOUS_WARNING_BEFORE_MS && isDrivingRef.current) {
      newLevel = 'warning';
      newMessage = `🟡 Break needed in ${Math.ceil(timeToBreak / 60000)} min. Look for a rest stop.`;
    } else if (timeToDaily <= DAILY_WARNING_BEFORE_MS && isDrivingRef.current) {
      newLevel = 'warning';
      newMessage = `🟡 Approaching daily limit — ${Math.ceil(timeToDaily / 60000)} min remaining.`;
    } else if (isDrivingRef.current && continuousDrivingMsRef.current > 2 * 60 * 60 * 1000) {
      // Info after 2 hours of continuous driving
      newLevel = 'info';
      newMessage = `ℹ️ Driving ${formatTime(continuousDrivingMsRef.current)} — break in ${Math.ceil(timeToBreak / 60000)} min.`;
    }

    // Update state (batched by React)
    setContinuousDrivingMs(continuousDrivingMsRef.current);
    setDailyDrivingMs(dailyDrivingMsRef.current);
    setAccumulatedBreakMs(accumulatedBreakMsRef.current);
    setTimeUntilBreakRequired(timeToBreak);
    setTimeUntilDailyLimit(timeToDaily);
    if (newLevel !== warningLevel) setWarningLevel(newLevel);
    if (newMessage !== warningMessage) setWarningMessage(newMessage);

    // Update UI segments periodically (every 10s to avoid excess re-renders)
    if (now % 10000 < 1100) {
      setDrivingSegments([...drivingSegmentsRef.current]);
      setBreakSegments([...breakSegmentsRef.current]);
    }

  }, [shiftActive, warningLevel, warningMessage]);

  // Run tick every second when shift is active
  useEffect(() => {
    if (!shiftActive || !isBusMode) return;
    const interval = setInterval(tickCompliance, 1000);
    return () => clearInterval(interval);
  }, [shiftActive, isBusMode, tickCompliance]);

  // ─── Intelligent Rest Stop Search ───
  const searchNearbyRestStops = useCallback(async () => {
    const loc = locationRef.current;
    if (!loc) return [];

    const lat = loc.coords.latitude;
    const lon = loc.coords.longitude;

    try {
      // Search for rest areas, service areas, truck stops within 50km
      const queries = [
        `https://api.tomtom.com/search/2/categorySearch/rest%20area.json?key=${TOMTOM_API_KEY}&lat=${lat}&lon=${lon}&radius=50000&limit=10`,
        `https://api.tomtom.com/search/2/categorySearch/truck%20stop.json?key=${TOMTOM_API_KEY}&lat=${lat}&lon=${lon}&radius=50000&limit=10`,
      ];

      const results = await Promise.all(queries.map(async (url) => {
        try {
          const response = await fetch(url);
          if (!response.ok) return [];
          const data = await response.json();
          return data.results || [];
        } catch { return []; }
      }));

      const allStops = results.flat();

      // Filter and deduplicate
      const seen = new Set<string>();
      const validStops: RestStopSuggestion[] = [];

      const includeTerms = ['rest area', 'service area', 'aire', 'services', 'truck stop',
        'rastplatz', 'raststätte', 'autohof', 'area di servizio', 'parking'];
      const excludeTerms = ['garage', 'mechanic', 'repair', 'bodyshop', 'dealer', 'car wash'];

      for (const stop of allStops) {
        const name = (stop.poi?.name || '').toLowerCase();
        const categories = (stop.poi?.categories || []).join(' ').toLowerCase();
        const combined = `${name} ${categories}`;

        if (excludeTerms.some(t => combined.includes(t))) continue;
        if (!includeTerms.some(t => combined.includes(t))) continue;

        const key = `${stop.position.lat.toFixed(4)},${stop.position.lon.toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const distKm = calculateDistance(lat, lon, stop.position.lat, stop.position.lon);
        if (distKm > 50) continue;

        // Estimate ETA: assume average 70 km/h on highway
        const avgSpeedKmH = Math.max(speedRef.current, 70);
        const etaMin = Math.round((distKm / avgSpeedKmH) * 60);

        validStops.push({
          name: stop.poi?.name || 'Rest Area',
          latitude: stop.position.lat,
          longitude: stop.position.lon,
          distanceKm: Math.round(distKm * 10) / 10,
          etaMinutes: etaMin,
          reason: '',
          urgency: 'suggestion',
        });
      }

      // Sort by distance
      validStops.sort((a, b) => a.distanceKm - b.distanceKm);
      return validStops.slice(0, 10);
    } catch (e) {
      console.warn('Rest stop search failed:', e);
      return [];
    }
  }, [calculateDistance]);

  // ─── Intelligent Break Suggestion ───
  const updateBreakSuggestion = useCallback(async () => {
    if (!shiftActive || !isDrivingRef.current) {
      setSuggestedRestStop(null);
      return;
    }

    const timeToBreak = MAX_CONTINUOUS_DRIVING_MS - continuousDrivingMsRef.current;
    const minutesLeft = timeToBreak / 60000;

    // Only search when < 45 min until break, and not more often than every 3 minutes
    if (minutesLeft > 45) return;
    const now = Date.now();
    if (now - lastRestStopSearchRef.current < 3 * 60 * 1000) return;
    lastRestStopSearchRef.current = now;

    console.log(`🔍 Searching for rest stops (${Math.ceil(minutesLeft)} min until break required)...`);
    const stops = await searchNearbyRestStops();
    setNearbyRestStops(stops);

    if (stops.length === 0) {
      setSuggestedRestStop({
        name: 'No rest stops found nearby',
        latitude: 0,
        longitude: 0,
        distanceKm: 0,
        etaMinutes: 0,
        reason: `Break required in ${Math.ceil(minutesLeft)} min — no rest stops within 50 km. Consider pulling over safely.`,
        urgency: minutesLeft < 10 ? 'urgent' : 'recommended',
      });
      return;
    }

    // Find the best stop: one we can reach before the break deadline
    let bestStop: RestStopSuggestion | null = null;

    for (const stop of stops) {
      if (stop.etaMinutes <= minutesLeft - 2) {
        // Reachable with 2 min buffer
        bestStop = {
          ...stop,
          reason: `Break required in ${Math.ceil(minutesLeft)} min — ${stop.name} is ${stop.etaMinutes} min away`,
          urgency: minutesLeft < 15 ? 'urgent' : minutesLeft < 30 ? 'recommended' : 'suggestion',
        };
        break; // Take the closest reachable one
      }
    }

    if (!bestStop) {
      // No stop is reachable in time — suggest the closest one anyway
      bestStop = {
        ...stops[0],
        reason: `⚠️ Break required in ${Math.ceil(minutesLeft)} min but nearest stop is ${stops[0].etaMinutes} min away. Stop as soon as safely possible.`,
        urgency: 'urgent',
      };
    }

    setSuggestedRestStop(bestStop);
    console.log(`💡 Suggested rest stop: ${bestStop.name} (${bestStop.etaMinutes} min, ${bestStop.distanceKm} km)`);
  }, [shiftActive, searchNearbyRestStops]);

  // Update suggestion when warning level changes
  useEffect(() => {
    if (warningLevel === 'warning' || warningLevel === 'urgent') {
      updateBreakSuggestion();
    }
  }, [warningLevel, updateBreakSuggestion]);

  // Also check periodically (every 60s when driving)
  useEffect(() => {
    if (!shiftActive) return;
    const interval = setInterval(() => {
      if (isDrivingRef.current) {
        updateBreakSuggestion();
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [shiftActive, updateBreakSuggestion]);

  // ─── Manual Break Logging ───
  const logManualBreak = useCallback((durationMinutes: number) => {
    const now = Date.now();
    const breakDurationMs = durationMinutes * 60 * 1000;

    breakSegmentsRef.current.push({
      startTime: now - breakDurationMs,
      endTime: now,
      duration: breakDurationMs,
      isValid: breakDurationMs >= MIN_VALID_BREAK_MS,
      isFull: breakDurationMs >= FULL_BREAK_MS,
    });

    if (breakDurationMs >= FULL_BREAK_MS) {
      continuousDrivingMsRef.current = 0;
      accumulatedBreakMsRef.current = 0;
      splitBreakFirstPartRef.current = false;
      setContinuousDrivingMs(0);
    }

    setBreakSegments([...breakSegmentsRef.current]);
    saveComplianceData();
    console.log(`📝 Manual break logged: ${durationMinutes} min`);
  }, [saveComplianceData]);

  // ─── Use Extended Day ───
  const useExtendedDay = useCallback(() => {
    if (extendedDaysThisWeekRef.current >= 2) {
      return false; // Already used both
    }
    extendedDaysThisWeekRef.current += 1;
    console.log(`📊 Extended day used (${extendedDaysThisWeekRef.current}/2 this week)`);
    return true;
  }, []);

  // ─── "Still Driving?" Prompt Responses ───
  const confirmStillDriving = useCallback(() => {
    // Driver says: "Yes, I'm in traffic / still driving"
    driverConfirmedTrafficRef.current = true;
    setShowStillDrivingPrompt(false);
    // Go back to driving state so time counts
    activityStateRef.current = 'driving';
    setActivityState('driving');
    isDrivingRef.current = true;
    console.log('🚏 Driver confirmed: still driving (traffic/bus stop)');
  }, []);

  const confirmOnBreak = useCallback(() => {
    // Driver says: "No, I'm on a break"
    driverConfirmedTrafficRef.current = false;
    setShowStillDrivingPrompt(false);
    const now = Date.now();

    // Force transition to on_break
    activityStateRef.current = 'on_break';
    setActivityState('on_break');
    isDrivingRef.current = false;

    // Close driving segment retroactively to when we stopped
    const stopTime = stationaryStartRef.current || now;
    const lastDriving = drivingSegmentsRef.current[drivingSegmentsRef.current.length - 1];
    if (lastDriving && lastDriving.endTime === null) {
      lastDriving.endTime = stopTime;
    }

    // Open break segment
    if (!breakStartTimeRef.current) {
      breakStartTimeRef.current = stopTime;
      breakSegmentsRef.current.push({
        startTime: stopTime,
        endTime: null,
        duration: now - stopTime,
        isValid: false,
        isFull: false,
      });
    }

    // Reset driving confirmation
    drivingConfirmedRef.current = false;
    consecutiveAboveThresholdRef.current = 0;
    sustainedStartLocationRef.current = null;
    console.log('⏸️ Driver confirmed: on break');
  }, []);

  // ─── Get Compliance Status ───
  const getComplianceStatus = useCallback((): ComplianceStatus => {
    const dailyLimit = extendedDaysThisWeekRef.current < 2 ? MAX_DAILY_EXTENDED_MS : MAX_DAILY_DRIVING_MS;
    return {
      shiftActive,
      shiftStartTime,
      activityState,
      continuousDrivingMs: continuousDrivingMsRef.current,
      dailyDrivingMs: dailyDrivingMsRef.current,
      weeklyDrivingMs,
      biweeklyDrivingMs,
      currentBreakMs,
      accumulatedBreakMs: accumulatedBreakMsRef.current,
      splitBreakFirstPart: splitBreakFirstPartRef.current,
      dailyLimitMs: dailyLimit,
      extendedDaysThisWeek: extendedDaysThisWeekRef.current,
      reducedRestsThisWeek: reducedRestsThisWeekRef.current,
      warningLevel,
      warningMessage,
      timeUntilBreakRequired,
      timeUntilDailyLimit,
      suggestedRestStop,
      nearbyRestStops,
    };
  }, [shiftActive, shiftStartTime, weeklyDrivingMs, biweeklyDrivingMs, currentBreakMs,
      warningLevel, warningMessage, timeUntilBreakRequired, timeUntilDailyLimit,
      suggestedRestStop, nearbyRestStops]);

  return {
    // State
    shiftActive,
    shiftStartTime,
    activityState,
    showStillDrivingPrompt,
    continuousDrivingMs,
    dailyDrivingMs,
    weeklyDrivingMs,
    biweeklyDrivingMs,
    currentBreakMs,
    accumulatedBreakMs,
    timeUntilBreakRequired,
    timeUntilDailyLimit,
    warningLevel,
    warningMessage,
    suggestedRestStop,
    nearbyRestStops,
    drivingSegments,
    breakSegments,
    showCompliancePanel,
    showComplianceDetail,
    showEndShiftConfirm,

    // Actions
    startShift,
    endShift,
    logManualBreak,
    useExtendedDay,
    confirmStillDriving,
    confirmOnBreak,
    getComplianceStatus,
    searchNearbyRestStops,
    setShowCompliancePanel,
    setShowComplianceDetail,
    setShowEndShiftConfirm,
  };
};

// ─── Utility ───
export const formatTime = (ms: number): string => {
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
  return `${minutes}m`;
};

export const formatTimeShort = (ms: number): string => {
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${minutes.toString().padStart(2, '0')}`;
};
