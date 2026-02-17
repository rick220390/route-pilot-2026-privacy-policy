import { useState } from 'react';

/**
 * Custom hook for managing bus/vehicle configuration settings
 */
export const useBusSettings = () => {
  const [busHeight, setBusHeight] = useState('4.1');
  const [busWeight, setBusWeight] = useState('18000');
  const [busWidth, setBusWidth] = useState('2.55');
  const [busLength, setBusLength] = useState('12');
  const [isBusMode, setIsBusMode] = useState(false);
  const [seatCapacity, setSeatCapacity] = useState('50');
  const [passengers, setPassengers] = useState(0);

  // Calculate derived state
  const seatCapacityValue = Math.max(parseInt(seatCapacity, 10) || 0, 0);
  const isOverCapacity = seatCapacityValue > 0 && passengers > seatCapacityValue;
  const passengerDisplay = seatCapacityValue > 0
    ? `${passengers}/${seatCapacity}`
    : `${passengers}`;

  return {
    // Settings values
    busHeight,
    busWeight,
    busWidth,
    busLength,
    isBusMode,
    seatCapacity,
    passengers,
    // Setters
    setBusHeight,
    setBusWeight,
    setBusWidth,
    setBusLength,
    setIsBusMode,
    setSeatCapacity,
    setPassengers,
    // Computed
    seatCapacityValue,
    isOverCapacity,
    passengerDisplay,
  };
};
