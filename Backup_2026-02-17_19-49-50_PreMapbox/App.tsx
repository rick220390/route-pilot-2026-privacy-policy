import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, Dimensions, TouchableOpacity, TextInput, Modal, ScrollView, Alert, Animated, Image, PanResponder, ActivityIndicator, Easing } from 'react-native';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import * as Audio from 'expo-av';
import * as SplashScreen from 'expo-splash-screen';
import * as NavigationBar from 'expo-navigation-bar';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path, G, Rect } from 'react-native-svg';
import * as flexpolyline from '@here/flexpolyline';
import './i18n';
import { styles } from './src/styles/appStyles';
import {
  calculateDistance,
  calculateBearing,
  normalizeAngleDiff,
  distanceToLineSegment,
  applyCoordinateOffsetCorrection,
  correctCoordinate,
  correctCoordinates,
  snapToRoute,
  applyKalmanFilter,
  initializeKalmanState,
  filterLocation,
  isBusSuitableRoute,
  type KalmanState,
  type LastLocationTrack,
} from './src/utils/calculations';
import { playApproachingStopSound } from './src/services/audioService';
import { playSpeedCameraAlert } from './src/services/audioService';
import { playRerouteSound } from './src/services/audioService';
import { playBusStopArrivalSound } from './src/services/audioService';
import {
  simplifyRoute,
  getTrafficCoordinateSegments,
  extractRoadRestrictions,
  extractSpeedLimits,
  getCurrentSpeedLimit,
} from './src/utils/routeUtils';
import { useBusSettings } from './src/hooks/useBusSettings';
import { useSpeedSettings } from './src/hooks/useSpeedSettings';
import { useRouteRecording } from './src/hooks/useRouteRecording';
import { useNavigation } from './src/hooks/useNavigation';
import { useGPS } from './src/hooks/useGPS';
import { useRouteRecordingLogic } from './src/hooks/useRouteRecordingLogic';
import { useHazardSystem } from './src/hooks/useHazardSystem';
import { useBreakPlanning } from './src/hooks/useBreakPlanning';
import { useMapControls } from './src/hooks/useMapControls';
import { useDriverCompliance, formatTime } from './src/hooks/useDriverCompliance';
import { useEcoDriving } from './src/hooks/useEcoDriving';
import { ComplianceMiniBar, ComplianceDetailPanel, StillDrivingPrompt } from './src/components/ComplianceUI';
import { EcoDrivingScreen, EcoMiniBadge } from './src/components/EcoDrivingScreen';

// Keep the splash screen visible while we load
SplashScreen.preventAutoHideAsync();

const { width, height } = Dimensions.get('window');

// Custom dark map style
// TomTom-inspired professional truck navigation dark theme
const darkMapStyle = [
  // === TRUCK/BUS NAVIGATION STYLE ===
  // Inspired by professional fleet nav systems (Sygic Truck, CoPilot, TomTom GO Fleet).
  // Medium-dark background with high-contrast roads, bright labels, and clear lane visibility.
  // NOT pitch-black — easy on the eyes during long shifts, day or night.

  // Base: dark charcoal-blue (not black — reduces eye strain on long drives)
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#e8e8e8" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1a2232" }, { weight: 2.5 }] },

  // Administrative — clear city/region names for orientation
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#394966" }, { weight: 0.6 }] },
  { featureType: "administrative", elementType: "labels.text.fill", stylers: [{ color: "#a0b8d0" }] },
  { featureType: "administrative.country", elementType: "labels.text.fill", stylers: [{ color: "#c0d8f0" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#e0d8c0" }] },

  // Landscape: muted dark blue-grey ground
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#2a3548" }] },
  { featureType: "landscape.man_made", elementType: "geometry.fill", stylers: [{ color: "#303d52" }] },
  { featureType: "landscape.man_made", elementType: "geometry.stroke", stylers: [{ color: "#3a4a60" }, { weight: 0.5 }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#253040" }] },
  { featureType: "landscape.natural.terrain", elementType: "geometry", stylers: [{ color: "#223040" }] },

  // Buildings — visible with warm tint (supports 3D extrusion)
  { featureType: "poi", stylers: [{ visibility: "on" }] },
  { featureType: "poi", elementType: "geometry.fill", stylers: [{ color: "#38445a" }] },
  { featureType: "poi", elementType: "geometry.stroke", stylers: [{ color: "#4a5870" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#8898a8" }] },
  { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi.business", elementType: "geometry.fill", stylers: [{ color: "#3c4860" }] },
  { featureType: "poi.park", elementType: "geometry.fill", stylers: [{ color: "#1e3328" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#5a9060" }] },

  // === ROADS: High contrast — the star of truck/bus navigation ===
  // Local roads: light grey — clearly visible residential streets
  { featureType: "road.local", elementType: "geometry.fill", stylers: [{ color: "#3a4860" }] },
  { featureType: "road.local", elementType: "geometry.stroke", stylers: [{ color: "#2a3548" }, { weight: 0.3 }] },
  { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#98a8b8" }] },

  // Arterial roads: bright blue-white — main routes stand out clearly
  { featureType: "road.arterial", elementType: "geometry.fill", stylers: [{ color: "#506888" }] },
  { featureType: "road.arterial", elementType: "geometry.stroke", stylers: [{ color: "#3a4d68" }, { weight: 0.5 }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#d0dce8" }] },

  // Highways: bright yellow-gold — unmistakable, like real motorway signs
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#c8960a" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#a07808" }, { weight: 0.8 }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#ffe066" }] },
  { featureType: "road.highway.controlled_access", elementType: "geometry.fill", stylers: [{ color: "#d4a010" }] },
  { featureType: "road.highway.controlled_access", elementType: "geometry.stroke", stylers: [{ color: "#b08808" }, { weight: 1 }] },

  // Road labels — always visible, bright
  { featureType: "road", elementType: "labels.text", stylers: [{ visibility: "on" }] },
  { featureType: "road", elementType: "labels.text.stroke", stylers: [{ color: "#1a2232" }, { weight: 3 }] },

  // Transit — visible for bus route awareness
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2e3d50" }] },
  { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#80a0c0" }] },
  { featureType: "transit.line", elementType: "geometry", stylers: [{ color: "#354560" }] },

  // Water: dark navy blue
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#131d2a" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#4a6888" }] },
  { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#131d2a" }] },
];

// Professional SVG marker components using proper Svg elements
// These render correctly inside react-native-maps Marker components

// Navigation arrow marker - load custom navigation arrow PNG
// Memoized to prevent unnecessary re-renders on every GPS tick
// Container is oversized (80x80) with the arrow centered inside (56x56)
// to prevent clipping when the marker is rotated by react-native-maps
const NavigationArrowMarker = React.memo(() => {
  const [imageLoaded, setImageLoaded] = useState(false);
  
  return (
    <View style={{
      width: 80,
      height: 80,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'visible',
    }}>
      {/* Load custom navigation arrow PNG */}
      <Image
        source={require('./assets/NavigationArrow_Bus.png')}
        style={{
          width: 56,
          height: 56,
          resizeMode: 'contain',
        }}
        onLoad={() => { setImageLoaded(true); }}
        onError={() => {
          console.warn('Could not load NavigationArrow.png, using fallback');
          setImageLoaded(false);
        }}
      />
      
      {/* Fallback: Show yellow arrow only if image failed to load */}
      {!imageLoaded && (
        <View style={{
          position: 'absolute',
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
});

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

// TomTom API Key (deprecated - out of credits)
const TOMTOM_API_KEY = 'L6ZN5CVCs5Mni6HgwXUTyWzwo2B1tINM'; // Deprecated - no credits

// Google API Key (for search only)
const GOOGLE_API_KEY = 'AIzaSyBn-wMkty87lSTdopXKJBBBFjmSnL-yNoY';

// HERE Maps API Key (Professional HGV routing, traffic, speed cameras, incidents)
const HERE_API_KEY = '02lv-JaY3k_bDCZQuZMqkDIIxVTBmRncY-G-J1c5_pY'; // Free tier: 250,000 requests/month

// OpenRouteService API Key (Deprecated - replaced by HERE)
const OPENROUTE_API_KEY = 'eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6IjUxOThkOTA3MDliMDQ2YjhiYjM0OTJhOTFlYjM3Y2I0IiwiaCI6Im11cm11cjY0In0=';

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
  
  // 🔧 Custom hooks initialized (Phase 2 refactoring)
  const busSettings = useBusSettings();
  const speedSettings = useSpeedSettings();
  const routeRecording = useRouteRecording();
  const navigation = useNavigation();
  const gps = useGPS();
  
  // Destructure hook values for backward compatibility (no need to update 100+ references)
  // GPS
  const { location, setLocation, speed, setSpeed, heading, setHeading, errorMsg, setErrorMsg, isAcquiringGPS, setIsAcquiringGPS } = gps;
  
  // Bus Settings
  const { busHeight, setBusHeight, busWeight, setBusWeight, busWidth, setBusWidth, busLength, setBusLength, isBusMode, setIsBusMode, seatCapacity, setSeatCapacity, passengers, setPassengers } = busSettings;
  const { seatCapacityValue, isOverCapacity, passengerDisplay } = busSettings;
  const convertSpeed = speedSettings.convertSpeed;
  const getSpeedUnitLabel = speedSettings.getSpeedUnitLabel;
  
  // Speed Settings
  const { enableSpeedWarning, setEnableSpeedWarning, enableSpeedCameraAlert, setEnableSpeedCameraAlert, enableSpeedWarningSound, setEnableSpeedWarningSound, speedUnit, setSpeedUnit, currentRoadSpeedLimit, setCurrentRoadSpeedLimit, speedLimitSegments, setSpeedLimitSegments, lastSpeedWarningTime, setLastSpeedWarningTime } = speedSettings;
  const soundRef = speedSettings.soundRef;
  
  // Route Recording
  const { isRecording, setIsRecording, recordingCoordinates, setRecordingCoordinates, recordingBusStops, setRecordingBusStops, recordingStartTime, setRecordingStartTime, savedRoutes, setSavedRoutes, showRouteList, setShowRouteList, showSaveRouteDialog, setShowSaveRouteDialog, newRouteName, setNewRouteName, showBusStopNameModal, setShowBusStopNameModal, newBusStopName, setNewBusStopName, newBusStopDepartureTime, setNewBusStopDepartureTime, isPlayingRoute, setIsPlayingRoute, playbackCurrentIndex, setPlaybackCurrentIndex, playingRouteData, setPlayingRouteData, playbackIntervalRef, loadedRecordedRoute, setLoadedRecordedRoute, showLoadedRouteList, setShowLoadedRouteList, isNavigatingRecordedRoute, setIsNavigatingRecordedRoute, recordedRouteProgress, setRecordedRouteProgress, navigatingToRouteStart, setNavigatingToRouteStart, currentStopIndex, setCurrentStopIndex, approachingStopIndex, setApproachingStopIndex, approachingStopDistance, setApproachingStopDistance, upcomingStopSoundPlayed, setUpcomingStopSoundPlayed, alertedBusStops, setAlertedBusStops, scheduleStatus, setScheduleStatus, recordedRouteStartTime, setRecordedRouteStartTime } = routeRecording;
  
  // Navigation
  const { destination, setDestination, isNavigating, setIsNavigating, showDestinationModal, setShowDestinationModal, searchQuery, setSearchQuery, searchResults, setSearchResults, isSearching, setIsSearching, routeCoordinates, setRouteCoordinates, rawRouteCoordinates, setRawRouteCoordinates, distance, setDistance, eta, setEta, alternativeRoutes, setAlternativeRoutes, selectedRouteIndex, setSelectedRouteIndex, userHasPanned, setUserHasPanned, totalRouteDistance, setTotalRouteDistance, routeDurationMinutes, setRouteDurationMinutes, isRerouting, setIsRerouting, lastRerouteTime, setLastRerouteTime, trafficSegments, setTrafficSegments, trafficCoordinateSegments, setTrafficCoordinateSegments, totalTrafficDelay, setTotalTrafficDelay, roadRestrictions, setRoadRestrictions } = navigation;
  
  // Keep app-specific state only (not in hooks)
  const [appIsReady, setAppIsReady] = useState(false);
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const splashLogoScale = useRef(new Animated.Value(0.3)).current;
  const splashTextOpacity = useRef(new Animated.Value(0)).current;
  const splashSubTextOpacity = useRef(new Animated.Value(0)).current;
  const splashSpinnerOpacity = useRef(new Animated.Value(0)).current;
  const splashPulse = useRef(new Animated.Value(1)).current;
  const [showTransit] = useState(true); // Always on - Google Maps handles natively
  const [useTraffic, setUseTraffic] = useState(true);

  // AI Break Planning System States
  const [drivingTimeMs, setDrivingTimeMs] = useState(0);
  const [breakTimeMs, setBreakTimeMs] = useState(0);
  const [lastBreakTime, setLastBreakTime] = useState<number>(Date.now());
  const [breakHistory, setBreakHistory] = useState<Array<{startTime: number; duration: number}>>([]);
  const [showBreakAlert, setShowBreakAlert] = useState(false);
  const [nextRestStops, setNextRestStops] = useState<any[]>([]);
  const [nearbyStopsMode, setNearbyStopsMode] = useState<'rest' | 'parking' | null>(null);
  const [breakAlertStage, setBreakAlertStage] = useState<'warning' | 'urgent' | null>(null);
  const [plannedBreakStop, setPlannedBreakStop] = useState<{latitude: number; longitude: number; name: string; timeToBreak: number; progressPercent: number} | null>(null);
  const [plannedBreakStop2, setPlannedBreakStop2] = useState<{latitude: number; longitude: number; name: string; timeToBreak: number; progressPercent: number} | null>(null);
  const [breakStopSearchProgress, setBreakStopSearchProgress] = useState(0);
  const [showBreakConfirmModal, setShowBreakConfirmModal] = useState(false);
  const [showBreakPreferenceModal, setShowBreakPreferenceModal] = useState(false);
  const [breakPreference, setBreakPreference] = useState<'single' | 'split' | 'manual' | null>(null);
  const [restStopOptions, setRestStopOptions] = useState<Array<{ latitude: number; longitude: number; name: string; progressPercent: number }>>([]);
  const [restStopOptionsLoading, setRestStopOptionsLoading] = useState(false);
  const [selectedRestStopKey, setSelectedRestStopKey] = useState<string | null>(null);
  const [actualDrivingStartTime, setActualDrivingStartTime] = useState<number | null>(null);
  const [actualDrivingMinutes, setActualDrivingMinutes] = useState(0);
  const [showMenuDrawer, setShowMenuDrawer] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(15); // Track map zoom for traffic display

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
  
  // Report Hazard Button pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let pulse: any;
    const startPulse = () => {
      pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
    };
    startPulse();
    return () => {
      if (pulse) pulse.stop();
    };
  }, []);
  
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
  const hasShownTerminusAlertRef = useRef(false);
  
  // Refs for recorded route state used inside GPS callback (avoids stale closures & infinite re-renders)
  const alertedBusStopsRef = useRef<Set<number>>(new Set());
  const currentStopIndexRef = useRef(-1);
  const upcomingStopSoundPlayedRef = useRef<Set<number>>(new Set());
  const approachingStopIndexRef = useRef<number | null>(null);
  const recordedRouteProgressRef = useRef(0);
  const isNavigatingRecordedRouteRef = useRef(false);
  const loadedRecordedRouteRef = useRef<any>(null);
  const navigatingToRouteStartRef = useRef(false);
  
  // Recorded route off-course rerouting refs
  const recordedRouteReroutingRef = useRef(false); // Currently showing a reroute-back path
  const recordedRouteRerouteTargetRef = useRef<{ latitude: number; longitude: number } | null>(null); // Point on recorded route to reroute to
  const lastRecordedRouteRerouteTimeRef = useRef(0); // Debounce timestamp
  const [recordedRouteRerouting, setRecordedRouteRerouting] = useState(false); // UI state for reroute indicator
  const [recordedRouteRerouteCoords, setRecordedRouteRerouteCoords] = useState<Array<{latitude: number; longitude: number}>>([]); // Blue reroute-back polyline
  
  // Route cache to prevent duplicate API calls for the same origin/destination
  const routeCacheRef = useRef<{ key: string; timestamp: number; data: any } | null>(null);
  const ROUTE_CACHE_TTL = 120000; // 2 minutes - cache a route result
  
  // Schedule adherence refs (for GPS callback)
  const scheduleStatusRef = useRef<{ status: 'on-time' | 'early' | 'late'; minutesDiff: number; stopName: string } | null>(null);
  const recordedRouteStartTimeRef = useRef<number | null>(null);
  
  // Helper function: Calculate total distance from array of coordinates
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
  
  // Logic hooks (Phase 3 refactoring)
  const routeRecordingLogic = useRouteRecordingLogic(mapRef, calculateDistance, calculateTotalDistance);
  const hazardSystem = useHazardSystem(calculateDistance);
  const breakPlanning = useBreakPlanning(calculateDistance);
  const mapControls = useMapControls();
  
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
    // Legacy fields kept for interface compatibility (now using exponential smoothing)
    P: [[1, 0], [0, 1]],
    R: [[1, 0], [0, 1]],
    Q: [[1, 0], [0, 1]],
  });
  
  // Ref to hold the location subscription for proper cleanup
  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);
  
  // Last valid location for velocity checking
  const lastValidLocationRef = useRef<{ lat: number; lon: number; timestamp: number } | null>(null);
  
  // Accumulated raw readings for averaging
  const locationReadingsBufferRef = useRef<Array<{ lat: number; lon: number; accuracy: number; heading: number; speed: number; timestamp: number }>>([]);
  
  // Track if we've applied initial snap-to-road
  const hasSnappedToRoadRef = useRef(false);
  
  // Performance optimization: Use refs for real-time location data without causing re-renders
  // These update on every GPS event and are used for calculations (map, route checking, etc)
  const locationRef = useRef<Location.LocationObject | null>(null);
  const speedRef = useRef(0);
  const headingRef = useRef(0);
  const lastUIUpdateTimeRef = useRef(Date.now());
  const UI_UPDATE_INTERVAL = 150; // Update UI state every 150ms for smooth real-time arrow movement
  const smoothedHeadingRef = useRef<number>(0); // Smoothed heading for interpolation

  // Refs that mirror navigation state — the location watcher callback captures
  // closure values that go stale because its deps are [isNavigating, isRecording].
  // These refs always hold the latest values so the watcher can read live data.
  const routeCoordinatesRef = useRef<any[]>([]);
  const isNavigatingRef = useRef(false);
  const destinationRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastRerouteTimeRef = useRef(0);
  const navigationProgressRef = useRef(0); // Index of closest route coord to user (for polyline trimming)
  const [navigationProgress, setNavigationProgress] = useState(0); // UI state for trimming the rendered polyline

  // EU 561/2006 Driver Compliance System
  const driverCompliance = useDriverCompliance(isBusMode, locationRef, speedRef, calculateDistance, isNavigatingRef);

  // Eco Driving Behaviour Monitor
  const ecoDriving = useEcoDriving(speedRef, locationRef, isNavigatingRef);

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

  // Keep navigation refs in sync with their state counterparts so the location
  // watcher callback (which captures a stale closure) can read live values.
  useEffect(() => { routeCoordinatesRef.current = routeCoordinates; }, [routeCoordinates]);
  useEffect(() => { isNavigatingRef.current = isNavigating; }, [isNavigating]);
  useEffect(() => { destinationRef.current = destination; }, [destination]);
  useEffect(() => { lastRerouteTimeRef.current = lastRerouteTime; }, [lastRerouteTime]);

  // Reset navigation progress when the route changes (e.g., after a reroute)
  useEffect(() => {
    navigationProgressRef.current = 0;
    setNavigationProgress(0);
  }, [routeCoordinates]);

  // Splash screen display control with custom overlay, sound effect, and animations
  useEffect(() => {
    async function prepare() {
      try {
        // Hide native splash immediately so our custom overlay takes over
        await SplashScreen.hideAsync();
        
        // Play splash screen audio
        try {
          await Audio.Audio.setAudioModeAsync({
            playsInSilentModeIOS: true,
            staysActiveInBackground: false,
            shouldDuckAndroid: true,
          });
          const { sound } = await Audio.Audio.Sound.createAsync(
            require('./assets/sounds/splashAudio2.mp3'),
            { shouldPlay: true, volume: 0.8 }
          );
          // Unload sound after it finishes
          sound.setOnPlaybackStatusUpdate((status: any) => {
            if (status.didJustFinish) {
              sound.unloadAsync();
            }
          });
        } catch (audioErr) {
          console.warn('Splash audio failed:', audioErr);
        }
        
        // Run entrance animations
        // 1. Logo scales up with spring effect
        Animated.spring(splashLogoScale, {
          toValue: 1,
          friction: 4,
          tension: 50,
          useNativeDriver: true,
        }).start();
        
        // 2. Title fades in after short delay
        setTimeout(() => {
          Animated.timing(splashTextOpacity, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }).start();
        }, 400);
        
        // 3. Subtitle and spinner fade in
        setTimeout(() => {
          Animated.parallel([
            Animated.timing(splashSubTextOpacity, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),
            Animated.timing(splashSpinnerOpacity, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),
          ]).start();
        }, 800);
        
        // 4. Gentle pulse loop on logo
        Animated.loop(
          Animated.sequence([
            Animated.timing(splashPulse, {
              toValue: 1.05,
              duration: 1200,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(splashPulse, {
              toValue: 1,
              duration: 1200,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ])
        ).start();
        
        // Wait for content to load + show splash for 3.7 seconds total
        await new Promise(resolve => setTimeout(resolve, 3700));
      } catch (e) {
        console.warn(e);
      } finally {
        setAppIsReady(true);
        // Fade out the splash overlay
        Animated.timing(splashOpacity, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }).start(() => {
          setShowSplashOverlay(false);
        });
      }
    }

    prepare();
  }, []);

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
  // 🔧 Audio alert functions extracted to src/services/audioService.ts
  // playApproachingStopSound()
  
  // State for speed cameras along route
  const [speedCameras, setSpeedCameras] = useState<Array<{ lat: number; lng: number; speedLimit?: number }>>([]);
  const [approachingCamera, setApproachingCamera] = useState<{ distance: number; speedLimit?: number } | null>(null);
  const [lastCameraAlertTime, setLastCameraAlertTime] = useState<number>(0);

  // Keep refs in sync with state for GPS callback (prevents stale closures)
  useEffect(() => { isNavigatingRecordedRouteRef.current = isNavigatingRecordedRoute; }, [isNavigatingRecordedRoute]);
  useEffect(() => { loadedRecordedRouteRef.current = loadedRecordedRoute; }, [loadedRecordedRoute]);
  useEffect(() => { navigatingToRouteStartRef.current = navigatingToRouteStart; }, [navigatingToRouteStart]);
  useEffect(() => { scheduleStatusRef.current = scheduleStatus; }, [scheduleStatus]);
  useEffect(() => { recordedRouteStartTimeRef.current = recordedRouteStartTime; }, [recordedRouteStartTime]);

  // Speed camera detection along route
  useEffect(() => {
    if (!enableSpeedCameraAlert || !location || !isNavigating || speedCameras.length === 0) {
      setApproachingCamera(null);
      return;
    }

    const userLat = location.coords.latitude;
    const userLng = location.coords.longitude;
    
    let closestCamera: { distance: number; speedLimit?: number } | null = null;

    for (const camera of speedCameras) {
      const distance = calculateDistance(userLat, userLng, camera.lat, camera.lng);
      
      // Alert if within 500m ahead
      if (distance < 0.5 && distance > 0.05) {
        if (!closestCamera || distance < closestCamera.distance) {
          closestCamera = { distance, speedLimit: camera.speedLimit };
        }
      }
    }
    
    if (closestCamera) {
      setApproachingCamera(closestCamera);
      console.warn(`📸 Speed Camera Alert: ${(closestCamera.distance * 1000).toFixed(0)}m ahead`);
      
      // Play sound alert if enabled and not recently played (debounce 10 seconds)
      const now = Date.now();
      if (enableSpeedWarningSound && (now - lastCameraAlertTime) > 10000) {
        playSpeedCameraAlert();
        setLastCameraAlertTime(now);
      }
    } else {
      setApproachingCamera(null);
    }
  }, [location, enableSpeedCameraAlert, isNavigating, speedCameras, enableSpeedWarningSound, lastCameraAlertTime]);

  // Load saved routes from AsyncStorage on app start
  useEffect(() => {
    loadSavedRoutes();
  }, []);

  // Update recording with new GPS coordinates
  // HARDENED: Only records points that pass accuracy + distance checks
  // to prevent GPS noise from corrupting recorded routes
  const lastRecordedPointRef = useRef<{ latitude: number; longitude: number } | null>(null);

  // Road-snapping state for route recording
  const rawRecordingBufferRef = useRef<{latitude: number; longitude: number}[]>([]);
  const snappedRecordingCoordsRef = useRef<{latitude: number; longitude: number}[]>([]);
  const lastSnapBatchIndexRef = useRef(0);
  const isSnappingRecordingRef = useRef(false);

  // Snap accumulated recording points to roads via Google Roads API
  const snapRecordingToRoads = useCallback(async () => {
    const raw = rawRecordingBufferRef.current;
    const snapFrom = lastSnapBatchIndexRef.current;
    const snapTo = raw.length;

    if (snapTo - snapFrom < 10 || isSnappingRecordingRef.current) return;
    isSnappingRecordingRef.current = true;

    try {
      // Take the unsnapped batch (max 100 points per API call)
      const batch = raw.slice(snapFrom, Math.min(snapTo, snapFrom + 100));
      const actualEnd = snapFrom + batch.length;

      const path = batch.map(p => `${p.latitude},${p.longitude}`).join('|');
      const url = `https://roads.googleapis.com/v1/snapToRoads?path=${path}&interpolate=true&key=${GOOGLE_API_KEY}`;
      const resp = await fetch(url);
      const data = await resp.json();

      if (data.snappedPoints && data.snappedPoints.length > 0) {
        const snapped = data.snappedPoints.map((sp: any) => ({
          latitude: sp.location.latitude,
          longitude: sp.location.longitude,
        }));

        snappedRecordingCoordsRef.current = [...snappedRecordingCoordsRef.current, ...snapped];
        lastSnapBatchIndexRef.current = actualEnd;

        // Display: snapped coords + raw tail (not yet snapped)
        const tail = raw.slice(actualEnd);
        setRecordingCoordinates([...snappedRecordingCoordsRef.current, ...tail]);
        console.log(`🛣️ Road snap: ${batch.length} raw → ${snapped.length} snapped, ${tail.length} raw tail`);
      }
    } catch (err) {
      console.warn('⚠️ Recording road snap failed:', err);
      // Fallback: just show raw points
      setRecordingCoordinates([...raw]);
    } finally {
      isSnappingRecordingRef.current = false;
    }
  }, []);
  
  useEffect(() => {
    if (!isRecording) {
      lastRecordedPointRef.current = null;
      return;
    }

    const recordingInterval = setInterval(() => {
      if (locationRef.current && isRecording) {
        const loc = locationRef.current;
        const accuracy = loc.coords.accuracy || 999;
        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;
        
        // Reject points with poor GPS accuracy (>25m = unreliable)
        if (accuracy > 25) {
          return;
        }
        
        // Check distance from last recorded point
        if (lastRecordedPointRef.current) {
          const distKm = calculateDistance(
            lastRecordedPointRef.current.latitude,
            lastRecordedPointRef.current.longitude,
            lat, lng
          );
          const distMeters = distKm * 1000;
          
          // Skip if too close (< 3m = GPS noise)
          if (distMeters < 3) {
            return;
          }
          
          // Skip if impossibly far (> 100m in 500ms = 720 km/h)
          if (distMeters > 100) {
            console.log(`⏭️ Recording skipped outlier: ${distMeters.toFixed(0)}m jump`);
            return;
          }
        }
        
        const newPoint = { latitude: lat, longitude: lng };
        lastRecordedPointRef.current = newPoint;
        
        // Add to raw buffer for road-snapping
        rawRecordingBufferRef.current = [...rawRecordingBufferRef.current, newPoint];
        
        // Update display: snapped coords + raw tail
        const tail = rawRecordingBufferRef.current.slice(lastSnapBatchIndexRef.current);
        setRecordingCoordinates([...snappedRecordingCoordsRef.current, ...tail]);
        
        // Trigger road snap every 15 new raw points
        const unsnappedCount = rawRecordingBufferRef.current.length - lastSnapBatchIndexRef.current;
        if (unsnappedCount >= 15) {
          snapRecordingToRoads();
        }
      }
    }, 500); // Capture every 500ms regardless of state update frequency

    return () => clearInterval(recordingInterval);
  }, [isRecording, snapRecordingToRoads]);

  // Cleanup sound effect on unmount
  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  // Geocoding search using Google Places API
  const searchPlaces = async (query: string) => {
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    
    try {
      // Use Google Places Autocomplete API
      // Supports addresses, postcodes, POIs, businesses worldwide
      const biasLocation = location 
        ? `&location=${location.coords.latitude},${location.coords.longitude}&radius=50000`
        : '';
      
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&key=${GOOGLE_API_KEY}${biasLocation}`;
      
      console.log('🔍 Searching with Google Places for:', query);
      const response = await fetch(url);
      const data = await response.json();

      console.log(`📍 Search response: ${data.predictions?.length || 0} results found`);
      if (data.error_message) {
        console.error('❌ Google API Error:', data.error_message);
      }
      if (!data.predictions || data.predictions.length === 0) {
        console.log('ℹ️ No results - try a more common place name or address');
      }

      if (data.predictions && data.predictions.length > 0) {
        // Get place details for each prediction to get coordinates
        const detailsPromises = data.predictions.slice(0, 5).map(async (prediction: any) => {
          const detailUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${prediction.place_id}&fields=geometry,name,formatted_address&key=${GOOGLE_API_KEY}`;
          const detailResponse = await fetch(detailUrl);
          const detailData = await detailResponse.json();
          
          if (detailData.result && detailData.result.geometry) {
            return {
              id: prediction.place_id,
              name: detailData.result.name || prediction.structured_formatting.main_text || prediction.description,
              address: detailData.result.formatted_address || prediction.description,
              lat: detailData.result.geometry.location.lat,
              lng: detailData.result.geometry.location.lng,
            };
          }
          return null;
        });

        const results = (await Promise.all(detailsPromises)).filter(r => r !== null) as SearchResult[];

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
      }, 800); // Wait 800ms after user stops typing (reduces API calls)
    } else {
      setSearchResults([]);
    }

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery]);

  // Fetch route preview when destination is selected (before navigation starts)
  // Only depends on destination — NOT location, to prevent refetch on every GPS tick
  useEffect(() => {
    if (location && destination && !isNavigating && !isNavigatingRecordedRouteRef.current) {
      console.log('📍 Destination set - fetching route preview');
      fetchRoute(location.coords.latitude, location.coords.longitude, destination.lat, destination.lng);
    }
  }, [destination]);

  // Refetch route when mode or traffic toggle changes (only if navigating, not during preview)
  useEffect(() => {
    if (location && destination && isNavigating) {
      // Invalidate cache so new settings take effect
      routeCacheRef.current = null;
      fetchRoute(location.coords.latitude, location.coords.longitude, destination.lat, destination.lng);
    }
  }, [isBusMode, useTraffic, busHeight, busWeight, busWidth, busLength]);

  // 🔧 Route utilities extracted to src/utils/routeUtils.ts  // simplifyRoute, getTrafficCoordinateSegments, extractRoadRestrictions,
  // extractSpeedLimits, getCurrentSpeedLimit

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

  // 🔧 Calculation utilities have been extracted to src/utils/calculations.ts
  // Functions: calculateBearing, normalizeAngleDiff, distanceToLineSegment, 
  //           applyCoordinateOffsetCorrection, correctCoordinate, correctCoordinates,
  //           snapToRoute, applyKalmanFilter, filterLocation, calculateDistance, isBusSuitableRoute


  // Fetch real route from HERE Maps API - professional HGV routing with traffic, speed limits, incidents
  const fetchRoute = async (fromLat: number, fromLng: number, toLat: number, toLng: number) => {
    try {
      // Build base URL
      const origin = `${fromLat.toFixed(4)},${fromLng.toFixed(4)}`; // Round to ~11m precision to improve cache hits
      const destination = `${toLat.toFixed(4)},${toLng.toFixed(4)}`;
      
      // Check route cache — avoid re-fetching the same route within the TTL
      const cacheKey = `${origin}->${destination}|${isBusMode ? 'bus' : 'car'}|${useTraffic ? 'traffic' : 'notraffic'}`;
      const now = Date.now();
      if (routeCacheRef.current && routeCacheRef.current.key === cacheKey && (now - routeCacheRef.current.timestamp) < ROUTE_CACHE_TTL) {
        console.log('📦 Using cached route (saved an API call)');
        return; // Route data already in state from previous fetch
      }
      
      // Transport mode and vehicle specs
      const transportMode = isBusMode ? 'truck' : 'car';
      const numAlternatives = isBusMode ? 3 : 0; // Bus: 3 route options, Car: just the best route
      let url = `https://router.hereapi.com/v8/routes?transportMode=${transportMode}&origin=${origin}&destination=${destination}&return=polyline,summary,actions,instructions,travelSummary&spans=maxSpeed,length,duration,baseDuration,notices,dynamicSpeedInfo&alternatives=${numAlternatives}&apiKey=${HERE_API_KEY}`;
      
      // Add truck-specific parameters for bus mode
      if (isBusMode) {
        // HERE API requires INTEGER values for all truck parameters
        const h = Math.round(parseFloat(busHeight) || 4);
        const w = Math.round(parseFloat(busWeight) / 1000 || 18); // kg to tons
        const wd = Math.round(parseFloat(busWidth) || 3); // Round to nearest meter
        const l = Math.round(parseFloat(busLength) || 12);
        const axleLoad = Math.round(w / 3);
        
        // HERE truck parameters - all integers
        url += `&truck[height]=${h}`;
        url += `&truck[width]=${wd}`;
        url += `&truck[length]=${l}`;
        url += `&truck[limitedWeight]=${w}`;
        url += `&truck[weightPerAxle]=${axleLoad}`;
        url += `&avoid[features]=ferry,tollRoad`;
        
        console.log('🚌 Fetching route: BUS MODE (Truck)');
        console.log('🚛 Truck dimensions:', `H: ${h}m, W: ${wd}m, L: ${l}m, Wt: ${w}t`);
      } else {
        url += `&avoid[features]=ferry`;
        console.log('Fetching route: CAR MODE');
      }
      
      // Add traffic awareness with current timestamp
      if (useTraffic) {
        const now = new Date().toISOString(); // RFC 3339 format: 2026-02-16T14:30:00.000Z
        url += `&departureTime=${encodeURIComponent(now)}`;
      }
      
      console.log('🔑 Using HERE API Key:', HERE_API_KEY.substring(0, 8) + '...');
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });
      
      console.log('📡 Response status:', response.status);
      const data = await response.json();

      if (data.error || !data.routes || data.routes.length === 0) {
        console.error('❌ HERE Error:', JSON.stringify(data, null, 2));
        throw new Error(data.error?.description || 'Routing failed');
      }

      const routeCount = data.routes.length;
      const profileLabel = isBusMode ? 'Truck' : 'Car';
      console.log(`✅ Route response: ${routeCount} ${profileLabel} route(s) received`);
      
      // DEBUG: Log raw polyline from first route
      if (data.routes[0]?.sections?.[0]?.polyline) {
        const testPolyline = data.routes[0].sections[0].polyline;
        console.log('🧪 RAW POLYLINE from API (first 100 chars):', testPolyline.substring(0, 100));
      }
      
      if (isBusMode && routeCount < 3) {
        console.log(`ℹ️ Only ${routeCount} alternative(s) available for this route (requested 3)`);
      }

      if (data.routes && data.routes.length > 0) {
        console.log('🔍 Raw API response structure:', JSON.stringify(data.routes[0].sections[0]).substring(0, 300));
        
        // Transform HERE routes to match our format
        const transformedRoutes = data.routes.map((route: any, idx: number) => {
          const section = route.sections[0]; // Main section
          
          console.log(`📍 Route ${idx + 1} polyline:`, section.polyline ? section.polyline.substring(0, 50) + '...' : 'MISSING');
          
          // Decode HERE flexible polyline
          const points = decodeHerePolyline(section.polyline);
          console.log(`📊 Route ${idx + 1} decoded to ${points.length} points`);
          if (points.length > 0) {
            console.log(`📍 Route ${idx + 1} DECODED first point:`, points[0]);
            console.log(`📍 Route ${idx + 1} DECODED last point:`, points[points.length - 1]);
          }
          
          // Calculate traffic delay (baseDuration vs duration with traffic)
          const trafficDelay = section.summary.duration - (section.summary.baseDuration || section.summary.duration);
          console.log(`🚦 Route ${idx + 1} traffic: duration=${section.summary.duration}s, baseDuration=${section.summary.baseDuration}s, delay=${trafficDelay}s (${Math.round(trafficDelay/60)}min)`);
          
          const transformed = {
            summary: {
              lengthInMeters: section.summary.length,
              travelTimeInSeconds: section.summary.duration,
              trafficDelayInSeconds: trafficDelay,
            },
            legs: [{
              points: points.map((p: any) => ({ latitude: p.lat, longitude: p.lng })),
              summary: {
                lengthInMeters: section.summary.length,
                travelTimeInSeconds: section.summary.duration,
              }
            }],
            guidance: {
              instructions: section.actions || []
            },
            spans: section.spans || [], // Speed limits and road attributes
            notices: route.notices || [] // Warnings (low bridges, narrow roads, etc.)
          };
          
          // DEBUG: Log span structure to understand HERE's format
          if (idx === 0 && section.spans && section.spans.length > 0) {
            console.log(`🔬 HERE spans count: ${section.spans.length}`);
            console.log(`🔬 HERE span[0] FULL keys: ${Object.keys(section.spans[0]).join(', ')}`);
            console.log(`🔬 HERE span[0] FULL data: ${JSON.stringify(section.spans[0])}`);
            if (section.spans.length > 5) {
              console.log(`🔬 HERE span[5] FULL data: ${JSON.stringify(section.spans[5])}`);
            }
          }
          
          console.log(`✅ Route ${idx + 1} transformed with ${transformed.legs[0].points.length} lat/lng points`);
          return transformed;
        });
        
        const maxRoutes = isBusMode ? 3 : 1; // Car: single best route, Bus: up to 3
        console.log(`📦 Setting ${Math.min(transformedRoutes.length, maxRoutes)} alternative routes in state (${isBusMode ? 'bus' : 'car'} mode)`);
        setAlternativeRoutes(transformedRoutes.slice(0, maxRoutes));
        setSelectedRouteIndex(0);
        
        if (isBusMode && transformedRoutes.length > 1) {
          console.log(`🚛 ${transformedRoutes.length} truck route alternatives available`);
        }
        
        const route = transformedRoutes[0];
        
        // HERE already provides optimized polylines - minimal simplification
        const rawCoordinates = route.legs[0].points;
        let coordinates = simplifyRoute(rawCoordinates, 0.00003); // Very light simplification
        
        setRouteCoordinates(coordinates);
        setRawRouteCoordinates(rawCoordinates);
        
        // Cache this route to prevent duplicate API calls
        routeCacheRef.current = { key: cacheKey, timestamp: Date.now(), data: true };
        
        // Extract REAL speed limits from HERE spans
        const speedLimits = extractSpeedLimitsFromSpans(route.spans, route.summary.lengthInMeters);
        setSpeedLimitSegments(speedLimits);
        if (speedLimits.length > 0) {
          setCurrentRoadSpeedLimit(speedLimits[0].limit);
          console.log(`📍 Found ${speedLimits.length} speed limit segments on route (REAL data)`);
        } else {
          setCurrentRoadSpeedLimit(0);
        }
        
        // Extract road restrictions and warnings
        const restrictions = route.notices?.filter((n: any) => 
          n.code === 'violatedVehicleRestriction' || n.code === 'truckNotAllowed'
        ) || [];
        setRoadRestrictions(restrictions);
        
        if (restrictions.length > 0) {
          console.warn(`⚠️ ${restrictions.length} truck restriction(s) on route`);
        }
        
        // Extract speed cameras from HERE route data
        // HERE provides speed camera warnings in notices or spans
        const cameras = extractSpeedCamerasFromRoute(route, rawCoordinates);
        setSpeedCameras(cameras);
        console.log(`📸 Found ${cameras.length} speed camera(s) along route`);

        // Set distance and duration
        const distanceKm = (route.summary.lengthInMeters / 1000).toFixed(1);
        const durationMin = Math.round(route.summary.travelTimeInSeconds / 60);
        const trafficDelayMin = Math.round(route.summary.trafficDelayInSeconds / 60);
        
        setRouteDurationMinutes(durationMin);
        setTotalRouteDistance(route.summary.lengthInMeters);
        setTotalTrafficDelay(route.summary.trafficDelayInSeconds);
        
        // Plan break stop if journey is long
        if (durationMin >= 270 && breakPreference && breakPreference !== 'manual') {
          console.log(`🚨 Route ${durationMin}min >= 270: planning break`);
          planBreakStop(rawCoordinates, durationMin, breakPreference);
        } else {
          setPlannedBreakStop(null);
          setPlannedBreakStop2(null);
        }
        
        // Extract traffic congestion segments from HERE span data
        if (route.spans && route.spans.length > 0 && useTraffic) {
          const { segments: tSegs, coordSegments: tCoordSegs } = extractTrafficSegmentsFromSpans(
            route.spans,
            route.summary.lengthInMeters,
            rawCoordinates,
            route.summary.trafficDelayInSeconds || 0
          );
          setTrafficSegments(tSegs);
          setTrafficCoordinateSegments(tCoordSegs);
        } else {
          setTrafficSegments([]);
          setTrafficCoordinateSegments([]);
        }
        
        const modeLabel = isBusMode ? ' 🚌' : ' 🚗';
        const distanceLabel = t('common.kilometersShort', { km: distanceKm });
        const routeCountLabel = transformedRoutes.length > 1
          ? t('navigation.suitableRoutesCount', { count: transformedRoutes.length })
          : '';
        const breakInfo = getBreakInfo(durationMin);
        const trafficInfo = trafficDelayMin > 0 ? ` +${trafficDelayMin}min` : '';
        const etaLabel = t('common.minutesShort', { minutes: durationMin });
        setDistance(`${distanceLabel}${modeLabel}`);
        setEta(`${etaLabel}${trafficInfo}${breakInfo}${routeCountLabel}`);
        console.log(`✅ Route: ${durationMin}min, ${distanceKm}km${trafficInfo}${breakInfo}`);
        
        // Zoom map to show entire route with all alternatives
        if (mapRef.current && !isNavigating) {
          // Collect all coordinates from all alternative routes
          const allRouteCoords: Array<{ latitude: number; longitude: number }> = [];
          transformedRoutes.forEach((r: any) => {
            const coords = r.legs[0].points.map((p: any) => ({ 
              latitude: p.latitude, 
              longitude: p.longitude 
            }));
            allRouteCoords.push(...coords);
          });
          
          console.log(`🗺️ Fitting map to ${allRouteCoords.length} total coordinates from ${transformedRoutes.length} routes`);
          
          setTimeout(() => {
            if (mapRef.current) {
              mapRef.current.fitToCoordinates(allRouteCoords, {
                edgePadding: { top: 150, right: 50, bottom: 350, left: 50 },
                animated: true,
              });
            }
          }, 100); // Small delay to ensure routes are rendered first
        }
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

  // Extract speed limits from OpenRouteService segments
  const extractSpeedLimitsFromSegments = (segments: any[], totalDistance: number) => {
    if (!segments || segments.length === 0) return [];
    
    const speedLimits: { start: number; end: number; limit: number }[] = [];
    let distanceSoFar = 0;
    
    segments.forEach((segment: any) => {
      const segmentDistance = segment.distance || 0;
      const avgSpeed = segment.avgspeed || 50; // km/h
      
      const startPercent = (distanceSoFar / totalDistance) * 100;
      const endPercent = ((distanceSoFar + segmentDistance) / totalDistance) * 100;
      
      speedLimits.push({
        start: startPercent,
        end: endPercent,
        limit: Math.round(avgSpeed * 1.2) // Convert avg to limit (estimate)
      });
      
      distanceSoFar += segmentDistance;
    });
    
    return speedLimits;
  };

  // Decode Google's encoded polyline format
  const decodePolyline = (encoded: string) => {
    const points: Array<{ lat: number; lng: number }> = [];
    let index = 0, len = encoded.length;
    let lat = 0, lng = 0;

    while (index < len) {
      let b, shift = 0, result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
      lat += dlat;

      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
      lng += dlng;

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
  };

  // Decode HERE flexible polyline format using official library
  const decodeHerePolyline = (encoded: string): Array<{ lat: number; lng: number }> => {
    if (!encoded) return [];
    
    try {
      // Official HERE decoder returns [lat, lng, elevation?] tuples
      const decoded = flexpolyline.decode(encoded);
      
      // HERE Maps uses WGS84 like Google Maps - no correction needed
      const points = decoded.polyline.map((coord: number[]) => ({
        lat: coord[0],
        lng: coord[1]
      }));
      
      // Validate coordinates are reasonable (detect decoding errors)
      if (points.length > 0) {
        const firstPoint = points[0];
        if (Math.abs(firstPoint.lat) > 90 || Math.abs(firstPoint.lng) > 180) {
          console.error('❌ Invalid coordinates detected! Lat/Lng out of range');
          return [];
        }
      }
      
      console.log(`✅ HERE decoded ${points.length} points (road-snapped by HERE)`);
      if (points.length > 0) {
        console.log(`   📍 First: lat=${points[0].lat.toFixed(6)}, lng=${points[0].lng.toFixed(6)}`);
        console.log(`   📍 Last:  lat=${points[points.length - 1].lat.toFixed(6)}, lng=${points[points.length - 1].lng.toFixed(6)}`);
      }
      
      return points;
    } catch (error) {
      console.error('❌ HERE polyline decode error:', error);
      return [];
    }
  };
  
  // Extract speed cameras from HERE route data
  const extractSpeedCamerasFromRoute = (route: any, routeCoordinates: any[]) => {
    const cameras: Array<{ lat: number; lng: number; speedLimit?: number }> = [];
    
    // Check HERE route notices for speed camera warnings
    if (route.notices) {
      route.notices.forEach((notice: any) => {
        // HERE may provide speed camera notices (check notice codes)
        if (notice.code === 'speedCameraAhead' || notice.code === 'cameraEnforcement' || notice.title?.toLowerCase().includes('camera')) {
          // If notice has coordinates, use them
          if (notice.position) {
            cameras.push({
              lat: notice.position.lat || notice.position.latitude,
              lng: notice.position.lng || notice.position.longitude,
              speedLimit: notice.speedLimit
            });
          }
        }
      });
    }
    
    // Check spans for speed camera attributes (some regions include this)
    if (route.spans) {
      let distanceSoFar = 0;
      route.spans.forEach((span: any, index: number) => {
        // Check if span has speed camera flag/attribute
        if (span.speedCameraAhead || span.cameraEnforcement || span.notices?.some((n: any) => n.code?.includes('camera'))) {
          // Place camera at the middle of the span
          const progress = (distanceSoFar + span.length / 2) / route.summary.lengthInMeters;
          const coordIndex = Math.floor(progress * routeCoordinates.length);
          
          if (coordIndex >= 0 && coordIndex < routeCoordinates.length) {
            const coord = routeCoordinates[coordIndex];
            cameras.push({
              lat: coord.latitude,
              lng: coord.longitude,
              speedLimit: span.maxSpeed ? Math.round(span.maxSpeed * 3.6) : undefined
            });
          }
        }
        distanceSoFar += span.length || 0;
      });
    }
    
    return cameras;
  };

  // Extract traffic congestion segments from HERE span data
  // Priority: dynamicSpeedInfo > baseDuration comparison > speed vs limit > absolute speed
  const extractTrafficSegmentsFromSpans = (
    spans: any[],
    totalDistance: number,
    routeCoords: { latitude: number; longitude: number }[],
    routeTrafficDelay?: number // route-level trafficDelayInSeconds from summary
  ): { segments: { start: number; end: number; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[]; coordSegments: { coords: { latitude: number; longitude: number }[]; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[] } => {
    if (!spans || spans.length === 0 || !routeCoords || routeCoords.length < 2) {
      return { segments: [], coordSegments: [] };
    }

    // Debug: log span keys and first few spans to see what HERE provides
    const sampleSpan = spans[0];
    const allKeys = Object.keys(sampleSpan);
    console.log(`🔍 Traffic: ${spans.length} spans, keys: [${allKeys.join(', ')}]`);
    console.log(`🔍 Traffic span[0]: ${JSON.stringify(sampleSpan)}`);
    if (spans.length > 5) console.log(`🔍 Traffic span[5]: ${JSON.stringify(spans[5])}`);
    if (spans.length > 20) console.log(`🔍 Traffic span[20]: ${JSON.stringify(spans[20])}`);
    
    // Check if dynamicSpeedInfo is available (best traffic data from HERE)
    const hasDynamicSpeed = sampleSpan.dynamicSpeedInfo !== undefined;
    const hasBaseDuration = sampleSpan.baseDuration !== undefined;
    const hasDuration = sampleSpan.duration !== undefined;
    const hasMaxSpeed = sampleSpan.maxSpeed !== undefined;
    console.log(`🔍 Traffic fields: dynamicSpeedInfo=${hasDynamicSpeed}, baseDuration=${hasBaseDuration}, duration=${hasDuration}, maxSpeed=${hasMaxSpeed}`);

    const trafficSegs: { start: number; end: number; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[] = [];
    let distanceSoFar = 0;
    let currentCongestedStart: number | null = null;
    let currentSeverity: 'heavy' | 'moderate' | 'slow' = 'slow';
    let currentSegmentLength = 0;
    let currentSegmentDuration = 0;
    let congestedCount = 0;

    spans.forEach((span, spanIdx) => {
      const spanLength = span.length || 0;
      const duration = span.duration || 0;
      const baseDuration = span.baseDuration;
      const maxSpeed = span.maxSpeed || 0; // m/s

      let isCongested = false;
      let severity: 'heavy' | 'moderate' | 'slow' = 'slow';
      let trafficSpeedMs = -1; // actual traffic speed in m/s

      // Method 1 (BEST): dynamicSpeedInfo from HERE
      // HERE returns { trafficSpeed, baseSpeed, turnTime } in m/s
      if (span.dynamicSpeedInfo) {
        const dsi = span.dynamicSpeedInfo;
        const trafficSpeed = dsi.trafficSpeed || 0; // current speed with traffic
        const baseSpeed = dsi.baseSpeed || 0; // free-flow speed
        trafficSpeedMs = trafficSpeed;
        
        if (baseSpeed > 0 && trafficSpeed >= 0) {
          const ratio = trafficSpeed / baseSpeed;
          if (ratio <= 0.4 || trafficSpeed < 5.5) {
            isCongested = true;
            severity = 'heavy'; // < 40% of freeflow or < 20 km/h
          }
        }
      }

      // Method 2: baseDuration vs duration
      if (!isCongested && baseDuration !== undefined && baseDuration > 0 && duration > 0) {
        const ratio = duration / baseDuration;
        trafficSpeedMs = spanLength / duration;
        if (ratio >= 1.6 && spanLength > 50) {
          isCongested = true;
          severity = 'heavy'; // Takes 60%+ longer than freeflow
        }
      }
      
      // Method 3: Speed vs speed limit
      if (!isCongested && maxSpeed > 0 && duration > 0 && spanLength > 50) {
        const actualSpeed = spanLength / duration;
        trafficSpeedMs = actualSpeed;
        if (actualSpeed < maxSpeed * 0.35) {
          isCongested = true;
          severity = 'heavy'; // < 35% of speed limit
        }
      }
      
      // Method 4: Absolute slow speed
      if (!isCongested && duration > 0 && spanLength > 80) {
        const actualSpeed = spanLength / duration;
        trafficSpeedMs = actualSpeed;
        if (actualSpeed < 5.5) {
          isCongested = true;
          severity = 'heavy'; // < 20 km/h
        }
      }

      const startPct = (distanceSoFar / totalDistance) * 100;

      if (isCongested) {
        congestedCount++;
        if (currentCongestedStart === null) {
          currentCongestedStart = startPct;
          currentSeverity = severity;
          currentSegmentLength = spanLength;
          currentSegmentDuration = duration;
        } else {
          currentSegmentLength += spanLength;
          currentSegmentDuration += duration;
          if (severity === 'heavy' || (severity === 'moderate' && currentSeverity === 'slow')) {
            currentSeverity = severity;
          }
        }
      } else {
        if (currentCongestedStart !== null) {
          const avgSpeedMs = currentSegmentDuration > 0 ? currentSegmentLength / currentSegmentDuration : 0;
          const avgSpeedKmh = Math.round(avgSpeedMs * 3.6);
          trafficSegs.push({ start: currentCongestedStart, end: startPct, severity: currentSeverity, avgSpeedKmh });
          currentCongestedStart = null;
          currentSeverity = 'slow';
          currentSegmentLength = 0;
          currentSegmentDuration = 0;
        }
      }

      distanceSoFar += spanLength;
    });

    // Close trailing segment
    if (currentCongestedStart !== null) {
      const avgSpeedMs = currentSegmentDuration > 0 ? currentSegmentLength / currentSegmentDuration : 0;
      const avgSpeedKmh = Math.round(avgSpeedMs * 3.6);
      trafficSegs.push({ start: currentCongestedStart, end: 100, severity: currentSeverity, avgSpeedKmh });
    }

    // FALLBACK: If NO congestion detected but route has traffic delay (>2min),
    // create synthetic congestion zone
    if (trafficSegs.length === 0 && routeTrafficDelay && routeTrafficDelay > 120) {
      console.log(`⚠️ Traffic: 0 zones from spans, but route has ${Math.round(routeTrafficDelay / 60)}min delay. Creating synthetic zone.`);
      
      const totalDuration = spans.reduce((sum, s) => sum + (s.duration || 0), 0);
      const delayRatio = totalDuration > 0 ? routeTrafficDelay / totalDuration : 0.2;
      const congestedPct = Math.min(0.4, Math.max(0.1, delayRatio));
      
      const avgDelaySpeed = totalDistance / (totalDuration + routeTrafficDelay);
      const avgSpeedKmh = Math.max(1, Math.round(avgDelaySpeed * 3.6));
      const sev: 'heavy' | 'moderate' | 'slow' = 'heavy'; // Only show red
      
      // Place congestion in the middle portion of the route (most likely location)
      const startPct = Math.max(5, 50 - (congestedPct * 100) / 2);
      const endPct = Math.min(95, 50 + (congestedPct * 100) / 2);
      
      trafficSegs.push({ start: startPct, end: endPct, severity: sev, avgSpeedKmh });
    }

    // Convert percentage segments to coordinate segments
    const coordSegments = getTrafficCoordinateSegments(routeCoords, trafficSegs);

    console.log(`🚦 Traffic: ${congestedCount}/${spans.length} spans congested → ${trafficSegs.length} zone(s)`);
    if (trafficSegs.length > 0) {
      trafficSegs.forEach((s, i) => console.log(`  🔴 Zone ${i + 1}: ${s.start.toFixed(1)}% → ${s.end.toFixed(1)}% [${s.severity}] ${s.avgSpeedKmh}km/h`));
    }
    return { segments: trafficSegs, coordSegments };
  };

  // Extract REAL speed limits from HERE span data
  const extractSpeedLimitsFromSpans = (spans: any[], totalDistance: number) => {
    if (!spans || spans.length === 0) {
      console.log('⚠️ No speed limit data in route');
      return [];
    }

    const speedLimits: Array<{ start: number; end: number; limit: number }> = [];
    let distanceSoFar = 0;
    
    spans.forEach((span) => {
      const spanLength = span.length || 0;
      const speedLimit = span.speedLimit || span.maxSpeed || 0; // HERE provides actual speed limits
      
      if (speedLimit > 0) {
        const startPercent = (distanceSoFar / totalDistance) * 100;
        const endPercent = ((distanceSoFar + spanLength) / totalDistance) * 100;
        
        speedLimits.push({
          start: startPercent,
          end: endPercent,
          limit: Math.round(speedLimit * 3.6) // Convert m/s to km/h
        });
      }
      
      distanceSoFar += spanLength;
    });
    
    console.log(`📊 Extracted ${speedLimits.length} real speed limit segments from HERE`);
    return speedLimits;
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
      
      let coordinates = simplifyRoute(rawCoordinates, 0.00003); // Very light simplification
      
      // HERE Maps coordinates are already Google Maps compatible - no correction needed
      
      setRouteCoordinates(coordinates);
      setRawRouteCoordinates(rawCoordinates);
      
      // Set total route distance
      setTotalRouteDistance(route.summary.lengthInMeters);
      
      // Extract road restrictions for bus mode
      if (isBusMode) {
        // HERE routes have notices property with explicit restriction codes
        if (route.notices) {
          const restrictions = route.notices.filter((n: any) => 
            n.code === 'violatedVehicleRestriction' || n.code === 'truckNotAllowed'
          ).map((n: any) => ({
            id: n.code,
            latitude: 0, // HERE doesn't provide exact coords for notices
            longitude: 0,
            restrictions: [n.title || n.code],
            instruction: n.details || n.message || '',
          }));
          setRoadRestrictions(restrictions);
          console.log('Found', restrictions.length, 'truck restrictions on route');
        } else {
          // Fallback to old TomTom/ORS guidance extraction
          const restrictions = extractRoadRestrictions(route, coordinates);
          setRoadRestrictions(restrictions);
          console.log('Found', restrictions.length, 'road restrictions on route');
        }
      } else {
        setRoadRestrictions([]);
      }

      // Extract traffic congestion from route spans
      if (route.spans && route.spans.length > 0 && useTraffic) {
        const { segments: tSegs, coordSegments: tCoordSegs } = extractTrafficSegmentsFromSpans(
          route.spans,
          route.summary.lengthInMeters,
          rawCoordinates,
          route.summary.trafficDelayInSeconds || 0
        );
        setTrafficSegments(tSegs);
        setTrafficCoordinateSegments(tCoordSegs);
      } else {
        setTrafficSegments([]);
        setTrafficCoordinateSegments([]);
      }

      // Extract speed limits from route
      let speedLimits;
      if (route.spans) {
        // HERE routes have spans with real speed limit data
        speedLimits = extractSpeedLimitsFromSpans(route.spans, route.summary.lengthInMeters);
      } else {
        // Fallback to old TomTom/ORS guidance extraction
        speedLimits = extractSpeedLimits(route, coordinates);
      }
      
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
    // Reset navigation progress (polyline trimming)
    navigationProgressRef.current = 0;
    setNavigationProgress(0);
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
    // Reset road-snapping state
    rawRecordingBufferRef.current = [{ latitude: location.coords.latitude, longitude: location.coords.longitude }];
    snappedRecordingCoordsRef.current = [];
    lastSnapBatchIndexRef.current = 0;
    isSnappingRecordingRef.current = false;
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

  const stopRecording = async () => {
    setIsRecording(false);
    if (recordingCoordinates.length < 2) {
      Alert.alert(t('recording.routeTooShort'), t('recording.routeTooShortMessage'));
      setRecordingCoordinates([]);
      setRecordingBusStops([]);
      rawRecordingBufferRef.current = [];
      snappedRecordingCoordsRef.current = [];
      lastSnapBatchIndexRef.current = 0;
      return;
    }
    
    // Final road-snap of any remaining unsnapped points before saving
    const raw = rawRecordingBufferRef.current;
    const remaining = raw.length - lastSnapBatchIndexRef.current;
    if (remaining > 1 && !isSnappingRecordingRef.current) {
      try {
        const batch = raw.slice(lastSnapBatchIndexRef.current);
        const path = batch.map(p => `${p.latitude},${p.longitude}`).join('|');
        const url = `https://roads.googleapis.com/v1/snapToRoads?path=${path}&interpolate=true&key=${GOOGLE_API_KEY}`;
        const resp = await fetch(url);
        const data = await resp.json();
        if (data.snappedPoints && data.snappedPoints.length > 0) {
          const snapped = data.snappedPoints.map((sp: any) => ({
            latitude: sp.location.latitude,
            longitude: sp.location.longitude,
          }));
          snappedRecordingCoordsRef.current = [...snappedRecordingCoordsRef.current, ...snapped];
          setRecordingCoordinates([...snappedRecordingCoordsRef.current]);
          console.log(`🛣️ Final snap: ${batch.length} raw → ${snapped.length} road-snapped`);
        }
      } catch (err) {
        console.warn('⚠️ Final road snap failed, saving raw coords:', err);
      }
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
    setNewBusStopDepartureTime('');
    setShowBusStopNameModal(true);
  };

  const confirmAddBusStop = () => {
    if (!location || !isRecording) return;
    
    const stopName = newBusStopName.trim() || `Stop ${recordingBusStops.length + 1}`;
    const newStop: { latitude: number; longitude: number; name: string; timestamp: number; scheduledDepartureTime?: string } = {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      name: stopName,
      timestamp: Date.now(),
    };
    
    // Add scheduled departure time if provided (format: HH:MM)
    const trimmedTime = newBusStopDepartureTime.trim();
    if (trimmedTime) {
      // Validate HH:MM format
      const timeMatch = trimmedTime.match(/^(\d{1,2}):(\d{2})$/);
      if (timeMatch) {
        const hours = parseInt(timeMatch[1], 10);
        const minutes = parseInt(timeMatch[2], 10);
        if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
          newStop.scheduledDepartureTime = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
        }
      }
    }
    
    setRecordingBusStops([...recordingBusStops, newStop]);
    setShowBusStopNameModal(false);
    setNewBusStopName('');
    setNewBusStopDepartureTime('');
    
    const timeInfo = newStop.scheduledDepartureTime ? `\nScheduled departure: ${newStop.scheduledDepartureTime}` : '';
    Alert.alert(
      t('recording.busStopAdded'),
      `"${stopName}" ${t('recording.busStopMessage')}.${timeInfo}\n${t('recording.recordingMessage')}`,
      [{ text: t('common.ok') }]
    );
  };

  const saveRoute = async (routeName: string) => {
    await routeRecordingLogic.saveRoute(
      routeName,
      recordingCoordinates,
      recordingBusStops,
      recordingStartTime,
      setSavedRoutes,
      setNewRouteName,
      setShowSaveRouteDialog,
      setRecordingCoordinates,
      setRecordingBusStops
    );
  };

  const loadSavedRoutes = async () => {
    await routeRecordingLogic.loadSavedRoutes(setSavedRoutes);
  };

  const loadRoute = (route: any) => {
    routeRecordingLogic.loadRoute(
      route,
      setLoadedRecordedRoute,
      setRouteCoordinates,
      setDestination,
      setIsNavigating,
      setDistance,
      setEta,
      setShowLoadedRouteList
    );
  };

  const navigateRecordedRoute = async (route: any) => {
    await routeRecordingLogic.navigateRecordedRoute(
      route,
      location,
      setNavigatingToRouteStart,
      setLoadedRecordedRoute,
      setShowLoadedRouteList,
      setIsNavigating,
      setDestination,
      fetchRoute,
      startRecordedRouteGuidance
    );
  };

  const startRecordedRouteGuidance = (route: any) => {
    // Record the navigation start time for schedule adherence
    const startTime = Date.now();
    setRecordedRouteStartTime(startTime);
    recordedRouteStartTimeRef.current = startTime;
    // Reset schedule status
    setScheduleStatus(null);
    scheduleStatusRef.current = null;
    
    routeRecordingLogic.startRecordedRouteGuidance(
      route,
      setIsNavigatingRecordedRoute,
      setNavigatingToRouteStart,
      setLoadedRecordedRoute,
      setRouteCoordinates,
      setRecordedRouteProgress,
      setAlertedBusStops,
      setCurrentStopIndex,
      setApproachingStopIndex,
      setApproachingStopDistance,
      setUpcomingStopSoundPlayed,
      setShowLoadedRouteList,
      setDestination
    );
  };

  const stopRecordedRouteNavigation = () => {
    // Reset all refs first (prevents GPS callback from running stale logic)
    hasShownTerminusAlertRef.current = false;
    alertedBusStopsRef.current = new Set();
    currentStopIndexRef.current = -1;
    upcomingStopSoundPlayedRef.current = new Set();
    approachingStopIndexRef.current = null;
    recordedRouteProgressRef.current = 0;
    isNavigatingRecordedRouteRef.current = false;
    loadedRecordedRouteRef.current = null;
    navigatingToRouteStartRef.current = false;
    recordedRouteReroutingRef.current = false;
    recordedRouteRerouteTargetRef.current = null;
    lastRecordedRouteRerouteTimeRef.current = 0;
    // Reset reroute state
    setRecordedRouteRerouting(false);
    setRecordedRouteRerouteCoords([]);
    // Reset schedule adherence state
    scheduleStatusRef.current = null;
    recordedRouteStartTimeRef.current = null;
    setScheduleStatus(null);
    setRecordedRouteStartTime(null);
    // Then reset state
    routeRecordingLogic.stopRecordedRouteNavigation(
      setIsNavigatingRecordedRoute,
      setNavigatingToRouteStart,
      setRecordedRouteProgress,
      setAlertedBusStops,
      setCurrentStopIndex,
      setApproachingStopIndex,
      setApproachingStopDistance,
      setUpcomingStopSoundPlayed,
      setIsNavigating,
      setLoadedRecordedRoute,
      setRouteCoordinates,
      setDestination
    );
    // Clear route preview data to prevent stale renders
    setAlternativeRoutes([]);
    setSelectedRouteIndex(0);
  };

  const previewRecordedRoute = (route: any) => {
    routeRecordingLogic.previewRecordedRoute(
      route,
      setPlayingRouteData,
      setPlaybackCurrentIndex,
      setIsPlayingRoute,
      setLoadedRecordedRoute,
      setRouteCoordinates,
      setShowLoadedRouteList,
      setAlertedBusStops,
      playbackIntervalRef
    );
  };

  const stopRoutePlayback = () => {
    routeRecordingLogic.stopRoutePlayback(
      setIsPlayingRoute,
      setPlayingRouteData,
      setPlaybackCurrentIndex,
      setAlertedBusStops,
      setLoadedRecordedRoute,
      setRouteCoordinates,
      playbackIntervalRef
    );
  };

  const deleteRoute = async (routeId: string) => {
    await routeRecordingLogic.deleteRoute(routeId, savedRoutes, setSavedRoutes);
  };

  // Road Hazard Reporting Functions - Server-based (Waze-style)
  const loadHazards = async () => {
    await hazardSystem.loadHazards(location, setHazards, setNearbyHazardToConfirm, confirmedHazardsRef);
  };

  const reportHazard = async (type: string) => {
    await hazardSystem.reportHazard(type, location, defectPhotoUri, setShowReportHazardModal, setDefectPhotoUri, loadHazards);
  };

  const takeDefectPhoto = async () => {
    await hazardSystem.takeDefectPhoto(setDefectPhotoUri);
  };

  const takePreUsePhoto = async () => {
    await hazardSystem.takePreUsePhoto(setPreUsePhotoUris);
  };

  const confirmHazardStatus = async (hazardId: string, stillExists: boolean) => {
    await hazardSystem.confirmHazardStatus(hazardId, stillExists, confirmedHazardsRef, setNearbyHazardToConfirm, loadHazards);
  };

  const getHazardEmoji = (type: string) => {
    return hazardSystem.getHazardEmoji(type);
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

  // Load hazards on startup
  useEffect(() => {
    if (location && !hasLoadedHazardsRef.current) {
      hasLoadedHazardsRef.current = true;
      loadHazards();
    }
  }, [location]);

  // Poll for hazard updates every 30 seconds during navigation
  useEffect(() => {
    if (isNavigating && location) {
      loadHazards(); // Load immediately
      const interval = setInterval(() => {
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
    await breakPlanning.findNearbyRestStops(location, searchRadius, setParkingResults, setSearchType, setShowParkingModal, setSearchRadius, customRadius);
  };

  const findNearbyPetrolStations = async (customRadius?: number) => {
    await breakPlanning.findNearbyPetrolStations(location, searchRadius, setParkingResults, setSearchType, setShowParkingModal, setSearchRadius, customRadius);
  };

  // One-tap bus parking search (coach/bus parking areas)
  const findNearbyBusParking = async (customRadius?: number) => {
    await breakPlanning.findNearbyBusParking(location, searchRadius, setParkingResults, setSearchType, setShowParkingModal, setSearchRadius, customRadius);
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
    breakPlanning.logBreak(
      durationMinutes,
      breakHistory,
      setBreakHistory,
      setLastBreakTime,
      setShowBreakAlert,
      setBreakAlertStage,
      setActualDrivingStartTime,
      setActualDrivingMinutes
    );
  };

  const getBreakInfo = (durationMin: number) => {
    return breakPlanning.getBreakInfo(durationMin);
  };

  const getNavigationCamera = (lat: number, lng: number, heading: number) => {
    return mapControls.getNavigationCamera(lat, lng, heading);
  };

  // Fetch route when destination changes (skip during recorded route navigation)
  useEffect(() => {
    if (location && destination && !isNavigatingRecordedRouteRef.current) {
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

      // Get an initial location for immediate display (may be cached — that's OK,
      // the watcher will correct it within 250ms). We do NOT use this to initialize
      // the smoothing filter because getCurrentPositionAsync often returns a stale
      // cached position 100-200m from the real one.
      console.log('🔄 Fetching initial GPS location...');
      try {
        const freshLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation,
        });
        
        console.log(`✅ Initial location: ${freshLocation.coords.latitude.toFixed(5)}, ${freshLocation.coords.longitude.toFixed(5)} (accuracy: ${freshLocation.coords.accuracy?.toFixed(1)}m)`);
        
        // Only set UI location for immediate display — do NOT initialize filter
        // because this position may be stale/cached. The watcher's first reading
        // will initialize the filter via the auto-snap (lat=0,lon=0 → snap).
        locationRef.current = freshLocation;
        speedRef.current = freshLocation.coords.speed ? Math.round(freshLocation.coords.speed * 3.6) : 0;
        headingRef.current = freshLocation.coords.heading || 0;
        setLocation(freshLocation);
        setHeading(freshLocation.coords.heading || 0);
        
        // Do NOT seed lastValidLocationRef here — getCurrentPositionAsync often
        // returns a stale cached position 50-200m off. If we seed the velocity
        // tracker with it, the first real watcher readings (at the true position)
        // get rejected for "impossible jump" and the arrow stays stuck for ~20s.
        // When lastValidLocationRef is null, the velocity check is skipped,
        // so the first watcher reading passes through immediately.
        
        // Location acquired - ready for navigation
        setIsAcquiringGPS(false);
      } catch (error) {
        console.warn('⚠️ Failed to get initial location:', error);
        setIsAcquiringGPS(true);
      }

      // Watch position with REAL-TIME parameters for navigation
      // - Fast timeInterval for smooth arrow movement (250ms = 4 times per second)
      // - Small distanceInterval for precise tracking (1m)
      // - GPS noise filtering handled by our custom filter
      // - Best accuracy for navigation
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 250,     // Fast updates for smooth real-time tracking
          distanceInterval: 1,   // Precise tracking - noise filtered by our algorithm
        },
        (newLocation) => {
          // Apply comprehensive GPS filtering and smoothing
          // Read from refs to get live navigation state (closure values are stale)
          const liveRouteCoords = routeCoordinatesRef.current;
          const liveIsNavigating = isNavigatingRef.current;
          
          const { valid, processed, snapPoint, updatedLastLocation } = filterLocation(
            newLocation,
            kalmanStateRef.current,
            lastValidLocationRef.current,
            liveRouteCoords,
            liveIsNavigating
          );
          
          // Update the last valid location ref
          lastValidLocationRef.current = updatedLastLocation;
          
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

          // Update refs immediately for real-time calculations (no re-render)
          locationRef.current = finalLocation;
          const speedMps = finalLocation.coords.speed || 0;
          const accuracy = finalLocation.coords.accuracy || 999;
          
          // Filter GPS noise: Set speed to 0 if below 2 km/h OR accuracy is poor (>20m)
          const speedKmh = (speedMps * 3.6 < 2 || accuracy > 20) ? 0 : Math.round(speedMps * 3.6);
          speedRef.current = speedKmh;
          
          // Smooth heading: interpolate toward GPS heading when moving.
          // GPS heading is unreliable when stationary and causes the arrow to spin randomly.
          const rawHeadingValue = finalLocation.coords.heading;
          if (speedKmh > 0 && rawHeadingValue !== null && rawHeadingValue !== undefined && rawHeadingValue >= 0) {
            // Shortest-path interpolation around the 360°/0° boundary
            const current = smoothedHeadingRef.current;
            let delta = rawHeadingValue - current;
            // Normalize to [-180, 180]
            if (delta > 180) delta -= 360;
            if (delta < -180) delta += 360;
            // Lerp factor: 0.35 = responsive but smooth (converges in ~3-4 ticks)
            const alpha = 0.35;
            let smoothed = current + alpha * delta;
            // Normalize to [0, 360)
            if (smoothed < 0) smoothed += 360;
            if (smoothed >= 360) smoothed -= 360;
            smoothedHeadingRef.current = smoothed;
            headingRef.current = smoothed;
          }
          // else: keep the last valid heading so arrow stays pointed in last direction of travel
          
          // Update state for smooth real-time arrow movement (refs updated every GPS tick)
          const now = Date.now();
          if (now - lastUIUpdateTimeRef.current > UI_UPDATE_INTERVAL) {
            setLocation(finalLocation);
            setSpeed(speedKmh);
            setHeading(headingRef.current); // Use stable heading (only updates when moving)
            lastUIUpdateTimeRef.current = now;
            
            // On first GPS lock, disable acquiring state
            if (isAcquiringGPS && finalLocation.coords.accuracy && finalLocation.coords.accuracy < 20) {
              console.log('✅ GPS lock acquired with accuracy:', finalLocation.coords.accuracy?.toFixed(1), 'm');
              setIsAcquiringGPS(false);
            }
          }

          // Check if user has deviated from route during navigation (IMPROVED: faster detection + debouncing)
          // Read from refs to get LIVE state — closure values are stale because effect deps are [isNavigating, isRecording]
          const navRouteCoords = routeCoordinatesRef.current;
          const navIsNavigating = isNavigatingRef.current;
          const navDestination = destinationRef.current;
          
          if (navIsNavigating && !isPlayingRoute && navRouteCoords.length > 0 && navDestination && !isAcquiringGPS) {
            let minDistToRoute = Infinity;
            let closestCoordIdx = 0;
            
            for (let idx = 0; idx < navRouteCoords.length; idx++) {
              const coord = navRouteCoords[idx];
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
            
            // Update navigation progress for polyline trimming
            // Only advance forward (never go backwards) to avoid flickering
            if (closestCoordIdx > navigationProgressRef.current) {
              navigationProgressRef.current = closestCoordIdx;
              setNavigationProgress(closestCoordIdx);
            }
            
            const rougeTime = Date.now();
            const timeSinceLastReroute = rougeTime - lastRerouteTimeRef.current;
            
            // If user is more than 100m off route (reduced from 200m) AND at least 15 seconds since last reroute
            if (minDistToRoute > 0.1 && timeSinceLastReroute > 15000 && !isNavigatingRecordedRoute) {
              console.log(`🔄 User deviated from route (${(minDistToRoute * 1000).toFixed(0)}m), rerouting immediately...`);
              setIsRerouting(true);
              setLastRerouteTime(rougeTime);
              lastRerouteTimeRef.current = rougeTime; // Also update ref immediately for debouncing
              
              // Reset navigation progress on reroute (new route will be set)
              navigationProgressRef.current = 0;
              setNavigationProgress(0);
              
              // Play reroute sound alert
              playRerouteSound();
              
              // Invalidate route cache — origin has changed
              routeCacheRef.current = null;
              
              fetchRoute(
                finalLocation.coords.latitude,
                finalLocation.coords.longitude,
                navDestination.lat,
                navDestination.lng
              ).finally(() => {
                // Hide rerouting indicator after fetch completes
                setTimeout(() => setIsRerouting(false), 1000);
              });
            }
          }

          // Check if navigating TO recorded route start and arrived
          if (navigatingToRouteStartRef.current && loadedRecordedRouteRef.current) {
            const startPoint = loadedRecordedRouteRef.current.coordinates[0];
            const distToStart = calculateDistance(
              finalLocation.coords.latitude,
              finalLocation.coords.longitude,
              startPoint.latitude,
              startPoint.longitude
            );
            
            // Within 30m of start - begin recorded route guidance
            if (distToStart <= 0.03) {
              console.log('✅ Arrived at recorded route start - beginning route guidance');
              startRecordedRouteGuidance(loadedRecordedRouteRef.current);
            }
          }

          // Track progress through recorded route when navigating with real GPS
          if (isNavigatingRecordedRouteRef.current && loadedRecordedRouteRef.current) {
            const route = loadedRecordedRouteRef.current;
            
            // Find closest point on recorded route
            let closestDist = Infinity;
            let closestIdx = recordedRouteProgressRef.current;
            
            // Search ahead from current progress (within a window of 50 points)
            const searchStart = Math.max(0, recordedRouteProgressRef.current - 10);
            const searchEnd = Math.min(route.coordinates.length, recordedRouteProgressRef.current + 50);
            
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
            
            // Update progress ref always, but only setState if changed
            if (closestIdx !== recordedRouteProgressRef.current) {
              recordedRouteProgressRef.current = closestIdx;
              setRecordedRouteProgress(closestIdx);
            }
            
            // OFF-ROUTE DETECTION: If driver is >100m from recorded route, reroute back
            const now_reroute = Date.now();
            const timeSinceLastRecordedReroute = now_reroute - lastRecordedRouteRerouteTimeRef.current;
            
            if (closestDist > 0.1 && timeSinceLastRecordedReroute > 15000) {
              // Driver is off the recorded route — calculate a HERE Maps route back
              console.log(`🔄 Off recorded route by ${(closestDist * 1000).toFixed(0)}m — rerouting back...`);
              lastRecordedRouteRerouteTimeRef.current = now_reroute;
              recordedRouteReroutingRef.current = true;
              setRecordedRouteRerouting(true);
              
              // Target: a point ~20 coords ahead of current progress (or the next bus stop)
              const rerouteTargetIdx = Math.min(closestIdx + 20, route.coordinates.length - 1);
              const rerouteTarget = route.coordinates[rerouteTargetIdx];
              recordedRouteRerouteTargetRef.current = rerouteTarget;
              
              // Play reroute sound
              playRerouteSound();
              
              // Fetch a real road route back to the recorded route
              const rerouteTransport = isBusMode ? 'truck' : 'car';
              const rerouteUrl = `https://router.hereapi.com/v8/routes?transportMode=${rerouteTransport}&origin=${finalLocation.coords.latitude},${finalLocation.coords.longitude}&destination=${rerouteTarget.latitude},${rerouteTarget.longitude}&return=polyline,summary&apiKey=${HERE_API_KEY}`;
              
              fetch(rerouteUrl)
                .then(res => res.json())
                .then(data => {
                  if (data.routes && data.routes.length > 0) {
                    const section = data.routes[0].sections[0];
                    const points = decodeHerePolyline(section.polyline);
                    const coords = points.map((p: any) => ({ latitude: p.lat, longitude: p.lng }));
                    setRecordedRouteRerouteCoords(coords);
                    console.log(`✅ Reroute path: ${coords.length} points back to recorded route`);
                  }
                })
                .catch(err => {
                  console.warn('⚠️ Failed to fetch reroute path:', err);
                })
                .finally(() => {
                  setTimeout(() => setRecordedRouteRerouting(false), 2000);
                });
            }
            
            // AUTO-RESUME: If driver is back within 50m of recorded route, clear reroute overlay
            if (closestDist <= 0.05 && recordedRouteReroutingRef.current) {
              console.log('✅ Back on recorded route — clearing reroute path');
              recordedRouteReroutingRef.current = false;
              recordedRouteRerouteTargetRef.current = null;
              setRecordedRouteRerouting(false);
              setRecordedRouteRerouteCoords([]);
            }
            
            // Enhanced bus stop tracking and progression
            if (route.busStops && route.busStops.length > 0) {
              // Track which stop the user has passed (current stop)
              let newCurrentStopIndex = currentStopIndexRef.current;
              
              for (let stopIdx = 0; stopIdx < route.busStops.length; stopIdx++) {
                const stop = route.busStops[stopIdx];
                const distToStop = calculateDistance(
                  finalLocation.coords.latitude,
                  finalLocation.coords.longitude,
                  stop.latitude,
                  stop.longitude
                );
                
                // Mark as "passed" when within 30m (current stop)
                if (distToStop <= 0.03 && stopIdx > currentStopIndexRef.current) {
                  newCurrentStopIndex = stopIdx;
                  console.log(`✓ Passed stop ${stopIdx}: ${stop.name}`);
                }
                
                // Alert when within 100m (arrival alert) - use ref to prevent repeated alerts
                if (distToStop <= 0.1 && !alertedBusStopsRef.current.has(stopIdx)) {
                  alertedBusStopsRef.current.add(stopIdx);
                  
                  // Play bus stop arrival sound
                  playBusStopArrivalSound();
                  
                  Alert.alert(
                    t('recording.upcomingBusStopTitle'),
                    t('recording.upcomingBusStopMessage', { stopName: stop.name }),
                    [{ text: t('common.ok') }]
                  );
                }
              }
              
              // Update current stop index if changed
              if (newCurrentStopIndex !== currentStopIndexRef.current) {
                currentStopIndexRef.current = newCurrentStopIndex;
                setCurrentStopIndex(newCurrentStopIndex);
                
                // === Schedule adherence check ===
                // When the driver passes a stop that has a scheduled departure time,
                // compare the current time against the schedule
                const passedStop = route.busStops[newCurrentStopIndex];
                if (passedStop && passedStop.scheduledDepartureTime && route.busStops.length > 2) {
                  const now = new Date();
                  const [schedHours, schedMinutes] = passedStop.scheduledDepartureTime.split(':').map(Number);
                  
                  // Build today's scheduled time
                  const scheduledDate = new Date();
                  scheduledDate.setHours(schedHours, schedMinutes, 0, 0);
                  
                  // Difference in minutes (positive = late, negative = early)
                  const diffMs = now.getTime() - scheduledDate.getTime();
                  const diffMinutes = Math.round(diffMs / 60000);
                  
                  let status: 'on-time' | 'early' | 'late' = 'on-time';
                  if (diffMinutes > 2) {
                    status = 'late';
                  } else if (diffMinutes < -2) {
                    status = 'early';
                  }
                  
                  const newStatus = { status, minutesDiff: Math.abs(diffMinutes), stopName: passedStop.name };
                  scheduleStatusRef.current = newStatus;
                  setScheduleStatus(newStatus);
                  
                  console.log(`⏱ Schedule check at ${passedStop.name}: ${status} by ${Math.abs(diffMinutes)} min (scheduled: ${passedStop.scheduledDepartureTime}, actual: ${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')})`);
                }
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
                  if (approachingStopIndexRef.current !== nextStopIdx) {
                    approachingStopIndexRef.current = nextStopIdx;
                    setApproachingStopIndex(nextStopIdx);
                  }
                  setApproachingStopDistance(Math.round(distToNextStop * 1000));
                  
                  // Play alert sound when first entering 200m approaching zone
                  if (distToNextStop <= 0.2 && !upcomingStopSoundPlayedRef.current.has(nextStopIdx)) {
                    upcomingStopSoundPlayedRef.current.add(nextStopIdx);
                    playApproachingStopSound();
                  }
                } else if (distToNextStop > 0.3) {
                  if (approachingStopIndexRef.current !== null) {
                    approachingStopIndexRef.current = null;
                    setApproachingStopIndex(null);
                    setApproachingStopDistance(null);
                  }
                }
              } else {
                if (approachingStopIndexRef.current !== null) {
                  approachingStopIndexRef.current = null;
                  setApproachingStopIndex(null);
                  setApproachingStopDistance(null);
                }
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
            
            if (distToTerminus <= 0.03 && !hasShownTerminusAlertRef.current) {
              console.log('🎉 Reached recorded route terminus');
              hasShownTerminusAlertRef.current = true;
              // Immediately stop the recorded route tracking via refs
              isNavigatingRecordedRouteRef.current = false;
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
          if (mapRef.current && (isNavigating || isRecording || isNavigatingRecordedRouteRef.current) && !userHasPanned) {
            const cameraHeading = smoothedHeadingRef.current;
            const camSpeedMps = finalLocation.coords.speed || 0;
            const camSpeedKmh = camSpeedMps * 3.6;

            // Always update camera position; only rotate when moving (>3 km/h)
            const useHeading = camSpeedKmh > 3 ? cameraHeading : (lastHeadingRef.current || 0);

            if (camSpeedKmh > 3) {
              lastHeadingRef.current = cameraHeading;
              lastHeadingUpdateRef.current = Date.now();
            }

            const cameraConfig = getNavigationCamera(
              finalLocation.coords.latitude,
              finalLocation.coords.longitude,
              useHeading
            );
            // Long animation duration (600ms) creates smooth overlapping transitions.
            // Each new call blends into the previous one, producing fluid continuous motion.
            mapRef.current.animateCamera(cameraConfig, { duration: 600 });
          }
          // Note: No auto-pan during exploration - user can explore freely without being pulled back to location
        }
      );

      // Store subscription for cleanup
      subscriptionRef.current = subscription;
    })();

    // CLEANUP: Remove the old watcher when effect re-runs or component unmounts.
    // Without this, old watchers accumulate and fight over kalmanStateRef,
    // overwriting good positions with stale data.
    return () => {
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
        subscriptionRef.current = null;
        console.log('🧹 Cleaned up old location watcher');
      }
    };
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

  // Zoom-responsive stroke width: full size at zoom 17+, scales down to 25% at zoom ≤8
  // Prevents polylines from becoming huge blobs when zoomed out
  const zoomScale = Math.max(0.25, Math.min(1, (currentZoom - 8) / 9));
  const zw = (baseWidth: number) => Math.max(2, Math.round(baseWidth * zoomScale));

  return (
    <View style={styles.container}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      
      {/* Map */}
      <MapView
        provider={PROVIDER_GOOGLE}
        ref={mapRef}
        style={styles.map}
        initialRegion={region}
        customMapStyle={darkMapStyle}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={true}
        showsTraffic={true}
        showsBuildings={true}
        mapType="standard"
        rotateEnabled={true}
        pitchEnabled={true}
        maxZoomLevel={20}
        minZoomLevel={3}
        loadingEnabled={true}
        loadingIndicatorColor="#ff9500"
        loadingBackgroundColor="#1a1a1a"
        moveOnMarkerPress={false}
        onRegionChangeComplete={(region) => {
          // Track zoom level from latitudeDelta for zoom-aware traffic display
          // Approximate zoom: log2(360 / latitudeDelta)
          if (region.latitudeDelta > 0) {
            const zoom = Math.round(Math.log2(360 / region.latitudeDelta));
            setCurrentZoom(zoom);
          }
        }}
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
        {!isNavigating && !isNavigatingRecordedRoute && alternativeRoutes.length > 0 && alternativeRoutes.slice(0, 3).flatMap((route, index) => {
          const coords = route.legs[0].points.map((point: any) => ({
            latitude: point.latitude,
            longitude: point.longitude,
          }));
          console.log(`🎨 Route ${index + 1}: ${coords.length} coordinates after mapping`);
          
          const isSelected = index === selectedRouteIndex;
          
          // HERE Maps polylines are already road-snapped - use minimal simplification
          // to preserve geometry while reducing point count slightly
          const tolerance = 0.00003; // Same light tolerance for all routes
          const simplifiedCoords = simplifyRoute(coords, tolerance);
          
          console.log(`🔍 Route ${index + 1} simplified to ${simplifiedCoords.length} coords`);
          if (simplifiedCoords.length > 0) {
            console.log(`📍 Route ${index + 1} first coord:`, simplifiedCoords[0]);
            console.log(`📍 Route ${index + 1} last coord:`, simplifiedCoords[simplifiedCoords.length - 1]);
          }
          
          // HERE Maps coordinates are already Google Maps compatible - no correction needed
          // (TomTom correction was removed when switching to HERE Maps API)
          
          // Color based on route type: fastest=orange, shortest=blue, longest=purple
          const colors = ['#ff9500', '#3b82f6', '#a855f7'];
          
          const polylines = [];
          
          // White background only for selected route
          if (isSelected) {
            polylines.push(
              <Polyline
                key={`route-${index}-bg`}
                coordinates={simplifiedCoords}
                strokeColor="rgba(255, 255, 255, 0.5)"
                strokeWidth={zw(14)}
                lineJoin="round"
                lineCap="round"
                geodesic={true}
                zIndex={1}
              />
            );
          }
          
          // Colored route line
          polylines.push(
            <Polyline
              key={`route-${index}-main`}
              coordinates={simplifiedCoords}
              strokeColor={colors[index] || '#64748b'}
              strokeWidth={isSelected ? zw(10) : zw(6)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={isSelected ? 2 : 0}
            />
          );
          
          return polylines;
        })}

        {/* ====== TRAFFIC OVERLAY — Waze-style ====== */}
        {/* Zoomed in (>=14): thin colored polylines on route + speed badges */}
        {/* Zoomed out (<14): only speed badges visible, polylines hidden */}
        {trafficCoordinateSegments.length > 0 && trafficCoordinateSegments.map((segment, idx) => {
          const trafficColors: Record<string, { outline: string; fill: string; badge: string }> = {
            heavy:    { outline: '#8b0000', fill: '#dc2626', badge: '#dc2626' },  // Red = standstill
            moderate: { outline: '#92400e', fill: '#ea580c', badge: '#ea580c' },  // Orange = slow
            slow:     { outline: '#854d0e', fill: '#f59e0b', badge: '#f59e0b' },  // Yellow = sluggish
          };
          const tc = trafficColors[segment.severity] || trafficColors.moderate;
          // Calculate midpoint for speed badge
          const midIdx = Math.floor(segment.coords.length / 2);
          const midCoord = segment.coords[midIdx] || segment.coords[0];
          
          return (
            <View key={`traffic-${idx}`}>
              {/* Polyline — sits inside the blue nav line as a color stripe */}
              {currentZoom >= 14 && (
                <>
                  {/* Colored fill — thinner than nav line so blue shows as border */}
                  <Polyline
                    key={`traffic-fl-${idx}`}
                    coordinates={segment.coords}
                    strokeColor={tc.fill}
                    strokeWidth={zw(8)}
                    lineJoin="round"
                    lineCap="round"
                    geodesic={true}
                    zIndex={6}
                  />
                </>
              )}
              {/* Speed badge — always visible (like Waze's "2 km/h" markers) */}
              <Marker
                key={`traffic-badge-${idx}`}
                coordinate={midCoord}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
                zIndex={15}
              >
                <View style={{
                  backgroundColor: tc.badge,
                  borderRadius: 8,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderWidth: 1.5,
                  borderColor: '#ffffff',
                  minWidth: 36,
                  alignItems: 'center',
                }}>
                  <Text style={{
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: '800',
                    includeFontPadding: false,
                  }}>{segment.avgSpeedKmh}</Text>
                  <Text style={{
                    color: 'rgba(255,255,255,0.85)',
                    fontSize: 8,
                    fontWeight: '600',
                    includeFontPadding: false,
                    marginTop: -1,
                  }}>km/h</Text>
                </View>
              </Marker>
            </View>
          );
        })}
        
        {/* Navigation Route Line — Waze-style: faded grey behind user, bright blue ahead */}
        {isNavigating && routeCoordinates.length > 0 && (
          <View>
            {/* PASSED section (behind user) — faded grey like Waze */}
            {navigationProgress > 0 && (
              <>
                <Polyline
                  coordinates={routeCoordinates.slice(0, Math.min(navigationProgress + 1, routeCoordinates.length))}
                  strokeColor="rgba(180, 180, 180, 0.35)"
                  strokeWidth={zw(14)}
                  lineJoin="round"
                  lineCap="round"
                  geodesic={true}
                  zIndex={0}
                />
              </>
            )}
            {/* AHEAD section (in front of user) — white background for road adherence */}
            <Polyline
              coordinates={routeCoordinates.slice(Math.max(0, navigationProgress > 0 ? navigationProgress - 1 : 0))}
              strokeColor="rgba(255, 255, 255, 0.6)"
              strokeWidth={zw(18)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={1}
            />
            {/* AHEAD section — bright blue navigation line */}
            <Polyline
              coordinates={routeCoordinates.slice(Math.max(0, navigationProgress > 0 ? navigationProgress - 1 : 0))}
              strokeColor="#3b82f6"
              strokeWidth={zw(14)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={2}
            />
          </View>
        )}

        {/* Reroute-back-to-recorded-route polyline (orange dashed) */}
        {recordedRouteRerouteCoords.length > 1 && isNavigatingRecordedRoute && (
          <View>
            <Polyline
              coordinates={recordedRouteRerouteCoords}
              strokeColor="rgba(255, 255, 255, 0.6)"
              strokeWidth={zw(16)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={4}
            />
            <Polyline
              coordinates={recordedRouteRerouteCoords}
              strokeColor="#f97316"
              strokeWidth={zw(12)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={5}
            />
          </View>
        )}

        {/* Recording Route Line (yellow) — same size as nav line, road-snapped */}
        {isRecording && recordingCoordinates.length > 1 && (
          <View>
            {/* White outline — matches nav line */}
            <Polyline
              coordinates={recordingCoordinates}
              strokeColor="rgba(255, 255, 255, 0.6)"
              strokeWidth={zw(18)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={1}
            />
            {/* Yellow recording fill — matches nav line width */}
            <Polyline
              coordinates={recordingCoordinates}
              strokeColor="#fbbf24"
              strokeWidth={zw(14)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={2}
            />
          </View>
        )}

        {/* Loaded Recorded Route Line (purple) - visible during preview, navigate-to-start, and active guidance */}
        {loadedRecordedRoute && loadedRecordedRoute.coordinates.length > 1 && (
          <View>
            {/* White background layer */}
            <Polyline
              coordinates={loadedRecordedRoute.coordinates}
              strokeColor="rgba(255, 255, 255, 0.5)"
              strokeWidth={zw(15)}
              lineJoin="round"
              lineCap="round"
              geodesic={true}
              zIndex={1}
            />
            {/* Traveled portion (dimmed) - shown during active recorded route navigation */}
            {isNavigatingRecordedRoute && recordedRouteProgress > 0 && (
              <Polyline
                coordinates={loadedRecordedRoute.coordinates.slice(0, recordedRouteProgress + 1)}
                strokeColor="rgba(107, 75, 160, 0.4)"
                strokeWidth={zw(12)}
                lineJoin="round"
                lineCap="round"
                geodesic={true}
                zIndex={3}
              />
            )}
            {/* Remaining portion (bright purple) */}
            <Polyline
              coordinates={isNavigatingRecordedRoute && recordedRouteProgress > 0
                ? loadedRecordedRoute.coordinates.slice(recordedRouteProgress)
                : loadedRecordedRoute.coordinates}
              strokeColor="#a78bfa"
              strokeWidth={zw(12)}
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
            title={stop.name}
            description={stop.scheduledDepartureTime ? `Departs: ${stop.scheduledDepartureTime}` : undefined}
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
            title={stop.name}
            description={stop.scheduledDepartureTime ? `Departs: ${stop.scheduledDepartureTime}` : undefined}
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
            rotation={heading || 0}
            flat={true}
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

        {/* Speed Camera Markers - Show if enabled */}
        {enableSpeedCameraAlert && speedCameras.map((camera, index) => (
          <Marker
            key={`camera-${index}`}
            coordinate={{
              latitude: camera.lat,
              longitude: camera.lng,
            }}
            anchor={{ x: 0.5, y: 1 }}
            title="Speed Camera"
            description={camera.speedLimit ? `Limit: ${camera.speedLimit} km/h` : 'Speed monitored'}
          >
            <View style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: '#EF4444',
              borderWidth: 3,
              borderColor: '#FFF',
              justifyContent: 'center',
              alignItems: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.5,
              shadowRadius: 4,
              elevation: 8
            }}>
              <Text style={{ fontSize: 18 }}>📸</Text>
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

      {/* EU 561/2006 Compliance Mini Bar - always visible when shift is active */}
      <ComplianceMiniBar
        shiftActive={driverCompliance.shiftActive}
        activityState={driverCompliance.activityState}
        continuousDrivingMs={driverCompliance.continuousDrivingMs}
        dailyDrivingMs={driverCompliance.dailyDrivingMs}
        timeUntilBreakRequired={driverCompliance.timeUntilBreakRequired}
        warningLevel={driverCompliance.warningLevel}
        warningMessage={driverCompliance.warningMessage}
        currentBreakMs={driverCompliance.currentBreakMs}
        onPress={() => driverCompliance.setShowComplianceDetail(true)}
      />

      {/* "Still Driving?" Smart Prompt */}
      <StillDrivingPrompt
        visible={driverCompliance.showStillDrivingPrompt}
        onStillDriving={() => driverCompliance.confirmStillDriving()}
        onOnBreak={() => driverCompliance.confirmOnBreak()}
      />

      {/* EU 561/2006 Compliance Detail Panel */}
      <ComplianceDetailPanel
        visible={driverCompliance.showComplianceDetail}
        onClose={() => driverCompliance.setShowComplianceDetail(false)}
        shiftActive={driverCompliance.shiftActive}
        shiftStartTime={driverCompliance.shiftStartTime}
        activityState={driverCompliance.activityState}
        continuousDrivingMs={driverCompliance.continuousDrivingMs}
        dailyDrivingMs={driverCompliance.dailyDrivingMs}
        weeklyDrivingMs={driverCompliance.weeklyDrivingMs}
        biweeklyDrivingMs={driverCompliance.biweeklyDrivingMs}
        currentBreakMs={driverCompliance.currentBreakMs}
        accumulatedBreakMs={driverCompliance.accumulatedBreakMs}
        timeUntilBreakRequired={driverCompliance.timeUntilBreakRequired}
        timeUntilDailyLimit={driverCompliance.timeUntilDailyLimit}
        warningLevel={driverCompliance.warningLevel}
        warningMessage={driverCompliance.warningMessage}
        suggestedRestStop={driverCompliance.suggestedRestStop}
        nearbyRestStops={driverCompliance.nearbyRestStops}
        onEndShift={() => {
          Alert.alert(
            'End Shift',
            `Total driving today: ${formatTime(driverCompliance.dailyDrivingMs)}\n\nAre you sure you want to end your shift?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'End Shift',
                style: 'destructive',
                onPress: () => {
                  driverCompliance.endShift();
                  driverCompliance.setShowComplianceDetail(false);
                },
              },
            ]
          );
        }}
        onLogBreak={(minutes) => {
          driverCompliance.logManualBreak(minutes);
          Alert.alert('Break Logged', `${minutes} minute break recorded. Continuous driving timer adjusted.`);
        }}
        onSearchRestStops={async () => {
          const stops = await driverCompliance.searchNearbyRestStops();
          if (stops.length === 0) {
            Alert.alert('No Rest Stops', 'No rest areas or truck stops found within 50 km.');
          }
        }}
        onNavigateToStop={(stop) => {
          if (stop.latitude && stop.longitude) {
            driverCompliance.setShowComplianceDetail(false);
            setDestination({ lat: stop.latitude, lng: stop.longitude, name: stop.name });
            setShowDestinationModal(false);
          }
        }}
      />

      {/* Eco Driving Mini Badge (top-right) */}
      <EcoMiniBadge
        isMonitoring={ecoDriving.isMonitoring}
        score={ecoDriving.currentScore.overall}
        isHarshEvent={ecoDriving.isHarshEvent}
        onPress={() => ecoDriving.setShowEcoScreen(true)}
      />

      {/* Eco Driving Full Screen */}
      <EcoDrivingScreen
        visible={ecoDriving.showEcoScreen}
        onClose={() => ecoDriving.setShowEcoScreen(false)}
        isMonitoring={ecoDriving.isMonitoring}
        currentScore={ecoDriving.currentScore}
        events={ecoDriving.events}
        tripSummary={ecoDriving.tripSummary}
        ecoStats={ecoDriving.ecoStats}
        tripHistory={ecoDriving.tripHistory}
        currentGForce={ecoDriving.currentGForce}
        isHarshEvent={ecoDriving.isHarshEvent}
        lastEventType={ecoDriving.lastEventType}
        onStartMonitoring={() => ecoDriving.startMonitoring()}
        onStopMonitoring={() => ecoDriving.stopMonitoring()}
      />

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

      {/* Recorded Route Rerouting Indicator - Shows when driver is off the recorded route */}
      {recordedRouteRerouting && isNavigatingRecordedRoute && (
        <View style={{
          position: 'absolute',
          top: 120,
          left: 20,
          right: 20,
          backgroundColor: 'rgba(249, 115, 22, 0.95)',
          paddingVertical: 14,
          paddingHorizontal: 18,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: '#f97316',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.4,
          shadowRadius: 10,
          elevation: 8,
          flexDirection: 'row',
          alignItems: 'center',
          zIndex: 101,
        }}>
          <Text style={{
            fontSize: 22,
            marginRight: 12,
          }}>↩️</Text>
          <View style={{ flex: 1 }}>
            <Text style={{
              color: '#fff',
              fontSize: 15,
              fontWeight: 'bold',
            }}>Returning to Recorded Route</Text>
            <Text style={{
              color: 'rgba(255, 255, 255, 0.85)',
              fontSize: 12,
              marginTop: 2,
            }}>Follow the orange line back to the bus route</Text>
          </View>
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
        <Animated.View
          style={[
            styles.reportHazardButton,
            {
              transform: [{ scale: pulseAnim }],
            },
          ]}
        >
          <TouchableOpacity 
            onPress={() => setShowReportHazardModal(true)}
            style={{ width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}
          >
            <Text style={styles.reportHazardIcon}>⚠️</Text>
            <Text style={styles.reportHazardText}>{t('hazards.reportButton')}</Text>
          </TouchableOpacity>
        </Animated.View>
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
              const accuracy = location.coords.accuracy ?? 999;
              
              // Filter GPS noise: Set speed to 0 if below 2 km/h OR accuracy is poor (>20m)
              // This prevents displaying movement when stationary due to GPS drift
              const speedKmh = (rawSpeed < 2 || accuracy > 20) ? 0 : rawSpeed;
              const displaySpeed = convertSpeed(speedKmh);
              const overspeedAmount = currentRoadSpeedLimit > 0 ? speedKmh - currentRoadSpeedLimit : 0;
              let speedColor = '#000'; // Default black for white background
              
              if (currentRoadSpeedLimit > 0) {
                if (overspeedAmount >= 5) {
                  speedColor = '#dc2626'; // Dark red if 5+ km/h over
                } else if (overspeedAmount >= 2) {
                  speedColor = '#ea580c'; // Dark orange if 2+ km/h over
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

          {/* Road Speed Limit Circle (Left) - Only during navigation with actual limit data */}
          {isNavigating && currentRoadSpeedLimit > 0 && (
            <View style={styles.speedLimitCircle}>
              <Text style={styles.speedLimitValue}>{Math.round(convertSpeed(currentRoadSpeedLimit))}</Text>
              <Text style={styles.speedLimitUnit}>{t('status.limit')}</Text>
            </View>
          )}
        </>
      )}

      {isBusMode && isOverCapacity && (
        <View style={styles.passengerWarningBadge}>
          <Text style={styles.passengerWarningText}>{t('passengers.overCapacity')}</Text>
        </View>
      )}

      {/* Speed Camera Alert Banner */}
      {approachingCamera && (
        <View style={styles.speedCameraAlertBanner}>
          <Text style={styles.speedCameraAlertIcon}>📸</Text>
          <View style={styles.speedCameraAlertTextContainer}>
            <Text style={styles.speedCameraAlertTitle}>Speed Camera Ahead</Text>
            <Text style={styles.speedCameraAlertDistance}>
              {(approachingCamera.distance * 1000).toFixed(0)}m
              {approachingCamera.speedLimit && ` • ${Math.round(convertSpeed(approachingCamera.speedLimit))} ${getSpeedUnitLabel()}`}
            </Text>
          </View>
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

                {/* EU 561/2006 Driver Compliance (Bus Mode Only) */}
                {isBusMode && (
                  <View style={{ marginTop: 8, marginBottom: 4 }}>
                    {!driverCompliance.shiftActive ? (
                      <TouchableOpacity
                        style={[styles.menuItem, { backgroundColor: 'rgba(34, 197, 94, 0.15)', borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.3)', borderRadius: 10, marginBottom: 4 }]}
                        onPress={() => {
                          driverCompliance.startShift();
                          setShowMenuDrawer(false);
                        }}
                      >
                        <Text style={styles.menuItemIcon}>🛡️</Text>
                        <Text style={[styles.menuItemText, { color: '#4ADE80' }]}>Start Shift (EU Compliance)</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[styles.menuItem, { backgroundColor: 'rgba(59, 130, 246, 0.12)', borderWidth: 1, borderColor: 'rgba(59, 130, 246, 0.3)', borderRadius: 10, marginBottom: 4 }]}
                        onPress={() => {
                          setShowMenuDrawer(false);
                          driverCompliance.setShowComplianceDetail(true);
                        }}
                      >
                        <Text style={styles.menuItemIcon}>🛡️</Text>
                        <Text style={[styles.menuItemText, { color: '#60A5FA' }]}>
                          Driver Hours ({formatTime(driverCompliance.dailyDrivingMs)} today)
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Eco Driving Monitor */}
                <View style={{ marginTop: 8, marginBottom: 4 }}>
                  <TouchableOpacity
                    style={[styles.menuItem, { 
                      backgroundColor: ecoDriving.isMonitoring ? 'rgba(34, 197, 94, 0.12)' : 'rgba(100, 116, 139, 0.08)',
                      borderWidth: 1,
                      borderColor: ecoDriving.isMonitoring ? 'rgba(34, 197, 94, 0.3)' : 'rgba(100, 116, 139, 0.15)',
                      borderRadius: 10,
                    }]}
                    onPress={() => {
                      setShowMenuDrawer(false);
                      ecoDriving.setShowEcoScreen(true);
                    }}
                  >
                    <Text style={styles.menuItemIcon}>🌿</Text>
                    <Text style={[styles.menuItemText, ecoDriving.isMonitoring && { color: '#4ADE80' }]}>
                      {ecoDriving.isMonitoring 
                        ? `Eco Score: ${ecoDriving.currentScore.overall}/100`
                        : 'Eco Driving Monitor'}
                    </Text>
                  </TouchableOpacity>
                </View>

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
      {destination && !isNavigating && !isNavigatingRecordedRoute && alternativeRoutes.length > 0 && (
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
            
            // Add HGV indicator when in bus mode
            const hgvIndicator = isBusMode ? ' 🚛' : '';
            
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
                  <Text style={styles.routeButtonLabel}>{labels[index]}{hgvIndicator}{busSuitabilityLabel}</Text>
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
                  // Reset road-snapping state
                  rawRecordingBufferRef.current = [];
                  snappedRecordingCoordsRef.current = [];
                  lastSnapBatchIndexRef.current = 0;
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
          setNewBusStopDepartureTime('');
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
            
            {/* Scheduled Departure Time Input */}
            <View style={{ marginTop: 12 }}>
              <Text style={{ color: '#94a3b8', fontSize: 12, marginBottom: 6, fontWeight: '600' }}>
                ⏰ Scheduled Departure Time (optional)
              </Text>
              <TextInput
                style={[styles.routeNameInput, { marginTop: 0 }]}
                placeholder="HH:MM (e.g. 08:30)"
                placeholderTextColor="#64748b"
                value={newBusStopDepartureTime}
                onChangeText={(text) => {
                  // Auto-format: insert ':' after 2 digits
                  let cleaned = text.replace(/[^0-9:]/g, '');
                  if (cleaned.length === 2 && !cleaned.includes(':') && newBusStopDepartureTime.length < text.length) {
                    cleaned = cleaned + ':';
                  }
                  if (cleaned.length <= 5) {
                    setNewBusStopDepartureTime(cleaned);
                  }
                }}
                keyboardType="numeric"
                maxLength={5}
              />
            </View>
            
            <View style={styles.routeDialogButtons}>
              <TouchableOpacity 
                style={[styles.dialogButton, styles.cancelButton]}
                onPress={() => {
                  setShowBusStopNameModal(false);
                  setNewBusStopName('');
                  setNewBusStopDepartureTime('');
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
                      {route.busStops && route.busStops.filter((s: any) => s.scheduledDepartureTime).length > 0 && (
                        <Text style={styles.routeListItemMetaText}>⏰ {route.busStops.filter((s: any) => s.scheduledDepartureTime).length} timed</Text>
                      )}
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
              <Text style={{ color: '#94A3B8', fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 8 }}>
                EU 561/2006 driving hours tracking will begin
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
                    // Start EU 561/2006 compliance tracking
                    driverCompliance.startShift();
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
              {loadedRecordedRoute.busStops[currentStopIndex].scheduledDepartureTime && (
                <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, marginTop: 3, fontWeight: '600' }}>
                  🕐 Depart: {loadedRecordedRoute.busStops[currentStopIndex].scheduledDepartureTime}
                </Text>
              )}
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
              {loadedRecordedRoute.busStops[approachingStopIndex].scheduledDepartureTime && (
                <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 4, fontWeight: '600' }}>
                  🕐 Depart: {loadedRecordedRoute.busStops[approachingStopIndex].scheduledDepartureTime}
                </Text>
              )}
            </View>
          )}
        </>
      )}

      {/* Schedule Adherence Status Banner - during recorded route navigation */}
      {isNavigatingRecordedRoute && scheduleStatus && loadedRecordedRoute && loadedRecordedRoute.busStops && loadedRecordedRoute.busStops.length > 2 && (
        <View style={{
          position: 'absolute',
          top: currentStopIndex >= 0 && approachingStopIndex !== null ? 260 : currentStopIndex >= 0 || approachingStopIndex !== null ? 200 : 120,
          right: 16,
          backgroundColor: scheduleStatus.status === 'on-time' 
            ? 'rgba(34, 197, 94, 0.92)' 
            : scheduleStatus.status === 'late' 
              ? 'rgba(239, 68, 68, 0.92)' 
              : 'rgba(59, 130, 246, 0.92)',
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 14,
          minWidth: 130,
          maxWidth: 180,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.35,
          shadowRadius: 8,
          elevation: 10,
          borderWidth: 2,
          borderColor: scheduleStatus.status === 'on-time' 
            ? 'rgba(16, 185, 129, 0.9)' 
            : scheduleStatus.status === 'late' 
              ? 'rgba(220, 38, 38, 0.9)' 
              : 'rgba(37, 99, 235, 0.9)',
          alignItems: 'center',
          zIndex: 90,
        }}>
          <Text style={{ fontSize: 20, marginBottom: 4 }}>
            {scheduleStatus.status === 'on-time' ? '✅' : scheduleStatus.status === 'late' ? '⏰' : '⚡'}
          </Text>
          <Text style={{
            color: '#fff',
            fontSize: 13,
            fontWeight: 'bold',
            textAlign: 'center',
            textTransform: 'uppercase',
            letterSpacing: 0.5,
          }}>
            {scheduleStatus.status === 'on-time' ? 'On Time' : scheduleStatus.status === 'late' ? 'Running Late' : 'Running Early'}
          </Text>
          {scheduleStatus.minutesDiff > 0 && scheduleStatus.status !== 'on-time' && (
            <Text style={{
              color: 'rgba(255, 255, 255, 0.9)',
              fontSize: 16,
              fontWeight: 'bold',
              marginTop: 2,
            }}>
              {scheduleStatus.minutesDiff} min
            </Text>
          )}
          <Text style={{
            color: 'rgba(255, 255, 255, 0.7)',
            fontSize: 9,
            marginTop: 4,
            textAlign: 'center',
          }}>
            at {scheduleStatus.stopName}
          </Text>
        </View>
      )}

      {/* Speed Display */}
      {/* Error Message */}
      {errorMsg && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {/* Custom Splash Screen Overlay */}
      {showSplashOverlay && (
        <Animated.View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: '#0a0e1a',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 9999,
          elevation: 9999,
          opacity: splashOpacity,
        }}>
          {/* Subtle gradient overlay effect */}
          <View style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'transparent',
            borderWidth: 0,
          }}>
            <View style={{
              position: 'absolute',
              top: '15%',
              left: '10%',
              width: 200,
              height: 200,
              borderRadius: 100,
              backgroundColor: 'rgba(59, 130, 246, 0.08)',
            }} />
            <View style={{
              position: 'absolute',
              bottom: '20%',
              right: '5%',
              width: 150,
              height: 150,
              borderRadius: 75,
              backgroundColor: 'rgba(34, 197, 94, 0.06)',
            }} />
          </View>

          {/* Logo with scale + pulse animation */}
          <Animated.View style={{
            transform: [
              { scale: Animated.multiply(splashLogoScale, splashPulse) },
            ],
            marginBottom: 30,
          }}>
            <Image
              source={require('./assets/splash-icon.png')}
              style={{
                width: 140,
                height: 140,
                resizeMode: 'contain',
              }}
            />
          </Animated.View>

          {/* App title */}
          <Animated.View style={{ opacity: splashTextOpacity, alignItems: 'center' }}>
            <Text style={{
              color: '#fff',
              fontSize: 28,
              fontWeight: 'bold',
              letterSpacing: 2,
              textAlign: 'center',
            }}>
              BUS DRIVER GPS
            </Text>
            <View style={{
              width: 60,
              height: 3,
              backgroundColor: '#3B82F6',
              borderRadius: 2,
              marginTop: 10,
              marginBottom: 16,
            }} />
          </Animated.View>

          {/* Cool logistics loading text */}
          <Animated.View style={{ opacity: splashSubTextOpacity, alignItems: 'center' }}>
            <Text style={{
              color: 'rgba(148, 163, 184, 0.9)',
              fontSize: 13,
              fontWeight: '600',
              letterSpacing: 3,
              textTransform: 'uppercase',
              textAlign: 'center',
              marginBottom: 30,
            }}>
              Mapping Your Route...
            </Text>
          </Animated.View>

          {/* Loading spinner */}
          <Animated.View style={{ opacity: splashSpinnerOpacity, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#3B82F6" />
            <Text style={{
              color: 'rgba(100, 116, 139, 0.8)',
              fontSize: 10,
              marginTop: 14,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
            }}>
              Initializing Navigation Systems
            </Text>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}
