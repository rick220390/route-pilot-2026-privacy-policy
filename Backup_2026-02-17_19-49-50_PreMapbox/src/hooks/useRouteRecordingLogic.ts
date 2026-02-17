import { useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Hook for route recording logic - handles saving, loading, previewing, and navigating recorded routes
 * Works with useRouteRecording hook for state management
 */
export const useRouteRecordingLogic = (mapRef: any, calculateDistance: any, calculateTotalDistance: any) => {
  const { t } = useTranslation();

  const saveRoute = useCallback(async (
    routeName: string,
    recordingCoordinates: any[],
    recordingBusStops: any[],
    recordingStartTime: number | null,
    setSavedRoutes: any,
    setNewRouteName: any,
    setShowSaveRouteDialog: any,
    setRecordingCoordinates: any,
    setRecordingBusStops: any
  ) => {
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
  }, [t, calculateTotalDistance]);

  const loadSavedRoutes = useCallback(async (setSavedRoutes: any) => {
    try {
      const stored = await AsyncStorage.getItem('savedRoutes');
      if (stored) {
        setSavedRoutes(JSON.parse(stored));
      }
    } catch (error) {
      console.error('Failed to load saved routes:', error);
    }
  }, []);

  const loadRoute = useCallback((
    route: any,
    setLoadedRecordedRoute: any,
    setRouteCoordinates: any,
    setDestination: any,
    setIsNavigating: any,
    setDistance: any,
    setEta: any,
    setShowLoadedRouteList: any
  ) => {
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
  }, [t]);

  const navigateRecordedRoute = useCallback(async (
    route: any,
    location: any,
    setNavigatingToRouteStart: any,
    setLoadedRecordedRoute: any,
    setShowLoadedRouteList: any,
    setIsNavigating: any,
    setDestination: any,
    fetchRoute: any,
    startRecordedRouteGuidanceCallback: any
  ) => {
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
      startRecordedRouteGuidanceCallback(route);
    }
  }, [t, calculateDistance]);

  const startRecordedRouteGuidance = useCallback((
    route: any,
    setIsNavigatingRecordedRoute: any,
    setNavigatingToRouteStart: any,
    setLoadedRecordedRoute: any,
    setRouteCoordinates: any,
    setRecordedRouteProgress: any,
    setAlertedBusStops: any,
    setCurrentStopIndex: any,
    setApproachingStopIndex: any,
    setApproachingStopDistance: any,
    setUpcomingStopSoundPlayed: any,
    setShowLoadedRouteList: any,
    setDestination: any
  ) => {
    setIsNavigatingRecordedRoute(true);
    setNavigatingToRouteStart(false);
    setLoadedRecordedRoute(route);
    setRouteCoordinates(route.coordinates);
    setRecordedRouteProgress(0);
    setAlertedBusStops(new Set());
    setCurrentStopIndex(-1);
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
  }, [t]);

  const stopRecordedRouteNavigation = useCallback((
    setIsNavigatingRecordedRoute: any,
    setNavigatingToRouteStart: any,
    setRecordedRouteProgress: any,
    setAlertedBusStops: any,
    setCurrentStopIndex: any,
    setApproachingStopIndex: any,
    setApproachingStopDistance: any,
    setUpcomingStopSoundPlayed: any,
    setIsNavigating: any,
    setLoadedRecordedRoute: any,
    setRouteCoordinates: any,
    setDestination: any
  ) => {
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
    console.log('✅ Stopped recorded route navigation and reset all state');
  }, []);

  const previewRecordedRoute = useCallback((
    route: any,
    setPlayingRouteData: any,
    setPlaybackCurrentIndex: any,
    setIsPlayingRoute: any,
    setLoadedRecordedRoute: any,
    setRouteCoordinates: any,
    setShowLoadedRouteList: any,
    setAlertedBusStops: any,
    playbackIntervalRef: any
  ) => {
    setPlayingRouteData(route);
    setPlaybackCurrentIndex(0);
    setIsPlayingRoute(true);
    setLoadedRecordedRoute(route);
    setRouteCoordinates(route.coordinates);
    setShowLoadedRouteList(false);
    setAlertedBusStops(new Set());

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

    // Start playback interval
    let index = 0;
    if (playbackIntervalRef.current) {
      clearInterval(playbackIntervalRef.current);
    }

    playbackIntervalRef.current = setInterval(() => {
      if (index < route.coordinates.length - 1) {
        setPlaybackCurrentIndex(index);
        const currentCoord = route.coordinates[index];
        const nextCoord = route.coordinates[index + 1];
        
        const dLon = nextCoord.longitude - currentCoord.longitude;
        const dLat = nextCoord.latitude - currentCoord.latitude;
        const heading = Math.atan2(dLon, dLat) * (180 / Math.PI);
        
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

        // Check distance to each bus stop
        if (route.busStops && route.busStops.length > 0) {
          for (let stopIdx = 0; stopIdx < route.busStops.length; stopIdx++) {
            const stop = route.busStops[stopIdx];
            const distanceToStop = calculateDistance(
              currentCoord.latitude,
              currentCoord.longitude,
              stop.latitude,
              stop.longitude
            );

            const pointsAhead = 60;
            if (index + pointsAhead < route.coordinates.length) {
              const futureCoord = route.coordinates[index + pointsAhead];
              const futureDistanceToStop = calculateDistance(
                futureCoord.latitude,
                futureCoord.longitude,
                stop.latitude,
                stop.longitude
              );

              // @ts-ignore - handled by caller
              if (distanceToStop < 0.3 && futureDistanceToStop < distanceToStop && !alertedBusStops.has(stopIdx)) {
                // @ts-ignore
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
        clearInterval(playbackIntervalRef.current!);
        setIsPlayingRoute(false);
        setAlertedBusStops(new Set());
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
  }, [t, calculateDistance]);

  const stopRoutePlayback = useCallback((
    setIsPlayingRoute: any,
    setPlayingRouteData: any,
    setPlaybackCurrentIndex: any,
    setAlertedBusStops: any,
    setLoadedRecordedRoute: any,
    setRouteCoordinates: any,
    playbackIntervalRef: any
  ) => {
    if (playbackIntervalRef.current) {
      clearInterval(playbackIntervalRef.current);
    }
    setIsPlayingRoute(false);
    setPlayingRouteData(null);
    setPlaybackCurrentIndex(0);
    setAlertedBusStops(new Set());
    setLoadedRecordedRoute(null);
    setRouteCoordinates([]);
  }, []);

  const deleteRoute = useCallback(async (
    routeId: string,
    savedRoutes: any[],
    setSavedRoutes: any
  ) => {
    try {
      const updated = savedRoutes.filter(r => r.id !== routeId);
      await AsyncStorage.setItem('savedRoutes', JSON.stringify(updated));
      setSavedRoutes(updated);
      Alert.alert(t('routes.routeDeleted'), t('routes.routeDeletedMessage'));
    } catch (error) {
      Alert.alert(t('alerts.error'), t('alerts.failedToDelete'));
    }
  }, [t]);

  return {
    saveRoute,
    loadSavedRoutes,
    loadRoute,
    navigateRecordedRoute,
    startRecordedRouteGuidance,
    stopRecordedRouteNavigation,
    previewRecordedRoute,
    stopRoutePlayback,
    deleteRoute,
  };
};
