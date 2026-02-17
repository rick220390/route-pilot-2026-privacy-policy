// Geographical and calculation utilities
import * as Location from 'expo-location';

/**
 * Calculate distance between two geographical points using Haversine formula
 * @returns Distance in kilometers
 */
export const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c; // Distance in km
};

/**
 * Calculate bearing (heading) from point A to point B
 * @returns Bearing in degrees (0-360)
 */
export const calculateBearing = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const lat1Rad = lat1 * Math.PI / 180;
  const lat2Rad = lat2 * Math.PI / 180;
  
  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
  
  let bearing = Math.atan2(y, x) * 180 / Math.PI;
  bearing = (bearing + 360) % 360;
  return bearing;
};

/**
 * Normalize angle difference to shortest path (-180 to 180)
 */
export const normalizeAngleDiff = (angle: number): number => {
  let diff = angle;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return diff;
};

/**
 * Calculate perpendicular distance from point to line segment
 * (returns distance from point P to closest point on segment AB)
 */
export const distanceToLineSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dAx = bx - ax;
  const dAy = by - ay;
  
  if (dAx === 0 && dAy === 0) {
    return Math.sqrt((px - ax) ** 2 + (py - ay) ** 2);
  }
  
  let t = ((px - ax) * dAx + (py - ay) * dAy) / (dAx * dAx + dAy * dAy);
  t = Math.max(0, Math.min(1, t));
  
  const closestX = ax + t * dAx;
  const closestY = ay + t * dAy;
  
  return Math.sqrt((px - closestX) ** 2 + (py - closestY) ** 2);
};

/**
 * Apply coordinate offset correction (TomTom to Google Maps)
 * Uses region-specific ultra-subtle offsets for road alignment
 */
export const applyCoordinateOffsetCorrection = (lat: number, lon: number): { latitude: number; longitude: number } => {
  let latOffset = 0;
  let lonOffset = 0;
  
  if (lon >= -10 && lon <= 40 && lat >= 35 && lat <= 72) {
    // Europe/UK region - ultra-subtle offset
    latOffset = 0.000009375 + (Math.sin(lon / 20) * 0.0000022);
    lonOffset = 0.0000131 + (Math.cos(lat / 20) * 0.0000038);
  } else if (lon >= -130 && lon <= -60 && lat >= 25 && lat <= 50) {
    // North America region
    latOffset = -0.000005625 - (Math.sin(lat / 15) * 0.0000022);
    lonOffset = -0.000009375 - (Math.cos(lon / 20) * 0.000003);
  } else {
    // Generic offset for other regions
    latOffset = 0.000005625 + (Math.sin(lon / 30) * 0.0000022);
    lonOffset = 0.000009375 + (Math.cos(lat / 30) * 0.000003);
  }
  
  return {
    latitude: lat + latOffset,
    longitude: lon + lonOffset,
  };
};

/**
 * Apply offset correction to a single coordinate
 */
export const correctCoordinate = (coord: { latitude: number; longitude: number }): { latitude: number; longitude: number } => {
  return applyCoordinateOffsetCorrection(coord.latitude, coord.longitude);
};

/**
 * Apply offset correction to an array of coordinates (for routes)
 */
export const correctCoordinates = (coords: { latitude: number; longitude: number }[]): { latitude: number; longitude: number }[] => {
  return coords.map(coord => correctCoordinate(coord));
};

/**
 * Find closest point on route to user position, considering heading alignment
 * Prevents snapping to parallel opposite roads
 */
export const snapToRoute = (
  userLat: number,
  userLon: number,
  userHeading: number,
  headingAccuracy: number,
  routeCoordinates: any[]
): { lat: number; lon: number; onRoute: boolean; distance: number } | null => {
  if (!routeCoordinates || routeCoordinates.length < 2) {
    return null;
  }

  let closestPoint: { lat: number; lon: number; distance: number; segmentBearing: number; segmentIdx: number } | null = null;
  let closestDistance = Infinity;

  const cosLat = Math.cos(userLat * Math.PI / 180);
  const metersPerDegLat = 111320;
  const metersPerDegLon = cosLat * 40075017 / 360;

  // Check each segment of the route
  for (let i = 0; i < routeCoordinates.length - 1; i++) {
    const segStart = routeCoordinates[i];
    const segEnd = routeCoordinates[i + 1];

    // Convert to meters for perpendicular distance calculation (approximate)
    const userLatM = userLat * metersPerDegLat;
    const userLonM = userLon * metersPerDegLon;
    const startLatM = segStart.latitude * metersPerDegLat;
    const startLonM = segStart.longitude * metersPerDegLon;
    const endLatM = segEnd.latitude * metersPerDegLat;
    const endLonM = segEnd.longitude * metersPerDegLon;

    const perpDist = distanceToLineSegment(userLatM, userLonM, startLatM, startLonM, endLatM, endLonM);

    // Convert back to km
    if (perpDist / 1000 < closestDistance) {
      closestDistance = perpDist / 1000;
      const segmentBearing = calculateBearing(segStart.latitude, segStart.longitude, segEnd.latitude, segEnd.longitude);
      
      // Project user position onto the segment to get the actual closest point on the road
      const dLatM = endLatM - startLatM;
      const dLonM = endLonM - startLonM;
      const lenSq = dLatM * dLatM + dLonM * dLonM;
      let t = 0;
      if (lenSq > 0) {
        t = ((userLatM - startLatM) * dLatM + (userLonM - startLonM) * dLonM) / lenSq;
        t = Math.max(0, Math.min(1, t)); // Clamp to segment
      }
      
      // Interpolate to get the projected point in degrees
      const projLat = segStart.latitude + t * (segEnd.latitude - segStart.latitude);
      const projLon = segStart.longitude + t * (segEnd.longitude - segStart.longitude);
      
      closestPoint = {
        lat: projLat,
        lon: projLon,
        distance: closestDistance,
        segmentBearing: segmentBearing,
        segmentIdx: i,
      };
    }
  }

  if (!closestPoint) {
    return null;
  }

  // Check if user heading aligns with route direction (within 120 degrees)
  // Wider tolerance handles curves, roundabouts, and GPS heading noise
  const headingDiff = Math.abs(normalizeAngleDiff(userHeading - closestPoint.segmentBearing));
  const isHeadingValid = headingDiff < 120 || headingAccuracy > 25;
  
  // Aggressive snap to road like Waze — snap within 50m always, up to 80m with poor accuracy
  // This keeps the arrow firmly planted on the road rather than floating to the side
  const snapThreshold = headingAccuracy > 25 ? 0.08 : 0.05; // km (80m / 50m)
  const shouldSnap = closestDistance < snapThreshold && (isHeadingValid || closestDistance < 0.025);

  return {
    lat: closestPoint.lat,
    lon: closestPoint.lon,
    onRoute: shouldSnap,
    distance: closestDistance,
  };
};

/**
 * Simple Kalman filter state for location smoothing
 */
export interface KalmanState {
  lat: number;
  lon: number;
  accuracy: number;
  P: number[][];
  R: number[][];
  Q: number[][];
}

/**
 * Initialize Kalman filter state
 */
export const initializeKalmanState = (lat: number, lon: number, accuracy: number): KalmanState => {
  return {
    lat,
    lon,
    accuracy,
    P: [[1, 0], [0, 1]], // Covariance matrix
    R: [[25, 0], [0, 25]], // Measurement noise (floor matches applyKalmanFilter)
    Q: [[0.5, 0], [0, 0.5]], // Process noise — responsive enough to track real movement
  };
};

/**
 * Smooth GPS position using exponential smoothing.
 * Replaces the Kalman filter which had a degree-vs-meter unit mismatch
 * that caused the gain to freeze at ~0.7%, making the arrow stuck.
 *
 * Exponential smoothing: new = alpha * measured + (1-alpha) * previous
 * Alpha scales with GPS accuracy — good signal → trust GPS more.
 */
export const applyKalmanFilter = (state: KalmanState, measuredLat: number, measuredLon: number, accuracy: number) => {
  // First reading or uninitialized state — snap immediately
  if (state.lat === 0 && state.lon === 0) {
    state.lat = measuredLat;
    state.lon = measuredLon;
    state.accuracy = accuracy;
    return;
  }

  // Large drift (>500m) = stale cache or teleport — snap immediately
  const driftKm = calculateDistance(state.lat, state.lon, measuredLat, measuredLon);
  if (driftKm > 0.5) {
    console.log(`🔄 Position snap: ${(driftKm * 1000).toFixed(0)}m drift — snapping to GPS`);
    state.lat = measuredLat;
    state.lon = measuredLon;
    state.accuracy = accuracy;
    return;
  }

  // Moderate drift (50-500m) — fast catch-up with high alpha
  if (driftKm > 0.05) {
    const alpha = 0.8; // Fast convergence
    state.lat = alpha * measuredLat + (1 - alpha) * state.lat;
    state.lon = alpha * measuredLon + (1 - alpha) * state.lon;
    state.accuracy = accuracy;
    return;
  }

  // Normal smoothing — alpha varies with reported accuracy
  // accuracy  5m → alpha 0.50 (trust GPS heavily)
  // accuracy 12m → alpha 0.35 (moderate smoothing)
  // accuracy 25m → alpha 0.15 (smooth more, GPS noisy)
  const alpha = Math.max(0.15, Math.min(0.50, 1 - (accuracy / 40)));

  state.lat = alpha * measuredLat + (1 - alpha) * state.lat;
  state.lon = alpha * measuredLon + (1 - alpha) * state.lon;
  state.accuracy = accuracy;
};

/**
 * Track last location for velocity constraints
 */
export interface LastLocationTrack {
  lat: number;
  lon: number;
  timestamp: number;
}

/**
 * Filter location for GPS accuracy, velocity constraints, and road snapping
 * @param newLocation - New GPS location from device
 * @param kalmanState - Current Kalman filter state
 * @param lastValidLocation - Previous valid location
 * @param routeCoordinates - Route path for snapping
 * @param isNavigating - Whether currently navigating
 * @returns Result with valid flag, processed location, and snap point
 */
export const filterLocation = (
  newLocation: Location.LocationObject,
  kalmanState: KalmanState,
  lastValidLocation: LastLocationTrack | null,
  routeCoordinates: any[],
  isNavigating: boolean
): { 
  valid: boolean; 
  processed: Location.LocationObject | null; 
  snapPoint: { lat: number; lon: number } | null;
  updatedLastLocation: LastLocationTrack;
} => {
  const accuracy = newLocation.coords.accuracy || 100;
  
  // 1. Accuracy Filter - reject readings with poor accuracy
  // GPS readings above 50m are unreliable for road-level navigation
  // Relaxed from 30m to 50m to allow indoor/urban canyon fixes through
  if (accuracy > 50) {
    console.log(`❌ Location rejected: Accuracy ${accuracy.toFixed(1)}m too poor for navigation`);
    return { 
      valid: false, 
      processed: null, 
      snapPoint: null,
      updatedLastLocation: lastValidLocation || { lat: 0, lon: 0, timestamp: newLocation.timestamp }
    };
  }

  // 2. Velocity Constraint - reject physically impossible jumps
  if (lastValidLocation) {
    const timeDelta = (newLocation.timestamp - lastValidLocation.timestamp) / 1000; // seconds
    
    // Skip velocity check if time delta is too small (< 0.1s = 100ms)
    if (timeDelta >= 0.1) {
      const speedMps = newLocation.coords.speed || 0;
      // Max allowed jump = reported speed + 5m buffer (NOT 10m), scaled by time
      // A bus at 50 km/h = 13.9 m/s → maxJump per 0.25s = ~6m, not 12m+
      const maxAllowedJump = Math.max(speedMps * 1.3 + 3, 5) * timeDelta;
      
      const distance = calculateDistance(
        lastValidLocation.lat,
        lastValidLocation.lon,
        newLocation.coords.latitude,
        newLocation.coords.longitude
      ) * 1000; // Convert to meters
      
      if (distance > maxAllowedJump && speedMps < 40) { // 40 m/s = 144 km/h max bus speed
        console.log(`❌ Location rejected: Jump of ${distance.toFixed(0)}m exceeds max ${maxAllowedJump.toFixed(0)}m (speed: ${(speedMps * 3.6).toFixed(0)} km/h)`);
        return { 
          valid: false, 
          processed: null, 
          snapPoint: null,
          updatedLastLocation: lastValidLocation 
        };
      }
    }
  }

  // 3. Apply Kalman filter smoothing
  applyKalmanFilter(kalmanState, newLocation.coords.latitude, newLocation.coords.longitude, accuracy);
  
  // Create a smoothed location object
  const smoothedLocation = {
    ...newLocation,
    coords: {
      ...newLocation.coords,
      latitude: kalmanState.lat,
      longitude: kalmanState.lon,
    },
  };
  
  // CRITICAL: Store the RAW GPS position (not Kalman-smoothed) as last valid location.
  // The velocity constraint compares raw GPS against this, so using smoothed coords
  // caused a deadlock: Kalman lagged → distance exceeded velocity gate → rejected → stuck.
  const updatedLastLocation = {
    lat: newLocation.coords.latitude,
    lon: newLocation.coords.longitude,
    timestamp: newLocation.timestamp,
  };

  // 4. Snap to route during navigation for parallel road detection
  // Use RAW GPS coordinates for snapping (not smoothed) — the smoothed position
  // lags behind the actual position, causing the snap to project onto the wrong
  // segment on curves and placing the arrow on the side of the road.
  let snapPoint = null;
  if (isNavigating && routeCoordinates && routeCoordinates.length > 0) {
    const userHeading = newLocation.coords.heading || 0;
    const headingAccuracy = newLocation.coords.accuracy && newLocation.coords.accuracy < 10 ? 20 : 30;
    
    const snappedPoint = snapToRoute(
      newLocation.coords.latitude,
      newLocation.coords.longitude,
      userHeading,
      headingAccuracy,
      routeCoordinates
    );
    
    if (snappedPoint && snappedPoint.onRoute && snappedPoint.distance < 0.08) {
      snapPoint = { lat: snappedPoint.lat, lon: snappedPoint.lon };
      console.log(`✅ Snapped to route: ${(snappedPoint.distance * 1000).toFixed(1)}m from road`);
    } else if (snappedPoint) {
      console.log(`⚠️ Near route but not snapping: dist=${(snappedPoint.distance * 1000).toFixed(1)}m, onRoute=${snappedPoint.onRoute}`);
    }
  }

  return { valid: true, processed: smoothedLocation, snapPoint, updatedLastLocation };
};

/**
 * Check if route is suitable for buses by analyzing road restrictions
 */
export const isBusSuitableRoute = (route: any): boolean => {
  if (!route || !route.legs || !Array.isArray(route.legs)) {
    return true; // Default to suitable if no data
  }

  // Check if this is a HERE Maps route (has spans property)
  // HERE truck routing already handles all restrictions with actual notices
  const isHERERoute = route.spans || route.notices;
  
  if (isHERERoute) {
    // HERE provides explicit truck restriction notices
    // If route has violatedVehicleRestriction or truckNotAllowed notices, it's unsuitable
    if (route.notices && Array.isArray(route.notices)) {
      const hasRestrictions = route.notices.some((notice: any) => 
        notice.code === 'violatedVehicleRestriction' || 
        notice.code === 'truckNotAllowed'
      );
      return !hasRestrictions;
    }
    // No restriction notices = suitable
    return true;
  }

  // Check if this is an OpenRouteService route (no TomTom-specific properties)
  // ORS routes come from driving-hgv profile which already handles bus restrictions
  const isORSRoute = route.legs.length > 0 && route.legs[0].summary && 
    !('hasTollRoads' in route.legs[0].summary);
  
  if (isORSRoute) {
    // OpenRouteService driving-hgv profile already considers bus restrictions
    // and we explicitly avoid ferries/tollways, so all routes are suitable
    return true;
  }

  // Normalize bearing difference to -180 to 180 degrees
  const normalizeBearingDiff = (angle: number) => {
    let diff = angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return Math.abs(diff);
  };

  // Calculate bearing between two points
  const calcBearing = (p1: any, p2: any) => {
    const dLng = (p2.longitude - p1.longitude) * Math.PI / 180;
    const lat1 = p1.latitude * Math.PI / 180;
    const lat2 = p2.latitude * Math.PI / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return Math.atan2(y, x);
  };

  // Check all sections of the route for restrictions (TomTom routes only)
  for (let legIdx = 0; legIdx < route.legs.length; legIdx++) {
    const leg = route.legs[legIdx];
    if (!leg.summary) continue;

    // Check for toll roads
    if (leg.summary.hasTollRoads) {
      console.warn(`Leg ${legIdx}: Has toll roads`);
      return false;
    }

    // Check for ferries
    if (leg.summary.hasFerry) {
      console.warn(`Leg ${legIdx}: Has ferry`);
      return false;
    }

    // Check for unpaved roads
    if (leg.summary.hasUnpavedRoads) {
      console.warn(`Leg ${legIdx}: Has unpaved roads`);
      return false;
    }

    // Check guidance for explicit restriction mentions including one-way violations
    if (leg.guidance && Array.isArray(leg.guidance)) {
      for (let guideIdx = 0; guideIdx < leg.guidance.length; guideIdx++) {
        const guidance = leg.guidance[guideIdx];
        const instruction = (guidance.instruction || '').toLowerCase();
        if (
          instruction.includes('restricted') ||
          instruction.includes('toll') ||
          instruction.includes('ferry') ||
          instruction.includes('unpaved') ||
          instruction.includes('height limit') ||
          instruction.includes('weight limit') ||
          instruction.includes('wrong way') ||
          instruction.includes('one-way') ||
          instruction.includes('do not enter')
        ) {
          console.warn(`Leg ${legIdx}, Guidance ${guideIdx}: Restricted - "${instruction}"`);
          return false;
        }
      }
    }

    // Advanced one-way detection: Check if route doubles back on itself
    // This catches wrong-way one-way streets
    if (leg.points && leg.points.length > 10) {
      // Sample route at multiple points to detect backtracking
      const samplePoints = Math.min(5, Math.floor(leg.points.length / 3));
      const bearings = [];
      
      for (let i = 0; i < samplePoints; i++) {
        const idx1 = Math.floor(i * (leg.points.length / samplePoints));
        const idx2 = Math.floor((i + 1) * (leg.points.length / samplePoints));
        if (idx2 < leg.points.length) {
          bearings.push(calcBearing(leg.points[idx1], leg.points[idx2]));
        }
      }

      // Check if any two consecutive bearings differ by > 90 degrees (backtracking)
      for (let i = 0; i < bearings.length - 1; i++) {
        const diff = normalizeBearingDiff(bearings[i + 1] - bearings[i]);
        if (diff > Math.PI / 2) { // 90 degrees
          console.warn(`Leg ${legIdx}: Potential one-way violation - bearing reversal detected (${(diff * 180 / Math.PI).toFixed(1)}°)`);
          return false;
        }
      }

      // Also check if overall direction from start to end makes sense
      const overallBearing = calcBearing(leg.points[0], leg.points[leg.points.length - 1]);
      const avgSegmentBearing = bearings.reduce((a, b) => a + b, 0) / bearings.length;
      const overallDiff = normalizeBearingDiff(overallBearing - avgSegmentBearing);
      if (overallDiff > (Math.PI * 2 / 3)) { // 120 degrees deviation suggests wrong way
        console.warn(`Leg ${legIdx}: Route direction inconsistent - overall bearing differs significantly (${(overallDiff * 180 / Math.PI).toFixed(1)}°)`);
        return false;
      }
    }
  }

  return true; // Route is suitable for buses
};
