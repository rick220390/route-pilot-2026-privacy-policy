import { useState } from 'react';
import { useRef } from 'react';

/**
 * Custom hook for managing speed-related settings and warnings
 */
export const useSpeedSettings = () => {
  const [enableSpeedWarning, setEnableSpeedWarning] = useState(true);
  const [enableSpeedCameraAlert, setEnableSpeedCameraAlert] = useState(true);
  const [enableSpeedWarningSound, setEnableSpeedWarningSound] = useState(true);
  const [speedUnit, setSpeedUnit] = useState<'kph' | 'mph'>('kph');
  const [currentRoadSpeedLimit, setCurrentRoadSpeedLimit] = useState(0);
  const [speedLimitSegments, setSpeedLimitSegments] = useState<{ start: number; end: number; limit: number }[]>([]);
  const [lastSpeedWarningTime, setLastSpeedWarningTime] = useState(0);

  const soundRef = useRef<any>(null);

  // Convert speed based on unit preference
  const convertSpeed = (kmh: number): number => {
    return speedUnit === 'mph' ? kmh * 0.621371 : kmh;
  };

  const getSpeedUnitLabel = (): string => {
    return speedUnit === 'mph' ? 'mph' : 'kph';
  };

  return {
    // Settings
    enableSpeedWarning,
    enableSpeedCameraAlert,
    enableSpeedWarningSound,
    speedUnit,
    currentRoadSpeedLimit,
    speedLimitSegments,
    lastSpeedWarningTime,
    // Setters
    setEnableSpeedWarning,
    setEnableSpeedCameraAlert,
    setEnableSpeedWarningSound,
    setSpeedUnit,
    setCurrentRoadSpeedLimit,
    setSpeedLimitSegments,
    setLastSpeedWarningTime,
    // Refs
    soundRef,
    // Utils
    convertSpeed,
    getSpeedUnitLabel,
  };
};
