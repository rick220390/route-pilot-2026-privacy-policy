import { useState } from 'react';
import * as Location from 'expo-location';

/**
 * Custom hook for managing GPS location, speed, and heading
 */
export const useGPS = () => {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [speed, setSpeed] = useState(0);
  const [heading, setHeading] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAcquiringGPS, setIsAcquiringGPS] = useState(true); // True during initial GPS lock

  return {
    // Location data
    location,
    speed,
    heading,
    errorMsg,
    isAcquiringGPS,

    // Setters
    setLocation,
    setSpeed,
    setHeading,
    setErrorMsg,
    setIsAcquiringGPS,
  };
};
