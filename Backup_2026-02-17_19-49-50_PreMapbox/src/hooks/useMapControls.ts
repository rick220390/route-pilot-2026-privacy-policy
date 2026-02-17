import { useCallback } from 'react';

/**
 * Hook for map-related controls - handles camera positioning, toolbar, and map animations
 */
export const useMapControls = () => {
  const getNavigationCamera = useCallback((lat: number, lng: number, heading: number) => {
    // Waze-style camera: arrow sits in the lower third of the screen, above the ETA panel.
    // We achieve this by targeting the camera center ahead of the user's actual position.
    const R = 6371; // Earth's radius in km
    const distanceAhead = 0.20; // 200 meters ahead — puts arrow in bottom ~33% of screen
    
    // Calculate forward point using great circle formulas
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
        // Full offset (no 0.5 multiplier) — camera looks well ahead of user
        latitude: lat + (forwardLat - latRad) * 180 / Math.PI,
        longitude: lng + (forwardLng - lngRad) * 180 / Math.PI,
      },
      zoom: 17.5,
      heading: heading || 0,
      pitch: 70,
    };
  }, []);

  const createToolbarPanResponder = useCallback((
    toolbarHeightValue: { current: number },
    toolbarHeight: any,
    setToolbarExpanded: any
  ) => {
    return {
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (evt: any, gestureState: any) => {
        const newValue = toolbarHeightValue.current - (gestureState.dy / 200);
        const clamped = Math.max(0, Math.min(1, newValue));
        toolbarHeightValue.current = clamped;
        toolbarHeight.setValue(clamped);
      },
      onPanResponderRelease: (evt: any, gestureState: any) => {
        const threshold = 0.5;
        const velocity = Math.abs(gestureState.vy);
        const extrapolate = velocity > 0.5 
          ? gestureState.vy > 0 ? 0 : 1
          : toolbarHeightValue.current > threshold ? 1 : 0;
        
        toolbarHeightValue.current = extrapolate;
        
        // Animate to final position
        // @ts-ignore
        LayoutAnimation?.configureNext?.({
          duration: 200,
          update: { type: 'easeOut' },
        });
        
        setToolbarExpanded(extrapolate === 1);
      },
    };
  }, []);

  const animateToLocation = useCallback((
    mapRef: any,
    latitude: number,
    longitude: number,
    zoom: number = 16,
    heading: number = 0,
    pitch: number = 0,
    duration: number = 500
  ) => {
    if (!mapRef?.current) return;
    
    mapRef.current.animateCamera({
      center: { latitude, longitude },
      zoom,
      heading,
      pitch,
    }, { duration });
  }, []);

  const fitRoute = useCallback((
    mapRef: any,
    coordinates: any[],
    padding: number = 100
  ) => {
    if (!mapRef?.current || !coordinates || coordinates.length === 0) return;
    
    mapRef.current.fitToCoordinates(coordinates, {
      edgePadding: { top: padding, right: padding, bottom: padding, left: padding },
      animated: true,
    });
  }, []);

  const fitBounds = useCallback((
    mapRef: any,
    bounds: { latitude: number; longitude: number }[],
    padding: number = 100
  ) => {
    if (!mapRef?.current || !bounds || bounds.length < 2) return;
    
    mapRef.current.fitToCoordinates(bounds, {
      edgePadding: { top: padding, right: padding, bottom: padding, left: padding },
      animated: true,
    });
  }, []);

  return {
    getNavigationCamera,
    createToolbarPanResponder,
    animateToLocation,
    fitRoute,
    fitBounds,
  };
};
