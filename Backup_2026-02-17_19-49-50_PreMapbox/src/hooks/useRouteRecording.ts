import { useState, useRef } from 'react';

/**
 * Custom hook for managing route recording and playback
 */
export const useRouteRecording = () => {
  // Recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingCoordinates, setRecordingCoordinates] = useState<{ latitude: number; longitude: number }[]>([]);
  const [recordingBusStops, setRecordingBusStops] = useState<{ latitude: number; longitude: number; name: string; timestamp: number; scheduledDepartureTime?: string }[]>([]);
  const [recordingStartTime, setRecordingStartTime] = useState<number | null>(null);

  // Route management states
  const [savedRoutes, setSavedRoutes] = useState<any[]>([]);
  const [showRouteList, setShowRouteList] = useState(false);
  const [showSaveRouteDialog, setShowSaveRouteDialog] = useState(false);
  const [newRouteName, setNewRouteName] = useState('');

  // Bus stop naming modal
  const [showBusStopNameModal, setShowBusStopNameModal] = useState(false);
  const [newBusStopName, setNewBusStopName] = useState('');
  const [newBusStopDepartureTime, setNewBusStopDepartureTime] = useState('');

  // Route playback/preview states
  const [isPlayingRoute, setIsPlayingRoute] = useState(false);
  const [playbackCurrentIndex, setPlaybackCurrentIndex] = useState(0);
  const [playingRouteData, setPlayingRouteData] = useState<any | null>(null);
  const playbackIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Loaded route navigation states
  const [loadedRecordedRoute, setLoadedRecordedRoute] = useState<any | null>(null);
  const [showLoadedRouteList, setShowLoadedRouteList] = useState(false);
  const [isNavigatingRecordedRoute, setIsNavigatingRecordedRoute] = useState(false);
  const [recordedRouteProgress, setRecordedRouteProgress] = useState(0);
  const [navigatingToRouteStart, setNavigatingToRouteStart] = useState(false);

  // Bus stop tracking during navigation
  const [currentStopIndex, setCurrentStopIndex] = useState(-1);
  const [approachingStopIndex, setApproachingStopIndex] = useState<number | null>(null);
  const [approachingStopDistance, setApproachingStopDistance] = useState<number | null>(null);
  const [upcomingStopSoundPlayed, setUpcomingStopSoundPlayed] = useState<Set<number>>(new Set());
  const [alertedBusStops, setAlertedBusStops] = useState<Set<number>>(new Set());
  const [hasShownTerminusAlert, setHasShownTerminusAlert] = useState(false);

  // Schedule adherence tracking
  const [scheduleStatus, setScheduleStatus] = useState<{ status: 'on-time' | 'early' | 'late'; minutesDiff: number; stopName: string } | null>(null);
  const [recordedRouteStartTime, setRecordedRouteStartTime] = useState<number | null>(null);

  return {
    // Recording
    isRecording,
    recordingCoordinates,
    recordingBusStops,
    recordingStartTime,
    setIsRecording,
    setRecordingCoordinates,
    setRecordingBusStops,
    setRecordingStartTime,

    // Route management
    savedRoutes,
    showRouteList,
    showSaveRouteDialog,
    newRouteName,
    setSavedRoutes,
    setShowRouteList,
    setShowSaveRouteDialog,
    setNewRouteName,

    // Bus stop naming
    showBusStopNameModal,
    newBusStopName,
    newBusStopDepartureTime,
    setShowBusStopNameModal,
    setNewBusStopName,
    setNewBusStopDepartureTime,

    // Playback
    isPlayingRoute,
    playbackCurrentIndex,
    playingRouteData,
    playbackIntervalRef,
    setIsPlayingRoute,
    setPlaybackCurrentIndex,
    setPlayingRouteData,

    // Loaded route navigation
    loadedRecordedRoute,
    showLoadedRouteList,
    isNavigatingRecordedRoute,
    recordedRouteProgress,
    navigatingToRouteStart,
    setLoadedRecordedRoute,
    setShowLoadedRouteList,
    setIsNavigatingRecordedRoute,
    setRecordedRouteProgress,
    setNavigatingToRouteStart,

    // Bus stop tracking
    currentStopIndex,
    approachingStopIndex,
    approachingStopDistance,
    upcomingStopSoundPlayed,
    alertedBusStops,
    hasShownTerminusAlert,
    setCurrentStopIndex,
    setApproachingStopIndex,
    setApproachingStopDistance,
    setUpcomingStopSoundPlayed,
    setAlertedBusStops,
    setHasShownTerminusAlert,

    // Schedule adherence
    scheduleStatus,
    recordedRouteStartTime,
    setScheduleStatus,
    setRecordedRouteStartTime,
  };
};
