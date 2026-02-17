import { useState } from 'react';

interface SearchResult {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address?: string;
}

/**
 * Custom hook for managing navigation destination and route planning
 */
export const useNavigation = () => {
  const [destination, setDestination] = useState<{ lat: number; lng: number; name: string } | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [showDestinationModal, setShowDestinationModal] = useState(false);

  // Destination search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Route details
  const [routeCoordinates, setRouteCoordinates] = useState<{ latitude: number; longitude: number }[]>([]);
  const [rawRouteCoordinates, setRawRouteCoordinates] = useState<{ latitude: number; longitude: number }[]>([]);
  const [distance, setDistance] = useState<string>('');
  const [eta, setEta] = useState<string>('');

  // Alternative routes
  const [alternativeRoutes, setAlternativeRoutes] = useState<any[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);

  // Route progress
  const [userHasPanned, setUserHasPanned] = useState(false);
  const [totalRouteDistance, setTotalRouteDistance] = useState(0); // in meters
  const [routeDurationMinutes, setRouteDurationMinutes] = useState(0);
  const [isRerouting, setIsRerouting] = useState(false);
  const [lastRerouteTime, setLastRerouteTime] = useState(0);

  // Traffic
  const [trafficSegments, setTrafficSegments] = useState<{ start: number; end: number; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[]>([]);
  const [trafficCoordinateSegments, setTrafficCoordinateSegments] = useState<{ coords: { latitude: number; longitude: number }[]; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[]>([]);
  const [totalTrafficDelay, setTotalTrafficDelay] = useState(0); // in seconds

  // Road restrictions
  const [roadRestrictions, setRoadRestrictions] = useState<any[]>([]);

  return {
    // Destination
    destination,
    isNavigating,
    showDestinationModal,
    setDestination,
    setIsNavigating,
    setShowDestinationModal,

    // Search
    searchQuery,
    searchResults,
    isSearching,
    setSearchQuery,
    setSearchResults,
    setIsSearching,

    // Route coordinates
    routeCoordinates,
    rawRouteCoordinates,
    setRouteCoordinates,
    setRawRouteCoordinates,

    // Route info
    distance,
    eta,
    setDistance,
    setEta,

    // Routes
    alternativeRoutes,
    selectedRouteIndex,
    setAlternativeRoutes,
    setSelectedRouteIndex,

    // Progress
    userHasPanned,
    totalRouteDistance,
    routeDurationMinutes,
    isRerouting,
    lastRerouteTime,
    setUserHasPanned,
    setTotalRouteDistance,
    setRouteDurationMinutes,
    setIsRerouting,
    setLastRerouteTime,

    // Traffic
    trafficSegments,
    trafficCoordinateSegments,
    totalTrafficDelay,
    setTrafficSegments,
    setTrafficCoordinateSegments,
    setTotalTrafficDelay,

    // Restrictions
    roadRestrictions,
    setRoadRestrictions,
  };
};
