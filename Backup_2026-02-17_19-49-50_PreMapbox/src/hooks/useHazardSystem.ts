import { useCallback, useRef } from 'react';
import { Alert, ImagePicker } from 'react-native';
import { useTranslation } from 'react-i18next';

const HAZARD_API_URL = 'https://busgps.onrender.com';

/**
 * Hook for hazard system - handles reporting, loading, confirming and managing road hazards
 */
export const useHazardSystem = (calculateDistance: any) => {
  const { t } = useTranslation();
  const lastHazardFetchRef = useRef(0);
  const hazardFetchCooldownMs = 30000;
  const hazardBackoffMsRef = useRef(0);

  const loadHazards = useCallback(async (
    location: any,
    setHazards: any,
    setNearbyHazardToConfirm: any,
    confirmedHazardsRef: any
  ) => {
    if (!location) return;
    const now = Date.now();
    const backoffMs = hazardBackoffMsRef.current;
    if (now - lastHazardFetchRef.current < Math.max(hazardFetchCooldownMs, backoffMs)) return;
    lastHazardFetchRef.current = now;

    try {
      const response = await fetch(
        `${HAZARD_API_URL}/api/hazards?lat=${location.coords.latitude}&lng=${location.coords.longitude}&radius=50`
      );
      
      if (!response.ok) {
        if (response.status === 429) {
          console.warn('Hazard API rate-limited (HTTP 429). Backing off.');
          hazardBackoffMsRef.current = Math.min(
            hazardBackoffMsRef.current ? hazardBackoffMsRef.current * 2 : 60000,
            10 * 60 * 1000
          );
          return;
        }
        throw new Error(`HTTP ${response.status}`);
      }
      
      hazardBackoffMsRef.current = 0;
      const data = await response.json();
      
      // Filter out hazards older than 24 hours
      const validHazards = (data.hazards || []).filter((h: any) => {
        const ageMs = Date.now() - h.timestamp;
        const ageHours = ageMs / (1000 * 60 * 60);
        return ageHours < 24;
      });
      
      setHazards(validHazards);
      console.log(`Loaded ${validHazards.length} hazards from server`);
      
      // Check if user is close to any hazard that hasn't been confirmed yet
      for (const hazard of validHazards) {
        if (confirmedHazardsRef.current.has(hazard.id)) continue;
        
        const hazardLat = parseFloat(hazard.latitude);
        const hazardLng = parseFloat(hazard.longitude);
        const distToHazard = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          hazardLat,
          hazardLng
        );
        
        const ageMs = Date.now() - hazard.timestamp;
        const ageMinutes = ageMs / (1000 * 60);
        if (distToHazard < 0.5 && ageMinutes > 10) {
          setNearbyHazardToConfirm(hazard);
          break;
        }
      }
    } catch (error) {
      console.error('Failed to load hazards:', error);
    }
  }, [calculateDistance]);

  const reportHazard = useCallback(async (
    type: string,
    location: any,
    defectPhotoUri: string | null,
    setShowReportHazardModal: any,
    setDefectPhotoUri: any,
    loadHazards: any
  ) => {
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
          reported_by: 'mobile_user',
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
          t('hazards.hazardReportedMessage', { hazardType: type }) || `${type} reported successfully!`,
          [{ text: 'OK' }]
        );
        loadHazards();
      } else if (response.status === 409) {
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
  }, [t]);

  const takeDefectPhoto = useCallback(async (setDefectPhotoUri: any) => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t('hazards.cameraPermissionTitle') || 'Camera Permission',
          t('hazards.cameraPermissionMessage') || 'Camera access is required.'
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
        t('hazards.cameraErrorMessage') || 'Could not open the camera.'
      );
    }
  }, [t]);

  const takePreUsePhoto = useCallback(async (setPreUsePhotoUris: any) => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t('hazards.cameraPermissionTitle') || 'Camera Permission',
          t('hazards.cameraPermissionMessage') || 'Camera access is required.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.6,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setPreUsePhotoUris((prev: string[]) => [...prev, result.assets[0].uri]);
      }
    } catch (error) {
      console.error('Failed to take pre-use photo:', error);
      Alert.alert(
        t('hazards.cameraErrorTitle') || 'Camera Error',
        t('hazards.cameraErrorMessage') || 'Could not open the camera.'
      );
    }
  }, [t]);

  const confirmHazardStatus = useCallback(async (
    hazardId: string,
    stillExists: boolean,
    confirmedHazardsRef: any,
    setNearbyHazardToConfirm: any,
    loadHazards: any
  ) => {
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
        
        if (result.should_delete) {
          console.log(`Hazard ${hazardId} marked as resolved`);
          loadHazards();
        }
      }
      
      setNearbyHazardToConfirm(null);
    } catch (error) {
      console.error('Failed to confirm hazard status:', error);
      setNearbyHazardToConfirm(null);
    }
  }, []);

  const getHazardEmoji = useCallback((type: string) => {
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
  }, []);

  return {
    loadHazards,
    reportHazard,
    takeDefectPhoto,
    takePreUsePhoto,
    confirmHazardStatus,
    getHazardEmoji,
  };
};
