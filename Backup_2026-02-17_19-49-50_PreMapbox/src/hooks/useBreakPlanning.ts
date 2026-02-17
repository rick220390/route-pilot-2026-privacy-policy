import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

const TOMTOM_API_KEY = 'L6ZN5CVCs5Mni6HgwXUTyWzwo2B1tINM';

/**
 * Hook for break planning logic - handles finding rest stops, planning breaks, and break calculations
 */
export const useBreakPlanning = (calculateDistance: any) => {
  const { t } = useTranslation();

  const findNearbyRestStops = useCallback(async (
    location: any,
    searchRadius: any,
    setParkingResults: any,
    setSearchType: any,
    setShowParkingModal: any,
    setSearchRadius: any,
    customRadius?: number
  ) => {
    if (!location) return;

    const radius = customRadius || searchRadius.rest;

    try {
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
        const isRestStop = name.includes('rest area') || name.includes('aire') || 
                          name.includes('motorway service') || name.includes('highway rest') ||
                          name.includes('service area') || name.includes('services') ||
                          name.includes('aire de repos') || name.includes('aire de service');
        const isExcluded = name.includes('repair') || name.includes('garage') || 
                          name.includes('mechanic') || name.includes('workshop');
        return isRestStop && !isExcluded;
      });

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

      setSearchType('rest');
      setParkingResults(resultsWithDistance);
      setShowParkingModal(true);
      if (customRadius) {
        setSearchRadius((prev: any) => ({ ...prev, rest: customRadius }));
      }
      console.log(`Found ${resultsWithDistance.length} rest stops nearby`);
    } catch (error) {
      console.error('Failed to find rest stops:', error);
      setParkingResults([]);
      setSearchType('rest');
      setShowParkingModal(true);
    }
  }, [calculateDistance]);

  const findNearbyBusParking = useCallback(async (
    location: any,
    searchRadius: any,
    setParkingResults: any,
    setSearchType: any,
    setShowParkingModal: any,
    setSearchRadius: any,
    customRadius?: number
  ) => {
    if (!location) return;

    const radius = customRadius || searchRadius.parking;

    try {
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
        const isParkingFacility = categories.includes('parking') || name.includes('parking');
        return isParkingFacility;
      });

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
      
      resultsWithDistance.sort((a: any, b: any) => {
        if (a.isBusParking && !b.isBusParking) return -1;
        if (!a.isBusParking && b.isBusParking) return 1;
        return a.distance - b.distance;
      });

      setSearchType('parking');
      setParkingResults(resultsWithDistance);
      setShowParkingModal(true);
      if (customRadius) {
        setSearchRadius((prev: any) => ({ ...prev, parking: customRadius }));
      }
      console.log(`Found ${resultsWithDistance.length} bus parking spots`);
    } catch (error) {
      console.error('Failed to find bus parking:', error);
      setParkingResults([]);
      setSearchType('parking');
      setShowParkingModal(true);
    }
  }, [calculateDistance]);

  const findNearbyPetrolStations = useCallback(async (
    location: any,
    searchRadius: any,
    setParkingResults: any,
    setSearchType: any,
    setShowParkingModal: any,
    setSearchRadius: any,
    customRadius?: number
  ) => {
    if (!location) return;

    const radius = customRadius || searchRadius.petrol;

    try {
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
        const isFuelStation = categories.includes('petrol') || categories.includes('fuel') ||
                             name.includes('petrol') || name.includes('essence');
        const isExcluded = name.includes('train station') || name.includes('bus station') || 
                          name.includes('gare');
        return isFuelStation && !isExcluded;
      });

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
        setSearchRadius((prev: any) => ({ ...prev, petrol: customRadius }));
      }
      console.log(`Found ${resultsWithDistance.length} petrol stations`);
    } catch (error) {
      console.error('Failed to find petrol stations:', error);
      setParkingResults([]);
      setSearchType('petrol');
      setShowParkingModal(true);
    }
  }, [calculateDistance]);

  const logBreak = useCallback((
    durationMinutes: number,
    breakHistory: any[],
    setBreakHistory: any,
    setLastBreakTime: any,
    setShowBreakAlert: any,
    setBreakAlertStage: any,
    setActualDrivingStartTime: any,
    setActualDrivingMinutes: any
  ) => {
    const breakRecord = { startTime: Date.now(), duration: durationMinutes };
    setBreakHistory([...breakHistory, breakRecord]);
    setLastBreakTime(Date.now());
    setShowBreakAlert(false);
    setBreakAlertStage(null);
    
    setActualDrivingStartTime(Date.now());
    setActualDrivingMinutes(0);
    
    Alert.alert(
      t('breaks.breakLoggedTitle'),
      t('breaks.breakLoggedMessage', { minutes: durationMinutes }),
      [{ text: t('common.ok') }]
    );
    
    console.log(`🚌 Break logged: ${durationMinutes} mins`);
  }, [t]);

  const getBreakInfo = useCallback((durationMin: number) => {
    if (durationMin < 270) return '';
    
    const breaksNeeded = Math.ceil((durationMin - 270) / 270);
    const breakText = breaksNeeded === 1 ? `1x 45min break` : `${breaksNeeded}x 45min breaks`;
    return ` (${breakText})`;
  }, []);

  const planBreakStop = useCallback(async (
    routeCoords: { latitude: number; longitude: number }[],
    totalTimeMinutes: number,
    preference: 'single' | 'split' = 'single',
    setPlannedBreakStop: any,
    setPlannedBreakStop2: any,
    setRestStopOptions: any,
    setRestStopOptionsLoading: any,
    setSelectedRestStopKey: any,
    setBreakStopSearchProgress: any
  ) => {
    if (totalTimeMinutes < 270) return;
    
    const includeNameKeywords = [
      'service area', 'motorway services', 'motorway service', 'rest area', 'truck stop',
      'services', 'service', 'motorway', 'aire', 'rastplatz', 'raststätte', 'autohof',
      'autobahn', 'area di servizio', 'aire de', 'parking',
    ];
    const includeCategoryKeywords = ['rest', 'service', 'truck', 'parking', 'motorway'];
    const excludeKeywords = [
      'garage', 'mechanic', 'auto repair', 'bodyshop', 'tyre', 'tire', 'car wash',
      'dealer', 'dealership', 'mot', 'inspection', 'spares',
    ];

    const searchRestAreasAtPoint = async (lat: number, lon: number) => {
      let stops: any[] = [];
      
      const response1 = await fetch(
        `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${lat}&lon=${lon}&radius=10000&query=rest%20area`
      );
      if (response1.ok) {
        const data = await response1.json();
        stops = stops.concat(data.results || []);
      }
      
      const response2 = await fetch(
        `https://api.tomtom.com/search/2/nearbySearch/.json?key=${TOMTOM_API_KEY}&lat=${lat}&lon=${lon}&radius=10000&query=service%20area`
      );
      if (response2.ok) {
        const data = await response2.json();
        stops = stops.concat(data.results || []);
      }
      
      return stops.filter((r: any) => {
        const name = (r.poi?.name || '').toLowerCase();
        const categories = (r.poi?.categories || []).map((c: string) => c.toLowerCase());
        const categoryString = categories.join(' ');

        const hasIncludeName = includeNameKeywords.some((keyword) => name.includes(keyword));
        const hasIncludeCategory = includeCategoryKeywords.some((keyword) => categoryString.includes(keyword));
        const hasExcludeName = excludeKeywords.some((keyword) => name.includes(keyword));
        const hasExcludeCategory = excludeKeywords.some((keyword) => categoryString.includes(keyword));

        return (hasIncludeName || hasIncludeCategory) && !hasExcludeName && !hasExcludeCategory;
      }).slice(0, 3);
    };

    if (preference === 'split') {
      const FIRST_BREAK_MINUTES = 150;
      const SECOND_BREAK_MINUTES = 270;
      
      const stop1Percent = (FIRST_BREAK_MINUTES / totalTimeMinutes) * 100;
      const stop2Percent = (SECOND_BREAK_MINUTES / totalTimeMinutes) * 100;
      
      const stop1Index = Math.floor(routeCoords.length * (FIRST_BREAK_MINUTES / totalTimeMinutes));
      const stop2Index = Math.floor(routeCoords.length * (SECOND_BREAK_MINUTES / totalTimeMinutes));
      
      if (stop1Index < routeCoords.length - 1) {
        try {
          const filteredStops1 = await searchRestAreasAtPoint(
            routeCoords[stop1Index].latitude,
            routeCoords[stop1Index].longitude
          );
          
          if (filteredStops1.length > 0) {
            setPlannedBreakStop({
              latitude: filteredStops1[0].position.lat,
              longitude: filteredStops1[0].position.lon,
              name: filteredStops1[0].poi?.name || 'Rest Area',
              timeToBreak: 150,
              progressPercent: stop1Percent,
            });
          }
        } catch (error) {
          console.error('Failed to find first break stop:', error);
        }
      }
      
      if (stop2Index < routeCoords.length - 1) {
        try {
          const filteredStops2 = await searchRestAreasAtPoint(
            routeCoords[stop2Index].latitude,
            routeCoords[stop2Index].longitude
          );
          
          if (filteredStops2.length > 0) {
            setPlannedBreakStop2({
              latitude: filteredStops2[0].position.lat,
              longitude: filteredStops2[0].position.lon,
              name: filteredStops2[0].poi?.name || 'Rest Area',
              timeToBreak: 270,
              progressPercent: stop2Percent,
            });
          }
        } catch (error) {
          console.error('Failed to find second break stop:', error);
        }
      }
      return;
    }

    // Single break planning
    const BREAK_TIME_MINUTES = 240;
    const breakAtPercent = BREAK_TIME_MINUTES / totalTimeMinutes;
    const breakProgressPercent = breakAtPercent * 100;
    const breakPointIndex = Math.floor(routeCoords.length * breakAtPercent);
    
    if (breakPointIndex >= routeCoords.length - 1) return;
    
    try {
      setBreakStopSearchProgress(50);
      const filteredStops = await searchRestAreasAtPoint(
        routeCoords[breakPointIndex].latitude,
        routeCoords[breakPointIndex].longitude
      );
      
      if (filteredStops.length > 0) {
        setPlannedBreakStop({
          latitude: filteredStops[0].position.lat,
          longitude: filteredStops[0].position.lon,
          name: filteredStops[0].poi?.name || t('breaks.restArea'),
          timeToBreak: 240,
          progressPercent: breakProgressPercent,
        });
      }
      setBreakStopSearchProgress(0);
    } catch (error) {
      console.error('Failed to search for rest areas:', error);
      setBreakStopSearchProgress(0);
    }
  }, [t]);

  return {
    findNearbyRestStops,
    findNearbyBusParking,
    findNearbyPetrolStations,
    logBreak,
    getBreakInfo,
    planBreakStop,
  };
};
