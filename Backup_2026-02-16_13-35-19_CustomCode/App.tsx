console.log("=== APP.TSX IS RUNNING - DEBUG MARKER ===");
// Debug: Log hazards after loading
import { useEffect } from 'react';
  // Debug: Log hazards whenever they change
  useEffect(() => {
    if (hazards && hazards.length > 0) {
      console.log('[App] Hazards loaded:', hazards);
    } else {
      console.log('[App] Hazards empty or not loaded');
    }
  }, [hazards]);
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, Dimensions, TouchableOpacity, TextInput, Modal, ScrollView, Alert, Animated, Image, PanResponder } from 'react-native';
import { useState, useEffect, useRef } from 'react';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import * as Audio from 'expo-av';
import * as SplashScreen from 'expo-splash-screen';
import * as NavigationBar from 'expo-navigation-bar';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path, G, Rect } from 'react-native-svg';
import './i18n';

// Keep the splash screen visible while we load
SplashScreen.preventAutoHideAsync();

const { width, height } = Dimensions.get('window');

// Custom dark map style
// TomTom-inspired professional truck navigation dark theme
const darkMapStyle = [
  // Base map
  { elementType: "geometry", stylers: [{ color: "#1a1a2e" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  
  // Text styling - bright for navigation clarity
  { elementType: "labels.text.fill", stylers: [{ color: "#e0e0e0" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1a1a2e" }, { weight: 2 }] },
  
  // Administrative boundaries
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#404766" }, { weight: 0.5 }] },
  { featureType: "administrative", elementType: "labels.text.fill", stylers: [{ color: "#b0b0d0" }] },
  { featureType: "administrative.country", elementType: "labels.text.fill", stylers: [{ color: "#d0d0e0" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#c0d0e8" }] },
  
  // Points of Interest
  { featureType: "poi", stylers: [{ visibility: "simplified" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#8090b0" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#1f2135" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#587090" }] },
  
  // Roads - high contrast for navigation
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#2d3d5c" }] },
  { featureType: "road", elementType: "labels.text", stylers: [{ visibility: "on" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#c0d0e8" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#3d4d7c" }, { weight: 1.5 }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#d0d8e8" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#4d5d8c" }, { weight: 2 }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#ffd700" }, { weight: 0.8 }] },
  { featureType: "road.highway.controlled_access", elementType: "geometry", stylers: [{ color: "#556d9d" }, { weight: 2.2 }] },
  { featureType: "road.local", elementType: "geometry", stylers: [{ color: "#252d45" }] },
  { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#909ab8" }] },
  
  // Transit
  { featureType: "transit", elementType: "labels.text.fill", stylers: [{ color: "#8090b0" }] },
  
  // Water - dark blue
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0a1428" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#506080" }] }
];

// Professional SVG marker components using proper Svg elements
// These render correctly inside react-native-maps Marker components

// Navigation arrow marker - load custom navigation arrow PNG
const NavigationArrowMarker = () => {
  const [imageLoaded, setImageLoaded] = useState(false);
  
  return (
    <View style={{
      width: 56,
      height: 56,
      justifyContent: 'center',
      alignItems: 'center',
    }}>
      {/* Load custom navigation arrow PNG */}
      <Image
        source={require('./assets/NavigationArrow_Bus.png')}
        style={{
          width: 56,
          height: 56,
          resizeMode: 'contain',
        }}
        onLoad={() => setImageLoaded(true)}
        onError={() => {
          console.warn('Could not load NavigationArrow.png, using fallback');
          setImageLoaded(false);
        }}
      />
      
      {/* Fallback: Show yellow arrow if image failed */}
      {!imageLoaded && (
        <View style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: '#FFC107',
          borderWidth: 2,
          borderColor: '#333333',
          justifyContent: 'center',
          alignItems: 'center',
        }}>
          <Text style={{ fontSize: 28, color: '#333333', fontWeight: 'bold' }}>⬆</Text>
        </View>
      )}
    </View>
  );
};

// Bus stop marker - custom image
const BusStopMarker = () => {
  const [imageLoaded, setImageLoaded] = useState(false);
  
  return (
    <View style={{ justifyContent: 'center', alignItems: 'center' }}>
      <Image
        source={require('./assets/BusStopMarker.png')}
        style={{
          width: 72,
          height: 72,
          resizeMode: 'contain',
        }}
        onLoad={() => setImageLoaded(true)}
        onError={() => {
          console.warn('Could not load BusStopMarker.png, using fallback');
          setImageLoaded(false);
        }}
      />
      
      {/* Fallback to emoji if image failed */}
      {!imageLoaded && (
        <Text style={{ fontSize: 36 }}>🚌</Text>
      )}
    </View>
  );
};

// TomTom API Key
const TOMTOM_API_KEY = 'L6ZN5CVCs5Mni6HgwXUTyWzwo2B1tINM';

// Hazard Reporting API Server (deployed on Render)
const HAZARD_API_URL = 'https://busgps.onrender.com';

// Predefined destinations for quick selection
const QUICK_DESTINATIONS = [
  { id: '1', nameKey: 'navigation.quickDestinations.cityCenterBusStation', lat: 51.5074, lng: -0.1278 },
  { id: '2', nameKey: 'navigation.quickDestinations.airportTerminal', lat: 51.4700, lng: -0.4543 },
  { id: '3', nameKey: 'navigation.quickDestinations.universityCampus', lat: 51.5246, lng: -0.1340 },
  { id: '4', nameKey: 'navigation.quickDestinations.shoppingMall', lat: 51.5155, lng: -0.1419 },
  { id: '5', nameKey: 'navigation.quickDestinations.hospital', lat: 51.5290, lng: -0.1255 },
];

const SEARCH_CATEGORIES = [
  { id: 'restaurants', labelKey: 'navigation.categories.restaurants', query: 'restaurants' },
  { id: 'shops', labelKey: 'navigation.categories.shops', query: 'shops' },
  { id: 'cafes', labelKey: 'navigation.categories.cafes', query: 'cafes' },
  { id: 'airports', labelKey: 'navigation.categories.airports', query: 'airport' },
  { id: 'schools', labelKey: 'navigation.categories.schools', query: 'schools' },
  { id: 'hospitals', labelKey: 'navigation.categories.hospitals', query: 'hospital' },
  { id: 'fuel', labelKey: 'navigation.categories.fuel', query: 'fuel station' },
  { id: 'bus', labelKey: 'navigation.categories.busStops', query: 'bus station' },
  { id: 'train', labelKey: 'navigation.categories.train', query: 'train station' },
  { id: 'landmarks', labelKey: 'navigation.categories.landmarks', query: 'landmark' },
];

interface SearchResult {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export default function App() {
  const { t, i18n } = useTranslation();
  
  const [appIsReady, setAppIsReady] = useState(false);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [speed, setSpeed] = useState(0);
  const [heading, setHeading] = useState(0);
  const [passengers, setPassengers] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [destination, setDestination] = useState<{ lat: number; lng: number; name: string } | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [showDestinationModal, setShowDestinationModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [routeCoordinates, setRouteCoordinates] = useState<{ latitude: number; longitude: number }[]>([]);
  const [rawRouteCoordinates, setRawRouteCoordinates] = useState<{ latitude: number; longitude: number }[]>([]);
  const [distance, setDistance] = useState<string>('');
  const [eta, setEta] = useState<string>('');
  const [isBusMode, setIsBusMode] = useState(false);
  const [useTraffic, setUseTraffic] = useState(true);
  const [enableSpeedWarning, setEnableSpeedWarning] = useState(true);
  const [enableSpeedCameraAlert, setEnableSpeedCameraAlert] = useState(true);
  const [enableSpeedWarningSound, setEnableSpeedWarningSound] = useState(true);
  const [speedUnit, setSpeedUnit] = useState<'kph' | 'mph'>('kph');
  const [seatCapacity, setSeatCapacity] = useState('50');
  const [showTransit] = useState(true); // Always on - Google Maps handles natively
  
  // Convert speed based on unit preference
  const convertSpeed = (kmh: number): number => {
    return speedUnit === 'mph' ? kmh * 0.621371 : kmh;
  };
  
  const getSpeedUnitLabel = (): string => {
    return speedUnit === 'mph' ? 'mph' : 'kph';
  };

  const seatCapacityValue = Math.max(parseInt(seatCapacity, 10) || 0, 0);
  const isOverCapacity = seatCapacityValue > 0 && passengers > seatCapacityValue;
  const passengerDisplay = seatCapacityValue > 0
    ? `${passengers}/${seatCapacityValue}`
    : `${passengers}`;
  
  // AI Break Planning System
  const [drivingTimeMs, setDrivingTimeMs] = useState(0);
  const [breakTimeMs, setBreakTimeMs] = useState(0);
  const [lastBreakTime, setLastBreakTime] = useState<number>(Date.now());
  const [breakHistory, setBreakHistory] = useState<Array<{startTime: number; duration: number}>>([]);
  const [showBreakAlert, setShowBreakAlert] = useState(false);
  const [nextRestStops, setNextRestStops] = useState<any[]>([]);
  const [nearbyStopsMode, setNearbyStopsMode] = useState<'rest' | 'parking' | null>(null);
  const [breakAlertStage, setBreakAlertStage] = useState<'warning' | 'urgent' | null>(null);
  const [plannedBreakStop, setPlannedBreakStop] = useState<{latitude: number; longitude: number; name: string; timeToBreak: number; progressPercent: number} | null>(null);
  const [plannedBreakStop2, setPlannedBreakStop2] = useState<{latitude: number; longitude: number; name: string; timeToBreak: number; progressPercent: number} | null>(null); // Second stop for split break
  const [breakStopSearchProgress, setBreakStopSearchProgress] = useState(0);
  const [showBreakConfirmModal, setShowBreakConfirmModal] = useState(false);
  const [showBreakPreferenceModal, setShowBreakPreferenceModal] = useState(false);
  const [breakPreference, setBreakPreference] = useState<'single' | 'split' | 'manual' | null>(null); // single = 1x45min, split = 15min+30min, manual = plan own breaks
  const [restStopOptions, setRestStopOptions] = useState<Array<{ latitude: number; longitude: number; name: string; progressPercent: number }>>([]);
  const [restStopOptionsLoading, setRestStopOptionsLoading] = useState(false);
  const [selectedRestStopKey, setSelectedRestStopKey] = useState<string | null>(null);
  const [actualDrivingStartTime, setActualDrivingStartTime] = useState<number | null>(null);
  const [actualDrivingMinutes, setActualDrivingMinutes] = useState(0);
  const [lastSpeedWarningTime, setLastSpeedWarningTime] = useState(0); // Throttle sound warnings
  const soundRef = useRef<any>(null);
  const [busHeight, setBusHeight] = useState('4.1');
  const [busWeight, setBusWeight] = useState('18000');
  const [busWidth, setBusWidth] = useState('2.55');
  const [busLength, setBusLength] = useState('12');
  const [alternativeRoutes, setAlternativeRoutes] = useState<any[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [userHasPanned, setUserHasPanned] = useState(false);
  const [totalRouteDistance, setTotalRouteDistance] = useState(0); // in meters
  const [routeDurationMinutes, setRouteDurationMinutes] = useState(0);
  const [trafficSegments, setTrafficSegments] = useState<{ start: number; end: number }[]>([]); // traffic positions as % of route
  const [trafficCoordinateSegments, setTrafficCoordinateSegments] = useState<{ latitude: number; longitude: number }[][]>([]); // actual route coordinates for traffic areas
  const [totalTrafficDelay, setTotalTrafficDelay] = useState(0); // in seconds
  const [trafficAnimPulse, setTrafficAnimPulse] = useState(new Animated.Value(0.5)); // for pulsing effect
  const [roadRestrictions, setRoadRestrictions] = useState<any[]>([]); // Road restriction markers for bus mode
  const [currentRoadSpeedLimit, setCurrentRoadSpeedLimit] = useState(0); // Current road speed limit in km/h
  const [speedLimitSegments, setSpeedLimitSegments] = useState<{ start: number; end: number; limit: number }[]>([]); // Speed limit segments along route
  
  // Rerouting and GPS acquisition states
  const [isRerouting, setIsRerouting] = useState(false);
  const [isAcquiringGPS, setIsAcquiringGPS] = useState(true); // True during initial GPS lock
  const [lastRerouteTime, setLastRerouteTime] = useState(0); // Timestamp of last reroute to debounce
  
  // Route recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingCoordinates, setRecordingCoordinates] = useState<{ latitude: number; longitude: number }[]>([]);
  const [recordingBusStops, setRecordingBusStops] = useState<{ latitude: number; longitude: number; name: string; timestamp: number }[]>([]);
  const [recordingStartTime, setRecordingStartTime] = useState<number | null>(null);
  const [savedRoutes, setSavedRoutes] = useState<any[]>([]);
  const [showRouteList, setShowRouteList] = useState(false);
  const [showSaveRouteDialog, setShowSaveRouteDialog] = useState(false);
  const [newRouteName, setNewRouteName] = useState('');
  const [showBusStopNameModal, setShowBusStopNameModal] = useState(false);
  const [newBusStopName, setNewBusStopName] = useState('');
  
  // Route playback states (for preview mode)
  const [isPlayingRoute, setIsPlayingRoute] = useState(false);
  const [playbackCurrentIndex, setPlaybackCurrentIndex] = useState(0);
  const [playingRouteData, setPlayingRouteData] = useState<any | null>(null);
  const playbackIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const [loadedRecordedRoute, setLoadedRecordedRoute] = useState<any | null>(null);
  const [showLoadedRouteList, setShowLoadedRouteList] = useState(false);
  const [showMenuDrawer, setShowMenuDrawer] = useState(false);
  const [alertedBusStops, setAlertedBusStops] = useState<Set<number>>(new Set()); // Track which bus stops have been alerted about during playback
  
  // Real GPS navigation of recorded routes
  const [isNavigatingRecordedRoute, setIsNavigatingRecordedRoute] = useState(false);
  const [recordedRouteProgress, setRecordedRouteProgress] = useState(0); // Current index in recorded route
  const [navigatingToRouteStart, setNavigatingToRouteStart] = useState(false); // True when navigating TO start point
  const [currentStopIndex, setCurrentStopIndex] = useState(-1); // Which stop user is currently at/passed (-1 = before first stop)
  const [approachingStopIndex, setApproachingStopIndex] = useState<number | null>(null); // Next stop within approaching distance (200-300m)
  const [approachingStopDistance, setApproachingStopDistance] = useState<number | null>(null); // Distance to approaching stop in meters
  const [upcomingStopSoundPlayed, setUpcomingStopSoundPlayed] = useState<Set<number>>(new Set()); // Track which stops had alert sound played
  
  // Road hazard reporting states
  const [hazards, setHazards] = useState<any[]>([]);
  const [showReportHazardModal, setShowReportHazardModal] = useState(false);
  const [defectPhotoUri, setDefectPhotoUri] = useState<string | null>(null);
  const [preUsePhotoUris, setPreUsePhotoUris] = useState<string[]>([]);
  const [nearbyHazardToConfirm, setNearbyHazardToConfirm] = useState<any>(null);
  const confirmedHazardsRef = useRef<Set<string>>(new Set());
  
  // Bottom toolbar states
  const [toolbarExpanded, setToolbarExpanded] = useState(false);
  const toolbarHeight = useRef(new Animated.Value(0)).current; // 0 = collapsed, 1 = expanded
  const [showParkingModal, setShowParkingModal] = useState(false);
  const [parkingResults, setParkingResults] = useState<any[]>([]);
  const [selectedParkingSpot, setSelectedParkingSpot] = useState<any>(null);
  const [showParkingPreview, setShowParkingPreview] = useState(false);
  const [showPreUseModal, setShowPreUseModal] = useState(false);
  const [showStartShiftModal, setShowStartShiftModal] = useState(false);
  const [lastPreUseCheckAt, setLastPreUseCheckAt] = useState<number | null>(null);
  const [preUseResponses, setPreUseResponses] = useState<{ [key: string]: 'ok' | 'defect' | null }>({
    brakes: null,
    lights: null,
    tires: null,
    safety: null,
  });
  const [searchRadius, setSearchRadius] = useState<{parking: number, rest: number, petrol: number}>({
    parking: 10000,
    rest: 50000,
    petrol: 20000
  });
  const [searchType, setSearchType] = useState<'parking' | 'rest' | 'petrol'>('parking');
  
  const lastHazardFetchRef = useRef(0);
  const hazardFetchCooldownMs = 30000;
  const hazardBackoffMsRef = useRef(0);
  const hasLoadedHazardsRef = useRef(false);
  
  const mapRef = useRef<MapView>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const panTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastHeadingRef = useRef<number | null>(null);
  const lastHeadingUpdateRef = useRef(0);
  const breakReminderStateRef = useRef({ lastHourNotified: 0, halfwayNotified: false });
  const toolbarHeightValue = useRef(0);
  const lastBusModeRef = useRef(isBusMode);
  
  // GPS Kalman Filter State - for smooth location tracking
  const kalmanStateRef = useRef({
    lat: 0,
    lon: 0,
    accuracy: 1000, // meters
    // Kalman filter parameters
    P: [[1, 0], [0, 1]], // Covariance matrix
    R: [[100, 0], [0, 100]], // Measurement noise
    Q: [[0.001, 0], [0, 0.001]], // Process noise
  });
  
  // Last valid location for velocity checking
  const lastValidLocationRef = useRef<{ lat: number; lon: number; timestamp: number } | null>(null);
  
  // Accumulated raw readings for averaging
  const locationReadingsBufferRef = useRef<Array<{ lat: number; lon: number; accuracy: number; heading: number; speed: number; timestamp: number }>>([]);
  
  // Track if we've applied initial snap-to-road
  const hasSnappedToRoadRef = useRef(false);

  // PanResponder for toolbar drag/swipe
  const toolbarPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderGrant: () => {
        toolbarHeight.stopAnimation((value) => {
          toolbarHeightValue.current = value;
        });
      },
      onPanResponderMove: (_, gestureState) => {
        const newValue = toolbarHeightValue.current - (gestureState.dy / 200);
        toolbarHeight.setValue(Math.max(0, Math.min(1, newValue)));
      },
      onPanResponderRelease: (_, gestureState) => {
        toolbarHeight.stopAnimation((value) => {
          toolbarHeightValue.current = value;
        });
        
        // Snap to collapsed or expanded based on position and velocity
        if (gestureState.vy < -0.5 || (gestureState.vy <= 0 && toolbarHeightValue.current > 0.5)) {
          // Snap to expanded
          setToolbarExpanded(true);
          Animated.spring(toolbarHeight, {
            toValue: 1,
            useNativeDriver: false,
            tension: 50,
            friction: 8,
          }).start(() => {
            toolbarHeightValue.current = 1;
          });
        } else {
          // Snap to collapsed
          setToolbarExpanded(false);
          Animated.spring(toolbarHeight, {
            toValue: 0,
            useNativeDriver: false,
            tension: 50,
            friction: 8,
          }).start(() => {
            toolbarHeightValue.current = 0;
          });
        }
      },
    })
  ).current;

  // Splash screen display control - show for 3 seconds
  useEffect(() => {
    async function prepare() {
      try {
        // Artificially delay for 3 seconds to show splash screen
        await new Promise(resolve => setTimeout(resolve, 3000));
      } catch (e) {
        console.warn(e);
      } finally {
        setAppIsReady(true);
      }
    }

    prepare();
  }, []);

  useEffect(() => {
    if (appIsReady) {
      SplashScreen.hideAsync();
    }
  }, [appIsReady]);

  useEffect(() => {
    const hideSystemNav = async () => {
      try {
        await NavigationBar.setVisibilityAsync('hidden');
        await NavigationBar.setBehaviorAsync('overlay-swipe');
      } catch (error) {
        console.warn('Failed to hide system navigation bar:', error);
      }
    };

    hideSystemNav();
  }, []);

  useEffect(() => {
    if (!lastBusModeRef.current && isBusMode) {
      setShowStartShiftModal(true);
    }
    lastBusModeRef.current = isBusMode;
  }, [isBusMode]);

  const getLastPreUseCheckLabel = () => {
    if (!lastPreUseCheckAt) return t('preUseChecks.lastCheckNever') || 'Last check: not completed';
    const time = new Date(lastPreUseCheckAt).toLocaleString();
    return t('preUseChecks.lastCheckAt', { time }) || `Last check: ${time}`;
  };

  const setPreUseResponse = (key: string, value: 'ok' | 'defect') => {
    setPreUseResponses((prev) => ({ ...prev, [key]: value }));
  };

  const allPreUseAnswered = Object.values(preUseResponses).every((value) => value !== null);

  // Auto-reset pan flag during navigation after 8 seconds of no interaction
  useEffect(() => {
    if (userHasPanned && isNavigating) {
      if (panTimeoutRef.current) {
        clearTimeout(panTimeoutRef.current);
      }
      panTimeoutRef.current = setTimeout(() => {
        setUserHasPanned(false);
        // Smoothly animate back to navigation view
        if (location && mapRef.current) {
          const cameraConfig = getNavigationCamera(
            location.coords.latitude,
            location.coords.longitude,
            location.coords.heading || 0
          );
          mapRef.current.animateCamera(cameraConfig, { duration: 1000 });
        }
      }, 8000); // 8 seconds - balanced for quick return without being annoying
    }
    return () => {
      if (panTimeoutRef.current) {
        clearTimeout(panTimeoutRef.current);
      }
    };
  }, [userHasPanned, isNavigating]);

  // Speed warning monitoring and limit tracking
  useEffect(() => {
    if (!location || !isNavigating) return;

    const speedKmh = (location.coords.speed ?? 0) * 3.6; // Convert m/s to km/h
    
    // Update current road speed limit based on route progress
    if (speedLimitSegments.length > 0) {
      const progress = calculateRouteProgress();
      const newLimit = getCurrentSpeedLimit(speedLimitSegments, progress);
      setCurrentRoadSpeedLimit(newLimit);
    }
    
    // Show speed warning if enabled
    if (enableSpeedWarning && currentRoadSpeedLimit > 0) {
      if (speedKmh > currentRoadSpeedLimit) {
        console.warn(`Speed Warning: Exceeding limit! Current: ${speedKmh.toFixed(0)} km/h, Limit: ${currentRoadSpeedLimit} km/h`);
      }
    }
  }, [location, enableSpeedWarning, isNavigating, speedLimitSegments]);

  // Overspeed warning sound using expo-av
  useEffect(() => {
    if (!enableSpeedWarningSound || !location || !isNavigating || currentRoadSpeedLimit <= 0) return;

    const speedKmh = (location.coords.speed ?? 0) * 3.6; // Convert m/s to km/h
    const overspeedAmount = speedKmh - currentRoadSpeedLimit;

    // Play warning if overspeed by 5+ km/h
    if (overspeedAmount >= 5) {
      const now = Date.now();
      // Throttle sound to play at most every 2 seconds
      if (now - lastSpeedWarningTime > 2000) {
        playSpeedWarningBeep();
        setLastSpeedWarningTime(now);
      }
    }
  }, [location, enableSpeedWarningSound, isNavigating, currentRoadSpeedLimit, lastSpeedWarningTime]);

  // Play beep sound for overspeed warning
  const playSpeedWarningBeep = async () => {
    try {
      const currentSpeed = location?.coords.speed ?? 0;
      console.warn(`🚨 OVERSPEED WARNING! Current: ${(currentSpeed * 3.6).toFixed(0)} km/h, Limit: ${currentRoadSpeedLimit} km/h`);
      
      // Create a simple beep sound data (sine wave at 1000Hz)
      const beepUri = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAAB9AAACABAAZGF0YQIAAAAAAA==';
      
      if (soundRef.current) {
        try {
          await soundRef.current.unloadAsync();
        } catch (e) {
          // Ignore unload errors
        }
      }
      
      // Use require to access the Audio module dynamically
      const { Sound } = require('expo-av');
      const sound = new Sound();
      await sound.loadAsync({ uri: beepUri });
      await sound.playAsync();
      soundRef.current = sound;
      
      // Clean up after sound plays
      setTimeout(() => {
        try {
          sound.unloadAsync();
          soundRef.current = null;
        } catch (e) {
          // Ignore cleanup errors
        }
      }, 500);
    } catch (error) {
      console.warn('Could not play warning sound:', error);
    }
  };

  // Play approaching bus stop alert sound (triple beep)
  const playApproachingStopSound = async () => {
    try {
      console.log('🚏 Playing approaching stop alert sound');
      
      // Create a beep sound (uses same pattern as overspeed)
      const beepUri = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAAB9AAACABAAZGF0YQIAAAAAAA==';
      
      const { Sound } = require('expo-av');
      const sound = new Sound();
      await sound.loadAsync({ uri: beepUri });
      
      // Play sound with higher volume
      await sound.setVolumeAsync(0.8);
      await sound.playAsync();
      
      // Clean up after sound plays
      setTimeout(() => {
        try {
          sound.unloadAsync();
        } catch (e) {
          // Ignore cleanup errors
        }
      }, 800);
    } catch (error) {
      console.warn('Could not play approaching stop sound:', error);
    }
  };

  // Speed camera alert simulation (in real world, this would come from a database)
  useEffect(() => {
    if (!enableSpeedCameraAlert || !location || !isNavigating) return;

    // Simulated speed camera locations (latitude, longitude, radius in km)
    const speedCameras = [
      { lat: 51.5074, lng: -0.1278, radius: 0.5 },
      { lat: 51.5246, lng: -0.1340, radius: 0.5 },
      { lat: 51.4700, lng: -0.4543, radius: 0.5 },
    ];

    const userLat = location.coords.latitude;
    const userLng = location.coords.longitude;

    for (const camera of speedCameras) {
      const distance = calculateDistance(userLat, userLng, camera.lat, camera.lng);
      
      // Alert if within 1 km
      if (distance < 1 && distance > 0.2) {
        console.warn(`Speed Camera Alert: Speed camera ahead! ${(distance * 1000).toFixed(0)}m away`);
        // Could show a toast notification or banner here
      }
    }
  }, [location, enableSpeedCameraAlert, isNavigating]);

  // Animate traffic warning lines with pulsing glow effect
  useEffect(() => {
    if (trafficCoordinateSegments.length > 0) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(trafficAnimPulse, {
            toValue: 1,
            duration: 800,
            useNativeDriver: false,
          }),
          Animated.timing(trafficAnimPulse, {
            toValue: 0.5,
            duration: 800,
            useNativeDriver: false,
          }),
        ])
      ).start();
    }
  }, [trafficCoordinateSegments]);

  // Load saved routes from AsyncStorage on app start
  useEffect(() => {
    loadSavedRoutes();
  }, []);

  // Update recording with new GPS coordinates
  useEffect(() => {
    if (isRecording && location) {
      setRecordingCoordinates(prev => [...prev, {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      }]);
    }
  }, [isRecording, location]);

  // Cleanup sound effect on unmount
  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  // Geocoding search using TomTom Search API
  const searchPlaces = async (query: string) => {
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    
    try {
      // Global search - removed proximity limitation to search worldwide
      // Support addresses, postcodes, POIs, businesses
      // Use Reverse Geocode API for postcodes and structured addresses
      let url: string;
      
      // Check if query looks like a postcode (UK postcodes like SW1A 1AA, or European format)
      const postcodePattern = /^[A-Z]{1,2}\d{1,2}\s?\d[A-Z]{2}$|^\d{4,5}\s?[A-Z]{2}|^\d{5}(-\d{4})?$/i;
      
      if (postcodePattern.test(query.trim())) {
        // Try postcode-specific search
        url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(query)}.json?key=${TOMTOM_API_KEY}&limit=20&typeahead=true&language=en-GB&idxSet=POI,Address,Str`;
      } else {
        // Global fuzzy search - no proximity limit
        url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(query)}.json?key=${TOMTOM_API_KEY}&limit=20&typeahead=true&language=en-GB`;
      }
      
      console.log('Searching globally for:', query);
      const response = await fetch(url);
      const data = await response.json();

      if (data.results && data.results.length > 0) {
        const results: SearchResult[] = data.results.map((result: any, index: number) => ({
          id: `search-${index}`,
          name: result.poi?.name || result.address?.freeformAddress || result.address?.municipality || 'Unknown',
          address: result.address?.freeformAddress || result.address?.countrySubdivision || '',
          lat: result.position.lat,
          lng: result.position.lon,
        }));

        // If user location is available, sort by closest; otherwise keep API order
        const sortedResults = location
          ? results.sort((a, b) => {
              const distA = calculateDistance(
                location.coords.latitude,
                location.coords.longitude,
                a.lat,
                a.lng
              );
              const distB = calculateDistance(
                location.coords.latitude,
                location.coords.longitude,
                b.lat,
                b.lng
              );
              return distA - distB;
            })
          : results;

        setSearchResults(sortedResults);
      } else {
        setSearchResults([]);
      }
    } catch (error) {
      console.error('Search error:', error);
      Alert.alert(t('alerts.error'), 'Could not search for locations. Please try again.');
    } finally {
      setIsSearching(false);
    }
  };

  // Debounced search effect
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (searchQuery.length >= 3) {
      searchTimeoutRef.current = setTimeout(() => {
        searchPlaces(searchQuery);
      }, 500); // Wait 500ms after user stops typing
    } else {
      setSearchResults([]);
    }

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery]);

  // Refetch route when mode or traffic toggle changes (only if navigating, not during preview)
  useEffect(() => {
    if (location && destination && isNavigating) {
      fetchRoute(location.coords.latitude, location.coords.longitude, destination.lat, destination.lng);
    }
  }, [isBusMode, useTraffic, busHeight, busWeight, busWidth, busLength]);

  // Simplify polyline coordinates to reduce dot appearance
  const simplifyRoute = (coordinates: { latitude: number; longitude: number }[], tolerance: number = 0.0001) => {
    if (coordinates.length <= 2) return coordinates;

    // Ramer-Douglas-Peucker algorithm for polyline simplification
    const getDistance = (point: any, lineStart: any, lineEnd: any) => {
      const x = lineStart.longitude;
      const y = lineStart.latitude;
      const px = lineEnd.longitude;
      const py = lineEnd.latitude;
      const dx = px - x;
      const dy = py - y;
      const distance = Math.abs(dy * point.longitude - dx * point.latitude + px * y - py * x) / Math.sqrt(dx * dx + dy * dy);
      return distance;
    };

    const simplifyDP = (points: any[], tol: number): any[] => {
      if (points.length < 3) return points;

      let maxDist = 0;
      let maxIndex = 0;

      for (let i = 1; i < points.length - 1; i++) {
        const dist = getDistance(points[i], points[0], points[points.length - 1]);
        if (dist > maxDist) {
          maxDist = dist;
          maxIndex = i;
        }
      }

      if (maxDist > tol) {
        const left: any[] = simplifyDP(points.slice(0, maxIndex + 1), tol);
        const right: any[] = simplifyDP(points.slice(maxIndex), tol);
        return [...left.slice(0, -1), ...right];
      } else {
        return [points[0], points[points.length - 1]];
      }
    };

    return simplifyDP(coordinates, tolerance);
  };

  // Extract traffic coordinate segments from route
  const getTrafficCoordinateSegments = (coords: { latitude: number; longitude: number }[], trafficSegs: { start: number; end: number }[]) => {
    if (coords.length < 2 || trafficSegs.length === 0) return [];
    
    const segments: { latitude: number; longitude: number }[][] = [];
    
    trafficSegs.forEach((seg) => {
      const startIdx = Math.floor((seg.start / 100) * coords.length);
      const endIdx = Math.floor((seg.end / 100) * coords.length);
      const segmentCoords = coords.slice(startIdx, endIdx + 1);
      if (segmentCoords.length > 1) {
        segments.push(segmentCoords);
      }
    });
    
    return segments;
  };

  // Extract road restrictions from route and create markers
  const extractRoadRestrictions = (route: any, routeCoords: { latitude: number; longitude: number }[]) => {
    const restrictions: any[] = [];

    if (!route || !route.legs || !Array.isArray(route.legs)) {
      return restrictions;
    }

    for (let legIdx = 0; legIdx < route.legs.length; legIdx++) {
      const leg = route.legs[legIdx];
      
      if (!leg.guidance || !Array.isArray(leg.guidance)) continue;

      for (let guideIdx = 0; guideIdx < leg.guidance.length; guideIdx++) {
        const guidance = leg.guidance[guideIdx];
        const instruction = (guidance.instruction || '').toLowerCase();
        
        // Check for restrictions in the instruction text
        const restrictions_list = [];
        
        if (instruction.includes('height limit')) {
          const heightMatch = instruction.match(/height\s+limit[:\s]+([0-9.]+)\s*(m|meter|feet|ft)?/i);
          if (heightMatch) {
            restrictions_list.push(`Height: ${heightMatch[1]}${heightMatch[2] || 'm'}`);
          }
        }
        
        if (instruction.includes('weight limit')) {
          const weightMatch = instruction.match(/weight\s+limit[:\s]+([0-9.]+)\s*(kg|tone|ton|t)?/i);
          if (weightMatch) {
            restrictions_list.push(`Weight: ${weightMatch[1]}${weightMatch[2] || 'kg'}`);
          }
        }
        
        if (instruction.includes('width limit')) {
          const widthMatch = instruction.match(/width\s+limit[:\s]+([0-9.]+)\s*(m|meter|feet|ft)?/i);
          if (widthMatch) {
            restrictions_list.push(`Width: ${widthMatch[1]}${widthMatch[2] || 'm'}`);
          }
        }

        if (instruction.includes('clearance')) {
          restrictions_list.push('⚠️ Clearance Issue');
        }

        if (instruction.includes('toll')) {
          restrictions_list.push('🛑 Toll Road');
        }

        // If we found restrictions, get the coordinate for this guidance point
        if (restrictions_list.length > 0 && guidance.points && guidance.points.length > 0) {
          const pointIdx = guidance.points[0]; // First point of this guidance
          if (pointIdx < routeCoords.length) {
            const coord = routeCoords[pointIdx];
            restrictions.push({
              id: `restrict-${legIdx}-${guideIdx}`,
              latitude: coord.latitude,
              longitude: coord.longitude,
              restrictions: restrictions_list,
              instruction: instruction.substring(0, 50) + '...',
            });
          }
        }
      }
    }

    return restrictions;
  };

  // Extract speed limits from route guidance
  const extractSpeedLimits = (route: any, routeCoords: { latitude: number; longitude: number }[]) => {
    const speedLimits: { start: number; end: number; limit: number }[] = [];

    if (!route || !route.legs || !Array.isArray(route.legs)) {
      return speedLimits;
    }

    for (let legIdx = 0; legIdx < route.legs.length; legIdx++) {
      const leg = route.legs[legIdx];
      
      if (!leg.guidance || !Array.isArray(leg.guidance)) continue;

      for (let guideIdx = 0; guideIdx < leg.guidance.length; guideIdx++) {
        const guidance = leg.guidance[guideIdx];
        const instruction = (guidance.instruction || '').toLowerCase();
        
        // Extract speed limit from instruction text
        // Look for patterns like "50 km/h", "Speed limit 50", etc.
        const speedLimitMatch = instruction.match(/(?:speed\s+limit|limit|maximum\s+speed)[:\s]+(\d+)\s*(?:km\/h|kph|mph)?/i);
        
        if (speedLimitMatch) {
          const speedLimit = parseInt(speedLimitMatch[1], 10);
          
          if (guidance.points && guidance.points.length > 0) {
            const startIdx = guidance.points[0];
            const endIdx = guidance.points[guidance.points.length - 1] || startIdx;
            
            // Convert coordinate indices to percentage of route
            const startPercent = (startIdx / routeCoords.length) * 100;
            const endPercent = (endIdx / routeCoords.length) * 100;
            
            speedLimits.push({
              start: startPercent,
              end: endPercent,
              limit: speedLimit,
            });
            
            console.log(`Speed limit segment: ${startPercent.toFixed(1)}% - ${endPercent.toFixed(1)}% = ${speedLimit} km/h`);
          }
        }
      }
    }

    return speedLimits;
  };

  // Get current speed limit based on route progress
  const getCurrentSpeedLimit = (roadLimits: { start: number; end: number; limit: number }[], progress: number) => {
    for (const segment of roadLimits) {
      if (progress >= segment.start && progress <= segment.end) {
        return segment.limit;
      }
    }
    // Default to 50 km/h for urban roads if no specific limit found
    return 50;
  };

  // Calculate current progress along the route
  const calculateRouteProgress = () => {
    if (!location || routeCoordinates.length < 2 || !isNavigating) return 0;
    
    const userLat = location.coords.latitude;
    const userLng = location.coords.longitude;
    
    // Find closest point on route
    let minDistance = Infinity;
    let closestIndex = 0;
    
    for (let i = 0; i < routeCoordinates.length; i++) {
      const dist = calculateDistance(
        userLat,
        userLng,
        routeCoordinates[i].latitude,
        routeCoordinates[i].longitude
      );
      if (dist < minDistance) {
        minDistance = dist;
        closestIndex = i;
      }
    }
    
    // Calculate distance traveled up to closest point
    let distanceTraveled = 0;
    for (let i = 0; i < closestIndex; i++) {
      distanceTraveled += calculateDistance(
        routeCoordinates[i].latitude,
        routeCoordinates[i].longitude,
        routeCoordinates[i + 1].latitude,
        routeCoordinates[i + 1].longitude
      );
    }
    
    // Calculate total route distance if not already set
    if (totalRouteDistance === 0 && routeCoordinates.length > 1) {
      let total = 0;
      for (let i = 0; i < routeCoordinates.length - 1; i++) {
        total += calculateDistance(
          routeCoordinates[i].latitude,
          routeCoordinates[i].longitude,
          routeCoordinates[i + 1].latitude,
          routeCoordinates[i + 1].longitude
        );
      }
      setTotalRouteDistance(total * 1000); // Convert to meters
      return (distanceTraveled / total) * 100;
    }
    
    return totalRouteDistance > 0 ? (distanceTraveled / (totalRouteDistance / 1000)) * 100 : 0;
  };

  // Calculate bearing (heading) from point A to B
  const calculateBearing = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const lat1Rad = lat1 * Math.PI / 180;
    const lat2Rad = lat2 * Math.PI / 180;
    
    const y = Math.sin(dLon) * Math.cos(lat2Rad);
    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
    
    let bearing = Math.atan2(y, x) * 180 / Math.PI;
    bearing = (bearing + 360) % 360;
    return bearing;
  };

  // Normalize angle difference to shortest path
  const normalizeAngleDiff = (angle: number): number => {
    let diff = angle;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    return diff;
  };

  // Calculate perpendicular distance from point to line segment AB
  const distanceToLineSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dAx = bx - ax;
    const dAy = by - ay;
    
    if (dAx === 0 && dAy === 0) {
      return Math.sqrt((px - ax) ** 2 + (py - ay) ** 2);
    }
    
    let t = ((px - ax) * dAx + (py - ay) * dAy) / (dAx * dAx + dAy * dAy);
    t = Math.max(0, Math.min(1, t));
    
    const closestX = ax + t * dAx;
    const closestY = ay + t * dAy;
    
    return Math.sqrt((px - closestX) ** 2 + (py - closestY) ** 2);
  };

  // TomTom to Google Maps coordinate offset correction (FINE-TUNED)
  // Uses minimal variable offsets based on location for fine-tuning
  const applyCoordinateOffsetCorrection = (lat: number, lon: number): { latitude: number; longitude: number } => {
    // Region-specific offsets - extremely subtle for nearly perfect road alignment
    let latOffset = 0;
    let lonOffset = 0;
    
    if (lon >= -10 && lon <= 40 && lat >= 35 && lat <= 72) {
      // Europe/UK region - ultra-subtle offset
      latOffset = 0.000009375 + (Math.sin(lon / 20) * 0.0000022);
      lonOffset = 0.0000131 + (Math.cos(lat / 20) * 0.0000038);
    } else if (lon >= -130 && lon <= -60 && lat >= 25 && lat <= 50) {
      // North America region
      latOffset = -0.000005625 - (Math.sin(lat / 15) * 0.0000022);
      lonOffset = -0.000009375 - (Math.cos(lon / 20) * 0.000003);
    } else {
      // Generic offset for other regions
      latOffset = 0.000005625 + (Math.sin(lon / 30) * 0.0000022);
      lonOffset = 0.000009375 + (Math.cos(lat / 30) * 0.000003);
    }
    
    return {
      latitude: lat + latOffset,
      longitude: lon + lonOffset,
    };
  };

  // Apply offset correction to a single coordinate
  const correctCoordinate = (coord: { latitude: number; longitude: number }): { latitude: number; longitude: number } => {
    return applyCoordinateOffsetCorrection(coord.latitude, coord.longitude);
  };

  // Apply offset correction to an array of coordinates (for routes)
  const correctCoordinates = (coords: { latitude: number; longitude: number }[]): { latitude: number; longitude: number }[] => {
    return coords.map(coord => correctCoordinate(coord));
  };

  // Find closest point on route to user position, considering heading alignment
  const snapToRoute = (userLat: number, userLon: number, userHeading: number, headingAccuracy: number): { lat: number; lon: number; onRoute: boolean; distance: number } | null => {
    if (!routeCoordinates || routeCoordinates.length < 2) {
      return null;
    }

    let closestPoint: { lat: number; lon: number; distance: number; segmentBearing: number; segmentIdx: number } | null = null;
    let closestDistance = Infinity;

    // Check each segment of the route
    for (let i = 0; i < routeCoordinates.length - 1; i++) {
      const segStart = routeCoordinates[i];
      const segEnd = routeCoordinates[i + 1];

      // Convert to meters for perpendicular distance calculation (approximate)
      const userLatM = userLat * 111320;
      const userLonM = userLon * Math.cos(userLat * Math.PI / 180) * 40075017 / 360;
      const startLatM = segStart.latitude * 111320;
      const startLonM = segStart.longitude * Math.cos(segStart.latitude * Math.PI / 180) * 40075017 / 360;
      const endLatM = segEnd.latitude * 111320;
      const endLonM = segEnd.longitude * Math.cos(segEnd.latitude * Math.PI / 180) * 40075017 / 360;

      const perpDist = distanceToLineSegment(userLatM, userLonM, startLatM, startLonM, endLatM, endLonM);

      // Convert back to km
      if (perpDist / 1000 < closestDistance) {
        closestDistance = perpDist / 1000;
        const segmentBearing = calculateBearing(segStart.latitude, segStart.longitude, segEnd.latitude, segEnd.longitude);
        
        closestPoint = {
          lat: segStart.latitude,
          lon: segStart.longitude,
          distance: closestDistance,
          segmentBearing: segmentBearing,
          segmentIdx: i,
        };
      }
    }

    if (!closestPoint) {
      return null;
    }

    // Check if user heading aligns with route direction (within 90 degrees)
    // This helps prevent snapping to parallel opposite roads
    const headingDiff = Math.abs(normalizeAngleDiff(userHeading - closestPoint.segmentBearing));
    const isHeadingValid = headingDiff < 90 || headingAccuracy > 30; // If heading accuracy is poor, snap anyway
    
    // Only snap if within reasonable distance from road (typically 30-50m)
    const snapThreshold = headingAccuracy > 25 ? 0.05 : 0.02; // km
    const shouldSnap = closestDistance < snapThreshold && (isHeadingValid || closestDistance < 0.01);

    return {
      lat: closestPoint.lat,
      lon: closestPoint.lon,
      onRoute: shouldSnap,
      distance: closestDistance,
    };
  };

  // Simple Kalman filter for location smoothing - reduces jitter
  const applyKalmanFilter = (measuredLat: number, measuredLon: number, accuracy: number) => {
    const state = kalmanStateRef.current;
    
    // Time update (predict) - assume constant velocity model
    const dt = 0.1; // time step in seconds
    const Q = state.Q;
    
    // Measurement update
    const R_val = Math.max(accuracy * accuracy, 25); // At least 25m^2 noise
    
    // Simple 1D Kalman for each dimension
    // K = P / (P + R)
    // x_new = x_old + K * (z - x_old)
    // P_new = (1 - K) * P
    
    const K_lat = state.P[0][0] / (state.P[0][0] + R_val);
    const K_lon = state.P[1][1] / (state.P[1][1] + R_val);
    
    state.lat = state.lat + K_lat * (measuredLat - state.lat);
    state.lon = state.lon + K_lon * (measuredLon - state.lon);
    
    state.P[0][0] = (1 - K_lat) * state.P[0][0] + Q[0][0];
    state.P[1][1] = (1 - K_lon) * state.P[1][1] + Q[1][1];
    
    state.accuracy = Math.sqrt((state.P[0][0] + state.P[1][1]) / 2) * 1000; // Convert to meters
  };

  // Filter location based on accuracy, velocity, and other factors
  const filterLocation = (newLocation: Location.LocationObject): { valid: boolean; processed: Location.LocationObject | null; snapPoint: { lat: number; lon: number } | null } => {
    const accuracy = newLocation.coords.accuracy || 100;
    
    // 1. Accuracy Filter - reject readings with accuracy > 50m (unless stationary)
    if (accuracy > 50 && newLocation.coords.speed && newLocation.coords.speed > 2) {
      console.log(`❌ Location rejected: Accuracy ${accuracy.toFixed(1)}m exceeds threshold while moving`);
      return { valid: false, processed: null, snapPoint: null };
    }

    // 2. Velocity Constraint - reject jumps that are too large
    if (lastValidLocationRef.current) {
      const timeDelta = (newLocation.timestamp - lastValidLocationRef.current.timestamp) / 1000; // seconds
      const speedMps = newLocation.coords.speed || 0;
      const maxAllowedJump = (speedMps * 1.5 + 10) * timeDelta; // Speed * time + 10m buffer
      
      const distance = calculateDistance(
        lastValidLocationRef.current.lat,
        lastValidLocationRef.current.lon,
        newLocation.coords.latitude,
        newLocation.coords.longitude
      ) * 1000; // Convert to meters
      
      if (distance > maxAllowedJump && speedMps < 50) { // 50 m/s = 180 km/h max
        console.log(`❌ Location rejected: Jump of ${distance.toFixed(0)}m exceeds max ${maxAllowedJump.toFixed(0)}m`);
        return { valid: false, processed: null, snapPoint: null };
      }
    }

    // 3. Apply Kalman filter smoothing
    applyKalmanFilter(newLocation.coords.latitude, newLocation.coords.longitude, accuracy);
    
    // Create a smoothed location object
    const smoothedLocation = {
      ...newLocation,
      coords: {
        ...newLocation.coords,
        latitude: kalmanStateRef.current.lat,
        longitude: kalmanStateRef.current.lon,
      },
    };
    
    // Update last valid location
    lastValidLocationRef.current = {
      lat: smoothedLocation.coords.latitude,
      lon: smoothedLocation.coords.longitude,
      timestamp: newLocation.timestamp,
    };

    // 4. Snap to route during navigation for parallel road detection
    let snapPoint = null;
    if (isNavigating && routeCoordinates.length > 0) {
      const userHeading = newLocation.coords.heading || 0;
      const headingAccuracy = 30; // Assume 30 degree heading accuracy
      
      const snappedPoint = snapToRoute(
        smoothedLocation.coords.latitude,
        smoothedLocation.coords.longitude,
        userHeading,
        headingAccuracy
      );
      
      if (snappedPoint && snappedPoint.onRoute && snappedPoint.distance < 0.03) {
        snapPoint = { lat: snappedPoint.lat, lon: snappedPoint.lon };
        console.log(`✅ Snapped to route: ${(snappedPoint.distance * 1000).toFixed(1)}m from road`);
      } else if (snappedPoint) {
        console.log(`⚠️ Near route but not snapping: dist=${(snappedPoint.distance * 1000).toFixed(1)}m, onRoute=${snappedPoint.onRoute}`);
      }
    }

    return { valid: true, processed: smoothedLocation, snapPoint };
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in km
  };

  // Check if route is suitable for buses by analyzing road restrictions
  const isBusSuitableRoute = (route: any): boolean => {
    if (!route || !route.legs || !Array.isArray(route.legs)) {
      return true; // Default to suitable if no data
    }

    // Normalize angle difference to -180 to 180 degrees
    const normalizeBearingDiff = (angle: number) => {
      let diff = angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      return Math.abs(diff);
    };

    // Check all sections of the route for restrictions
    for (let legIdx = 0; legIdx < route.legs.length; legIdx++) {
      const leg = route.legs[legIdx];
      if (!leg.summary) continue;

      // Check for toll roads
      if (leg.summary.hasTollRoads) {
        console.warn(`Leg ${legIdx}: Has toll roads`);
        return false;
      }

      // Check for ferries
      if (leg.summary.hasFerry) {
        console.warn(`Leg ${legIdx}: Has ferry`);
        return false;
      }

      // Check for unpaved roads
      if (leg.summary.hasUnpavedRoads) {
        console.warn(`Leg ${legIdx}: Has unpaved roads`);
        return false;
      }

      // Check guidance for explicit restriction mentions including one-way violations
      if (leg.guidance && Array.isArray(leg.guidance)) {
        for (let guideIdx = 0; guideIdx < leg.guidance.length; guideIdx++) {
          const guidance = leg.guidance[guideIdx];
          const instruction = (guidance.instruction || '').toLowerCase();
          if (
            instruction.includes('restricted') ||
            instruction.includes('toll') ||
            instruction.includes('ferry') ||
            instruction.includes('unpaved') ||
            instruction.includes('height limit') ||
            instruction.includes('weight limit') ||
            instruction.includes('wrong way') ||
            instruction.includes('one-way') ||
            instruction.includes('do not enter')
          ) {
            console.warn(`Leg ${legIdx}, Guidance ${guideIdx}: Restricted - "${instruction}"`);
            return false;
          }
        }
      }

      // Advanced one-way detection: Check if route doubles back on itself
      // This catches wrong-way one-way streets
      if (leg.points && leg.points.length > 10) {
        const calcBearing = (p1: any, p2: any) => {
          const dLng = (p2.longitude - p1.longitude) * Math.PI / 180;
          const lat1 = p1.latitude * Math.PI / 180;
          const lat2 = p2.latitude * Math.PI / 180;
          const y = Math.sin(dLng) * Math.cos(lat2);
          const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
          return Math.atan2(y, x);
        };

        // Sample route at multiple points to detect backtracking
        const samplePoints = Math.min(5, Math.floor(leg.points.length / 3));
        const bearings = [];
        
        for (let i = 0; i < samplePoints; i++) {
          const idx1 = Math.floor(i * (leg.points.length / samplePoints));
          const idx2 = Math.floor((i + 1) * (leg.points.length / samplePoints));
          if (idx2 < leg.points.length) {
            bearings.push(calcBearing(leg.points[idx1], leg.points[idx2]));
          }
        }

        // Check if any two consecutive bearings differ by > 90 degrees (backtracking)
        for (let i = 0; i < bearings.length - 1; i++) {
          const diff = normalizeBearingDiff(bearings[i + 1] - bearings[i]);
          if (diff > Math.PI / 2) { // 90 degrees
            console.warn(`Leg ${legIdx}: Potential one-way violation - bearing reversal detected (${(diff * 180 / Math.PI).toFixed(1)}°)`);
            return false;
          }
        }

        // Also check if overall direction from start to end makes sense
        const overallBearing = calcBearing(leg.points[0], leg.points[leg.points.length - 1]);
        const avgSegmentBearing = bearings.reduce((a, b) => a + b, 0) / bearings.length;
        const overallDiff = normalizeBearingDiff(overallBearing - avgSegmentBearing);
        if (overallDiff > (Math.PI * 2 / 3)) { // 120 degrees deviation suggests wrong way
          console.warn(`Leg ${legIdx}: Route direction inconsistent - overall bearing differs significantly (${(overallDiff * 180 / Math.PI).toFixed(1)}°)`);
          return false;
        }
      }
    }

    return true; // Route is suitable for buses
  };

  // Fetch real route from TomTom Routing API - car or bus mode
  const fetchRoute = async (fromLat: number, fromLng: number, toLat: number, toLng: number) => {
    try {
      // Build URL based on mode
      let url: string;
      
      if (isBusMode) {
        // TomTom Routing API with truck profile and custom vehicle dimensions
        const h = parseFloat(busHeight) || 4.1;
        const w = parseFloat(busWeight) || 18000;
        const wd = parseFloat(busWidth) || 2.55;
        const l = parseFloat(busLength) || 12;
        
        // For bus mode, get more alternatives because we'll filter strictly
        // Use truck vehicle type with commercial restrictions, avoid ferries and unpaved roads
        // Allow motorways so long routes remain routable
        // Turn on detailed guidance to catch one-way and restriction information
        url = `https://api.tomtom.com/routing/1/calculateRoute/${fromLat},${fromLng}:${toLat},${toLng}/json?key=${TOMTOM_API_KEY}&vehicleHeight=${h}&vehicleWeight=${w}&vehicleWidth=${wd}&vehicleLength=${l}&vehicleCommercial=true&vehicleLoadType=otherHazmatGeneral&avoid=unpavedRoads&avoid=ferries&traffic=${useTraffic}&travelMode=truck&routeType=fastest&maxAlternatives=5&alternativeType=anyRoute&instructionsType=text&sectionType=travelMode&sectionType=traffic`;
      } else {
        // Standard car routing with alternative routes
        url = `https://api.tomtom.com/routing/1/calculateRoute/${fromLat},${fromLng}:${toLat},${toLng}/json?key=${TOMTOM_API_KEY}&traffic=${useTraffic}&travelMode=car&routeType=fastest&maxAlternatives=3&alternativeType=anyRoute&instructionsType=text&sectionType=travelMode&sectionType=traffic`;
      }
      
      console.log('Fetching route:', isBusMode ? 'BUS MODE' : 'CAR MODE');
      console.log('Bus dimensions:', isBusMode ? `H: ${busHeight}m, W: ${busWidth}m, L: ${busLength}m, Wt: ${busWeight}kg` : 'N/A');
      
      const response = await fetch(url);
      const data = await response.json();

      console.log(`Route response: ${data.routes?.length || 0} routes received`);

      if (data.routes && data.routes.length > 0) {
        let validatedRoutes = data.routes;
        
        // For bus mode, strictly validate all routes for one-way violations and restrictions
        if (isBusMode) {
          validatedRoutes = data.routes.filter((route: any, idx: number) => {
            const isSuitable = isBusSuitableRoute(route);
            if (!isSuitable) {
              console.warn(`🚌 BUS MODE: Route ${idx + 1} REJECTED - One-way or restriction violation detected`);
            } else {
              console.log(`🚌 BUS MODE: Route ${idx + 1} APPROVED - Safe for bus`);
            }
            return isSuitable;
          });

          // If no routes pass validation, alert user
          if (validatedRoutes.length === 0) {
            console.warn('⚠️ All routes filtered - No suitable routes found for bus!');
            Alert.alert(
              t('alerts.noSuitableRoutes'),
              t('alerts.noSuitableRoutesMessage'),
              [{ text: t('common.ok') }],
              { cancelable: false }
            );
            validatedRoutes = data.routes; // Fallback to original routes
          } else if (validatedRoutes.length < data.routes.length) {
            // Some routes were filtered
            console.log(`📍 Filtered ${data.routes.length - validatedRoutes.length}/${data.routes.length} unsuitable routes for bus`);
            Alert.alert(
              t('alerts.routesFiltered'),
              t('alerts.routesFilteredMessage', {
                excluded: data.routes.length - validatedRoutes.length,
                shown: validatedRoutes.length,
              }),
              [{ text: t('common.ok') }],
              { cancelable: false }
            );
          }
        }

        // Store validated routes (limit to 3 for display)
        setAlternativeRoutes(validatedRoutes.slice(0, 3));
        setSelectedRouteIndex(0);
        
        const route = validatedRoutes[0];
        
        // Convert route coordinates to React Native Maps format
        const rawCoordinates = route.legs[0].points.map((point: any) => ({
          latitude: point.latitude,
          longitude: point.longitude,
        }));

        // Minimal simplification for map display - keep most points
        let coordinates = simplifyRoute(rawCoordinates, 0.00001);
        
        // Apply TomTom to Google Maps coordinate offset correction
        coordinates = correctCoordinates(coordinates);
        
        setRouteCoordinates(coordinates);
        setRawRouteCoordinates(rawCoordinates);
        
        // Extract road restrictions for bus mode
        if (isBusMode) {
          const restrictions = extractRoadRestrictions(route, coordinates);
          setRoadRestrictions(restrictions);
          console.log(`🚌 Found ${restrictions.length} road restrictions on route`);
        } else {
          setRoadRestrictions([]);
        }

        // Extract speed limits from route
        const speedLimits = extractSpeedLimits(route, coordinates);
        setSpeedLimitSegments(speedLimits);
        if (speedLimits.length > 0) {
          setCurrentRoadSpeedLimit(speedLimits[0].limit);
          console.log(`📍 Found ${speedLimits.length} speed limit segments on route`);
        } else {
          setCurrentRoadSpeedLimit(0); // 0 means no speed limit info available
        }

        // Set real distance and duration (with traffic if enabled)
        const distanceKm = (route.summary.lengthInMeters / 1000).toFixed(1);
        const durationMin = Math.round(route.summary.travelTimeInSeconds / 60);
        const trafficDelayMin = useTraffic ? Math.round(route.summary.trafficDelayInSeconds / 60) : 0;
        const totalDelay = useTraffic ? route.summary.trafficDelayInSeconds || 0 : 0;
        setRouteDurationMinutes(durationMin);
        
        // Store traffic and distance data for progress bar
        setTotalRouteDistance(route.summary.lengthInMeters);
        setTotalTrafficDelay(totalDelay);
        
        // Plan break stop if journey is long (> 4.5 hours) and preference is set
        if (durationMin >= 270 && breakPreference && breakPreference !== 'manual') {
          console.log(`🚨 Route ${durationMin}min >= 270 with ${breakPreference}: calling planBreakStop`);
          planBreakStop(rawCoordinates, durationMin, breakPreference);
        } else {
          console.log(`✅ Route ${durationMin}min < 270 or no preference: no break`);
          setPlannedBreakStop(null);
          setPlannedBreakStop2(null);
        }
        
        // Calculate traffic segments - distribute traffic delay across route
        // TomTom provides total delay, so we estimate it affects ~30-40% of the route
        const trafficStartPercent = 50;
        const trafficEndPercent = 80;
        const trafficSegs = trafficDelayMin > 0 ? [{ start: trafficStartPercent, end: trafficEndPercent }] : [];
        setTrafficSegments(trafficSegs);
        
        // Extract coordinate segments for traffic visualization
        const coordSegments = getTrafficCoordinateSegments(coordinates, trafficSegs);
        setTrafficCoordinateSegments(coordSegments);
        
        const modeLabel = isBusMode ? ' 🚌' : ' 🚗';
        const distanceLabel = t('common.kilometersShort', { km: distanceKm });
        const routeCount = validatedRoutes.length > 1
          ? t('navigation.suitableRoutesCount', { count: validatedRoutes.length })
          : '';
        const breakInfo = getBreakInfo(durationMin);
        const trafficLabel = trafficDelayMin > 0
          ? t('navigation.trafficDelaySuffix', { minutes: trafficDelayMin })
          : '';
        const etaLabel = t('common.minutesShort', { minutes: durationMin });
        setDistance(`${distanceLabel}${modeLabel}`);
        setEta(`${etaLabel}${trafficLabel}${breakInfo}${routeCount}`);
        console.log(`Route: ${durationMin}min${trafficDelayMin > 0 ? ` +${trafficDelayMin}min traffic` : ''}${breakInfo}`);

        // Only zoom to show route once when first fetched, not every time
        // Zoom is disabled during route preview to prevent map movement
      }
    } catch (error) {
      console.error('Routing error:', error);
      Alert.alert(t('alerts.routeError'), t('alerts.routeErrorMessage'));
      
      // Fallback to straight line
      const route = [
        { latitude: fromLat, longitude: fromLng },
        { latitude: toLat, longitude: toLng }
      ];
      setRouteCoordinates(route);

      const dist = calculateDistance(fromLat, fromLng, toLat, toLng);
      setDistance(dist.toFixed(1) + ' km');
      const timeMinutes = Math.round((dist / 40) * 60);
      setEta(timeMinutes + ' min');
    }
  };

  // Update map to POV (point of view) mode when route ACTIVE (isNavigating = true)
  const selectDestination = (dest: { lat: number; lng: number; name: string }) => {
    setDestination(dest);
    setShowDestinationModal(false);
    setSearchQuery('');
    setSearchResults([]);
    Alert.alert(t('alerts.destinationSet'), `${t('alerts.navigatingTo')} ${dest.name}`);
  };

  const selectRoute = (index: number) => {
    if (alternativeRoutes[index]) {
      // Clear any loaded recorded route when selecting a new calculated route
      setLoadedRecordedRoute(null);
      setIsPlayingRoute(false);
      if (playbackIntervalRef.current) {
        clearInterval(playbackIntervalRef.current);
      }
      
      setSelectedRouteIndex(index);
      const route = alternativeRoutes[index];
      
      const rawCoordinates = route.legs[0].points.map((point: any) => ({
        latitude: point.latitude,
        longitude: point.longitude,
      }));
      
      let coordinates = simplifyRoute(rawCoordinates, 0.00001);
      
      // Apply TomTom to Google Maps coordinate offset correction
      coordinates = correctCoordinates(coordinates);
      
      setRouteCoordinates(coordinates);
      setRawRouteCoordinates(rawCoordinates);
      
      // Set total route distance
      setTotalRouteDistance(route.summary.lengthInMeters);
      
      // Extract road restrictions for bus mode
      if (isBusMode) {
        const restrictions = extractRoadRestrictions(route, coordinates);
        setRoadRestrictions(restrictions);
        console.log('Found', restrictions.length, 'road restrictions on route');
      } else {
        setRoadRestrictions([]);
      }

      // Extract speed limits from route
      const speedLimits = extractSpeedLimits(route, coordinates);
      setSpeedLimitSegments(speedLimits);
      if (speedLimits.length > 0) {
        setCurrentRoadSpeedLimit(speedLimits[0].limit);
        console.log('Found', speedLimits.length, 'speed limit segments on route');
      } else {
        setCurrentRoadSpeedLimit(0); // 0 means no speed limit info available
      }
      
      const distanceKm = (route.summary.lengthInMeters / 1000).toFixed(1);
      const durationMin = Math.round(route.summary.travelTimeInSeconds / 60);
      const trafficDelayMin = useTraffic ? Math.round(route.summary.trafficDelayInSeconds / 60) : 0;
      setRouteDurationMinutes(durationMin);
      
      // Plan break stop if journey is long (> 4.5 hours)
      if (durationMin >= 270 && breakPreference && breakPreference !== 'manual') {
        console.log(`🚨 Route ${index + 1}: ${durationMin}min >= 270: calling planBreakStop with ${breakPreference}`);
        planBreakStop(rawCoordinates, durationMin, breakPreference);
      } else {
        console.log(`✅ Route ${index + 1}: ${durationMin}min < 270 or no preference: no break`);
        setPlannedBreakStop(null);
        setPlannedBreakStop2(null);
      }
      
      const modeLabel = isBusMode ? ' 🚌' : ' 🚗';
      const distanceLabel = t('common.kilometersShort', { km: distanceKm });
      const routeCount = alternativeRoutes.length > 1
        ? t('navigation.routeOfCount', { index: index + 1, count: alternativeRoutes.length })
        : '';
      const breakInfo = getBreakInfo(durationMin);
      const trafficLabel = trafficDelayMin > 0
        ? t('navigation.trafficDelaySuffix', { minutes: trafficDelayMin })
        : '';
      const etaLabel = t('common.minutesShort', { minutes: durationMin });
      setDistance(`${distanceLabel}${modeLabel}`);
      setEta(`${etaLabel}${trafficLabel}${breakInfo}${routeCount}`);
      console.log(`Route ${index + 1}: ${durationMin}min${trafficDelayMin > 0 ? ` +${trafficDelayMin}min traffic` : ''}${breakInfo}`);
      
      // Don't zoom/pan map during route selection to prevent involuntary movement
    }
  };

  const clearDestination = () => {
    setDestination(null);
    setIsNavigating(false);
    setRouteCoordinates([]);
    setRawRouteCoordinates([]);
    setDistance('');
    setEta('');
    setAlternativeRoutes([]);
    setSelectedRouteIndex(0);
    setUserHasPanned(false);
    setTrafficSegments([]);
    setTrafficCoordinateSegments([]);
    setRoadRestrictions([]);
    setSpeedLimitSegments([]);
    setCurrentRoadSpeedLimit(0);
    setRouteDurationMinutes(0);
    setPlannedBreakStop(null);
    setPlannedBreakStop2(null);
    setBreakPreference(null);
    setRestStopOptions([]);
    setRestStopOptionsLoading(false);
    setSelectedRestStopKey(null);
    setActualDrivingStartTime(null);
    setActualDrivingMinutes(0);
    breakReminderStateRef.current = { lastHourNotified: 0, halfwayNotified: false };
    // Clear any loaded recorded routes and their markers
    setLoadedRecordedRoute(null);
    setIsPlayingRoute(false);
    setPlayingRouteData(null);
    if (playbackIntervalRef.current) {
      clearInterval(playbackIntervalRef.current);
    }
  };

  // Route Recording Functions
  const startRecording = () => {
    if (!location) {
      Alert.alert(t('alerts.gpsRequired'), t('alerts.gpsMessage'));
      return;
    }
    breakReminderStateRef.current = { lastHourNotified: 0, halfwayNotified: false };
    setIsRecording(true);
    setRecordingStartTime(Date.now());
    setRecordingCoordinates([{
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    }]);
    setRecordingBusStops([]);
    Alert.alert(
      '🎬 Route Recording Started',
      'Your bus route is being recorded from this first location. Press "Bus Stop" button to mark each bus stop along the route.',
      [{ text: 'OK', onPress: () => {} }]
    );
  };

  const stopRecording = () => {
    setIsRecording(false);
    if (recordingCoordinates.length < 2) {
      Alert.alert(t('recording.routeTooShort'), t('recording.routeTooShortMessage'));
      setRecordingCoordinates([]);
      setRecordingBusStops([]);
      return;
    }
    
    // Show detailed recording summary before saving
    const duration = recordingStartTime ? Math.round((Date.now() - recordingStartTime) / 1000 / 60) : 0;
    const totalDist = calculateTotalDistance(recordingCoordinates).toFixed(1);
    const stopCount = recordingBusStops.length;
    
    Alert.alert(
      '✓ Recording Reached Terminus',
      `Route recorded successfully!\n\nDuration: ${duration} min\nDistance: ${totalDist} km\nBus Stops: ${stopCount}\n\nNow save this route.`,
      [{ text: 'Continue to Save', onPress: () => setShowSaveRouteDialog(true) }]
    );
  };

  const addBusStop = () => {
    if (!location || !isRecording) return;
    
    const defaultName = `Stop ${recordingBusStops.length + 1}`;
    setNewBusStopName(defaultName);
    setShowBusStopNameModal(true);
  };

  const confirmAddBusStop = () => {
    if (!location || !isRecording) return;
    
    const stopName = newBusStopName.trim() || `Stop ${recordingBusStops.length + 1}`;
    const newStop = {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      name: stopName,
      timestamp: Date.now(),
    };
    setRecordingBusStops([...recordingBusStops, newStop]);
    setShowBusStopNameModal(false);
    setNewBusStopName('');
    
    Alert.alert(
      t('recording.busStopAdded'),
      `"${stopName}" ${t('recording.busStopMessage')}. ${t('recording.recordingMessage')}`,
      [{ text: t('common.ok') }]
    );
  };

  const saveRoute = async (routeName: string) => {
    if (!routeName.trim()) {
      Alert.alert(t('recording.invalidName'), t('recording.invalidNameMessage'));
      return;
    }

    const newRoute = {
      id: Date.now().toString(),
      name: routeName,
      coordinates: recordingCoordinates,
      busStops: recordingBusStops,
      distance: calculateTotalDistance(recordingCoordinates),
      duration: recordingStartTime ? Math.round((Date.now() - recordingStartTime) / 1000 / 60) : 0,
      createdDate: new Date().toISOString(),
    };

    try {
      const existing = await AsyncStorage.getItem('savedRoutes');
      const routes = existing ? JSON.parse(existing) : [];
      routes.push(newRoute);
      await AsyncStorage.setItem('savedRoutes', JSON.stringify(routes));
      
      setSavedRoutes(routes);
      setNewRouteName('');
      setShowSaveRouteDialog(false);
      setRecordingCoordinates([]);
      setRecordingBusStops([]);
      
      Alert.alert(t('recording.routeSaved'), `"${routeName}" ${t('recording.routeSavedMessage')}`);
    } catch (error) {
      Alert.alert(t('alerts.error'), t('alerts.failedToSave'));
    }
  };

  const loadSavedRoutes = async () => {
    try {
      const stored = await AsyncStorage.getItem('savedRoutes');
      if (stored) {
        setSavedRoutes(JSON.parse(stored));
      }
    } catch (error) {
      console.error('Failed to load saved routes:', error);
    }
  };

  const loadRoute = (route: any) => {
    setLoadedRecordedRoute(route);
    setRouteCoordinates(route.coordinates);
    setDestination({
      lat: route.coordinates[0].latitude,
      lng: route.coordinates[0].longitude,
      name: `${route.name} (Start)`,
    });
    setIsNavigating(false);
    setDistance(t('common.kilometersShort', { km: route.distance.toFixed(1) }) + ' 📍');
    setEta(t('navigation.recordedRouteEta', { minutes: route.duration }));
    setShowLoadedRouteList(false);
  };

  // Navigate recorded route with real GPS (premium feature for bus drivers)
  const navigateRecordedRoute = async (route: any) => {
    if (!location) {
      Alert.alert(t('alerts.gpsRequired'), t('alerts.gpsMessage'));
      return;
    }

    const startPoint = route.coordinates[0];
    const distanceToStart = calculateDistance(
      location.coords.latitude,
      location.coords.longitude,
      startPoint.latitude,
      startPoint.longitude
    );

    // If more than 30m from start, navigate TO the start point first
    if (distanceToStart > 0.03) {
      Alert.alert(
        '🚦 Navigating to Route Start',
        `You're ${(distanceToStart * 1000).toFixed(0)}m from the route start. Navigating there first.\n\nOnce you arrive, route guidance will automatically begin.`,
        [
          {
            text: 'Start Navigation',
            onPress: async () => {
              setNavigatingToRouteStart(true);
              setLoadedRecordedRoute(route);
              setShowLoadedRouteList(false);
              
              // Fetch route TO start point
              await fetchRoute(
                location.coords.latitude,
                location.coords.longitude,
                startPoint.latitude,
                startPoint.longitude
              );
              
              setIsNavigating(true);
              setDestination({
                lat: startPoint.latitude,
                lng: startPoint.longitude,
                name: `${route.name} (Start Point)`,
              });
            }
          },
          { text: 'Cancel', style: 'cancel' }
        ]
      );
    } else {
      // Already at start - begin recorded route navigation immediately
      startRecordedRouteGuidance(route);
    }
  };

  // Start following the recorded route with real GPS
  const startRecordedRouteGuidance = (route: any) => {
    setIsNavigatingRecordedRoute(true);
    setNavigatingToRouteStart(false);
    setLoadedRecordedRoute(route);
    setRouteCoordinates(route.coordinates);
    setRecordedRouteProgress(0);
    setAlertedBusStops(new Set());
    setCurrentStopIndex(-1); // Reset: before first stop
    setApproachingStopIndex(null);
    setApproachingStopDistance(null);
    setUpcomingStopSoundPlayed(new Set());
    setShowLoadedRouteList(false);
    
    const terminus = route.coordinates[route.coordinates.length - 1];
    setDestination({
      lat: terminus.latitude,
      lng: terminus.longitude,
      name: `${route.name} (Terminus)`,
    });

    Alert.alert(
      t('recording.routeGuidanceActiveTitle'),
      t('recording.routeGuidanceActiveMessage', { routeName: route.name }),
      [{ text: t('common.ok') }]
    );
  };

  // Stop real GPS navigation of recorded route
  const stopRecordedRouteNavigation = () => {
    setIsNavigatingRecordedRoute(false);
    setNavigatingToRouteStart(false);
    setRecordedRouteProgress(0);
    setAlertedBusStops(new Set());
    setCurrentStopIndex(-1);
    setApproachingStopIndex(null);
    setApproachingStopDistance(null);
    setUpcomingStopSoundPlayed(new Set());
    setIsNavigating(false);
    setLoadedRecordedRoute(null);
    setRouteCoordinates([]);
    setDestination(null);
  };



  // Preview recorded route as animation (old playRecordedRoute behavior)
  const previewRecordedRoute = (route: any) => {
    setPlayingRouteData(route);
    setPlaybackCurrentIndex(0);
    setIsPlayingRoute(true);
    setLoadedRecordedRoute(route);
    setRouteCoordinates(route.coordinates);
    setShowLoadedRouteList(false);
    setAlertedBusStops(new Set()); // Reset alerts for new playback

    // Immediately set 3D camera to start of route
    if (mapRef.current && route.coordinates.length > 0) {
      const firstCoord = route.coordinates[0];
      const secondCoord = route.coordinates[1] || firstCoord;
      const dLon = secondCoord.longitude - firstCoord.longitude;
      const dLat = secondCoord.latitude - firstCoord.latitude;
      const heading = Math.atan2(dLon, dLat) * (180 / Math.PI);
      
      mapRef.current.animateCamera({
        center: {
          latitude: firstCoord.latitude,
          longitude: firstCoord.longitude,
        },
        zoom: 17,
        heading: heading,
        pitch: 50,
      }, { duration: 500 });
    }

    // Start playback interval - move to next point every 500ms for smooth animation
    let index = 0;
    if (playbackIntervalRef.current) {
      clearInterval(playbackIntervalRef.current);
    }

    playbackIntervalRef.current = setInterval(() => {
      if (index < route.coordinates.length - 1) {
        setPlaybackCurrentIndex(index);
        const currentCoord = route.coordinates[index];
        const nextCoord = route.coordinates[index + 1];
        
        // Calculate heading towards next waypoint
        const dLon = nextCoord.longitude - currentCoord.longitude;
        const dLat = nextCoord.latitude - currentCoord.latitude;
        const heading = Math.atan2(dLon, dLat) * (180 / Math.PI);
        
        // Update map with camera following route
        if (mapRef.current) {
          mapRef.current.animateCamera({
            center: {
              latitude: currentCoord.latitude,
              longitude: currentCoord.longitude,
            },
            zoom: 17,
            heading: heading,
            pitch: 50,
          }, { duration: 300 });
        }

        // Check distance to each registered bus stop and alert 30 seconds before arrival
        if (route.busStops && route.busStops.length > 0) {
          for (let stopIdx = 0; stopIdx < route.busStops.length; stopIdx++) {
            const stop = route.busStops[stopIdx];
            const distanceToStop = calculateDistance(
              currentCoord.latitude,
              currentCoord.longitude,
              stop.latitude,
              stop.longitude
            );

            // Calculate time to arrival at current playback speed (500ms per point)
            // Assuming point-to-point distance is roughly similar, estimate 30 seconds ahead
            const pointsAhead = 60; // 60 * 500ms = 30 seconds at 2 points per second
            if (index + pointsAhead < route.coordinates.length) {
              const futureCoord = route.coordinates[index + pointsAhead];
              const futureDistanceToStop = calculateDistance(
                futureCoord.latitude,
                futureCoord.longitude,
                stop.latitude,
                stop.longitude
              );

              // Alert if we're currently 30 seconds away and haven't alerted yet
              // This detects when distance crosses ~0.3km threshold (30 sec at 36 km/h speed)
              if (distanceToStop < 0.3 && futureDistanceToStop < distanceToStop && !alertedBusStops.has(stopIdx)) {
                const newAlertedStops = new Set(alertedBusStops);
                newAlertedStops.add(stopIdx);
                setAlertedBusStops(newAlertedStops);
                
                Alert.alert(
                  t('recording.upcomingBusStopTitle'),
                  t('recording.upcomingBusStopMessage', { stopName: stop.name }),
                  [{ text: t('common.ok'), onPress: () => {} }]
                );
              }
            }
          }
        }

        index++;
      } else {
        // Route finished - we've reached the terminus
        clearInterval(playbackIntervalRef.current!);
        setIsPlayingRoute(false);
        setAlertedBusStops(new Set()); // Clear alerts
        Alert.alert(
          t('recording.routeCompleteTitle'),
          t('recording.routeCompleteMessage'),
          [
            {
              text: t('common.exit'),
              onPress: () => {
                setLoadedRecordedRoute(null);
                setRouteCoordinates([]);
              },
            },
          ]
        );
      }
    }, 500);
  };

  // Stop route playback
  const stopRoutePlayback = () => {
    if (playbackIntervalRef.current) {
      clearInterval(playbackIntervalRef.current);
    }
    setIsPlayingRoute(false);
    setPlayingRouteData(null);
    setPlaybackCurrentIndex(0);
    setAlertedBusStops(new Set()); // Clear alerts when stopping
    setLoadedRecordedRoute(null);
    setRouteCoordinates([]);
  };

  const deleteRoute = async (routeId: string) => {
    try {
      const updated = savedRoutes.filter(r => r.id !== routeId);
      await AsyncStorage.setItem('savedRoutes', JSON.stringify(updated));
      setSavedRoutes(updated);
      Alert.alert(t('routes.routeDeleted'), t('routes.routeDeletedMessage'));
    } catch (error) {
      Alert.alert(t('alerts.error'), t('alerts.failedToDelete'));
    }
  };

  // Road Hazard Reporting Functions - Server-based (Waze-style)
  const loadHazards = async () => {
    // Always use the hook's loadHazards for consistent logic
    if (!hazardSystem || !hazardSystem.loadHazards) {
      console.error('[loadHazards] hazardSystem or loadHazards missing!');
      return;
    }
    console.log('[loadHazards] Calling hazardSystem.loadHazards with location:', location);
    await hazardSystem.loadHazards(location, setHazards, setNearbyHazardToConfirm, confirmedHazardsRef);
  };

  const reportHazard = async (type: string) => {
    if (!location) {
      Alert.alert(
        t('alerts.gpsRequired') || 'GPS Required',
        t('hazards.gpsRequiredMessage') || 'Cannot report hazard without GPS location'
      );
      return;
    }

    let photoPayload: { photoUri?: string } = {};
    if (defectPhotoUri) {
      photoPayload = { photoUri: defectPhotoUri };
    }

    try {
      const response = await fetch(`${HAZARD_API_URL}/api/hazards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: type,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          reported_by: 'mobile_user', // TODO: Replace with actual user ID when auth is added
          ...photoPayload,
        }),
      });

      if (!response.ok) {
        if (response.status === 429) {
          Alert.alert('Too Many Requests', 'Please wait a moment and try again.');
          return;
        }
        const text = await response.text();
        throw new Error(text || `HTTP ${response.status}`);
      }

      const data = await response.json();

      if (response.ok) {
        setShowReportHazardModal(false);
        setDefectPhotoUri(null);
        Alert.alert(
          t('hazards.hazardReportedTitle') || '✅ Hazard Reported',
          t('hazards.hazardReportedMessage', { hazardType: type }) || `${type} reported successfully! Other drivers will be notified.`,
          [{ text: 'OK' }]
        );
        // Reload hazards to show the new report
        loadHazards();
      } else if (response.status === 409) {
        // Duplicate report
        Alert.alert('Already Reported', data.message || 'This hazard has already been reported nearby.');
        setShowReportHazardModal(false);
      } else {
        Alert.alert('Error', data.error || 'Failed to report hazard');
      }
    } catch (error) {
      console.error('Error reporting hazard:', error);
      Alert.alert(
        'Network Error',
        'Could not connect to server. Please check your internet connection.',
        [{ text: 'OK' }]
      );
    }
  };

  const takeDefectPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t('hazards.cameraPermissionTitle') || 'Camera Permission',
          t('hazards.cameraPermissionMessage') || 'Camera access is required to take a defect photo.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.6,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setDefectPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Failed to take defect photo:', error);
      Alert.alert(
        t('hazards.cameraErrorTitle') || 'Camera Error',
        t('hazards.cameraErrorMessage') || 'Could not open the camera. Please try again.'
      );
    }
  };

  const takePreUsePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t('hazards.cameraPermissionTitle') || 'Camera Permission',
          t('hazards.cameraPermissionMessage') || 'Camera access is required to take a defect photo.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.6,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setPreUsePhotoUris((prev) => [...prev, result.assets[0].uri]);
      }
    } catch (error) {
      console.error('Failed to take pre-use photo:', error);
      Alert.alert(
        t('hazards.cameraErrorTitle') || 'Camera Error',
        t('hazards.cameraErrorMessage') || 'Could not open the camera. Please try again.'
      );
    }
  };

  const deleteHazard = async (hazardId: string) => {
    try {
      const response = await fetch(`${HAZARD_API_URL}/api/hazards/${hazardId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        // Reload hazards
        loadHazards();
      }
    } catch (error) {
      console.error('Failed to delete hazard:', error);
    }
  };

  const confirmHazardStatus = async (hazardId: string, stillExists: boolean) => {
    try {
      const response = await fetch(`${HAZARD_API_URL}/api/hazards/${hazardId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          still_exists: stillExists,
          confirmed_by: 'mobile_user',
        }),
      });

      if (response.ok) {
        confirmedHazardsRef.current.add(hazardId);
        const result = await response.json();
        
        // If hazard was marked as resolved by majority vote, remove it
        if (result.should_delete) {
          console.log(`Hazard ${hazardId} marked as resolved and removed from map`);
          loadHazards();
        }
      }
      
      setNearbyHazardToConfirm(null);
    } catch (error) {
      console.error('Failed to confirm hazard status:', error);
      setNearbyHazardToConfirm(null);
    }
  };

  // Fetch nearby bus stops and transit data from TomTom Search API
  const loadTransitStops = async () => {
    if (!location) {
      console.log('Transit: No location available');
      return;
    }
    
    console.log('Loading transit stops...');
    
    try {
      const response = await fetch(
        `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${location.coords.latitude}&lon=${location.coords.longitude}&radius=2000&query=bus`
      );
      
      if (!response.ok) {
        console.warn('Failed to fetch transit stops:', response.status);
        return;
      }
      
      const data = await response.json();
      console.log('Transit API response:', data.results?.length || 0, 'results');
      
      // Log the actual results to see what we're getting
      if (data.results && data.results.length > 0) {
        console.log('Sample result:', JSON.stringify({
          name: data.results[0].poi?.name,
          poiName: data.results[0].poi?.name,
          position: data.results[0].position,
          poi: data.results[0].poi
        }));
      }
      
      // Be more permissive with filtering - accept any POI returned from "bus" search
      const stops = (data.results || []).slice(0, 20);
      
      console.log('Using transit stops:', stops.length);
    } catch (error) {
      console.error('Failed to load transit stops:', error);
    }
  };

  const getHazardEmoji = (type: string) => {
    switch (type) {
      case 'Road Closure':
        return '🚧';
      case 'Police':
        return '🚓';
      case 'Accident':
        return '🚗💥';
      case 'Debris':
        return '🪨';
      case 'Weather':
        return '🌧️';
      default:
        return '⚠️';
    }
  };

  // Load hazards on startup
  useEffect(() => {
    console.log('[useEffect][hazard initial] location:', location, 'hasLoadedHazardsRef:', hasLoadedHazardsRef.current);
    if (location && !hasLoadedHazardsRef.current) {
      hasLoadedHazardsRef.current = true;
      console.log('[useEffect][hazard initial] Calling loadHazards()');
      loadHazards();
    }
  }, [location]);

  // Poll for hazard updates every 30 seconds during navigation
  useEffect(() => {
    console.log('[useEffect][hazard poll] isNavigating:', isNavigating, 'location:', location);
    if (isNavigating && location) {
      console.log('[useEffect][hazard poll] Calling loadHazards()');
      loadHazards(); // Load immediately
      const interval = setInterval(() => {
        console.log('[useEffect][hazard poll] Polling loadHazards()');
        loadHazards();
      }, 30000); // Refresh every 30 seconds
      
      return () => clearInterval(interval);
    }
  }, [isNavigating, location]);

  // Load transit stops when transit toggle is on
  useEffect(() => {
    // Transit is now handled by showsTransit on MapView - always on natively
  }, []);

  // Track actual driving time in real-time
  useEffect(() => {
    if (!isNavigating || !location) {
      setActualDrivingStartTime(null);
      setActualDrivingMinutes(0);
      return;
    }

    // Start timer when navigation begins
    if (!actualDrivingStartTime) {
      setActualDrivingStartTime(Date.now());
      console.log('🚌 Starting driving time tracker');
    }

    // Update actual driving time every second
    const interval = setInterval(() => {
      if (actualDrivingStartTime) {
        const elapsedMs = Date.now() - actualDrivingStartTime;
        const elapsedMinutes = Math.floor(elapsedMs / (1000 * 60));
        setActualDrivingMinutes(elapsedMinutes);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isNavigating, location, actualDrivingStartTime]);

  useEffect(() => {
    if (isNavigating || isRecording) {
      breakReminderStateRef.current = { lastHourNotified: 0, halfwayNotified: false };
    }
  }, [isNavigating, isRecording, destination]);

  useEffect(() => {
    if (!location || (!isNavigating && !isRecording)) return;

    const now = Date.now();
    const elapsedMinutes = isNavigating
      ? actualDrivingMinutes
      : recordingStartTime
        ? Math.floor((now - recordingStartTime) / (1000 * 60))
        : 0;

    if (elapsedMinutes <= 0) return;

    const hourIndex = Math.floor(elapsedMinutes / 60);
    if (hourIndex >= 1 && hourIndex > breakReminderStateRef.current.lastHourNotified) {
      breakReminderStateRef.current.lastHourNotified = hourIndex;
      Alert.alert(t('breaks.reminderTitle'), t('breaks.reminderHour'));
    }

    if (isNavigating && !breakReminderStateRef.current.halfwayNotified) {
      const progress = calculateRouteProgress();
      if (progress >= 50) {
        breakReminderStateRef.current.halfwayNotified = true;
        Alert.alert(t('breaks.reminderTitle'), t('breaks.reminderHalfway'));
      }
    }
  }, [isNavigating, isRecording, location, actualDrivingMinutes, recordingStartTime, destination]);

  // AI Break Planning Loop - Alert based on ACTUAL driving time
  useEffect(() => {
    if (!isNavigating || !location || actualDrivingMinutes === 0) return;

    const drivingHours = actualDrivingMinutes / 60;
    
    console.log(`🚌 Actual driving time: ${actualDrivingMinutes}min (${drivingHours.toFixed(2)}hrs)`);

    // Alert stages based on actual driving time
    if (breakPreference === 'split') {
      // Split break: first at 2.5hrs (150min), second at 4.5hrs (270min)
      if (actualDrivingMinutes >= 270) {
        // 4.5 hours - second break urgent
        setBreakAlertStage('urgent');
        setShowBreakAlert(true);
      } else if (actualDrivingMinutes >= 240) {
        // 4 hours - warning for upcoming second break
        setBreakAlertStage('warning');
        setShowBreakAlert(true);
      } else if (actualDrivingMinutes >= 150 && actualDrivingMinutes < 165) {
        // 2.5 hours - first break time
        setBreakAlertStage('warning');
        setShowBreakAlert(true);
      }
    } else {
      // Single break: warn at 3.5hrs, urgent at 4hrs and 4.25hrs
      if (actualDrivingMinutes >= 255) {
        // 4.25 hours - CRITICAL
        setBreakAlertStage('urgent');
        setShowBreakAlert(true);
      } else if (actualDrivingMinutes >= 240) {
        // 4 hours - urgent
        setBreakAlertStage('urgent');
        setShowBreakAlert(true);
      } else if (actualDrivingMinutes >= 210) {
        // 3.5 hours - 30min warning
        setBreakAlertStage('warning');
        setShowBreakAlert(true);
      } else {
        setBreakAlertStage(null);
        setShowBreakAlert(false);
      }
    }
  }, [isNavigating, location, actualDrivingMinutes, breakPreference]);

  // Function to find nearby rest stops (motorway/highway rest areas only)
  const findNearbyRestStops = async (customRadius?: number) => {
    if (!location) return;

    const radius = customRadius || searchRadius.rest;

    try {
      // Use POI category search for rest areas (7395) and combined text search
      const response = await fetch(
        `https://api.tomtom.com/search/2/categorySearch/rest%20area.json?key=${TOMTOM_API_KEY}&lat=${location.coords.latitude}&lon=${location.coords.longitude}&radius=${radius}&limit=20`
      );

      if (!response.ok) {
        setParkingResults([]);
        setSearchType('rest');
        setShowParkingModal(true);
        return;
      }

      const data = await response.json();
      const results = (data.results || []).filter((result: any) => {
        const name = `${result.poi?.name || ''} ${(result.poi?.categories || []).join(' ')}`.toLowerCase();
        // Only include actual rest areas/motorway services (English and French)
        const isRestStop = name.includes('rest area') || name.includes('aire') || 
                          name.includes('motorway service') || name.includes('highway rest') ||
                          name.includes('service area') || name.includes('services') ||
                          name.includes('aire de repos') || name.includes('aire de service') ||
                          name.includes('autoroute') || name.includes('relais') ||
                          name.includes('halte routière') || name.includes('espace repos');
        // Exclude car services, repairs, and petrol-only stations
        const isExcluded = name.includes('repair') || name.includes('garage') || 
                          name.includes('mechanic') || name.includes('workshop') ||
                          name.includes('réparation') || name.includes('mécanique') ||
                          (name.includes('petrol') && !name.includes('services')) ||
                          (name.includes('gas station') && !name.includes('services')) ||
                          (name.includes('essence') && !name.includes('services'));
        return isRestStop && !isExcluded;
      });

      // Calculate distances and sort by distance
      const resultsWithDistance = results.map((stop: any) => {
        const distance = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          stop.position.lat,
          stop.position.lon
        );
        return { ...stop, distance };
      }).filter((stop: any) => stop.distance <= (radius / 1000)); // Convert radius to km
      
      resultsWithDistance.sort((a: any, b: any) => a.distance - b.distance);

      setSearchType('rest');
      setParkingResults(resultsWithDistance);
      setShowParkingModal(true);
      if (customRadius) {
        setSearchRadius(prev => ({ ...prev, rest: customRadius }));
      }
      console.log(`Found ${resultsWithDistance.length} rest stops nearby`);
    } catch (error) {
      console.error('Failed to find rest stops:', error);
      setParkingResults([]);
      setSearchType('rest');
      setShowParkingModal(true);
    }
  };

  const findNearbyPetrolStations = async (customRadius?: number) => {
    if (!location) return;

    const radius = customRadius || searchRadius.petrol;

    try {
      // Use POI category search for petrol stations (7311)
      const response = await fetch(
        `https://api.tomtom.com/search/2/categorySearch/petrol%20station.json?key=${TOMTOM_API_KEY}&lat=${location.coords.latitude}&lon=${location.coords.longitude}&radius=${radius}&limit=20`
      );

      if (!response.ok) {
        setParkingResults([]);
        setSearchType('petrol');
        setShowParkingModal(true);
        return;
      }

      const data = await response.json();
      const results = (data.results || []).filter((result: any) => {
        const name = `${result.poi?.name || ''} ${(result.poi?.categories || []).join(' ')}`.toLowerCase();
        const categories = (result.poi?.categories || []).join(' ').toLowerCase();
        // Only include actual petrol/fuel stations (English and French)
        const isFuelStation = categories.includes('petrol') || categories.includes('gasoline') || 
                             categories.includes('gas station') || categories.includes('fuel') ||
                             categories.includes('essence') || categories.includes('carburant') ||
                             name.includes('petrol') || name.includes('gas') || name.includes('fuel') || 
                             name.includes('essence') || name.includes('carburant') || name.includes('station-service') ||
                             name.includes('shell') || name.includes('bp') || name.includes('esso') || 
                             name.includes('total') || name.includes('texaco') || name.includes('chevron') ||
                             name.includes('exxon') || name.includes('mobil') || name.includes('intermarché');
        // Exclude non-fuel places (English and French)
        const isExcluded = name.includes('train station') || name.includes('bus station') || 
                          name.includes('metro') || name.includes('subway') || 
                          name.includes('gare') || name.includes('métro') ||
                          name.includes('police') || name.includes('fire station') || name.includes('pompier');
        return isFuelStation && !isExcluded;
      });

      // Calculate distances and sort by distance
      const resultsWithDistance = results.map((stop: any) => {
        const distance = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          stop.position.lat,
          stop.position.lon
        );
        return { ...stop, distance };
      }).filter((stop: any) => stop.distance <= (radius / 1000));
      
      resultsWithDistance.sort((a: any, b: any) => a.distance - b.distance);

      setSearchType('petrol');
      setParkingResults(resultsWithDistance);
      setShowParkingModal(true);
      if (customRadius) {
        setSearchRadius(prev => ({ ...prev, petrol: customRadius }));
      }
      console.log(`Found ${resultsWithDistance.length} petrol stations nearby`);
    } catch (error) {
      console.error('Failed to find petrol stations:', error);
      setParkingResults([]);
      setSearchType('petrol');
      setShowParkingModal(true);
    }
  };

  // One-tap bus parking search (coach/bus parking areas)
  const findNearbyBusParking = async (customRadius?: number) => {
    if (!location) return;

    const radius = customRadius || searchRadius.parking;

    try {
      // Use POI category search for parking
      const response = await fetch(
        `https://api.tomtom.com/search/2/categorySearch/parking.json?key=${TOMTOM_API_KEY}&lat=${location.coords.latitude}&lon=${location.coords.longitude}&radius=${radius}&limit=20`
      );

      if (!response.ok) {
        setParkingResults([]);
        setSearchType('parking');
        setShowParkingModal(true);
        return;
      }

      const data = await response.json();
      const results = (data.results || []).filter((result: any) => {
        const name = `${result.poi?.name || ''} ${(result.poi?.categories || []).join(' ')}`.toLowerCase();
        const categories = (result.poi?.categories || []).join(' ').toLowerCase();
        // Accept all parking, but prioritize bus/coach parking (English and French)
        const isParkingFacility = categories.includes('parking') || name.includes('parking') || 
                                 name.includes('park') || name.includes('garage') ||
                                 name.includes('stationnement') || name.includes('parc de stationnement');
        return isParkingFacility;
      });

      // Calculate distances and sort by distance, prioritize bus/coach parking
      const resultsWithDistance = results.map((stop: any) => {
        const distance = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          stop.position.lat,
          stop.position.lon
        );
        const name = `${stop.poi?.name || ''}`.toLowerCase();
        const isBusParking = name.includes('bus') || name.includes('coach') || name.includes('autocar');
        return { ...stop, distance, isBusParking };
      }).filter((stop: any) => stop.distance <= (radius / 1000));
      
      // Sort: bus parking first, then by distance
      resultsWithDistance.sort((a: any, b: any) => {
        if (a.isBusParking && !b.isBusParking) return -1;
        if (!a.isBusParking && b.isBusParking) return 1;
        return a.distance - b.distance;
      });

      setSearchType('parking');
      setParkingResults(resultsWithDistance);
      setShowParkingModal(true);
      if (customRadius) {
        setSearchRadius(prev => ({ ...prev, parking: customRadius }));
      }
      console.log(`Found ${resultsWithDistance.length} bus parking spots nearby`);
    } catch (error) {
      console.error('Failed to find bus parking:', error);
      setParkingResults([]);
      setSearchType('parking');
      setShowParkingModal(true);
    }
  };

  const findNearbyCarParking = async (customRadius?: number) => {
    if (!location) return;

    const radius = customRadius || 5000; // Default 5km for car parking

    try {
      // Use POI category search for parking
      const response = await fetch(
        `https://api.tomtom.com/search/2/categorySearch/parking.json?key=${TOMTOM_API_KEY}&lat=${location.coords.latitude}&lon=${location.coords.longitude}&radius=${radius}&limit=20`
      );

      if (!response.ok) {
        setParkingResults([]);
        setSearchType('parking');
        setShowParkingModal(true);
        return;
      }

      const data = await response.json();
      const results = (data.results || []).filter((result: any) => {
        const name = `${result.poi?.name || ''} ${(result.poi?.categories || []).join(' ')}`.toLowerCase();
        const categories = (result.poi?.categories || []).join(' ').toLowerCase();
        // Accept all parking facilities (English and French)
        const isParkingFacility = categories.includes('parking') || name.includes('parking') || 
                                 name.includes('car park') || name.includes('garage') ||
                                 name.includes('stationnement') || name.includes('parc de stationnement');
        return isParkingFacility;
      });

      // Calculate distances and sort by distance
      const resultsWithDistance = results.map((stop: any) => {
        const distance = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          stop.position.lat,
          stop.position.lon
        );
        return { ...stop, distance };
      }).filter((stop: any) => stop.distance <= (radius / 1000));
      
      resultsWithDistance.sort((a: any, b: any) => a.distance - b.distance);

      setSearchType('parking');
      setParkingResults(resultsWithDistance);
      setShowParkingModal(true);
      console.log(`Found ${resultsWithDistance.length} car parking spots nearby`);
    } catch (error) {
      console.error('Failed to find car parking:', error);
      setParkingResults([]);
      setSearchType('parking');
      setShowParkingModal(true);
    }
  };

  // Calculate distance between two coordinates in kilometers
  const formatEtaForProgressPercent = (targetPercent: number) => {
    const currentPercent = calculateRouteProgress();
    const remainingPercent = Math.max(targetPercent - currentPercent, 0);
    const remainingDistanceKm = (totalRouteDistance / 1000) * (remainingPercent / 100);
    const avgSpeedKmh = routeDurationMinutes > 0
      ? (totalRouteDistance / 1000) / (routeDurationMinutes / 60)
      : 50;
    const effectiveSpeedKmh = speed >= 5 ? speed : avgSpeedKmh;

    if (effectiveSpeedKmh <= 0) return t('navigation.etaUnavailable');

    const etaMinutes = Math.round((remainingDistanceKm / effectiveSpeedKmh) * 60);
    if (etaMinutes <= 0) return t('navigation.etaNow');

    const hours = Math.floor(etaMinutes / 60);
    const mins = etaMinutes % 60;
    return hours > 0
      ? t('navigation.etaHoursMinutes', { hours, minutes: mins })
      : t('navigation.etaMinutes', { minutes: mins });
  };

  const formatBreakTimeLabel = (minutes: number) => {
    const safeMinutes = Math.max(minutes, 0);
    const hours = Math.floor(safeMinutes / 60);
    const mins = safeMinutes % 60;
    if (hours <= 0) return `${mins}m`;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const getBreakMinutesForProgressPercent = (progressPercent: number) => {
    if (routeDurationMinutes <= 0) return 0;
    return Math.round((progressPercent / 100) * routeDurationMinutes);
  };

  const createManualBreakPlan = () => {
    const routeDuration = alternativeRoutes[selectedRouteIndex]?.summary?.travelTimeInSeconds || 0;
    const routeDurationMin = Math.round(routeDuration / 60);
    const routeCoordsForBreaks = rawRouteCoordinates.length > 0 ? rawRouteCoordinates : routeCoordinates;
    const manualBreakMinutes = 240; // 4 hours

    if (routeDurationMin <= 0 || routeCoordsForBreaks.length === 0) {
      setPlannedBreakStop(null);
      setPlannedBreakStop2(null);
      return;
    }

    const manualPercent = Math.min((manualBreakMinutes / routeDurationMin) * 100, 100);
    const manualIndex = Math.min(
      Math.floor(routeCoordsForBreaks.length * (manualBreakMinutes / routeDurationMin)),
      routeCoordsForBreaks.length - 1
    );
    const manualCoord = routeCoordsForBreaks[manualIndex];

    setPlannedBreakStop({
      latitude: manualCoord.latitude,
      longitude: manualCoord.longitude,
      name: t('breaks.manualBreakLabel'),
      timeToBreak: manualBreakMinutes,
      progressPercent: manualPercent,
    });
    setPlannedBreakStop2(null);
    setRestStopOptions([]);
    setRestStopOptionsLoading(false);
    setSelectedRestStopKey(null);
  };

  const getRestStopKey = (stop: { latitude: number; longitude: number; name: string }) => {
    const name = stop.name || 'Service Station';
    return `${name}|${stop.latitude.toFixed(5)}|${stop.longitude.toFixed(5)}`;
  };

  const searchRestStopsAlongRoute = async (
    routeCoords: { latitude: number; longitude: number }[],
    totalTimeMinutes: number
  ) => {
    if (!routeCoords.length || totalTimeMinutes <= 0) {
      setRestStopOptions([]);
      setRestStopOptionsLoading(false);
      return;
    }

    setRestStopOptionsLoading(true);
    setRestStopOptions([]);
    setSelectedRestStopKey(null);

    const maxPercent = Math.min(270 / totalTimeMinutes, 1);
    const sampleCount = 8;
    const queries = [
      'motorway services',
      'service area',
      'rest area',
      'truck stop',
      'aire',
      'rastplatz',
      'raststätte',
      'autohof',
      'area di servizio',
      'service station',
    ];
    const includeNameKeywords = [
      'service area',
      'motorway services',
      'motorway service',
      'rest area',
      'truck stop',
      'services',
      'service',
      'motorway',
      'aire',
      'rastplatz',
      'raststätte',
      'autohof',
      'autobahn',
      'area di servizio',
      'aire de',
      'parking',
    ];
    const includeCategoryKeywords = ['rest', 'service', 'truck', 'parking', 'motorway'];
    const excludeKeywords = [
      'garage',
      'mechanic',
      'auto repair',
      'bodyshop',
      'tyre',
      'tire',
      'car wash',
      'dealer',
      'dealership',
      'mot',
      'inspection',
      'spares',
    ];
    const uniqueStops = new Map<string, { latitude: number; longitude: number; name: string; progressPercent: number }>();

    for (let i = 1; i <= sampleCount; i++) {
      const sampleIndex = Math.floor(routeCoords.length * maxPercent * (i / (sampleCount + 1)));
      const sampleCoord = routeCoords[Math.min(sampleIndex, routeCoords.length - 1)];
      const samplePercent = (sampleIndex / routeCoords.length) * 100;

      for (const query of queries) {
        try {
          const response = await fetch(
            `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${sampleCoord.latitude}&lon=${sampleCoord.longitude}&radius=10000&query=${encodeURIComponent(query)}`
          );
          if (!response.ok) continue;

          const data = await response.json();
          const filteredStops = (data.results || []).filter((r: any) => {
            const name = (r.poi?.name || '').toLowerCase();
            const categories = (r.poi?.categories || []).map((c: string) => c.toLowerCase());
            const categoryString = categories.join(' ');

            const hasIncludeName = includeNameKeywords.some((keyword) => name.includes(keyword));
            const hasIncludeCategory = includeCategoryKeywords.some((keyword) => categoryString.includes(keyword));
            const hasExcludeName = excludeKeywords.some((keyword) => name.includes(keyword));
            const hasExcludeCategory = excludeKeywords.some((keyword) => categoryString.includes(keyword));

            return (hasIncludeName || hasIncludeCategory) && !hasExcludeName && !hasExcludeCategory;
          });

          for (const stop of filteredStops) {
            const lat = stop.position?.lat;
            const lon = stop.position?.lon;
            if (lat === undefined || lon === undefined) continue;

            const key = `${stop.poi?.name || 'Service'}|${lat.toFixed(5)}|${lon.toFixed(5)}`;
            if (!uniqueStops.has(key)) {
              uniqueStops.set(key, {
                latitude: lat,
                longitude: lon,
                name: stop.poi?.name || 'Service Station',
                progressPercent: samplePercent,
              });
            }
          }
        } catch (error) {
          console.warn('Rest stop search failed at sample point:', error);
        }
      }
    }

    const options = Array.from(uniqueStops.values())
      .sort((a, b) => a.progressPercent - b.progressPercent)
      .slice(0, 10);

    setRestStopOptions(options);
    setRestStopOptionsLoading(false);
  };

  // Function to calculate and find break stop(s) on route based on preference
  const planBreakStop = async (routeCoords: {latitude: number; longitude: number}[], totalTimeMinutes: number, preference: 'single' | 'split' = 'single') => {
    if (totalTimeMinutes < 270) return; // Only plan if journey > 4.5 hours
    
    console.log(`Planning ${preference} break(s) for ${totalTimeMinutes}min journey`);
    searchRestStopsAlongRoute(routeCoords, totalTimeMinutes);
    
    if (preference === 'split') {
      // Plan 2 stops: first at 2.5 hours (150min) for 15min, second at 4.5 hours (270min) for 30min
      // This gives proper spacing: 2.5hrs driving, 15min break, 2hrs driving, 30min break
      const FIRST_BREAK_MINUTES = 150; // 2.5 hours
      const SECOND_BREAK_MINUTES = 270; // 4.5 hours
      
      const stop1Percent = FIRST_BREAK_MINUTES / totalTimeMinutes; // Decimal percentage (0-1)
      const stop2Percent = SECOND_BREAK_MINUTES / totalTimeMinutes; // Decimal percentage (0-1)
      
      const stop1ProgressPercent = stop1Percent * 100; // For progress bar display (0-100)
      const stop2ProgressPercent = stop2Percent * 100; // For progress bar display (0-100)
      
      console.log(`Split breaks: Break 1 at ${stop1ProgressPercent.toFixed(1)}% (${FIRST_BREAK_MINUTES}min), Break 2 at ${stop2ProgressPercent.toFixed(1)}% (${SECOND_BREAK_MINUTES}min)`);
      
      const stop1Index = Math.floor(routeCoords.length * stop1Percent);
      const stop2Index = Math.floor(routeCoords.length * stop2Percent);
      
      if (stop1Index < routeCoords.length - 1) {
        const stop1Coord = routeCoords[stop1Index];
        try {
          // Try multiple search strategies to find motorway services in different countries
          let stops1: any[] = [];
          
          // Strategy 1: Search for "rest area" (works internationally)
          const response1a = await fetch(
            `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${stop1Coord.latitude}&lon=${stop1Coord.longitude}&radius=10000&query=rest%20area`
          );
          if (response1a.ok) {
            const data1a = await response1a.json();
            stops1 = stops1.concat(data1a.results || []);
          }
          
          // Strategy 2: Search for "service area"
          const response1b = await fetch(
            `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${stop1Coord.latitude}&lon=${stop1Coord.longitude}&radius=10000&query=service%20area`
          );
          if (response1b.ok) {
            const data1b = await response1b.json();
            stops1 = stops1.concat(data1b.results || []);
          }
          
          // Filter results: Accept motorway services, rest areas, truck stops
          // Be specific - include EU/UK terms, exclude garages/repairs
          const filteredStops1 = stops1.filter((r: any) => {
            const name = (r.poi?.name || '').toLowerCase();
            const categories = (r.poi?.categories || []).map((c: string) => c.toLowerCase());
            const categoryString = categories.join(' ');

            const includeNameKeywords = [
              'service area',
              'motorway services',
              'motorway service',
              'rest area',
              'truck stop',
              'services',
              'service',
              'motorway',
              'aire',
              'rastplatz',
              'raststätte',
              'autohof',
              'autobahn',
              'area di servizio',
              'aire de',
              'parking',
            ];
            const includeCategoryKeywords = ['rest', 'service', 'truck', 'parking', 'motorway'];
            const excludeKeywords = [
              'garage',
              'mechanic',
              'auto repair',
              'bodyshop',
              'tyre',
              'tire',
              'car wash',
              'dealer',
              'dealership',
              'mot',
              'inspection',
              'spares',
            ];

            const hasIncludeName = includeNameKeywords.some((keyword) => name.includes(keyword));
            const hasIncludeCategory = includeCategoryKeywords.some((keyword) => categoryString.includes(keyword));
            const hasExcludeName = excludeKeywords.some((keyword) => name.includes(keyword));
            const hasExcludeCategory = excludeKeywords.some((keyword) => categoryString.includes(keyword));

            return (hasIncludeName || hasIncludeCategory) && !hasExcludeName && !hasExcludeCategory;
          }).slice(0, 3); // Get top 3 candidates
          
          console.log(`Found ${stops1.length} raw results, ${filteredStops1.length} filtered for first break`);
          if (filteredStops1.length > 0) {
            console.log(`First break candidates: ${filteredStops1.map((s: any) => s.poi?.name).join(', ')}`);
          }
          
          if (filteredStops1.length > 0) {
            setPlannedBreakStop({
              latitude: filteredStops1[0].position.lat,
              longitude: filteredStops1[0].position.lon,
              name: filteredStops1[0].poi?.name || 'Rest Area',
              timeToBreak: 150, // 2.5 hours
              progressPercent: stop1ProgressPercent,
            });
            console.log(`✅ First break: ${filteredStops1[0].poi?.name} at ${stop1ProgressPercent.toFixed(1)}% of route (2.5hrs)`);
          } else {
            // No rest areas found - just alert driver at 2.5 hours
            console.log(`❌ No rest areas found for first break - will alert driver at 2.5hrs`);
            setPlannedBreakStop(null); // Don't show marker if no proper rest stop
          }
        } catch (error) {
          console.error('Failed to find first break stop:', error);
        }
      }
      
      if (stop2Index < routeCoords.length - 1) {
        const stop2Coord = routeCoords[stop2Index];
        try {
          // Try multiple search strategies to find motorway services in different countries
          let stops2: any[] = [];
          
          // Strategy 1: Search for "rest area"
          const response2a = await fetch(
            `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${stop2Coord.latitude}&lon=${stop2Coord.longitude}&radius=10000&query=rest%20area`
          );
          if (response2a.ok) {
            const data2a = await response2a.json();
            stops2 = stops2.concat(data2a.results || []);
          }
          
          // Strategy 2: Search for "service area"
          const response2b = await fetch(
            `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${stop2Coord.latitude}&lon=${stop2Coord.longitude}&radius=10000&query=service%20area`
          );
          if (response2b.ok) {
            const data2b = await response2b.json();
            stops2 = stops2.concat(data2b.results || []);
          }
          
          // Filter results with EU/UK-specific criteria
          const filteredStops2 = stops2.filter((r: any) => {
            const name = (r.poi?.name || '').toLowerCase();
            const categories = (r.poi?.categories || []).map((c: string) => c.toLowerCase());
            const categoryString = categories.join(' ');

            const includeNameKeywords = [
              'service area',
              'motorway services',
              'motorway service',
              'rest area',
              'truck stop',
              'services',
              'service',
              'motorway',
              'aire',
              'rastplatz',
              'raststätte',
              'autohof',
              'autobahn',
              'area di servizio',
              'aire de',
              'parking',
            ];
            const includeCategoryKeywords = ['rest', 'service', 'truck', 'parking', 'motorway'];
            const excludeKeywords = [
              'garage',
              'mechanic',
              'auto repair',
              'bodyshop',
              'tyre',
              'tire',
              'car wash',
              'dealer',
              'dealership',
              'mot',
              'inspection',
              'spares',
            ];

            const hasIncludeName = includeNameKeywords.some((keyword) => name.includes(keyword));
            const hasIncludeCategory = includeCategoryKeywords.some((keyword) => categoryString.includes(keyword));
            const hasExcludeName = excludeKeywords.some((keyword) => name.includes(keyword));
            const hasExcludeCategory = excludeKeywords.some((keyword) => categoryString.includes(keyword));

            return (hasIncludeName || hasIncludeCategory) && !hasExcludeName && !hasExcludeCategory;
          }).slice(0, 3);
          
          console.log(`Found ${stops2.length} raw results, ${filteredStops2.length} filtered for second break`);
          if (filteredStops2.length > 0) {
            console.log(`Second break candidates: ${filteredStops2.map((s: any) => s.poi?.name).join(', ')}`);
          }
          
          if (filteredStops2.length > 0) {
            setPlannedBreakStop2({
              latitude: filteredStops2[0].position.lat,
              longitude: filteredStops2[0].position.lon,
              name: filteredStops2[0].poi?.name || 'Rest Area',
              timeToBreak: 270, // 4.5 hours
              progressPercent: stop2ProgressPercent,
            });
            console.log(`✅ Second break: ${filteredStops2[0].poi?.name} at ${stop2ProgressPercent.toFixed(1)}% of route (4.5hrs)`);
          } else {
            // No rest areas found - just alert driver at 4.5 hours
            console.log(`❌ No rest areas found for second break - will alert driver at 4.5hrs`);
            setPlannedBreakStop2(null); // Don't show marker if no proper rest stop
          }
        } catch (error) {
          console.error('Failed to find second break stop:', error);
        }
      }
      return;
    }
    
    // Single break at 4 hours (240 minutes)
    const BREAK_TIME_MINUTES = 240; // 4 hours
    const breakAtPercent = BREAK_TIME_MINUTES / totalTimeMinutes; // Decimal (0-1)
    const breakProgressPercent = breakAtPercent * 100; // For progress bar (0-100)
    const breakPointIndex = Math.floor(routeCoords.length * breakAtPercent);
    
    console.log(`Single break: Break at ${breakProgressPercent.toFixed(1)}% of route (${BREAK_TIME_MINUTES}min / ${totalTimeMinutes}min total)`);
    
    if (breakPointIndex >= routeCoords.length - 1) return;
    
    const breakCoord = routeCoords[breakPointIndex];
    
    // Search for motorway services or truck stops with multiple strategies
    try {
      setBreakStopSearchProgress(50);
      
      let stops: any[] = [];
      
      // Strategy 1: Search for "rest area"
      const responsea = await fetch(
        `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${breakCoord.latitude}&lon=${breakCoord.longitude}&radius=10000&query=rest%20area`
      );
      if (responsea.ok) {
        const dataa = await responsea.json();
        stops = stops.concat(dataa.results || []);
      }
      
      // Strategy 2: Search for "service area"
      const responseb = await fetch(
        `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${breakCoord.latitude}&lon=${breakCoord.longitude}&radius=10000&query=service%20area`
      );
      if (responseb.ok) {
        const datab = await responseb.json();
        stops = stops.concat(datab.results || []);
      }
      
      // Filter for rest areas with EU/UK-specific criteria
      const filteredStops = stops.filter((r: any) => {
        const name = (r.poi?.name || '').toLowerCase();
        const categories = (r.poi?.categories || []).map((c: string) => c.toLowerCase());
        const categoryString = categories.join(' ');

        const includeNameKeywords = [
          'service area',
          'motorway services',
          'motorway service',
          'rest area',
          'truck stop',
          'services',
          'service',
          'motorway',
          'aire',
          'rastplatz',
          'raststätte',
          'autohof',
          'autobahn',
          'area di servizio',
          'aire de',
          'parking',
        ];
        const includeCategoryKeywords = ['rest', 'service', 'truck', 'parking', 'motorway'];
        const excludeKeywords = [
          'garage',
          'mechanic',
          'auto repair',
          'bodyshop',
          'tyre',
          'tire',
          'car wash',
          'dealer',
          'dealership',
          'mot',
          'inspection',
          'spares',
        ];

        const hasIncludeName = includeNameKeywords.some((keyword) => name.includes(keyword));
        const hasIncludeCategory = includeCategoryKeywords.some((keyword) => categoryString.includes(keyword));
        const hasExcludeName = excludeKeywords.some((keyword) => name.includes(keyword));
        const hasExcludeCategory = excludeKeywords.some((keyword) => categoryString.includes(keyword));

        return (hasIncludeName || hasIncludeCategory) && !hasExcludeName && !hasExcludeCategory;
      }).slice(0, 3);
      
      console.log(`Found ${stops.length} raw results, ${filteredStops.length} filtered for single break`);
      if (filteredStops.length > 0) {
        console.log(`Single break candidates: ${filteredStops.map((s: any) => s.poi?.name).join(', ')}`);
      }
      
      if (filteredStops.length > 0) {
        setPlannedBreakStop({
          latitude: filteredStops[0].position.lat,
          longitude: filteredStops[0].position.lon,
          name: filteredStops[0].poi?.name || t('breaks.restArea'),
          timeToBreak: 240,
          progressPercent: breakProgressPercent,
        });
        console.log(`✅ Found single break stop: ${filteredStops[0].poi?.name} at ${breakProgressPercent.toFixed(1)}% of route`);
      } else {
        // No rest areas found - just alert driver at 4 hours
        console.log(`❌ No rest areas found - will alert driver at 4hrs`);
        setPlannedBreakStop(null);
      }
      setBreakStopSearchProgress(0);
    } catch (error) {
      console.error('Failed to search for rest areas:', error);
      setBreakStopSearchProgress(0);
      // Search failed - just alert driver at 4 hours without specific location
      console.log('❌ Search failed - will alert driver at 4hrs without specific rest stop');
      setPlannedBreakStop(null);
    }
  };

  const logBreak = (durationMinutes: number) => {
    const breakRecord = { startTime: Date.now(), duration: durationMinutes };
    setBreakHistory([...breakHistory, breakRecord]);
    setLastBreakTime(Date.now());
    setShowBreakAlert(false);
    setBreakAlertStage(null);
    
    // Reset actual driving time counter
    setActualDrivingStartTime(Date.now());
    setActualDrivingMinutes(0);
    
    Alert.alert(
      t('breaks.breakLoggedTitle'),
      t('breaks.breakLoggedMessage', { minutes: durationMinutes }),
      [{ text: t('common.ok') }]
    );
    
    console.log(`🚌 Break logged: ${durationMinutes} mins - driving timer reset`);
  };

  const calculateTotalDistance = (coords: { latitude: number; longitude: number }[]) => {
    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      total += calculateDistance(
        coords[i].latitude,
        coords[i].longitude,
        coords[i + 1].latitude,
        coords[i + 1].longitude
      );
    }
    return total;
  };

  // Calculate and format break information for route display
  const getBreakInfo = (durationMin: number) => {
    if (durationMin < 270) return ''; // < 4.5 hours, no break needed
    
    // EU regulation: 4.5 hours driving = 1x 45min break
    // Each additional 4.5 hours = 1 more break
    const breaksNeeded = Math.ceil((durationMin - 270) / 270);
    const totalBreakMinutes = breaksNeeded * 45;
    
    const breakText = breaksNeeded === 1 ? `1x 45min break` : `${breaksNeeded}x 45min breaks`;
    console.log(`📊 Break calc: ${durationMin}min → ${breaksNeeded}x breaks (${breakText})`);
    return ` (${breakText})`;
  };

  // Calculate simple navigation camera config similar to Google Maps/TomTom
  // Just follows user position with heading and consistent tilt
  // Navigation camera with improved forward-looking perspective
  const getNavigationCamera = (lat: number, lng: number, heading: number) => {
    // Calculate a point ahead of current position to shift camera view forward
    const R = 6371; // Earth's radius in km
    const distanceAhead = 0.15; // 150 meters ahead
    
    // Calculate forward point
    const distRad = distanceAhead / R;
    const headingRad = heading * Math.PI / 180;
    const latRad = lat * Math.PI / 180;
    const lngRad = lng * Math.PI / 180;
    
    const forwardLat = Math.asin(Math.sin(latRad) * Math.cos(distRad) +
                                 Math.cos(latRad) * Math.sin(distRad) * Math.cos(headingRad));
    const forwardLng = lngRad + Math.atan2(Math.sin(headingRad) * Math.sin(distRad) * Math.cos(latRad),
                                           Math.cos(distRad) - Math.sin(latRad) * Math.sin(forwardLat));
    
    return {
      center: {
        latitude: lat + (forwardLat - latRad) * 180 / Math.PI * 0.5, // Shift view slightly forward
        longitude: lng + (forwardLng - lngRad) * 180 / Math.PI * 0.5,
      },
      zoom: 18,        // Increased zoom for closer view
      heading: heading || 0,
      pitch: 75,       // Increased tilt to 75 degrees for dramatic forward-looking perspective
    };
  };

  // Fetch route when destination changes
  useEffect(() => {
    if (location && destination) {
      fetchRoute(
        location.coords.latitude,
        location.coords.longitude,
        destination.lat,
        destination.lng
      );
    }
  }, [destination]);

  // Animate camera to user's location on app startup
  useEffect(() => {
    if (location && mapRef.current && !isNavigating && !userHasPanned) {
      mapRef.current.animateCamera({
        center: {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        },
        zoom: 16,
        heading: 0,
        pitch: 0,
      }, { duration: 800 });
    }
  }, [location?.coords.latitude, location?.coords.longitude]); // Only trigger on location change, not navigation

  // Immediately apply 3D camera when navigation starts
  useEffect(() => {
    if (isNavigating && location && mapRef.current) {
      const cameraConfig = getNavigationCamera(
        location.coords.latitude,
        location.coords.longitude,
        location.coords.heading || 0
      );
      
      mapRef.current.animateCamera(cameraConfig, { duration: 500 });
    }
  }, [isNavigating]);

  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg(t('alerts.permissionDenied'));
        return;
      }

      // CRITICAL: Get an immediate fresh location on app startup (no cached data)
      console.log('🔄 Fetching fresh GPS location on app startup...');
      try {
        const freshLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation,
        });
        
        console.log(`✅ Fresh location acquired: ${freshLocation.coords.latitude.toFixed(5)}, ${freshLocation.coords.longitude.toFixed(5)} (accuracy: ${freshLocation.coords.accuracy?.toFixed(1)}m)`);
        
        // Reset Kalman filter to this fresh location
        kalmanStateRef.current = {
          lat: freshLocation.coords.latitude,
          lon: freshLocation.coords.longitude,
          accuracy: freshLocation.coords.accuracy || 50,
          P: [[1, 0], [0, 1]],
          R: [[100, 0], [0, 100]],
          Q: [[0.001, 0], [0, 0.001]],
        };
        
        // Reset velocity filter
        lastValidLocationRef.current = {
          lat: freshLocation.coords.latitude,
          lon: freshLocation.coords.longitude,
          timestamp: freshLocation.timestamp,
        };
        
        // Set initial location
        setLocation(freshLocation);
        setHeading(freshLocation.coords.heading || 0);
        
        // Location acquired - ready for navigation
        setIsAcquiringGPS(false);
      } catch (error) {
        console.warn('⚠️ Failed to get fresh location on startup:', error);
        // Fall through to watcher - it will get location when available
        setIsAcquiringGPS(true);
      }

      // Watch position with IMPROVED parameters for stability
      // - Longer timeInterval to reduce jitter (1000ms = 1 second instead of 250ms)
      // - Larger distanceInterval to filter GPS noise (5m instead of 0.5m)
      // - Best accuracy for navigation
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,    // Increased from 250ms to 1s for stability
          distanceInterval: 5,   // Increased from 0.5m to 5m to reduce noise
        },
        (newLocation) => {
          // Apply comprehensive GPS filtering and smoothing
          const { valid, processed, snapPoint } = filterLocation(newLocation);
          
          if (!valid || !processed) {
            console.log('⏭️  Skipping invalid location reading');
            return;
          }

          // Use snapped position if available during navigation, otherwise use smoothed position
          const finalLocation = snapPoint ? {
            ...processed,
            coords: {
              ...processed.coords,
              latitude: snapPoint.lat,
              longitude: snapPoint.lon,
            }
          } : processed;

          setLocation(finalLocation);
          const speedMps = finalLocation.coords.speed || 0;
          // Clamp speed to 0 if below 1 km/h to prevent GPS noise
          const speedKmh = speedMps * 3.6 < 1 ? 0 : Math.round(speedMps * 3.6);
          setSpeed(speedKmh);
          setHeading(finalLocation.coords.heading || 0);
          
          // On first GPS lock, disable acquiring state
          if (isAcquiringGPS && finalLocation.coords.accuracy && finalLocation.coords.accuracy < 20) {
            console.log('✅ GPS lock acquired with accuracy:', finalLocation.coords.accuracy?.toFixed(1), 'm');
            setIsAcquiringGPS(false);
          }

          // Check if user has deviated from route during navigation (IMPROVED: faster detection + debouncing)
          if (isNavigating && !isPlayingRoute && routeCoordinates.length > 0 && destination && !isAcquiringGPS) {
            let minDistToRoute = Infinity;
            let closestCoordIdx = 0;
            
            for (let idx = 0; idx < routeCoordinates.length; idx++) {
              const coord = routeCoordinates[idx];
              const dist = calculateDistance(
                finalLocation.coords.latitude,
                finalLocation.coords.longitude,
                coord.latitude,
                coord.longitude
              );
              if (dist < minDistToRoute) {
                minDistToRoute = dist;
                closestCoordIdx = idx;
              }
            }
            
            const now = Date.now();
            const timeSinceLastReroute = now - lastRerouteTime;
            
            // If user is more than 100m off route (reduced from 200m) AND at least 5 seconds since last reroute
            if (minDistToRoute > 0.1 && timeSinceLastReroute > 5000 && !isNavigatingRecordedRoute) {
              console.log(`🔄 User deviated from route (${(minDistToRoute * 1000).toFixed(0)}m), rerouting immediately...`);
              setIsRerouting(true);
              setLastRerouteTime(now);
              
              fetchRoute(
                finalLocation.coords.latitude,
                finalLocation.coords.longitude,
                destination.lat,
                destination.lng
              ).finally(() => {
                // Hide rerouting indicator after fetch completes
                setTimeout(() => setIsRerouting(false), 1000);
              });
            }
          }

          // Check if navigating TO recorded route start and arrived
          if (navigatingToRouteStart && loadedRecordedRoute) {
            const startPoint = loadedRecordedRoute.coordinates[0];
            const distToStart = calculateDistance(
              finalLocation.coords.latitude,
              finalLocation.coords.longitude,
              startPoint.latitude,
              startPoint.longitude
            );
            
            // Within 30m of start - begin recorded route guidance
            if (distToStart <= 0.03) {
              console.log('✅ Arrived at recorded route start - beginning route guidance');
              startRecordedRouteGuidance(loadedRecordedRoute);
            }
          }

          // Track progress through recorded route when navigating with real GPS
          if (isNavigatingRecordedRoute && loadedRecordedRoute) {
            const route = loadedRecordedRoute;
            
            // Find closest point on recorded route
            let closestDist = Infinity;
            let closestIdx = recordedRouteProgress;
            
            // Search ahead from current progress (within a window of 50 points)
            const searchStart = Math.max(0, recordedRouteProgress - 10);
            const searchEnd = Math.min(route.coordinates.length, recordedRouteProgress + 50);
            
            for (let i = searchStart; i < searchEnd; i++) {
              const coord = route.coordinates[i];
              const dist = calculateDistance(
                finalLocation.coords.latitude,
                finalLocation.coords.longitude,
                coord.latitude,
                coord.longitude
              );
              
              if (dist < closestDist) {
                closestDist = dist;
                closestIdx = i;
              }
            }
            
            // Update progress
            setRecordedRouteProgress(closestIdx);
            
            // Enhanced bus stop tracking and progression
            if (route.busStops && route.busStops.length > 0) {
              // Track which stop the user has passed (current stop)
              let newCurrentStopIndex = currentStopIndex;
              
              for (let stopIdx = 0; stopIdx < route.busStops.length; stopIdx++) {
                const stop = route.busStops[stopIdx];
                const distToStop = calculateDistance(
                  finalLocation.coords.latitude,
                  finalLocation.coords.longitude,
                  stop.latitude,
                  stop.longitude
                );
                
                // Mark as "passed" when within 30m (current stop)
                if (distToStop <= 0.03 && stopIdx > currentStopIndex) {
                  newCurrentStopIndex = stopIdx;
                  console.log(`✓ Passed stop ${stopIdx}: ${stop.name}`);
                }
                
                // Alert when within 100m (arrival alert)
                if (distToStop <= 0.1 && !alertedBusStops.has(stopIdx)) {
                  const newAlerted = new Set(alertedBusStops);
                  newAlerted.add(stopIdx);
                  setAlertedBusStops(newAlerted);
                  
                  Alert.alert(
                    t('recording.upcomingBusStopTitle'),
                    t('recording.upcomingBusStopMessage', { stopName: stop.name }),
                    [{ text: t('common.ok') }]
                  );
                }
              }
              
              // Update current stop index if changed
              if (newCurrentStopIndex !== currentStopIndex) {
                setCurrentStopIndex(newCurrentStopIndex);
              }
              
              // Detect approaching next stop (200-300m ahead)
              const nextStopIdx = newCurrentStopIndex + 1;
              if (nextStopIdx < route.busStops.length) {
                const nextStop = route.busStops[nextStopIdx];
                const distToNextStop = calculateDistance(
                  finalLocation.coords.latitude,
                  finalLocation.coords.longitude,
                  nextStop.latitude,
                  nextStop.longitude
                );
                
                // Show "approaching" info when within 300m but not yet at 100m
                if (distToNextStop <= 0.3 && distToNextStop > 0.1) {
                  setApproachingStopIndex(nextStopIdx);
                  setApproachingStopDistance(Math.round(distToNextStop * 1000)); // Convert to meters
                  
                  // Play alert sound when first entering 200m approaching zone
                  if (distToNextStop <= 0.2 && !upcomingStopSoundPlayed.has(nextStopIdx)) {
                    const newSoundPlayed = new Set(upcomingStopSoundPlayed);
                    newSoundPlayed.add(nextStopIdx);
                    setUpcomingStopSoundPlayed(newSoundPlayed);
                    
                    // Play sound alert
                    playApproachingStopSound();
                  }
                } else if (distToNextStop > 0.3) {
                  // Clear approaching info if too far
                  setApproachingStopIndex(null);
                  setApproachingStopDistance(null);
                }
              } else {
                // No more stops ahead
                setApproachingStopIndex(null);
                setApproachingStopDistance(null);
              }
            }
            
            // Check if reached terminus (last coordinate within 30m)
            const terminus = route.coordinates[route.coordinates.length - 1];
            const distToTerminus = calculateDistance(
              finalLocation.coords.latitude,
              finalLocation.coords.longitude,
              terminus.latitude,
              terminus.longitude
            );
            
            if (distToTerminus <= 0.03) {
              console.log('🎉 Reached recorded route terminus');
              Alert.alert(
                t('recording.routeCompleteTitle'),
                t('recording.routeCompleteMessage'),
                [
                  {
                    text: t('common.exit'),
                    onPress: () => stopRecordedRouteNavigation(),
                  },
                ]
              );
            }
          }

          // During navigation or recording, follow user with 3D camera like Google Maps
          if (mapRef.current && (isNavigating || isRecording) && !userHasPanned) {
            const rawHeading = finalLocation.coords.heading;
            const speedMps = finalLocation.coords.speed || 0;
            const speedKmh = speedMps * 3.6;
            // Only update camera if heading is valid AND vehicle is moving (>5 km/h) to prevent rotation jitter when stationary
            if (rawHeading !== null && rawHeading !== undefined && rawHeading >= 0 && rawHeading <= 360 && speedKmh > 5) {
              const now = Date.now();
              let nextHeading = rawHeading;
              const lastHeading = lastHeadingRef.current;

              if (lastHeading !== null) {
                const diff = Math.abs(((nextHeading - lastHeading + 540) % 360) - 180);
                if (diff < 5) {
                  nextHeading = lastHeading;
                }
                if (diff > 60 && now - lastHeadingUpdateRef.current < 2000) {
                  return;
                }
              }

              lastHeadingRef.current = nextHeading;
              lastHeadingUpdateRef.current = now;

              const cameraConfig = getNavigationCamera(
                finalLocation.coords.latitude,
                finalLocation.coords.longitude,
                nextHeading
              );
              // Use animateCamera for smooth transitions
              mapRef.current.animateCamera(cameraConfig, { duration: 500 }); // Increased from 250 to 500ms for smoother transitions
            }
          }
          // Note: No auto-pan during exploration - user can explore freely without being pulled back to location
        }
      );
    })();
  }, [isNavigating, isRecording]);

  const region = location
    ? {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }
    : {
        latitude: 51.5074,
        longitude: -0.1278,
        latitudeDelta: 0.1,
        longitudeDelta: 0.1,
      };

  return (
    <View style={styles.container}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      
      {/* Map */}
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={region}
        customMapStyle={darkMapStyle}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={true}
        showsTraffic={true}
        mapType="standard"
        rotateEnabled={true}
        pitchEnabled={true}
        onPanDrag={() => {
          // Stop auto-pan whenever user drags/pans the map
          setUserHasPanned(true);
        }}
        onLongPress={(e) => {
          // Long press to set destination waypoint
          const { latitude, longitude } = e.nativeEvent.coordinate;
          setDestination({
            lat: latitude,
            lng: longitude,
            name: `Waypoint (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
          });
          setUserHasPanned(false);
          Alert.alert('Destination Set', `Tap "Start Navigation" to navigate to this point`);
        }}
      >
        {/* All Alternative Route Lines - show first 3 routes when not navigating */}
        {!isNavigating && alternativeRoutes.length > 0 && alternativeRoutes.slice(0, 3).map((route, index) => {
          const coords = route.legs[0].points.map((point: any) => ({
            latitude: point.latitude,
            longitude: point.longitude,
          }));
          const simplifiedCoords = simplifyRoute(coords, 0.00001);
          
          // Apply TomTom to Google Maps coordinate offset correction
          const correctedCoords = correctCoordinates(simplifiedCoords);
          
          // Color based on route type: fastest=orange, shortest=blue, longest=purple
          const colors = ['#ff9500', '#3b82f6', '#a855f7'];
          const isSelected = index === selectedRouteIndex;
          
          return (
            <View key={`route-${index}`}>
              {/* White background for road adherence */}
              <Polyline
                coordinates={correctedCoords}
                strokeColor="rgba(255, 255, 255, 0.4)"
                strokeWidth={isSelected ? 14 : 12}
                lineJoin="round"
                lineCap="round"
                geodesic={true}
                zIndex={isSelected ? 1 : 0}
              />
              {/* Colored route line */}
              <Polyline
                key={`route-${index}`}
                coordinates={correctedCoords}
                strokeColor={colors[index] || '#64748b'}
                strokeWidth={isSelected ? 10 : 8}
                lineJoin="round"
                lineCap="round"
                geodesic={true}
                zIndex={isSelected ? 2 : 1}
              />
            </View>
          );
        })}

        {/* Traffic visualization on selected route during preview - with pulsing animation */}
        {!isNavigating && destination && selectedRouteIndex === 0 && trafficCoordinateSegments.length > 0 && trafficCoordinateSegments.map((segment, idx) => (
          <View key={`traffic-container-${idx}`}>
            {/* Base traffic line */}
            <Polyline
              key={`traffic-base-${idx}`}
              coordinates={segment}
              strokeColor="#ff8c00"
              strokeWidth={12}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={3}
            />
            
            {/* Animated glow effect layer 1 */}
            <Animated.View
              style={{
                opacity: trafficAnimPulse.interpolate({
                  inputRange: [0.5, 1],
                  outputRange: [0.3, 0.8],
                }),
              }}
            >
              <Polyline
                key={`traffic-glow-1-${idx}`}
                coordinates={segment}
                strokeColor="#ffaa33"
                strokeWidth={16}
                lineJoin="round"
                lineCap="round"
                geodesic={true}
                zIndex={2}
              />
            </Animated.View>
            
            {/* Animated glow effect layer 2 */}
            <Animated.View
              style={{
                opacity: trafficAnimPulse.interpolate({
                  inputRange: [0.5, 1],
                  outputRange: [0.1, 0.4],
                }),
              }}
            >
              <Polyline
                key={`traffic-glow-2-${idx}`}
                coordinates={segment}
                strokeColor="#ffcc66"
                strokeWidth={20}
                lineJoin="round"
                lineCap="round"
                geodesic={true}
                zIndex={1}
              />
            </Animated.View>
          </View>
        ))}
        
        {/* Single Route Line - show only when navigating (always blue) */}
        {isNavigating && routeCoordinates.length > 0 && (
          <View>
            {/* White background polyline for road adherence effect */}
            <Polyline
              coordinates={routeCoordinates}
              strokeColor="rgba(255, 255, 255, 0.6)"
              strokeWidth={18}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={1}
            />
            {/* Main blue navigation line */}
            <Polyline
              coordinates={routeCoordinates}
              strokeColor="#3b82f6"
              strokeWidth={14}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={2}
            />
          </View>
        )}

        {/* Recording Route Line (yellow) */}
        {isRecording && recordingCoordinates.length > 1 && (
          <View>
            {/* White background layer */}
            <Polyline
              coordinates={recordingCoordinates}
              strokeColor="rgba(255, 255, 255, 0.5)"
              strokeWidth={15}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={1}
            />
            {/* Yellow recording line */}
            <Polyline
              coordinates={recordingCoordinates}
              strokeColor="#fbbf24"
              strokeWidth={12}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={2}
            />
          </View>
        )}

        {/* Loaded Recorded Route Line (purple) */}
        {loadedRecordedRoute && !isNavigating && loadedRecordedRoute.coordinates.length > 1 && (
          <View>
            {/* White background layer */}
            <Polyline
              coordinates={loadedRecordedRoute.coordinates}
              strokeColor="rgba(255, 255, 255, 0.5)"
              strokeWidth={15}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={1}
            />
            {/* Purple recorded route line */}
            <Polyline
              coordinates={loadedRecordedRoute.coordinates}
              strokeColor="#a78bfa"
              strokeWidth={12}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={2}
            />
          </View>
        )}

        {/* Bus Stops from Recording */}
        {isRecording && recordingBusStops.map((stop, idx) => (
          <Marker
            key={`recording-stop-${idx}`}
            coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <BusStopMarker />
          </Marker>
        ))}

        {/* Bus Stops from Loaded Route */}
        {loadedRecordedRoute && loadedRecordedRoute.busStops.map((stop: any, idx: number) => (
          <Marker
            key={`loaded-stop-${idx}`}
            coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <BusStopMarker />
          </Marker>
        ))}

        {/* Route Start Marker (Loaded Recorded Route) */}
        {loadedRecordedRoute && loadedRecordedRoute.coordinates.length > 0 && (
          <Marker
            coordinate={{
              latitude: loadedRecordedRoute.coordinates[0].latitude,
              longitude: loadedRecordedRoute.coordinates[0].longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#22C55E', borderWidth: 2, borderColor: '#15803D', justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontSize: 18, color: 'white' }}>✓</Text>
            </View>
          </Marker>
        )}

        {/* Route Finish Marker (Loaded Recorded Route) */}
        {loadedRecordedRoute && loadedRecordedRoute.coordinates.length > 0 && (
          <Marker
            coordinate={{
              latitude: loadedRecordedRoute.coordinates[loadedRecordedRoute.coordinates.length - 1].latitude,
              longitude: loadedRecordedRoute.coordinates[loadedRecordedRoute.coordinates.length - 1].longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#EF4444', borderWidth: 2, borderColor: '#DC2626', justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontSize: 18 }}>⊗</Text>
            </View>
          </Marker>
        )}

        {/* Destination Marker */}
        {destination && (
          <Marker
            coordinate={{ latitude: destination.lat, longitude: destination.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#8B5CF6', borderWidth: 2, borderColor: '#6D28D9', justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontSize: 20 }}>📍</Text>
            </View>
          </Marker>
        )}

        {/* Planned Break Stop Marker(s) - visible during navigation */}
        {plannedBreakStop && (
          <Marker
            coordinate={{ latitude: plannedBreakStop.latitude, longitude: plannedBreakStop.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
            title={breakPreference === 'split'
              ? t('breaks.markerFirstTitle', { minutes: 15 })
              : breakPreference === 'manual'
                ? t('breaks.markerManualTitle')
                : t('breaks.markerSingleTitle', { minutes: 45 })}
            description={t('breaks.markerDescription', {
              name: plannedBreakStop.name,
              time: formatBreakTimeLabel(plannedBreakStop.timeToBreak),
            })}
          >
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#10B981', borderWidth: 3, borderColor: '#059669', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 4, elevation: 6 }}>
              <Text style={{ fontSize: 20 }}>☕</Text>
            </View>
          </Marker>
        )}
        
        {/* Second break stop for split break mode */}
        {plannedBreakStop2 && breakPreference === 'split' && (
          <Marker
            coordinate={{ latitude: plannedBreakStop2.latitude, longitude: plannedBreakStop2.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
            title={t('breaks.markerSecondTitle', { minutes: 30 })}
            description={t('breaks.markerDescription', {
              name: plannedBreakStop2.name,
              time: formatBreakTimeLabel(plannedBreakStop2.timeToBreak),
            })}
          >
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#F59E0B', borderWidth: 3, borderColor: '#D97706', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 4, elevation: 6 }}>
              <Text style={{ fontSize: 20 }}>☕</Text>
            </View>
          </Marker>
        )}

        {/* Navigation Arrow Marker - custom instead of blue blip */}
        {location && (
          <Marker
            coordinate={{
              latitude: location.coords.latitude,
              longitude: location.coords.longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <NavigationArrowMarker />
          </Marker>
        )}

        {/* Road Restriction Markers - Only in Bus Mode */}
        {isBusMode && !isNavigating && roadRestrictions.map((restriction) => (
          <Marker
            key={restriction.id}
            coordinate={{
              latitude: restriction.latitude,
              longitude: restriction.longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.restrictionMarker}>
              <Text style={styles.restrictionMarkerText}>⚠️</Text>
            </View>
          </Marker>
        ))}

        {/* Road Hazard Markers - Show during navigation if within 5km */}
        {isNavigating && location && hazards.map((hazard) => {
          // Convert database strings to numbers
          const hazardLat = parseFloat(hazard.latitude);
          const hazardLng = parseFloat(hazard.longitude);
          
          const distToHazard = calculateDistance(
            location.coords.latitude,
            location.coords.longitude,
            hazardLat,
            hazardLng
          );
          
          // Only show hazards within 5km of current location
          if (distToHazard > 5) return null;
          
          // Get emoji for hazard type
          const hazardEmoji = getHazardEmoji(hazard.type);
          
          // Calculate how old the report is
          const ageMinutes = Math.floor((Date.now() - hazard.timestamp) / (1000 * 60));
          const ageHours = Math.floor(ageMinutes / 60);
          const ageText = ageMinutes < 60
            ? t('hazards.ageMinutes', { minutes: ageMinutes })
            : t('hazards.ageHours', { hours: ageHours });
          
          // Show faded/greyed out if close to 24 hours old
          const agePercent = ageHours / 24;
          const opacity = Math.max(0.4, 1 - agePercent * 0.3);
          
          return (
            <Marker
              key={hazard.id}
              coordinate={{
                latitude: hazardLat,
                longitude: hazardLng,
              }}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <View style={[styles.hazardMarker, { opacity }]}>
                <Text style={styles.hazardMarkerText}>{hazardEmoji}</Text>
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* GPS Acquiring Indicator - Shows during initial GPS lock */}
      {isAcquiringGPS && (
        <View style={{
          position: 'absolute',
          top: 140,
          left: '50%',
          marginLeft: -80,
          backgroundColor: 'rgba(59, 130, 246, 0.95)',
          paddingVertical: 12,
          paddingHorizontal: 16,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: '#3b82f6',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.3,
          shadowRadius: 6,
          elevation: 5,
          flexDirection: 'row',
          alignItems: 'center',
          zIndex: 100,
        }}>
          <Text style={{
            fontSize: 18,
            marginRight: 8,
          }}>🛰️</Text>
          <Text style={{
            color: '#fff',
            fontSize: 12,
            fontWeight: '600',
          }}>Acquiring GPS signal...</Text>
        </View>
      )}

      {/* Rerouting Indicator - Shows when actively rerouting */}
      {isRerouting && (
        <View style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          marginLeft: -90,
          marginTop: -40,
          backgroundColor: 'rgba(234, 179, 8, 0.95)',
          paddingVertical: 16,
          paddingHorizontal: 20,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: '#eab308',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.4,
          shadowRadius: 10,
          elevation: 8,
          alignItems: 'center',
          zIndex: 101,
        }}>
          <Text style={{
            fontSize: 20,
            marginBottom: 8,
          }}>🔄</Text>
          <Text style={{
            color: '#000',
            fontSize: 14,
            fontWeight: 'bold',
            textAlign: 'center',
          }}>Calculating New Route</Text>
          <Text style={{
            color: 'rgba(0, 0, 0, 0.7)',
            fontSize: 11,
            marginTop: 4,
            textAlign: 'center',
          }}>Please wait...</Text>
        </View>
      )}

      {/* Hamburger Menu Button - Top Left */}
      <TouchableOpacity 
        style={styles.hamburgerButton}
        onPress={() => setShowMenuDrawer(true)}
      >
        <Text style={styles.hamburgerIcon}>☰</Text>
      </TouchableOpacity>

      {/* Destination Button - Top Center */}
      {!isRecording && (
        <TouchableOpacity 
          style={styles.destinationButtonTop}
          onPress={() => setShowDestinationModal(true)}
        >
          <Text style={styles.destinationButtonIcon}>🎯</Text>
          <Text style={styles.destinationButtonText}>
            {destination ? destination.name : t('common.setDestination')}
          </Text>
          {destination && (
            <TouchableOpacity onPress={clearDestination} style={styles.clearButtonInline}>
              <Text style={styles.clearButtonText}>✕</Text>
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      )}

      {/* Recording Controls - Floating Buttons (only during recording) */}
      {isRecording && (
        <View style={styles.recordingControlsFloating}>
          <TouchableOpacity 
            style={[styles.floatingButton, styles.stopRecordingButton]}
            onPress={stopRecording}
          >
            <Text style={styles.floatingButtonIcon}>⏹️</Text>
            <Text style={styles.floatingButtonText}>{t('recording.stop')}</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.floatingButton, styles.addStopButton]}
            onPress={addBusStop}
          >
            <Text style={styles.floatingButtonIcon}>🚏</Text>
            <Text style={styles.floatingButtonText}>{t('recording.busStop')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Playback Controls - Floating Buttons (only during preview playback) */}
      {isPlayingRoute && (
        <View style={styles.recordingControlsFloating}>
          <TouchableOpacity 
            style={[styles.floatingButton, styles.stopRecordingButton]}
            onPress={stopRoutePlayback}
          >
            <Text style={styles.floatingButtonIcon}>⏹️</Text>
            <Text style={styles.floatingButtonText}>Stop Preview</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Stop Recorded Route Navigation Button */}
      {isNavigatingRecordedRoute && (
        <View style={styles.recordingControlsFloating}>
          <TouchableOpacity 
            style={[styles.floatingButton, styles.stopRecordingButton]}
            onPress={stopRecordedRouteNavigation}
          >
            <Text style={styles.floatingButtonIcon}>⏹️</Text>
            <Text style={styles.floatingButtonText}>Stop Route Nav</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Report Hazard Button - Floating Button (only during regular navigation) */}
      {isNavigating && !isRecording && !isPlayingRoute && !isNavigatingRecordedRoute && (
        <TouchableOpacity 
          style={styles.reportHazardButton}
          onPress={() => setShowReportHazardModal(true)}
        >
          <Text style={styles.reportHazardIcon}>⚠️</Text>
          <Text style={styles.reportHazardText}>{t('hazards.reportButton')}</Text>
        </TouchableOpacity>
      )}

      {/* Route Progress Bar - Vertical on Right Side */}
      {isNavigating && (
        <View style={styles.routeProgressBar}>
          {/* Background track */}
          <View style={styles.progressTrack}>
            {/* Break stop indicators - dynamically positioned based on route duration */}
            {plannedBreakStop && (
              <View
                style={{
                  position: 'absolute',
                  width: '100%',
                  height: 4,
                  backgroundColor: '#10B981',
                  top: `${plannedBreakStop.progressPercent}%`,
                  zIndex: 5,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.3,
                  shadowRadius: 3,
                  elevation: 4,
                }}
              />
            )}
            
            {/* Second break marker for split mode */}
            {plannedBreakStop2 && breakPreference === 'split' && (
              <View
                style={{
                  position: 'absolute',
                  width: '100%',
                  height: 4,
                  backgroundColor: '#F59E0B',
                  top: `${plannedBreakStop2.progressPercent}%`,
                  zIndex: 5,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.3,
                  shadowRadius: 3,
                  elevation: 4,
                }}
              />
            )}
            
            {/* Traffic segments in red */}
            {trafficSegments.map((segment, idx) => (
              <View
                key={`traffic-${idx}`}
                style={[
                  styles.trafficSegment,
                  {
                    top: `${segment.start}%`,
                    height: `${segment.end - segment.start}%`,
                  },
                ]}
              />
            ))}
            
            {/* Progress indicator - blue */}
            <View
              style={[
                styles.progressIndicator,
                {
                  height: `${Math.min(calculateRouteProgress(), 100)}%`,
                },
              ]}
            />
          </View>
          
          {/* Progress percentage text */}
          <Text style={styles.progressText}>
            {Math.round(calculateRouteProgress())}%
          </Text>
        </View>
      )}
      
      {/* Speed Circles (Bottom Right) - Current Speed and Road Speed Limit */}
      {location && (
        <>
          {/* Current Speed Circle (Right) */}
          <View style={styles.speedCircle}>
            {(() => {
              const rawSpeed = (location.coords.speed ?? 0) * 3.6;
              // Clamp speed to 0 if below 1 km/h to prevent GPS noise
              const speedKmh = rawSpeed < 1 ? 0 : rawSpeed;
              const displaySpeed = convertSpeed(speedKmh);
              const overspeedAmount = currentRoadSpeedLimit > 0 ? speedKmh - currentRoadSpeedLimit : 0;
              let speedColor = '#fff'; // Default white
              
              if (currentRoadSpeedLimit > 0) {
                if (overspeedAmount >= 5) {
                  speedColor = '#ef4444'; // Red if 5+ km/h over
                } else if (overspeedAmount >= 2) {
                  speedColor = '#f97316'; // Orange if 2+ km/h over
                }
              }
              
              return (
                <>
                  <Text style={[styles.speedValue, { color: speedColor }]}>
                    {Math.round(displaySpeed)}
                  </Text>
                  <Text style={styles.speedUnit}>{getSpeedUnitLabel()}</Text>
                </>
              );
            })()}
          </View>

          {/* Road Speed Limit Circle (Left) - Only during navigation with limit data */}
          {isNavigating && currentRoadSpeedLimit > 0 && (
            <View style={styles.speedLimitCircle}>
              <Text style={styles.speedLimitValue}>{Math.round(convertSpeed(currentRoadSpeedLimit))}</Text>
              <Text style={styles.speedLimitUnit}>{t('status.limit')}</Text>
            </View>
          )}
        </>
      )}

      {/* Speed Warning Indicator */}
      {enableSpeedWarning && isNavigating && location && currentRoadSpeedLimit > 0 && (
        <View style={[
          styles.speedWarningBadge,
          (location.coords.speed ?? 0) * 3.6 > currentRoadSpeedLimit && styles.speedWarningBadgeActive
        ]}>
          <Text style={styles.speedWarningLabel}>{t('status.limit')}</Text>
          <Text style={styles.speedWarningValue}>{Math.round(convertSpeed(currentRoadSpeedLimit))}</Text>
          <Text style={styles.speedWarningUnit}>{getSpeedUnitLabel()}</Text>
        </View>
      )}

      {/* Passenger Counter - Only visible in bus mode */}
      {isBusMode && (
        <View style={styles.passengerCounterContainer}>
          <TouchableOpacity
            style={styles.passengerControlButton}
            onPress={() => setPassengers(Math.max(0, passengers - 1))}
          >
            <Text style={styles.passengerControlText}>-</Text>
          </TouchableOpacity>
          <View style={styles.passengerCountContainer}>
            <Text style={styles.passengerIcon}>👥</Text>
            <Text style={styles.passengerCount}>{passengerDisplay}</Text>
          </View>
          <TouchableOpacity
            style={styles.passengerControlButton}
            onPress={() => setPassengers(passengers + 1)}
          >
            <Text style={styles.passengerControlText}>+</Text>
          </TouchableOpacity>
        </View>
      )}

      {isBusMode && isOverCapacity && (
        <View style={styles.passengerWarningBadge}>
          <Text style={styles.passengerWarningText}>{t('passengers.overCapacity')}</Text>
        </View>
      )}

      {/* Slide-up Bottom Toolbar - Always Visible */}
      {location && (
        <Animated.View
          {...toolbarPanResponder.panHandlers}
          style={[
            styles.bottomToolbar,
            {
              height: toolbarHeight.interpolate({
                inputRange: [0, 1],
                outputRange: [80, 560],
              }),
            },
          ]}
        >
          <View style={styles.toolbarHandle}>
            <View style={styles.toolbarHandleBar} />
          </View>
          
          <View style={styles.toolbarCollapsedContent}>
            <TouchableOpacity
              style={[styles.toolbarQuickButton, { flex: 1, marginRight: 4 }]}
              onPress={() => isBusMode ? findNearbyBusParking() : findNearbyCarParking()}
            >
              <Text style={styles.toolbarQuickIcon}>🅿️</Text>
              <Text style={styles.toolbarQuickLabel}>
                {t('parking.short') || 'Park'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toolbarQuickButton, { flex: 1, marginHorizontal: 4 }]}
              onPress={() => findNearbyRestStops()}
            >
              <Text style={styles.toolbarQuickIcon}>🚦</Text>
              <Text style={styles.toolbarQuickLabel}>
                {t('restStops.short') || 'Rest'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toolbarQuickButton, { flex: 1, marginLeft: 4 }]}
              onPress={() => findNearbyPetrolStations()}
            >
              <Text style={styles.toolbarQuickIcon}>⛽</Text>
              <Text style={styles.toolbarQuickLabel}>
                {t('petrolStations.short') || 'Fuel'}
              </Text>
            </TouchableOpacity>
          </View>

          <Animated.View
            style={[
              styles.toolbarExpandedContent,
              {
                opacity: toolbarHeight,
                display: toolbarExpanded ? 'flex' : 'none',
              },
            ]}
          >
            {isBusMode && (
              <View style={styles.preUseQuickCard}>
                <View style={styles.preUseQuickHeader}>
                  <Text style={styles.preUseQuickTitle}>
                    {t('preUseChecks.button') || 'Pre-Use Checks'}
                  </Text>
                  <Text style={styles.preUseQuickStatus}>{getLastPreUseCheckLabel()}</Text>
                </View>
                <TouchableOpacity
                  style={styles.preUseQuickButton}
                  onPress={() => setShowPreUseModal(true)}
                >
                  <Text style={styles.preUseQuickButtonText}>
                    {t('preUseChecks.open') || 'Open checks'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            <Text style={styles.toolbarTitle}>{t('common.quickActions') || 'Quick Actions'}</Text>
            <View style={styles.toolbarContent}>
              <TouchableOpacity
                style={styles.toolbarActionButton}
                onPress={() => isBusMode ? findNearbyBusParking() : findNearbyCarParking()}
              >
                <View style={styles.toolbarActionIconContainer}>
                  <Text style={styles.toolbarActionIcon}>🅿️</Text>
                </View>
                <Text style={styles.toolbarActionLabel}>
                  {isBusMode ? t('parking.busParking') : t('parking.carParking')}
                </Text>
                <Text style={styles.toolbarActionSubtext}>
                  {t('parking.findNearby') || 'Find nearby parking'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.toolbarActionButton}
                onPress={() => findNearbyRestStops()}
              >
                <View style={styles.toolbarActionIconContainer}>
                  <Text style={styles.toolbarActionIcon}>🚦</Text>
                </View>
                <Text style={styles.toolbarActionLabel}>
                  {t('restStops.title') || 'Rest Stops'}
                </Text>
                <Text style={styles.toolbarActionSubtext}>
                  {t('restStops.subtitle') || 'Motorway services & rest areas'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.toolbarActionButton}
                onPress={() => findNearbyPetrolStations()}
              >
                <View style={styles.toolbarActionIconContainer}>
                  <Text style={styles.toolbarActionIcon}>⛽</Text>
                </View>
                <Text style={styles.toolbarActionLabel}>
                  {t('petrolStations.title') || 'Petrol Stations'}
                </Text>
                <Text style={styles.toolbarActionSubtext}>
                  {t('petrolStations.subtitle') || 'Find fuel nearby'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.toolbarActionButton, styles.toolbarActionButtonDisabled]}
                onPress={() => setShowPreUseModal(true)}
              >
                <View style={styles.toolbarActionIconContainer}>
                  <Text style={styles.toolbarActionIcon}>🧾</Text>
                </View>
                <Text style={styles.toolbarActionLabel}>
                  {t('preUseChecks.button') || 'Pre-Use Checks'}
                </Text>
                <Text style={styles.toolbarActionSubtext}>
                  {t('preUseChecks.subtitle') || 'Start-of-shift checks'}
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </Animated.View>
      )}

      {/* GPS Status */}
      {location && !destination && (
        <View style={styles.gpsStatusBadge}>
          <Text style={styles.gpsStatusText}>{t('status.gpsActive')}</Text>
        </View>
      )}

      {/* Menu Drawer */}
      <Modal
        visible={showMenuDrawer}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowMenuDrawer(false)}
      >
        <View style={styles.menuDrawerOverlay}>
          <TouchableOpacity 
            style={styles.menuDrawerBackdrop}
            activeOpacity={1}
            onPress={() => setShowMenuDrawer(false)}
          />
          <View style={styles.menuDrawerContent}>
            <View style={styles.menuDrawerHeader}>
              <Text style={styles.menuDrawerTitle}>{t('menu.title')}</Text>
              <TouchableOpacity onPress={() => setShowMenuDrawer(false)}>
                <Text style={styles.menuDrawerClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.menuDrawerScroll}>
              {/* Navigation Section */}
              {destination && !isNavigating && (
                <View style={styles.menuSection}>
                  <Text style={styles.menuSectionTitle}>{t('navigation.routes')}</Text>
                  
                  {/* Start Navigation */}
                  <TouchableOpacity 
                    style={[styles.menuItem, styles.menuItemHighlight]}
                    onPress={() => {
                      setIsNavigating(true);
                      setUserHasPanned(false);
                      setShowMenuDrawer(false);
                    }}
                  >
                    <Text style={styles.menuItemIcon}>▶</Text>
                    <Text style={styles.menuItemText}>{t('navigation.startNavigation')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Bus Parking */}
              {isBusMode && location && (
                <View style={styles.menuSection}>
                  <Text style={styles.menuSectionTitle}>{t('parking.sectionTitle')}</Text>
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => {
                      findNearbyBusParking();
                      setShowMenuDrawer(false);
                    }}
                  >
                    <Text style={styles.menuItemIcon}>🅿️</Text>
                    <Text style={styles.menuItemText}>{t('parking.findNearby')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Recording Section */}
              <View style={styles.menuSection}>
                <Text style={styles.menuSectionTitle}>{t('menu.routeRecording')}</Text>
                
                {/* Start Recording (only show if not recording) */}
                {!isRecording && (
                  <TouchableOpacity 
                    style={styles.menuItem}
                    onPress={() => {
                      startRecording();
                      setShowMenuDrawer(false);
                    }}
                  >
                    <Text style={styles.menuItemIcon}>⏺️</Text>
                    <Text style={styles.menuItemText}>{t('recording.record')}</Text>
                  </TouchableOpacity>
                )}

                {/* Saved Routes */}
                <TouchableOpacity 
                  style={styles.menuItem}
                  onPress={() => {
                    setShowLoadedRouteList(true);
                    setShowMenuDrawer(false);
                  }}
                >
                  <Text style={styles.menuItemIcon}>📍</Text>
                  <Text style={styles.menuItemText}>{t('routes.savedRoutesCount', { count: savedRoutes.length })}</Text>
                </TouchableOpacity>
              </View>

              {/* Settings Section */}
              <View style={styles.menuSection}>
                <Text style={styles.menuSectionTitle}>{t('settings.settings')}</Text>
                
                {/* Mode Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.mode')}</Text>
                  <View style={styles.menuToggleContainer}>
                    <TouchableOpacity
                      style={[styles.menuToggleButton, !isBusMode && styles.menuToggleButtonActive]}
                      onPress={() => setIsBusMode(false)}
                    >
                      <Text style={styles.menuToggleText}>{t('settings.car')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.menuToggleButton, isBusMode && styles.menuToggleButtonActive]}
                      onPress={() => setIsBusMode(true)}
                    >
                      <Text style={styles.menuToggleText}>{t('settings.bus')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Bus Dimensions (only if bus mode) */}
                {isBusMode && (
                  <View style={styles.menuDimensionsSection}>
                    <Text style={styles.menuDimensionsTitle}>{t('settings.busDimensions')}</Text>
                    <View style={styles.menuDimensionsGrid}>
                      <View style={styles.menuDimensionInput}>
                        <Text style={styles.menuDimensionLabel}>{t('settings.height')}</Text>
                        <TextInput
                          style={styles.menuDimensionField}
                          value={busHeight}
                          onChangeText={setBusHeight}
                          placeholder={t('settings.heightPlaceholder')}
                          keyboardType="decimal-pad"
                          placeholderTextColor="#666"
                        />
                      </View>
                      <View style={styles.menuDimensionInput}>
                        <Text style={styles.menuDimensionLabel}>{t('settings.width')}</Text>
                        <TextInput
                          style={styles.menuDimensionField}
                          value={busWidth}
                          onChangeText={setBusWidth}
                          placeholder={t('settings.widthPlaceholder')}
                          keyboardType="decimal-pad"
                          placeholderTextColor="#666"
                        />
                      </View>
                      <View style={styles.menuDimensionInput}>
                        <Text style={styles.menuDimensionLabel}>{t('settings.length')}</Text>
                        <TextInput
                          style={styles.menuDimensionField}
                          value={busLength}
                          onChangeText={setBusLength}
                          placeholder={t('settings.lengthPlaceholder')}
                          keyboardType="decimal-pad"
                          placeholderTextColor="#666"
                        />
                      </View>
                      <View style={styles.menuDimensionInput}>
                        <Text style={styles.menuDimensionLabel}>{t('settings.weight')}</Text>
                        <TextInput
                          style={styles.menuDimensionField}
                          value={busWeight}
                          onChangeText={setBusWeight}
                          placeholder={t('settings.weightPlaceholder')}
                          keyboardType="decimal-pad"
                          placeholderTextColor="#666"
                        />
                      </View>
                    </View>
                    <View style={styles.menuDimensionInputWide}>
                      <Text style={styles.menuDimensionLabel}>{t('settings.seatCapacity')}</Text>
                      <TextInput
                        style={styles.menuDimensionField}
                        value={seatCapacity}
                        onChangeText={setSeatCapacity}
                        placeholder={t('settings.seatCapacityPlaceholder')}
                        keyboardType="number-pad"
                        placeholderTextColor="#666"
                      />
                    </View>
                  </View>
                )}

                {/* Traffic Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.traffic')}</Text>
                  <TouchableOpacity
                    style={[styles.menuToggleSingle, useTraffic && styles.menuToggleSingleActive]}
                    onPress={() => setUseTraffic(!useTraffic)}
                  >
                    <Text style={styles.menuToggleText}>{useTraffic ? t('settings.on') : t('settings.off')}</Text>
                  </TouchableOpacity>
                </View>

                {/* Speed Warning Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.speedWarning')}</Text>
                  <TouchableOpacity
                    style={[styles.menuToggleSingle, enableSpeedWarning && styles.menuToggleSingleActive]}
                    onPress={() => setEnableSpeedWarning(!enableSpeedWarning)}
                  >
                    <Text style={styles.menuToggleText}>{enableSpeedWarning ? t('settings.on') : t('settings.off')}</Text>
                  </TouchableOpacity>
                </View>

                {/* Speed Camera Alert Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.speedCamera')}</Text>
                  <TouchableOpacity
                    style={[styles.menuToggleSingle, enableSpeedCameraAlert && styles.menuToggleSingleActive]}
                    onPress={() => setEnableSpeedCameraAlert(!enableSpeedCameraAlert)}
                  >
                    <Text style={styles.menuToggleText}>{enableSpeedCameraAlert ? t('settings.on') : t('settings.off')}</Text>
                  </TouchableOpacity>
                </View>

                {/* Overspeed Warning Sound Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.overspeedAlert')}</Text>
                  <TouchableOpacity
                    style={[styles.menuToggleSingle, enableSpeedWarningSound && styles.menuToggleSingleActive]}
                    onPress={() => setEnableSpeedWarningSound(!enableSpeedWarningSound)}
                  >
                    <Text style={styles.menuToggleText}>{enableSpeedWarningSound ? t('settings.on') : t('settings.off')}</Text>
                  </TouchableOpacity>
                </View>

                {/* Speed Unit Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.speedUnit')}</Text>
                  <View style={styles.menuToggleContainer}>
                    <TouchableOpacity
                      style={[styles.menuToggleButton, speedUnit === 'kph' && styles.menuToggleButtonActive]}
                      onPress={() => setSpeedUnit('kph')}
                    >
                      <Text style={styles.menuToggleText}>{t('settings.kph')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.menuToggleButton, speedUnit === 'mph' && styles.menuToggleButtonActive]}
                      onPress={() => setSpeedUnit('mph')}
                    >
                      <Text style={styles.menuToggleText}>{t('settings.mph')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Language Toggle */}
                <View style={styles.menuSettingRow}>
                  <Text style={styles.menuSettingLabel}>{t('settings.language')}</Text>
                  <View style={styles.menuToggleContainer}>
                    <TouchableOpacity
                      style={[styles.menuToggleButton, i18n.language === 'en' && styles.menuToggleButtonActive]}
                      onPress={() => i18n.changeLanguage('en')}
                    >
                      <Text style={styles.menuToggleText}>{t('settings.englishShort')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.menuToggleButton, i18n.language === 'fr' && styles.menuToggleButtonActive]}
                      onPress={() => i18n.changeLanguage('fr')}
                    >
                      <Text style={styles.menuToggleText}>{t('settings.frenchShort')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Route Info */}
                {destination && (
                  <View style={styles.menuRouteInfo}>
                    <View style={styles.menuRouteInfoRow}>
                      <Text style={styles.menuRouteInfoLabel}>{t('navigation.distanceLabel')}</Text>
                      <Text style={styles.menuRouteInfoValue}>{distance}</Text>
                    </View>
                    <View style={styles.menuRouteInfoRow}>
                      <Text style={styles.menuRouteInfoLabel}>{t('navigation.etaLabel')}</Text>
                      <Text style={styles.menuRouteInfoValue}>{eta}</Text>
                    </View>
                  </View>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Destination Modal */}
      <Modal
        visible={showDestinationModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDestinationModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('navigation.selectDestination')}</Text>
              <TouchableOpacity onPress={() => setShowDestinationModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.searchInput}
              placeholder={t('navigation.searchPlaceholder')}
              placeholderTextColor="#999"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus={true}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
              {SEARCH_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categoryChip}
                  onPress={() => setSearchQuery(cat.query)}
                >
                  <Text style={styles.categoryChipText}>{t(cat.labelKey)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.searchingIndicator}>
              <Text style={styles.searchingText}>
                {isSearching ? `🔍 ${t('navigation.searching')}` : ' '}
              </Text>
            </View>

            <ScrollView style={styles.destinationList}>
              {/* Show search results if user has typed */}
              {searchQuery.length >= 3 && searchResults.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>{t('navigation.searchResults')}</Text>
                  {searchResults.map(result => (
                    <TouchableOpacity
                      key={result.id}
                      style={styles.destinationItem}
                      onPress={() => selectDestination({ 
                        lat: result.lat, 
                        lng: result.lng, 
                        name: result.name 
                      })}
                    >
                      <Text style={styles.destinationIcon}>📍</Text>
                      <View style={styles.destinationInfo}>
                        <Text style={styles.destinationName}>{result.name}</Text>
                        <Text style={styles.destinationAddress}>{result.address}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </>
              ) : searchQuery.length >= 3 && !isSearching ? (
                <View style={styles.noResultsContainer}>
                  <Text style={styles.noResultsText}>{t('navigation.noResults')}</Text>
                  <Text style={styles.noResultsHint}>{t('navigation.noResultsHint')}</Text>
                </View>
              ) : (
                <>
                  {/* Show quick destinations when no search */}
                  <Text style={styles.sectionTitle}>{t('navigation.quickDestinationsTitle')}</Text>
                  {QUICK_DESTINATIONS.map(dest => (
                    <TouchableOpacity
                      key={dest.id}
                      style={styles.destinationItem}
                      onPress={() => selectDestination({ lat: dest.lat, lng: dest.lng, name: t(dest.nameKey) })}
                    >
                      <Text style={styles.destinationIcon}>⭐</Text>
                      <View style={styles.destinationInfo}>
                        <Text style={styles.destinationName}>{t(dest.nameKey)}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Route Selection Buttons - show first 3 alternative routes when available and not navigating */}
      {destination && !isNavigating && alternativeRoutes.length > 0 && (
        <View style={styles.routeButtonsContainer}>
          {alternativeRoutes.slice(0, 3).map((route, index) => {
            const durMin = Math.round(route.summary.travelTimeInSeconds / 60);
            const distKm = (route.summary.lengthInMeters / 1000).toFixed(1);
            const trafficDelayMin = useTraffic ? Math.round(route.summary.trafficDelayInSeconds / 60) : 0;
            const isSelected = index === selectedRouteIndex;
            const hasTraffic = trafficDelayMin > 0;
            
            // Color based on route: fastest=orange, shortest=blue, longest=purple
            const colors = ['#ff9500', '#3b82f6', '#a855f7'];
            const labels = [t('navigation.fastest'), t('navigation.shortest'), t('navigation.alternative')];
            const trafficIcon = hasTraffic ? '⚠️' : '✓';
            
            // Check bus suitability for this specific route
            const busSuitable = isBusMode ? isBusSuitableRoute(route) : true;
            const busSuitabilityLabel = isBusMode
              ? (busSuitable ? ` ${t('navigation.busSuitable')}` : ` ${t('navigation.busNotSuitable')}`)
              : '';
            
            // Format duration as hours and minutes if >= 60 minutes
            const durHours = Math.floor(durMin / 60);
            const durMins = durMin % 60;
            const durationText = durMin >= 60
              ? t('common.hoursMinutes', { hours: durHours, minutes: durMins })
              : t('common.minutesShort', { minutes: durMin });
            
            return (
              <TouchableOpacity
                key={index}
                style={[
                  styles.routeButton,
                  { backgroundColor: isSelected ? colors[index] : `${colors[index]}80` },
                  isSelected && styles.routeButtonSelected,
                  hasTraffic && styles.routeButtonWithTraffic,
                  isBusMode && !busSuitable && styles.routeButtonUnsuitableBus
                ]}
                onPress={() => selectRoute(index)}
              >
                <View style={styles.routeButtonHeader}>
                  <Text style={styles.routeButtonLabel}>{labels[index]}{busSuitabilityLabel}</Text>
                  <Text style={[styles.trafficWarning, hasTraffic && styles.trafficWarningActive]}>
                    {trafficIcon}
                  </Text>
                </View>
                <Text style={styles.routeButtonTime}>{durationText}</Text>
                {hasTraffic && (
                  <Text style={styles.routeButtonTraffic}>{t('navigation.trafficDelay', { minutes: trafficDelayMin })}</Text>
                )}
                <Text style={styles.routeButtonDist}>{t('common.kilometersShort', { km: distKm })}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Save Route Dialog Modal */}
      <Modal
        visible={showSaveRouteDialog}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowSaveRouteDialog(false)}
      >
        <View style={styles.saveRouteModalOverlay}>
          <View style={styles.saveRouteDialog}>
            <Text style={styles.saveRouteTitle}>{t('recording.saveRoute')}</Text>
            <Text style={styles.saveRouteSubtitle}>{t('recording.enterRouteName')}</Text>
            
            <TextInput
              style={styles.routeNameInput}
              placeholder={t('recording.routeNamePlaceholder')}
              placeholderTextColor="#94a3b8"
              value={newRouteName}
              onChangeText={setNewRouteName}
            />
            
            <View style={styles.routeDialogButtons}>
              <TouchableOpacity 
                style={[styles.dialogButton, styles.cancelButton]}
                onPress={() => {
                  setShowSaveRouteDialog(false);
                  setNewRouteName('');
                  setRecordingCoordinates([]);
                  setRecordingBusStops([]);
                }}
              >
                <Text style={styles.dialogButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.dialogButton, styles.saveButton]}
                onPress={() => saveRoute(newRouteName)}
              >
                <Text style={styles.dialogButtonText}>{t('recording.saveRoute')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bus Stop Name Input Modal */}
      <Modal
        visible={showBusStopNameModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setShowBusStopNameModal(false);
          setNewBusStopName('');
        }}
      >
        <View style={styles.saveRouteModalOverlay}>
          <View style={styles.saveRouteDialog}>
            <Text style={styles.saveRouteTitle}>{t('recording.addBusStopTitle')}</Text>
            <Text style={styles.saveRouteSubtitle}>{t('recording.addBusStopSubtitle')}</Text>
            
            <TextInput
              style={styles.routeNameInput}
              placeholder={t('recording.addBusStopPlaceholder')}
              placeholderTextColor="#94a3b8"
              value={newBusStopName}
              onChangeText={setNewBusStopName}
              autoFocus={true}
            />
            
            <View style={styles.routeDialogButtons}>
              <TouchableOpacity 
                style={[styles.dialogButton, styles.cancelButton]}
                onPress={() => {
                  setShowBusStopNameModal(false);
                  setNewBusStopName('');
                }}
              >
                <Text style={styles.dialogButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.dialogButton, styles.saveButton]}
                onPress={confirmAddBusStop}
              >
                <Text style={styles.dialogButtonText}>✓ Add Stop</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Load Saved Routes Modal */}
      <Modal
        visible={showLoadedRouteList}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowLoadedRouteList(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.loadRoutesModalHeader}>
            <Text style={styles.loadRoutesModalTitle}>{t('routes.savedRoutes')} ({savedRoutes.length})</Text>
            <TouchableOpacity onPress={() => setShowLoadedRouteList(false)}>
              <Text style={styles.modalCloseButton}>✕</Text>
            </TouchableOpacity>
          </View>
          
          {savedRoutes.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>{t('routes.noRoutes')}</Text>
              <Text style={styles.emptyStateSubtext}>{t('routes.noRoutesSubtext')}</Text>
            </View>
          ) : (
            <ScrollView style={styles.routesList}>
              {savedRoutes.map((route) => (
                <View key={route.id} style={styles.routeListItem}>
                  <TouchableOpacity 
                    style={styles.routeListItemContent}
                    onPress={() => loadRoute(route)}
                  >
                    <Text style={styles.routeListItemName}>{route.name}</Text>
                    <View style={styles.routeListItemMeta}>
                      <Text style={styles.routeListItemMetaText}>📏 {route.distance.toFixed(1)} km</Text>
                      <Text style={styles.routeListItemMetaText}>⏱️ {route.duration} min</Text>
                      <Text style={styles.routeListItemMetaText}>🚏 {route.busStops.length} {t('routes.stops')}</Text>
                    </View>
                    <Text style={styles.routeListItemDate}>
                      {new Date(route.createdDate).toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                  
                  {/* Action Buttons */}
                  <View style={styles.routeListItemActions}>
                    <TouchableOpacity 
                      style={[styles.routeActionButton, styles.playRouteButton]}
                      onPress={() => previewRecordedRoute(route)}
                    >
                      <Text style={styles.routeActionButtonText}>👁️ Preview</Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={[styles.routeActionButton, styles.navigateRouteButton]}
                      onPress={() => navigateRecordedRoute(route)}
                    >
                      <Text style={styles.routeActionButtonText}>🧭 Navigate</Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={[styles.routeActionButton, styles.deleteRouteButton]}
                      onPress={() => deleteRoute(route.id)}
                    >
                      <Text style={styles.routeActionButtonText}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* Report Hazard Modal */}
      <Modal
        visible={showReportHazardModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          setShowReportHazardModal(false);
          setDefectPhotoUri(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.hazardModalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('hazards.modalTitle') || 'Report Road Hazard'}</Text>
              <TouchableOpacity onPress={() => {
                setShowReportHazardModal(false);
                setDefectPhotoUri(null);
              }}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            
            <Text style={styles.hazardModalSubtitle}>
              {t('hazards.modalSubtitle') || 'Help other drivers by reporting hazards ahead'}
            </Text>
            
            <View style={styles.hazardTypeGrid}>
              <TouchableOpacity 
                style={styles.hazardTypeButton}
                onPress={() => reportHazard('Road Closure')}
              >
                <Text style={styles.hazardTypeIcon}>🚧</Text>
                <Text style={styles.hazardTypeLabel}>{t('hazards.roadClosure') || 'Road Closure'}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.hazardTypeButton}
                onPress={() => reportHazard('Police')}
              >
                <Text style={styles.hazardTypeIcon}>🚓</Text>
                <Text style={styles.hazardTypeLabel}>{t('hazards.police') || 'Police'}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.hazardTypeButton}
                onPress={() => reportHazard('Accident')}
              >
                <Text style={styles.hazardTypeIcon}>🚗💥</Text>
                <Text style={styles.hazardTypeLabel}>{t('hazards.accident') || 'Accident'}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.hazardTypeButton}
                onPress={() => reportHazard('Debris')}
              >
                <Text style={styles.hazardTypeIcon}>🪨</Text>
                <Text style={styles.hazardTypeLabel}>{t('hazards.debris') || 'Debris'}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.hazardTypeButton}
                onPress={() => reportHazard('Weather')}
              >
                <Text style={styles.hazardTypeIcon}>🌧️</Text>
                <Text style={styles.hazardTypeLabel}>{t('hazards.weather') || 'Weather'}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.hazardTypeButton}
                onPress={() => reportHazard('Other')}
              >
                <Text style={styles.hazardTypeIcon}>⚠️</Text>
                <Text style={styles.hazardTypeLabel}>{t('hazards.other') || 'Other'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.defectPhotoSection}>
              <Text style={styles.defectPhotoTitle}>
                {t('hazards.defectPhotoTitle') || 'Report defect photo (optional)'}
              </Text>
              <TouchableOpacity style={styles.defectPhotoButton} onPress={takeDefectPhoto}>
                <Text style={styles.defectPhotoButtonText}>{t('hazards.defectPhotoButton') || 'Take photo'}</Text>
              </TouchableOpacity>
              {defectPhotoUri && (
                <View style={styles.defectPhotoPreviewRow}>
                  <Image source={{ uri: defectPhotoUri }} style={styles.defectPhotoPreview} />
                  <TouchableOpacity
                    style={styles.defectPhotoRemove}
                    onPress={() => setDefectPhotoUri(null)}
                  >
                    <Text style={styles.defectPhotoRemoveText}>{t('hazards.defectPhotoRemove') || 'Remove'}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
            
            <Text style={styles.hazardModalNote}>
              {t('hazards.modalNote') || 'ℹ️ Reports are shared with all drivers in real-time. Hazards automatically expire after 24 hours.'}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Confirm Hazard Status Modal */}
      {nearbyHazardToConfirm && (
        <Modal
          visible={!!nearbyHazardToConfirm}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setNearbyHazardToConfirm(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.confirmHazardContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Confirm Hazard Status</Text>
                <TouchableOpacity onPress={() => setNearbyHazardToConfirm(null)}>
                  <Text style={styles.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>
              
              <View style={{ alignItems: 'center', marginVertical: 16 }}>
                <Text style={{ fontSize: 48, marginBottom: 12 }}>
                  {nearbyHazardToConfirm.type === 'Road Closure' ? '🚧' :
                   nearbyHazardToConfirm.type === 'Police' ? '🚓' :
                   nearbyHazardToConfirm.type === 'Accident' ? '🚗💥' :
                   nearbyHazardToConfirm.type === 'Debris' ? '🪨' :
                   nearbyHazardToConfirm.type === 'Weather' ? '🌧️' : '⚠️'}
                </Text>
                <Text style={styles.modalTitle}>{nearbyHazardToConfirm.type}</Text>
                <Text style={{ color: '#999', marginTop: 8, fontSize: 14 }}>
                  Reported {Math.floor((Date.now() - nearbyHazardToConfirm.timestamp) / (1000 * 60))} minutes ago
                </Text>
              </View>
              
              <Text style={styles.hazardModalSubtitle}>
                Is this hazard still present?
              </Text>
              
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
                <TouchableOpacity 
                  style={[styles.confirmButton, { backgroundColor: '#10B981', flex: 1 }]}
                  onPress={() => confirmHazardStatus(nearbyHazardToConfirm.id, true)}
                >
                  <Text style={styles.confirmButtonText}>✓ Yes, Still There</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[styles.confirmButton, { backgroundColor: '#EF4444', flex: 1 }]}
                  onPress={() => confirmHazardStatus(nearbyHazardToConfirm.id, false)}
                >
                  <Text style={styles.confirmButtonText}>✗ No Longer There</Text>
                </TouchableOpacity>
              </View>
              
              <Text style={styles.hazardModalNote}>
                Your response helps us keep hazard reports accurate. When majority votes "no," the hazard is removed from all maps.
              </Text>
            </View>
          </View>
        </Modal>
      )}

      {/* Break Time Alert Modal - Bubble Notification */}
      {showBreakAlert && breakAlertStage && isNavigating && (
        <Modal
          visible={showBreakAlert}
          transparent={true}
          animationType="fade"
          onRequestClose={() => {}}
        >
          <View style={[styles.modalOverlay, { justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.7)' }]}>
            <View style={{
              backgroundColor: breakAlertStage === 'urgent' ? '#EF4444' : '#F59E0B',
              borderRadius: 30,
              paddingHorizontal: 24,
              paddingVertical: 32,
              width: width * 0.85,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.6,
              shadowRadius: 16,
              elevation: 15,
              alignItems: 'center',
            }}>
              <Text style={{
                fontSize: 56,
                marginBottom: 16,
                textAlign: 'center',
              }}>
                {breakAlertStage === 'urgent' ? '🚨' : '⏰'}
              </Text>
              
              <Text style={{
                fontSize: 28,
                fontWeight: '700',
                color: '#fff',
                marginBottom: 8,
                textAlign: 'center',
              }}>
                {breakAlertStage === 'urgent' ? 'BREAK NOW!' : 'Break Soon'}
              </Text>
              
              <Text style={{
                fontSize: 16,
                color: '#fff',
                marginBottom: 20,
                textAlign: 'center',
                opacity: 0.95,
              }}>
                {(() => {
                  const drivingHours = Math.floor(actualDrivingMinutes / 60);
                  const drivingMins = actualDrivingMinutes % 60;
                  
                  if (breakPreference === 'split') {
                    if (breakAlertStage === 'urgent') {
                      return `You've been driving ${drivingHours}h ${drivingMins}m. Time for your 30-minute break!`;
                    } else if (actualDrivingMinutes >= 240) {
                      return `Driving time: ${drivingHours}h ${drivingMins}m. Your 30-minute break is due in 30 minutes.`;
                    } else {
                      return `Driving time: ${drivingHours}h ${drivingMins}m. Time for a 15-minute break!`;
                    }
                  } else {
                    if (breakAlertStage === 'urgent') {
                      return `You've been driving ${drivingHours}h ${drivingMins}m. Mandatory 45-minute break required now!`;
                    } else {
                      return `Driving time: ${drivingHours}h ${drivingMins}m. Your 45-minute break is due in 30 minutes.`;
                    }
                  }
                })()}
              </Text>
              
              <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: '#fff',
                    paddingVertical: 12,
                    borderRadius: 12,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                  onPress={() => {
                    // Determine break duration based on preference and timing
                    let breakDuration = 45;
                    if (breakPreference === 'split') {
                      breakDuration = actualDrivingMinutes < 255 ? 15 : 30;
                    }
                    logBreak(breakDuration);
                  }}
                >
                  <Text style={{ color: breakAlertStage === 'urgent' ? '#EF4444' : '#F59E0B', fontWeight: '700', fontSize: 14 }}>
                    Log {breakPreference === 'split' ? (actualDrivingMinutes < 255 ? '15' : '30') : '45'} min Break
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: 'rgba(255,255,255,0.3)',
                    paddingVertical: 12,
                    borderRadius: 12,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                  onPress={() => setShowBreakAlert(false)}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>
                    {t('common.dismiss')}
                  </Text>
                </TouchableOpacity>
              </View>
              
              <TouchableOpacity
                style={{
                  marginTop: 16,
                  paddingVertical: 8,
                  paddingHorizontal: 16,
                  backgroundColor: 'rgba(255,255,255,0.2)',
                  borderRadius: 8,
                }}
                onPress={() => findNearbyRestStops()}
              >
                <Text style={{ color: '#fff', fontSize: 12, textAlign: 'center' }}>
                  {t('restStops.findNearby')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Parking Results Modal */}
      {showParkingModal && (
        <Modal visible={true} transparent={false} animationType="slide" onRequestClose={() => setShowParkingModal(false)}>
          <View style={styles.parkingModalContainer}>
            <View style={styles.parkingModalHeader}>
              <Text style={styles.parkingModalTitle}>
                {searchType === 'rest' 
                  ? t('restStops.title')
                  : searchType === 'petrol'
                  ? t('petrolStations.title')
                  : (isBusMode ? t('parking.busParking') : t('parking.carParking'))}
              </Text>
              <TouchableOpacity onPress={() => setShowParkingModal(false)} style={styles.parkingModalCloseButton}>
                <Text style={styles.parkingModalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.parkingModalScroll}>
              {parkingResults.length === 0 ? (
                <View style={styles.parkingEmptyState}>
                  <Text style={styles.parkingEmptyIcon}>
                    {searchType === 'rest' ? '🚦' : searchType === 'petrol' ? '⛽' : '🅿️'}
                  </Text>
                  <Text style={styles.parkingEmptyText}>
                    {searchType === 'rest' 
                      ? (t('restStops.noResults') || 'No rest stops found nearby')
                      : searchType === 'petrol'
                      ? (t('petrolStations.noResults') || 'No petrol stations found nearby')
                      : (t('parking.noResults') || 'No parking found nearby')}
                  </Text>
                  <TouchableOpacity 
                    style={styles.searchFurtherButton}
                    onPress={() => {
                      if (searchType === 'rest') {
                        findNearbyRestStops(searchRadius.rest + 50000); // Add 50km
                      } else if (searchType === 'petrol') {
                        findNearbyPetrolStations(searchRadius.petrol + 20000); // Add 20km
                      } else {
                        if (isBusMode) {
                          findNearbyBusParking(searchRadius.parking + 10000); // Add 10km
                        } else {
                          findNearbyCarParking(5000 + 5000); // Add 5km
                        }
                      }
                    }}
                  >
                    <Text style={styles.searchFurtherButtonText}>
                      {t('common.searchFurther') || 'Search Further'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                parkingResults.map((parking, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.parkingResultItem}
                    onPress={() => {
                      setSelectedParkingSpot(parking);
                      setShowParkingPreview(true);
                    }}
                  >
                    <View style={styles.parkingResultIcon}>
                      <Text style={styles.parkingResultIconText}>
                        {searchType === 'rest' ? '🚦' : searchType === 'petrol' ? '⛽' : '🅿️'}
                      </Text>
                    </View>
                    <View style={styles.parkingResultInfo}>
                      <Text style={styles.parkingResultName}>
                        {parking.poi?.name || (searchType === 'rest' 
                          ? (t('restStops.defaultName') || 'Rest Stop')
                          : searchType === 'petrol'
                          ? (t('petrolStations.defaultName') || 'Petrol Station')
                          : (t('parking.defaultName') || 'Parking'))}
                      </Text>
                      <Text style={styles.parkingResultAddress}>
                        {parking.address?.freeformAddress || ''}
                      </Text>
                      <Text style={styles.parkingResultDistance}>
                        {parking.distance < 1
                          ? `${Math.round(parking.distance * 1000)}m`
                          : `${parking.distance.toFixed(1)}km`} {t('common.away') || 'away'}
                      </Text>
                    </View>
                    <View style={styles.parkingResultArrow}>
                      <Text style={styles.parkingResultArrowText}>›</Text>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </Modal>
      )}

      {/* Parking Preview Modal */}
      {showParkingPreview && selectedParkingSpot && (
        <Modal visible={true} transparent={false} animationType="slide" onRequestClose={() => setShowParkingPreview(false)}>
          <View style={styles.parkingPreviewContainer}>
            <View style={styles.parkingPreviewHeader}>
              <TouchableOpacity onPress={() => setShowParkingPreview(false)} style={styles.parkingPreviewBackButton}>
                <Text style={styles.parkingPreviewBackText}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.parkingPreviewTitle}>
                {selectedParkingSpot.poi?.name || (searchType === 'rest' 
                  ? (t('restStops.defaultName') || 'Rest Stop')
                  : searchType === 'petrol'
                  ? (t('petrolStations.defaultName') || 'Petrol Station')
                  : (t('parking.defaultName') || 'Parking'))}
              </Text>
            </View>

            <MapView
              style={styles.parkingPreviewMap}
              initialRegion={{
                latitude: selectedParkingSpot.position.lat,
                longitude: selectedParkingSpot.position.lon,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
              }}
              customMapStyle={darkMapStyle}
            >
              <Marker
                coordinate={{
                  latitude: selectedParkingSpot.position.lat,
                  longitude: selectedParkingSpot.position.lon,
                }}
                title={selectedParkingSpot.poi?.name || (searchType === 'rest' ? 'Rest Stop' : searchType === 'petrol' ? 'Petrol Station' : 'Parking')}
              >
                <View style={styles.parkingMarker}>
                  <Text style={styles.parkingMarkerIcon}>
                    {searchType === 'rest' ? '🚦' : searchType === 'petrol' ? '⛽' : '🅿️'}
                  </Text>
                </View>
              </Marker>
              {location && (
                <Marker
                  coordinate={{
                    latitude: location.coords.latitude,
                    longitude: location.coords.longitude,
                  }}
                  title="Your Location"
                >
                  <View style={styles.currentLocationMarker}>
                    <View style={styles.currentLocationDot} />
                  </View>
                </Marker>
              )}
            </MapView>

            <View style={styles.parkingPreviewInfo}>
              <Text style={styles.parkingPreviewName}>
                {selectedParkingSpot.poi?.name || (searchType === 'rest' 
                  ? (t('restStops.defaultName') || 'Rest Stop')
                  : searchType === 'petrol'
                  ? (t('petrolStations.defaultName') || 'Petrol Station')
                  : (t('parking.defaultName') || 'Parking'))}
              </Text>
              <Text style={styles.parkingPreviewAddress}>
                {selectedParkingSpot.address?.freeformAddress || ''}
              </Text>
              <Text style={styles.parkingPreviewDistance}>
                {selectedParkingSpot.distance < 1
                  ? `${Math.round(selectedParkingSpot.distance * 1000)}m`
                  : `${selectedParkingSpot.distance.toFixed(1)}km`} {t('common.away') || 'away'}
              </Text>

              <TouchableOpacity
                style={styles.parkingConfirmButton}
                onPress={() => {
                  setDestination({
                    lat: selectedParkingSpot.position.lat,
                    lng: selectedParkingSpot.position.lon,
                    name: selectedParkingSpot.poi?.name || (searchType === 'rest' 
                      ? (t('restStops.defaultName') || 'Rest Stop')
                      : searchType === 'petrol'
                      ? (t('petrolStations.defaultName') || 'Petrol Station')
                      : (t('parking.defaultName') || 'Parking')),
                  });
                  setShowParkingPreview(false);
                  setShowParkingModal(false);
                  setSelectedParkingSpot(null);
                }}
              >
                <Text style={styles.parkingConfirmButtonText}>
                  {t('parking.navigateHere') || 'Navigate Here'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.parkingCancelButton}
                onPress={() => setShowParkingPreview(false)}
              >
                <Text style={styles.parkingCancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Pre-Use Checks Modal (Coming Soon) */}
      {showPreUseModal && (
        <Modal visible={true} transparent={false} animationType="slide" onRequestClose={() => setShowPreUseModal(false)}>
          <View style={styles.preUseModalContainer}>
            <View style={styles.preUseModalHeader}>
              <Text style={styles.preUseModalTitle}>
                {t('preUseChecks.title') || 'Pre-Use Checks'}
              </Text>
              <TouchableOpacity onPress={() => setShowPreUseModal(false)} style={styles.preUseModalCloseButton}>
                <Text style={styles.preUseModalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.preUseModalScroll}>
              <View style={styles.preUseBanner}>
                <Text style={styles.preUseBannerTitle}>
                  {t('preUseChecks.comingSoon') || 'Coming soon'}
                </Text>
                <Text style={styles.preUseBannerText}>
                  {t('preUseChecks.startShiftNote') || 'Start-of-shift prompt will appear when switching to Bus mode.'}
                </Text>
              </View>

              <Text style={styles.preUseSectionTitle}>{t('preUseChecks.vehicleSection') || 'Vehicle details'}</Text>
              <View style={styles.preUseFieldRow}>
                <Text style={styles.preUseFieldLabel}>{t('preUseChecks.vehicleReg') || 'Vehicle registration'}</Text>
                <TextInput style={styles.preUseFieldInput} editable={false} placeholder="AB-123-CD" placeholderTextColor="#777" />
              </View>
              <View style={styles.preUseFieldRow}>
                <Text style={styles.preUseFieldLabel}>{t('preUseChecks.odometer') || 'Odometer (km)'}</Text>
                <TextInput style={styles.preUseFieldInput} editable={false} placeholder="128450" placeholderTextColor="#777" />
              </View>

              <Text style={styles.preUseSectionTitle}>{t('preUseChecks.driverSection') || 'Driver details'}</Text>
              <View style={styles.preUseFieldRow}>
                <Text style={styles.preUseFieldLabel}>{t('preUseChecks.driverName') || 'Driver name'}</Text>
                <TextInput style={styles.preUseFieldInput} editable={false} placeholder="John Doe" placeholderTextColor="#777" />
              </View>
              <View style={styles.preUseFieldRow}>
                <Text style={styles.preUseFieldLabel}>{t('preUseChecks.driverId') || 'Driver ID'}</Text>
                <TextInput style={styles.preUseFieldInput} editable={false} placeholder="DRV-2049" placeholderTextColor="#777" />
              </View>

              <Text style={styles.preUseSectionTitle}>{t('preUseChecks.routeSection') || 'Assigned route'}</Text>
              <View style={styles.preUseFieldRow}>
                <Text style={styles.preUseFieldLabel}>{t('preUseChecks.routeName') || 'Route name'}</Text>
                <TextInput style={styles.preUseFieldInput} editable={false} placeholder="Airport Express" placeholderTextColor="#777" />
              </View>
              <View style={styles.preUseFieldRow}>
                <Text style={styles.preUseFieldLabel}>{t('preUseChecks.depot') || 'Depot'}</Text>
                <TextInput style={styles.preUseFieldInput} editable={false} placeholder="North Depot" placeholderTextColor="#777" />
              </View>

              <Text style={styles.preUseSectionTitle}>{t('preUseChecks.safetySection') || 'Pre-use safety checks'}</Text>
              <View style={styles.preUseCheckRow}>
                <Text style={styles.preUseChecklistText}>{t('preUseChecks.checkBrakes') || 'Brakes and steering OK'}</Text>
                <View style={styles.preUseCheckActions}>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonOk,
                      preUseResponses.brakes === 'ok' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('brakes', 'ok')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseOk') || 'OK'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonDefect,
                      preUseResponses.brakes === 'defect' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('brakes', 'defect')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseDefect') || 'Defect'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.preUseCheckRow}>
                <Text style={styles.preUseChecklistText}>{t('preUseChecks.checkLights') || 'Lights, indicators, hazards OK'}</Text>
                <View style={styles.preUseCheckActions}>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonOk,
                      preUseResponses.lights === 'ok' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('lights', 'ok')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseOk') || 'OK'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonDefect,
                      preUseResponses.lights === 'defect' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('lights', 'defect')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseDefect') || 'Defect'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.preUseCheckRow}>
                <Text style={styles.preUseChecklistText}>{t('preUseChecks.checkTires') || 'Tires and mirrors OK'}</Text>
                <View style={styles.preUseCheckActions}>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonOk,
                      preUseResponses.tires === 'ok' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('tires', 'ok')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseOk') || 'OK'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonDefect,
                      preUseResponses.tires === 'defect' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('tires', 'defect')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseDefect') || 'Defect'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.preUseCheckRow}>
                <Text style={styles.preUseChecklistText}>{t('preUseChecks.checkSafety') || 'Emergency kit and doors OK'}</Text>
                <View style={styles.preUseCheckActions}>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonOk,
                      preUseResponses.safety === 'ok' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('safety', 'ok')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseOk') || 'OK'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.preUseCheckButton,
                      styles.preUseCheckButtonDefect,
                      preUseResponses.safety === 'defect' && styles.preUseCheckButtonActive,
                    ]}
                    onPress={() => setPreUseResponse('safety', 'defect')}
                  >
                    <Text style={styles.preUseCheckButtonText}>{t('preUseChecks.responseDefect') || 'Defect'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              {!allPreUseAnswered && (
                <Text style={styles.preUseRequiredText}>
                  {t('preUseChecks.requiredMessage') || 'Please answer all checks to continue'}
                </Text>
              )}

              <Text style={styles.preUseSectionTitle}>{t('preUseChecks.notes') || 'Notes'}</Text>
              <TextInput
                style={[styles.preUseFieldInput, styles.preUseFieldInputMultiline]}
                editable={false}
                placeholder={t('preUseChecks.notesPlaceholder') || 'Add notes about the vehicle condition'}
                placeholderTextColor="#777"
                multiline
              />

              <View style={styles.preUsePhotoSection}>
                <Text style={styles.preUsePhotoPrompt}>
                  {t('preUseChecks.photoPrompt') || 'Please add photos of any defects if applicable'}
                </Text>
                <TouchableOpacity style={styles.preUsePhotoButton} onPress={takePreUsePhoto}>
                  <Text style={styles.preUsePhotoButtonText}>
                    {t('preUseChecks.photoButton') || 'Take photo'}
                  </Text>
                </TouchableOpacity>
                {preUsePhotoUris.length > 0 && (
                  <View style={styles.preUsePhotoRow}>
                    {preUsePhotoUris.map((uri, index) => (
                      <View key={`${uri}-${index}`} style={styles.preUsePhotoThumbWrap}>
                        <Image source={{ uri }} style={styles.preUsePhotoThumb} />
                        <TouchableOpacity
                          style={styles.preUsePhotoRemove}
                          onPress={() => setPreUsePhotoUris((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Text style={styles.preUsePhotoRemoveText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={[allPreUseAnswered ? styles.preUseSubmitEnabled : styles.preUseSubmitDisabled]}
                onPress={() => {
                  if (!allPreUseAnswered) return;
                  Alert.alert(
                    t('preUseChecks.submitConfirmTitle') || 'Submit pre-use check?',
                    t('preUseChecks.submitConfirmMessage') || 'Confirm that all checks are correct.',
                    [
                      { text: t('common.cancel') || 'Cancel', style: 'cancel' },
                      {
                        text: t('preUseChecks.submitConfirmAction') || 'Confirm',
                        onPress: () => {
                          setLastPreUseCheckAt(Date.now());
                          setShowPreUseModal(false);
                        },
                      },
                    ]
                  );
                }}
              >
                <Text style={styles.preUseSubmitText}>
                  {allPreUseAnswered
                    ? (t('preUseChecks.submitReady') || 'Submit pre-use check')
                    : (t('preUseChecks.submitDisabled') || 'Complete all checks to submit')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.preUseMarkDoneButton}
                onPress={() => {
                  setLastPreUseCheckAt(Date.now());
                }}
              >
                <Text style={styles.preUseMarkDoneText}>
                  {t('preUseChecks.markDoneDemo') || 'Mark as done (demo)'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </Modal>
      )}

      {/* Start of Shift Prompt */}
      {showStartShiftModal && (
        <Modal visible={true} transparent={true} animationType="fade" onRequestClose={() => setShowStartShiftModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.startShiftModal}>
              <Text style={styles.startShiftTitle}>
                {t('preUseChecks.startShiftTitle') || 'Start of shift?'}
              </Text>
              <Text style={styles.startShiftText}>
                {t('preUseChecks.startShiftMessage') || 'Open pre-use checks before starting your route.'}
              </Text>
              <View style={styles.startShiftActions}>
                <TouchableOpacity
                  style={styles.startShiftLaterButton}
                  onPress={() => setShowStartShiftModal(false)}
                >
                  <Text style={styles.startShiftLaterText}>
                    {t('preUseChecks.startShiftLater') || 'Not now'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.startShiftStartButton}
                  onPress={() => {
                    setShowStartShiftModal(false);
                    setShowPreUseModal(true);
                  }}
                >
                  <Text style={styles.startShiftStartText}>
                    {t('preUseChecks.startShiftStart') || 'Start shift'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Break Preference Modal - Ask driver for single vs split break */}
      {showBreakPreferenceModal && (
        <Modal visible={true} transparent={true} animationType="fade" onRequestClose={() => setShowBreakPreferenceModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { backgroundColor: '#1E293B', padding: 28, maxWidth: 380 }]}>
              <Text style={[styles.modalTitle, { fontSize: 24, marginBottom: 12, color: '#FFFFFF' }]}>
                {t('breaks.preferenceTitle')}
              </Text>
              <Text style={{ fontSize: 15, color: '#CBD5E1', lineHeight: 22, textAlign: 'center', marginBottom: 24 }}>
                {t('breaks.preferenceSubtitle')}
              </Text>
              <Text style={{ fontSize: 13, color: '#F87171', lineHeight: 19, textAlign: 'center', marginBottom: 18, fontWeight: '700' }}>
                {t('breaks.preferenceDisclaimer')}
              </Text>
              
              {/* Single Break Option */}
              <TouchableOpacity
                style={{
                  backgroundColor: '#10B981',
                  paddingVertical: 16,
                  paddingHorizontal: 20,
                  borderRadius: 12,
                  marginBottom: 14,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                  elevation: 5,
                }}
                onPress={() => {
                  setBreakPreference('single');
                  const routeDuration = alternativeRoutes[selectedRouteIndex]?.summary?.travelTimeInSeconds || 0;
                  const routeDurationMin = Math.round(routeDuration / 60);
                  const routeCoordsForBreaks = rawRouteCoordinates.length > 0 ? rawRouteCoordinates : routeCoordinates;
                  planBreakStop(routeCoordsForBreaks, routeDurationMin, 'single');
                  setShowBreakPreferenceModal(false);
                  setShowBreakConfirmModal(true);
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 17, textAlign: 'center', marginBottom: 6 }}>
                  {t('breaks.singleTitle')}
                </Text>
                <Text style={{ color: '#E0E0E0', fontSize: 13, textAlign: 'center' }}>
                  {t('breaks.singleSubtitle')}
                </Text>
              </TouchableOpacity>
              
              {/* Split Break Option */}
              <TouchableOpacity
                style={{
                  backgroundColor: '#F59E0B',
                  paddingVertical: 16,
                  paddingHorizontal: 20,
                  borderRadius: 12,
                  marginBottom: 20,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                  elevation: 5,
                }}
                onPress={() => {
                  setBreakPreference('split');
                  const routeDuration = alternativeRoutes[selectedRouteIndex]?.summary?.travelTimeInSeconds || 0;
                  const routeDurationMin = Math.round(routeDuration / 60);
                  const routeCoordsForBreaks = rawRouteCoordinates.length > 0 ? rawRouteCoordinates : routeCoordinates;
                  planBreakStop(routeCoordsForBreaks, routeDurationMin, 'split');
                  setShowBreakPreferenceModal(false);
                  setShowBreakConfirmModal(true);
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 17, textAlign: 'center', marginBottom: 6 }}>
                  {t('breaks.splitTitle')}
                </Text>
                <Text style={{ color: '#E0E0E0', fontSize: 13, textAlign: 'center' }}>
                  {t('breaks.splitSubtitle')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  backgroundColor: '#3B82F6',
                  paddingVertical: 14,
                  paddingHorizontal: 20,
                  borderRadius: 12,
                  marginBottom: 20,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                  elevation: 5,
                }}
                onPress={() => {
                  setBreakPreference('manual');
                  createManualBreakPlan();
                  setShowBreakPreferenceModal(false);
                  setShowBreakConfirmModal(true);
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 16, textAlign: 'center', marginBottom: 6 }}>
                  {t('breaks.manualTitle')}
                </Text>
                <Text style={{ color: '#E0E0E0', fontSize: 13, textAlign: 'center' }}>
                  {t('breaks.manualSubtitle')}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={{ paddingVertical: 10 }}
                onPress={() => setShowBreakPreferenceModal(false)}
              >
                <Text style={{ color: '#94A3B8', fontSize: 14, textAlign: 'center' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Break Confirmation Modal - shown after preference selected */}
      {showBreakConfirmModal && (
        <Modal visible={true} transparent={true} animationType="fade" onRequestClose={() => setShowBreakConfirmModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { backgroundColor: breakPreference === 'split' ? '#F59E0B' : '#10B981', padding: 24 }]}>
              <Text style={[styles.modalTitle, { fontSize: 26, marginBottom: 15, color: '#FFFFFF' }]}>
                {breakPreference === 'split'
                  ? t('breaks.confirmTitleSplit')
                  : breakPreference === 'manual'
                    ? t('breaks.confirmTitleManual')
                    : t('breaks.confirmTitleSingle')}
              </Text>
              <Text style={{ fontSize: 16, color: '#FFFFFF', lineHeight: 24, textAlign: 'center', marginBottom: 16 }}>
                {breakPreference === 'split'
                  ? t('breaks.confirmSubtitleSplit')
                  : breakPreference === 'manual'
                    ? t('breaks.confirmSubtitleManual')
                    : t('breaks.confirmSubtitleSingle')}
              </Text>
              
              {/* First Break Stop */}
              {plannedBreakStop && (
                <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', padding: 12, borderRadius: 12, marginBottom: breakPreference === 'split' ? 12 : 20 }}>
                  <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#FFFFFF', textAlign: 'center', marginBottom: 5 }}>
                    📍 {plannedBreakStop.name}
                  </Text>
                  <Text style={{ fontSize: 14, color: '#E0E0E0', textAlign: 'center' }}>
                    {breakPreference === 'split'
                      ? t('breaks.firstBreakAt', {
                          time: formatBreakTimeLabel(plannedBreakStop.timeToBreak),
                          minutes: 15,
                        })
                      : breakPreference === 'manual'
                        ? t('breaks.manualBreakAt', {
                            time: formatBreakTimeLabel(plannedBreakStop.timeToBreak),
                          })
                        : t('breaks.breakAt', {
                            time: formatBreakTimeLabel(plannedBreakStop.timeToBreak),
                            minutes: 45,
                          })}
                  </Text>
                </View>
              )}
              
              {/* Second Break Stop (split mode only) */}
              {plannedBreakStop2 && breakPreference === 'split' && (
                <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', padding: 12, borderRadius: 12, marginBottom: 20 }}>
                  <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#FFFFFF', textAlign: 'center', marginBottom: 5 }}>
                    📍 {plannedBreakStop2.name}
                  </Text>
                  <Text style={{ fontSize: 14, color: '#E0E0E0', textAlign: 'center' }}>
                    {t('breaks.secondBreakAt', {
                      time: plannedBreakStop2 ? formatBreakTimeLabel(plannedBreakStop2.timeToBreak) : '4.5h',
                      minutes: 30,
                    })}
                  </Text>
                </View>
              )}
              
              {(plannedBreakStop || plannedBreakStop2) ? (
                <Text style={{ fontSize: 13, color: '#F0F0F0', textAlign: 'center', marginBottom: 16, fontStyle: 'italic' }}>
                  {t('breaks.markersVisible')}
                </Text>
              ) : (
                <Text style={{ fontSize: 13, color: '#F0F0F0', textAlign: 'center', marginBottom: 16, fontStyle: 'italic' }}>
                  {t('breaks.noStopsFound')}
                </Text>
              )}
              <Text style={{ fontSize: 13, color: '#FCA5A5', textAlign: 'center', marginBottom: 12, fontStyle: 'italic', fontWeight: '700' }}>
                {t('breaks.preferenceDisclaimer')}
              </Text>

              {breakPreference !== 'manual' && (
                restStopOptionsLoading ? (
                  <Text style={{ fontSize: 13, color: '#FFFFFF', textAlign: 'center', marginBottom: 12 }}>
                    {t('breaks.searchingStops')}
                  </Text>
                ) : restStopOptions.length > 0 ? (
                  <View style={{ backgroundColor: 'rgba(0,0,0,0.2)', padding: 12, borderRadius: 12, marginBottom: 12 }}>
                    <Text style={{ fontSize: 14, color: '#FFFFFF', fontWeight: '700', textAlign: 'center', marginBottom: 8 }}>
                      {t('breaks.stopsUnderLimit')}
                    </Text>
                    <ScrollView style={{ maxHeight: 180 }} showsVerticalScrollIndicator={true}>
                      {restStopOptions.map((stop, idx) => (
                        <TouchableOpacity
                          key={`rest-stop-${idx}`}
                          style={{
                            marginBottom: 6,
                            paddingVertical: 6,
                            paddingHorizontal: 8,
                            borderRadius: 8,
                            backgroundColor: selectedRestStopKey === getRestStopKey(stop) ? 'rgba(255,255,255,0.2)' : 'transparent',
                            borderWidth: selectedRestStopKey === getRestStopKey(stop) ? 1 : 0,
                            borderColor: selectedRestStopKey === getRestStopKey(stop) ? '#FFFFFF' : 'transparent',
                          }}
                          onPress={() => {
                            const stopKey = getRestStopKey(stop);
                            setSelectedRestStopKey(stopKey);
                            setPlannedBreakStop({
                              latitude: stop.latitude,
                              longitude: stop.longitude,
                              name: stop.name,
                              timeToBreak: getBreakMinutesForProgressPercent(stop.progressPercent),
                              progressPercent: stop.progressPercent,
                            });
                          }}
                        >
                          <Text style={{ fontSize: 13, color: '#FFFFFF', fontWeight: '600' }}>
                            {selectedRestStopKey === getRestStopKey(stop) ? '✓ ' : '• '} {stop.name}
                          </Text>
                          <Text style={{ fontSize: 12, color: '#E2E8F0' }}>
                            {formatEtaForProgressPercent(stop.progressPercent)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: '#E2E8F0', textAlign: 'center', marginBottom: 12 }}>
                    {t('breaks.noAdditionalStops')}
                  </Text>
                )
              )}

              {breakPreference === 'manual' && (
                <Text style={{ fontSize: 12, color: '#E2E8F0', textAlign: 'center', marginBottom: 12 }}>
                  {t('breaks.manualNoStopsMessage')}
                </Text>
              )}

              {breakPreference !== 'manual' && (
                <TouchableOpacity
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.2)',
                    paddingVertical: 12,
                    borderRadius: 12,
                    marginTop: 6,
                    marginBottom: 8,
                  }}
                  onPress={() => {
                    setBreakPreference('manual');
                    createManualBreakPlan();
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14, textAlign: 'center' }}>
                    {t('breaks.manualButton')}
                  </Text>
                </TouchableOpacity>
              )}
              
              <TouchableOpacity
                style={{
                  backgroundColor: '#FFFFFF',
                  paddingVertical: 14,
                  borderRadius: 12,
                  marginTop: 10,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                  elevation: 5,
                }}
                onPress={() => {
                  setShowBreakConfirmModal(false);
                  setIsNavigating(true);
                  setUserHasPanned(false);
                }}
              >
                <Text style={{ color: breakPreference === 'split' ? '#F59E0B' : '#10B981', fontWeight: 'bold', fontSize: 16, textAlign: 'center' }}>
                  {t('breaks.confirmStartJourney')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Rest Stops Modal */}
      {nextRestStops.length > 0 && (
        <Modal
          visible={nextRestStops.length > 0}
          transparent={true}
          animationType="slide"
          onRequestClose={() => {
            setNextRestStops([]);
            setNearbyStopsMode(null);
          }}
        >
          <View style={styles.modalOverlay}>
            <View style={{
              backgroundColor: '#1e293b',
              borderRadius: 20,
              padding: 24,
              width: width * 0.9,
              maxHeight: height * 0.7,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.5,
              shadowRadius: 8,
              elevation: 10,
            }}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {nearbyStopsMode === 'parking'
                    ? t('parking.nearbyTitle')
                    : t('restStops.nearbyTitle')}
                </Text>
                <TouchableOpacity onPress={() => {
                  setNextRestStops([]);
                  setNearbyStopsMode(null);
                }}>
                  <Text style={styles.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>
              
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.55 }}>
                {nextRestStops.map((stop: any, idx: number) => (
                  <TouchableOpacity
                    key={`rest-${idx}`}
                    style={{
                      backgroundColor: '#0f172a',
                      borderRadius: 12,
                      padding: 16,
                      marginBottom: 12,
                      borderLeftWidth: 4,
                      borderLeftColor: '#10B981',
                    }}
                    onPress={() => {
                      setDestination({
                        lat: stop.position.lat,
                        lng: stop.position.lon,
                        name: stop.poi?.name || 'Rest Stop',
                      });
                      setNextRestStops([]);
                      setNearbyStopsMode(null);
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '700', color: '#fff', marginBottom: 4 }}>
                      🅿️ {stop.poi?.name || t('restStops.defaultName')}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>
                      {stop.address?.country || t('restStops.defaultArea')}
                    </Text>
                    <Text style={{ fontSize: 13, color: '#cbd5e1', fontStyle: 'italic' }}>
                      {t('restStops.tapToSet')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Start Navigation Button - show when destination selected but navigation not started */}
      {destination && !isNavigating && !isRecording && (
        <TouchableOpacity 
          style={styles.startNavigationButton}
          onPress={() => {
            // Check if this is a long journey requiring breaks (bus mode only)
            const routeDuration = alternativeRoutes[selectedRouteIndex]?.summary?.travelTimeInSeconds || 0;
            const routeDurationMin = Math.round(routeDuration / 60);
            
            if (isBusMode && routeDurationMin >= 270) {
              // Long journey in bus mode - ask for break preference first
              setShowBreakPreferenceModal(true);
            } else {
              // Short journey or car mode - start immediately
              setIsNavigating(true);
              setUserHasPanned(false);
            }
          }}
        >
          <Text style={styles.startNavigationText}>▶ {t('navigation.startNavigation')}</Text>
        </TouchableOpacity>
      )}

      {/* My Location Button */}
      <TouchableOpacity
        style={styles.myLocationButton}
        onPress={() => {
          if (location && mapRef.current) {
            mapRef.current.animateToRegion({
              latitude: location.coords.latitude,
              longitude: location.coords.longitude,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01,
            }, 500);
            setUserHasPanned(false);
          }
        }}
      >
        <Text style={styles.myLocationButtonText}>📍</Text>
      </TouchableOpacity>

      {/* Dynamic ETA Bubble - Bottom Center */}
      {isNavigating && destination && location && (
        <View style={styles.etaBubble}>
          <Text style={styles.etaBubbleTitle}>ETA</Text>
          {(() => {
            const now = Date.now();
            const routeProgress = calculateRouteProgress();
            const remainingPercent = 100 - routeProgress;
            
            // Calculate remaining distance
            const totalDist = totalRouteDistance / 1000; // km
            const remainingDist = (totalDist * remainingPercent / 100);
            
            // Get average speed limit from remaining segments
            let avgSpeedLimit = 50; // default urban speed
            if (speedLimitSegments.length > 0) {
              const totalSegmentLength = speedLimitSegments.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
              const weightedSum = speedLimitSegments.reduce((sum, seg) => {
                return sum + (seg.limit * (seg.end - seg.start));
              }, 0);
              avgSpeedLimit = totalSegmentLength > 0 ? weightedSum / totalSegmentLength : 50;
            }
            
            // Adjust for vehicle type (bus typically goes slower than speed limit)
            const effectiveSpeed = isBusMode ? avgSpeedLimit * 0.85 : avgSpeedLimit * 0.95;
            
            // Calculate time based on remaining distance and effective speed
            let etaMinutes = (remainingDist / effectiveSpeed) * 60;
            
            // Add traffic delay if available
            const trafficDelayMin = useTraffic && alternativeRoutes[selectedRouteIndex]
              ? Math.round(alternativeRoutes[selectedRouteIndex].summary.trafficDelayInSeconds / 60)
              : 0;
            etaMinutes += trafficDelayMin * (remainingPercent / 100);
            
            const etaTime = new Date(now + etaMinutes * 60 * 1000);
            const hours = etaTime.getHours().toString().padStart(2, '0');
            const minutes = etaTime.getMinutes().toString().padStart(2, '0');
            
            return (
              <>
                <Text style={styles.etaBubbleTime}>{hours}:{minutes}</Text>
                <Text style={styles.etaBubbleDetails}>
                  {remainingDist.toFixed(1)} km • {Math.round(etaMinutes)} min
                  {trafficDelayMin > 0 && ` (+${Math.round(trafficDelayMin * (remainingPercent / 100))})`}
                </Text>
                {/* Actual driving time display */}
                {actualDrivingMinutes > 0 && (
                  <View style={{ marginTop: 6, backgroundColor: '#3B82F640', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: '#3B82F6' }}>
                    <Text style={{ color: '#3B82F6', fontSize: 10, fontWeight: 'bold', textAlign: 'center' }}>
                      🚌 {t('navigation.drivingLabel')} {Math.floor(actualDrivingMinutes / 60)}h {actualDrivingMinutes % 60}m
                    </Text>
                  </View>
                )}
                {/* Break reminder */}
                {plannedBreakStop && (
                  <View style={{ marginTop: 6, backgroundColor: breakPreference === 'split' ? '#F59E0B40' : '#10B98140', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: breakPreference === 'split' ? '#F59E0B' : '#10B981' }}>
                    <Text style={{ color: breakPreference === 'split' ? '#F59E0B' : '#10B981', fontSize: 10, fontWeight: 'bold', textAlign: 'center' }}>
                      ☕ {t('navigation.nextBreak')}: {plannedBreakStop.name} ({formatEtaForProgressPercent(plannedBreakStop.progressPercent)})
                    </Text>
                  </View>
                )}
              </>
            );
          })()}
        </View>
      )}

      {/* Bus Stop Tracking Bubbles - only during recorded route navigation */}
      {isNavigatingRecordedRoute && loadedRecordedRoute && loadedRecordedRoute.busStops && (
        <>
          {/* Current Stop Bubble - Top Left */}
          {currentStopIndex >= 0 && currentStopIndex < loadedRecordedRoute.busStops.length && (
            <View style={styles.currentStopBubble}>
              <Text style={styles.currentStopLabel}>📍 Current Stop</Text>
              <Text style={styles.currentStopName}>
                {loadedRecordedRoute.busStops[currentStopIndex].name}
              </Text>
            </View>
          )}
          
          {/* Next Stop Bubble - Below Current Stop */}
          {approachingStopIndex !== null && approachingStopIndex < loadedRecordedRoute.busStops.length && (
            <View style={[
              styles.nextStopBubble,
              { top: currentStopIndex >= 0 ? 180 : 120 } // Adjust position based on current stop visibility
            ]}>
              <Text style={styles.nextStopLabel}>🚏 Next Stop</Text>
              <Text style={styles.nextStopName}>
                {loadedRecordedRoute.busStops[approachingStopIndex].name}
              </Text>
              {approachingStopDistance && (
                <Text style={styles.nextStopDistance}>
                  {approachingStopDistance}m ahead
                </Text>
              )}
            </View>
          )}
        </>
      )}

      {/* Speed Display */}
      {/* Error Message */}
      {errorMsg && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  map: {
    width: width,
    height: height,
  },
  hamburgerButton: {
    position: 'absolute',
    top: 50,
    left: 20,
    width: 56,
    height: 56,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  myLocationButton: {
    position: 'absolute',
    top: 115,
    right: 20,
    width: 48,
    height: 48,
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  myLocationButtonText: {
    fontSize: 24,
  },
  etaBubble: {
    position: 'absolute',
    bottom: 30,
    left: width / 2 - 90,
    width: 180,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 2,
    borderColor: 'rgba(59, 130, 246, 0.5)',
  },
  etaBubbleTitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
    letterSpacing: 1,
  },
  etaBubbleTime: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  etaBubbleDetails: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '500',
  },
  currentStopBubble: {
    position: 'absolute',
    top: 120,
    left: 20,
    backgroundColor: 'rgba(34, 197, 94, 0.75)', // Semi-transparent vibrant green
    borderRadius: 16,
    padding: 12,
    minWidth: 160,
    maxWidth: width - 40,
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
    borderWidth: 2,
    borderColor: 'rgba(16, 185, 129, 0.8)',
    overflow: 'hidden',
  },
  currentStopLabel: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 4,
    letterSpacing: 0.7,
    opacity: 1,
    textTransform: 'uppercase',
  },
  currentStopName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  nextStopBubble: {
    position: 'absolute',
    left: 20,
    backgroundColor: 'rgba(249, 115, 22, 0.98)', // Vibrant orange
    borderRadius: 16,
    padding: 14,
    minWidth: 180,
    maxWidth: width - 40,
    shadowColor: '#f97316',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 12,
    borderWidth: 2.5,
    borderColor: '#ea580c',
    overflow: 'hidden',
  },
  nextStopLabel: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: 1,
    opacity: 0.95,
    textTransform: 'uppercase',
  },
  nextStopName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
    lineHeight: 20,
  },
  nextStopDistance: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.9,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  hamburgerIcon: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '300',
    lineHeight: 32,
  },
  
  /* Destination Button - Top Center */
  destinationButtonTop: {
    position: 'absolute',
    top: 50,
    left: 90,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  destinationButtonIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  destinationButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    flex: 1,
  },
  clearButtonInline: {
    width: 32,
    height: 32,
    backgroundColor: '#ef4444',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  clearButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },

  /* Floating Recording Controls */
  recordingControlsFloating: {
    position: 'absolute',
    bottom: 180,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  floatingButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    borderWidth: 2,
  },
  stopRecordingButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.95)',
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  addStopButton: {
    backgroundColor: 'rgba(34, 197, 94, 0.95)',
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  floatingButtonIcon: {
    fontSize: 24,
    marginRight: 8,
  },
  floatingButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  
  /* Route Progress Bar - Vertical */
  routeProgressBar: {
    position: 'absolute',
    right: 20,
    top: 200,
    width: 40,
    height: 250,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTrack: {
    width: 8,
    height: 230,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    position: 'relative',
  },
  progressIndicator: {
    width: '100%',
    backgroundColor: '#22c55e',
    borderRadius: 4,
    position: 'absolute',
    bottom: 0,
  },
  trafficSegment: {
    width: '100%',
    backgroundColor: '#ef4444',
    opacity: 0.8,
    position: 'absolute',
  },
  progressText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 8,
  },
  
  /* Speed Circle - Bottom Right */
  speedCircle: {
    position: 'absolute',
    bottom: 100,
    right: 16,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(29, 78, 216, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  speedValue: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  speedUnit: {
    color: '#b3d9ff',
    fontSize: 9,
    fontWeight: '600',
  },

  /* Speed Limit Circle - Left of current speed circle */
  speedLimitCircle: {
    position: 'absolute',
    bottom: 100,
    right: 90,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(34, 197, 94, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  speedLimitValue: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  speedLimitUnit: {
    color: '#86efac',
    fontSize: 9,
    fontWeight: '600',
  },

  /* Speed Warning Badge */
  speedWarningBadge: {
    position: 'absolute',
    bottom: 100,
    right: 90,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(34, 197, 94, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  speedWarningBadgeActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.95)',
    borderColor: '#fca5a5',
  },
  speedWarningLabel: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '600',
  },
  speedWarningValue: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  speedWarningUnit: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '600',
  },

  /* Camera Alert Badge */
  cameraAlertBadge: {
    position: 'absolute',
    bottom: 170,
    right: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(219, 39, 119, 0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  cameraAlertIcon: {
    fontSize: 16,
  },
  cameraAlertText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },

  /* Passenger Counter - Above Bottom Panel */
  passengerCounterContainer: {
    position: 'absolute',
    bottom: 90,
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: 'rgba(34, 197, 94, 0.9)',
    paddingHorizontal: 6,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  passengerControlButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  passengerControlText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  passengerCountContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  passengerIcon: {
    fontSize: 18,
    marginBottom: 1,
  },
  passengerCount: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  passengerWarningBadge: {
    position: 'absolute',
    bottom: 145,
    left: 20,
    backgroundColor: 'rgba(239, 68, 68, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  passengerWarningText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  
  /* Bottom Toolbar Styles */
  bottomToolbar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(20, 20, 30, 0.98)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 20,
    overflow: 'hidden',
  },
  toolbarHandle: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 8,
  },
  toolbarHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  toolbarCollapsedContent: {
    paddingHorizontal: 20,
    paddingTop: 100,
    paddingBottom: 10,
    flexDirection: 'row',
    gap: 0,
  },
  toolbarQuickButton: {
    backgroundColor: 'rgba(15, 118, 110, 0.9)',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  toolbarQuickIcon: {
    fontSize: 24,
  },
  toolbarQuickLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 0.3,
  },
  toolbarExpandedContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  preUseQuickCard: {
    backgroundColor: 'rgba(30, 64, 175, 0.2)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
    padding: 14,
    marginBottom: 12,
  },
  preUseQuickHeader: {
    marginBottom: 10,
  },
  preUseQuickTitle: {
    color: '#bfdbfe',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  preUseQuickStatus: {
    color: '#cbd5e1',
    fontSize: 12,
  },
  preUseQuickButton: {
    backgroundColor: 'rgba(37, 99, 235, 0.85)',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  preUseQuickButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  toolbarTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 16,
    letterSpacing: 0.5,
  },
  toolbarContent: {
    gap: 12,
  },
  toolbarActionButton: {
    backgroundColor: 'rgba(15, 118, 110, 0.15)',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(15, 118, 110, 0.4)',
  },
  toolbarActionButtonDisabled: {
    opacity: 0.7,
  },
  toolbarActionIconContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(15, 118, 110, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#0f766e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
  },
  toolbarActionIcon: {
    fontSize: 36,
  },
  toolbarActionLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  toolbarActionSubtext: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
    fontStyle: 'italic',
  },

  /* Pre-Use Checks Modal */
  preUseModalContainer: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  preUseModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#151515',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  preUseModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  preUseModalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  preUseModalCloseText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  preUseModalScroll: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  preUseBanner: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
    marginBottom: 16,
  },
  preUseBannerTitle: {
    color: '#93c5fd',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },
  preUseBannerText: {
    color: '#cbd5e1',
    fontSize: 12,
    lineHeight: 18,
  },
  preUseSectionTitle: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 8,
  },
  preUseFieldRow: {
    marginBottom: 12,
  },
  preUseFieldLabel: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 6,
  },
  preUseFieldInput: {
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: '#fff',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  preUseFieldInputMultiline: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  preUsePhotoSection: {
    backgroundColor: '#0b1220',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1f2937',
    marginTop: 12,
  },
  preUsePhotoPrompt: {
    color: '#cbd5e1',
    fontSize: 12,
    marginBottom: 10,
  },
  preUsePhotoButton: {
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  preUsePhotoButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  preUsePhotoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  preUsePhotoThumbWrap: {
    position: 'relative',
  },
  preUsePhotoThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  preUsePhotoRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preUsePhotoRemoveText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 12,
  },
  preUseChecklistItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  preUseChecklistBullet: {
    color: '#22c55e',
    marginRight: 8,
    fontSize: 14,
  },
  preUseChecklistText: {
    color: '#e2e8f0',
    fontSize: 13,
    flex: 1,
  },
  preUseSubmitDisabled: {
    marginTop: 16,
    marginBottom: 30,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  preUseSubmitText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  preUseMarkDoneButton: {
    marginTop: 10,
    marginBottom: 24,
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  preUseMarkDoneText: {
    color: '#86efac',
    fontSize: 13,
    fontWeight: '600',
  },
  startShiftModal: {
    backgroundColor: '#0f172a',
    padding: 22,
    borderRadius: 16,
    maxWidth: 360,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  startShiftTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  startShiftText: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 18,
  },
  startShiftActions: {
    flexDirection: 'row',
    gap: 10,
  },
  startShiftLaterButton: {
    flex: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  startShiftLaterText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
  },
  startShiftStartButton: {
    flex: 1,
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  startShiftStartText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },

  /* Parking Modal Styles */
  parkingModalContainer: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  parkingModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#1a1a1a',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  parkingModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  parkingModalCloseButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  parkingModalCloseText: {
    fontSize: 24,
    color: '#fff',
    fontWeight: 'bold',
  },
  parkingModalScroll: {
    flex: 1,
  },
  parkingEmptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
  },
  parkingEmptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  parkingEmptyText: {
    fontSize: 16,
    color: '#999',
    marginBottom: 20,
  },
  searchFurtherButton: {
    backgroundColor: 'rgba(15, 118, 110, 0.9)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    marginTop: 10,
  },
  searchFurtherButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  parkingResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
    backgroundColor: '#1a1a1a',
  },
  parkingResultIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(15, 118, 110, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  parkingResultIconText: {
    fontSize: 24,
  },
  parkingResultInfo: {
    flex: 1,
  },
  parkingResultName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
  },
  parkingResultAddress: {
    fontSize: 13,
    color: '#999',
    marginBottom: 4,
  },
  parkingResultDistance: {
    fontSize: 14,
    color: '#0f766e',
    fontWeight: '600',
  },
  parkingResultArrow: {
    marginLeft: 12,
  },
  parkingResultArrowText: {
    fontSize: 32,
    color: '#666',
    fontWeight: '300',
  },
  parkingPreviewContainer: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  parkingPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#1a1a1a',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  parkingPreviewBackButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  parkingPreviewBackText: {
    fontSize: 32,
    color: '#fff',
    fontWeight: 'bold',
  },
  parkingPreviewTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
  },
  parkingPreviewMap: {
    flex: 1,
  },
  parkingMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(15, 118, 110, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#fff',
  },
  parkingMarkerIcon: {
    fontSize: 20,
  },
  currentLocationMarker: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#4285F4',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#fff',
  },
  currentLocationDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#fff',
  },
  parkingPreviewInfo: {
    backgroundColor: '#1a1a1a',
    padding: 24,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  parkingPreviewName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  parkingPreviewAddress: {
    fontSize: 14,
    color: '#999',
    marginBottom: 8,
  },
  parkingPreviewDistance: {
    fontSize: 16,
    color: '#0f766e',
    fontWeight: '600',
    marginBottom: 24,
  },
  parkingConfirmButton: {
    backgroundColor: '#0f766e',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  parkingConfirmButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 0.5,
  },
  parkingCancelButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  parkingCancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },

  /* Menu Drawer */
  menuDrawerOverlay: {
    flex: 1,
    flexDirection: 'row',
  },
  menuDrawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  menuDrawerContent: {
    width: 320,
    backgroundColor: '#1a1a1a',
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 16,
  },
  menuDrawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
    backgroundColor: '#0f0f0f',
  },
  menuDrawerTitle: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  menuDrawerClose: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '300',
  },
  menuDrawerScroll: {
    flex: 1,
  },
  menuSection: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a2a',
  },
  menuSectionTitle: {
    color: '#888',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  menuItemHighlight: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  menuItemDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  menuItemIcon: {
    fontSize: 20,
    marginRight: 12,
    width: 24,
    textAlign: 'center',
  },
  menuItemText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
  },
  menuSettingRow: {
    marginBottom: 16,
  },
  menuSettingLabel: {
    color: '#aaa',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  menuToggleContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  menuToggleButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(100, 116, 139, 0.4)',
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  menuToggleButtonActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.6)',
    borderColor: '#93c5fd',
  },
  menuToggleSingle: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(100, 116, 139, 0.4)',
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  menuToggleSingleActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.6)',
    borderColor: '#93c5fd',
  },
  menuToggleText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  menuDimensionsSection: {
    marginTop: 12,
  },
  menuDimensionsTitle: {
    color: '#93c5fd',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  menuDimensionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  menuDimensionInput: {
    width: '48%',
  },
  menuDimensionInputWide: {
    width: '100%',
    marginTop: 10,
  },
  menuDimensionLabel: {
    color: '#aaa',
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 4,
  },
  menuDimensionField: {
    backgroundColor: 'rgba(60, 60, 60, 0.6)',
    color: '#fff',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 6,
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#444',
  },
  menuRouteInfo: {
    backgroundColor: 'rgba(60, 60, 60, 0.4)',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  menuRouteInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  menuRouteInfoLabel: {
    color: '#aaa',
    fontSize: 12,
    fontWeight: '500',
  },
  menuRouteInfoValue: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
  },

  /* Settings */
  settingRow: {
    marginBottom: 20,
  },
  settingLabel: {
    color: '#ccc',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
  },

  /* Mode Toggle */
  modeToggleContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(100, 116, 139, 0.6)',
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  modeButtonActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.8)',
    borderColor: '#93c5fd',
  },
  modeButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },

  /* Bus Dimensions */
  dimensionsTitle: {
    marginBottom: 12,
  },
  dimensionsTitleText: {
    color: '#93c5fd',
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  dimensionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  dimensionInput: {
    width: '48%',
  },
  dimensionLabel: {
    color: '#aaa',
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 4,
  },
  dimensionField: {
    backgroundColor: 'rgba(60, 60, 60, 0.8)',
    color: '#fff',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#444',
  },

  /* Traffic Toggle */
  trafficToggle: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(100, 116, 139, 0.6)',
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  trafficToggleActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.8)',
    borderColor: '#93c5fd',
  },
  trafficToggleText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },

  /* Route Info Panel */
  routeInfoPanel: {
    backgroundColor: 'rgba(60, 60, 60, 0.6)',
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
  },
  routeInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  routeInfoLabel: {
    color: '#aaa',
    fontSize: 13,
    fontWeight: '500',
  },
  routeInfoValue: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },

  /* Start Route Button */
  startRouteButton2: {
    position: 'absolute',
    bottom: 70,
    left: 20,
    right: 20,
    backgroundColor: '#22c55e',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  startRouteText2: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 0.5,
  },

  /* Route Selection Buttons */
  routeButtonsContainer: {
    position: 'absolute',
    top: 120,
    left: 20,
    right: 20,
    flexDirection: 'row',
    gap: 10,
  },
  routeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  routeButtonSelected: {
    borderWidth: 3,
    borderColor: '#fff',
  },
  routeButtonWithTraffic: {
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
  },
  routeButtonUnsuitableBus: {
    opacity: 0.6,
    borderWidth: 2,
    borderColor: '#dc2626',
  },
  routeButtonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 4,
  },
  routeButtonLabel: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  trafficWarning: {
    fontSize: 14,
  },
  trafficWarningActive: {
    fontSize: 16,
  },
  routeButtonTime: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  routeButtonTraffic: {
    color: '#fca5a5',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  routeButtonDist: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 11,
    marginTop: 2,
  },

  /* Start Navigation Button */
  startNavigationButton: {
    position: 'absolute',
    bottom: 180,
    left: 20,
    right: 20,
    backgroundColor: '#22c55e',
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  startNavigationText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 1,
  },

  routeSelector: {
    display: 'none',
  },
  routeSelectorTitle: {
    display: 'none',
  },
  routeOptions: {
    display: 'none',
  },
  routeOption: {
    display: 'none',
  },
  routeOptionSelected: {
    display: 'none',
  },
  routeOptionLabel: {
    display: 'none',
  },
  routeOptionDistance: {
    display: 'none',
  },
  routeOptionTime: {
    display: 'none',
  },

  togglesContainer: {
    display: 'none',
  },
  toggleActive: {
    display: 'none',
  },
  toggle: {
    display: 'none',
  },
  toggleText: {
    display: 'none',
  },
  gpsStatusBadge: {
    position: 'absolute',
    top: 110,
    backgroundColor: 'rgba(74, 222, 128, 0.95)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  gpsStatusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  routeInfoBar: {
    position: 'absolute',
    top: 170,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-around',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  routeInfoItem: {
    alignItems: 'center',
    flex: 1,
  },
  routeInfoDivider: {
    width: 1,
    backgroundColor: '#444',
    marginHorizontal: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: height * 0.7,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  modalClose: {
    fontSize: 28,
    color: '#666',
    fontWeight: '300',
  },
  searchInput: {
    margin: 20,
    marginBottom: 10,
    padding: 16,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    fontSize: 16,
    color: '#000',
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  searchingIndicator: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    minHeight: 30,
  },
  searchingText: {
    color: '#3b82f6',
    fontSize: 14,
    fontWeight: '500',
  },
  categoryRow: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  categoryChip: {
    backgroundColor: '#eef2ff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  categoryChipText: {
    color: '#1d4ed8',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
    marginTop: 8,
  },
  destinationList: {
    paddingHorizontal: 20,
  },
  destinationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#3b82f6',
  },
  destinationIcon: {
    fontSize: 24,
    marginRight: 16,
  },
  destinationInfo: {
    flex: 1,
  },
  destinationName: {
    fontSize: 16,
    color: '#000',
    fontWeight: '600',
    marginBottom: 2,
  },
  destinationAddress: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  noResultsContainer: {
    padding: 40,
    alignItems: 'center',
  },
  noResultsText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
    marginBottom: 8,
  },
  noResultsHint: {
    fontSize: 14,
    color: '#999',
  },
  turnCard: {
    position: 'absolute',
    top: 180,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 10,
    borderLeftWidth: 5,
    borderLeftColor: '#3b82f6',
  },
  turnIcon: {
    fontSize: 48,
    marginRight: 16,
  },
  turnDetails: {
    flex: 1,
  },
  turnDistance: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#3b82f6',
  },
  turnInstruction: {
    fontSize: 16,
    color: '#666',
    marginTop: 4,
  },
  speedDisplay: {
    display: 'none',
  },
  speedNumber: {
    display: 'none',
  },
  speedLimit: {
    display: 'none',
  },
  passengerCounter: {
    display: 'none',
  },
  passengerLabel: {
    display: 'none',
  },
  passengerNumber: {
    display: 'none',
  },
  passengerHint: {
    display: 'none',
  },
  startRouteButton: {
    display: 'none',
  },
  startRouteText: {
    display: 'none',
  },
  quickActions: {
    display: 'none',
  },
  actionButton: {
    display: 'none',
  },
  destinationActionButton: {
    display: 'none',
  },
  actionIcon: {
    display: 'none',
  },
  busMarkerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  busHeadingIndicator: {
    width: 3,
    height: 20,
    backgroundColor: '#3b82f6',
    position: 'absolute',
    top: -22,
    borderRadius: 2,
  },
  busMarker: {
    fontSize: 36,
  },
  destinationMarker: {
    backgroundColor: '#ef4444',
    borderRadius: 14,
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  destinationMarkerText: {
    fontSize: 14,
  },
  busStopMarker: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#22c55e',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  busStopMarkerText: {
    fontSize: 24,
  },
  
  /* Route Start/Finish Markers */
  routeStartMarker: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#22c55e',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 8,
  },
  routeStartMarkerText: {
    fontSize: 24,
  },
  routeFinishMarker: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#ef4444',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 8,
  },
  routeFinishMarkerText: {
    fontSize: 24,
  },

  /* Road Restriction Markers */
  restrictionMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#dc2626',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 5,
    elevation: 6,
  },
  restrictionMarkerText: {
    fontSize: 20,
  },
  
  /* Save Route Dialog */
  saveRouteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveRouteDialog: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 24,
    width: '85%',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  saveRouteTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  saveRouteSubtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 16,
  },
  routeNameInput: {
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    borderRadius: 8,
    color: '#fff',
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
  },
  routeDialogButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  dialogButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: 'rgba(100, 116, 139, 0.6)',
  },
  saveButton: {
    backgroundColor: '#22c55e',
  },
  dialogButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },

  /* Load Routes Modal */
  modalContainer: {
    flex: 1,
    backgroundColor: '#000',
    paddingTop: 50,
  },
  loadRoutesModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  loadRoutesModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  modalCloseButton: {
    fontSize: 24,
    color: '#fff',
    fontWeight: 'bold',
  },
  routesList: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  routeListItem: {
    flexDirection: 'column',
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  routeListItemContent: {
    flex: 1,
    marginBottom: 12,
  },
  routeListItemName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  routeListItemMeta: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 6,
  },
  routeListItemMetaText: {
    fontSize: 12,
    color: '#cbd5e1',
  },
  routeListItemDate: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 4,
  },
  routeListItemActions: {
    flexDirection: 'row',
    gap: 8,
  },
  routeActionButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  playRouteButton: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderColor: 'rgba(34, 197, 94, 0.5)',
  },
  navigateRouteButton: {
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    borderColor: 'rgba(59, 130, 246, 0.5)',
  },
  routeActionButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  deleteRouteButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  deleteRouteButtonText: {
    fontSize: 16,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#cbd5e1',
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#64748b',
  },

  errorContainer: {
    position: 'absolute',
    top: 100,
    left: 20,
    right: 20,
    backgroundColor: '#ef4444',
    padding: 16,
    borderRadius: 12,
  },
  errorText: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
  },
  
  // Road Hazard Styles
  hazardMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  hazardMarkerText: {
    fontSize: 20,
  },
  reportHazardButton: {
    position: 'absolute',
    top: 140,
    right: 16,
    backgroundColor: 'rgba(239, 68, 68, 0.95)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  reportHazardIcon: {
    fontSize: 18,
    marginBottom: 2,
  },
  reportHazardText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  hazardModalContent: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 24,
    width: width * 0.9,
    maxHeight: height * 0.8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 10,
  },
  confirmHazardContent: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 24,
    width: width * 0.9,
    maxHeight: height * 0.8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 10,
  },
  confirmButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  hazardModalSubtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 20,
    textAlign: 'center',
  },
  hazardTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  hazardTypeButton: {
    width: (width * 0.9 - 72) / 3, // 3 columns with gaps
    aspectRatio: 1,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  hazardTypeIcon: {
    fontSize: 36,
    marginBottom: 8,
  },
  hazardTypeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
  },
  defectPhotoSection: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    marginBottom: 16,
  },
  defectPhotoTitle: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  defectPhotoButton: {
    backgroundColor: 'rgba(59, 130, 246, 0.85)',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  defectPhotoButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  defectPhotoPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 12,
  },
  defectPhotoPreview: {
    width: 64,
    height: 64,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  defectPhotoRemove: {
    backgroundColor: 'rgba(248, 113, 113, 0.2)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
  },
  defectPhotoRemoveText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
  },
  hazardModalNote: {
    fontSize: 11,
    color: '#64748b',
    textAlign: 'center',
    fontStyle: 'italic',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  
  /* Pre-Use Safety Checks - Interactive Buttons */
  preUseCheckRow: {
    marginBottom: 16,
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  preUseCheckLabel: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  preUseCheckActions: {
    flexDirection: 'row',
    gap: 10,
  },
  preUseCheckButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    backgroundColor: 'rgba(100, 116, 139, 0.3)',
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  preUseCheckButtonOk: {
    // Base OK button style
  },
  preUseCheckButtonDefect: {
    // Base Defect button style
  },
  preUseCheckButtonActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.8)',
    borderColor: '#3b82f6',
  },
  preUseCheckButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#cbd5e1',
  },
  preUseRequiredText: {
    color: '#ef4444',
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 12,
    textAlign: 'center',
  },
  preUseSubmitEnabled: {
    marginTop: 16,
    marginBottom: 30,
    backgroundColor: 'rgba(34, 197, 94, 0.9)',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.6)',
  },
  preUsePhotoButtonDisabled: {
    opacity: 0.6,
  },
});
