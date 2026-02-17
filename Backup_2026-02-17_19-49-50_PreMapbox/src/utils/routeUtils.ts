/**
 * Route utility functions for processing and analyzing routes
 */

/**
 * Simplify route coordinates using Ramer-Douglas-Peucker algorithm
 * Reduces number of points while maintaining shape accuracy
 */
export const simplifyRoute = (coordinates: { latitude: number; longitude: number }[], tolerance: number = 0.0001) => {
  if (coordinates.length <= 2) return coordinates;

  // Ramer-Douglas-Peucker algorithm for polyline simplification
  const getDistance = (point: any, lineStart: any, lineEnd: any) => {
    const x = lineStart.longitude;
    const y = lineStart.latitude;
    const px = lineEnd.longitude;
    const py = lineEnd.latitude;
    const dx = px - x;
    const dy = py - y;
    const distance = Math.abs(dy * point.longitude - dx * point.latitude + px * y - py * x) / Math.sqrt(dx * dx + dy * dy);
    return distance;
  };

  const simplifyDP = (points: any[], tol: number): any[] => {
    if (points.length < 3) return points;

    let maxDist = 0;
    let maxIndex = 0;

    for (let i = 1; i < points.length - 1; i++) {
      const dist = getDistance(points[i], points[0], points[points.length - 1]);
      if (dist > maxDist) {
        maxDist = dist;
        maxIndex = i;
      }
    }

    if (maxDist > tol) {
      const left: any[] = simplifyDP(points.slice(0, maxIndex + 1), tol);
      const right: any[] = simplifyDP(points.slice(maxIndex), tol);
      return [...left.slice(0, -1), ...right];
    } else {
      return [points[0], points[points.length - 1]];
    }
  };

  return simplifyDP(coordinates, tolerance);
};

/**
 * Extract traffic coordinate segments from route
 * Maps traffic segment percentages to actual coordinate ranges
 */
export const getTrafficCoordinateSegments = (
  coords: { latitude: number; longitude: number }[],
  trafficSegs: { start: number; end: number; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[]
): { coords: { latitude: number; longitude: number }[]; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[] => {
  if (coords.length < 2 || trafficSegs.length === 0) return [];
  
  const segments: { coords: { latitude: number; longitude: number }[]; severity: 'heavy' | 'moderate' | 'slow'; avgSpeedKmh: number }[] = [];
  
  trafficSegs.forEach((seg) => {
    const startIdx = Math.floor((seg.start / 100) * coords.length);
    const endIdx = Math.floor((seg.end / 100) * coords.length);
    const segmentCoords = coords.slice(startIdx, endIdx + 1);
    if (segmentCoords.length > 1) {
      segments.push({ coords: segmentCoords, severity: seg.severity, avgSpeedKmh: seg.avgSpeedKmh });
    }
  });
  
  return segments;
};

/**
 * Extract road restrictions from route guidance (height, weight, toll, etc.)
 * Returns array of restriction locations with details
 */
export const extractRoadRestrictions = (route: any, routeCoords: { latitude: number; longitude: number }[]) => {
  const restrictions: any[] = [];

  if (!route || !route.legs || !Array.isArray(route.legs)) {
    return restrictions;
  }

  for (let legIdx = 0; legIdx < route.legs.length; legIdx++) {
    const leg = route.legs[legIdx];
    
    if (!leg.guidance || !Array.isArray(leg.guidance)) continue;

    for (let guideIdx = 0; guideIdx < leg.guidance.length; guideIdx++) {
      const guidance = leg.guidance[guideIdx];
      const instruction = (guidance.instruction || '').toLowerCase();
      
      // Check for restrictions in the instruction text
      const restrictions_list = [];
      
      if (instruction.includes('height limit')) {
        const heightMatch = instruction.match(/height\s+limit[:\s]+([0-9.]+)\s*(m|meter|feet|ft)?/i);
        if (heightMatch) {
          restrictions_list.push(`Height: ${heightMatch[1]}${heightMatch[2] || 'm'}`);
        }
      }
      
      if (instruction.includes('weight limit')) {
        const weightMatch = instruction.match(/weight\s+limit[:\s]+([0-9.]+)\s*(kg|tone|ton|t)?/i);
        if (weightMatch) {
          restrictions_list.push(`Weight: ${weightMatch[1]}${weightMatch[2] || 'kg'}`);
        }
      }
      
      if (instruction.includes('width limit')) {
        const widthMatch = instruction.match(/width\s+limit[:\s]+([0-9.]+)\s*(m|meter|feet|ft)?/i);
        if (widthMatch) {
          restrictions_list.push(`Width: ${widthMatch[1]}${widthMatch[2] || 'm'}`);
        }
      }

      if (instruction.includes('clearance')) {
        restrictions_list.push('⚠️ Clearance Issue');
      }

      if (instruction.includes('toll')) {
        restrictions_list.push('🛑 Toll Road');
      }

      // If we found restrictions, get the coordinate for this guidance point
      if (restrictions_list.length > 0 && guidance.points && guidance.points.length > 0) {
        const pointIdx = guidance.points[0]; // First point of this guidance
        if (pointIdx < routeCoords.length) {
          const coord = routeCoords[pointIdx];
          restrictions.push({
            id: `restrict-${legIdx}-${guideIdx}`,
            latitude: coord.latitude,
            longitude: coord.longitude,
            restrictions: restrictions_list,
            instruction: instruction.substring(0, 50) + '...',
          });
        }
      }
    }
  }

  return restrictions;
};

/**
 * Extract speed limits from route guidance
 * Returns array of speed limit segments with percentage positions
 */
export const extractSpeedLimits = (route: any, routeCoords: { latitude: number; longitude: number }[]) => {
  const speedLimits: { start: number; end: number; limit: number }[] = [];

  if (!route || !route.legs || !Array.isArray(route.legs)) {
    return speedLimits;
  }

  try {
    let totalDistance = 0;
    const routeLength = route.summary?.lengthInMeters || 0;
    
    if (routeLength === 0) return speedLimits;

    for (let legIdx = 0; legIdx < route.legs.length; legIdx++) {
      const leg = route.legs[legIdx];
      
      if (!leg.points || !Array.isArray(leg.points)) continue;

      let currentLimit = null;
      let segmentStart = 0;

      for (let pointIdx = 0; pointIdx < leg.points.length; pointIdx++) {
        const point = leg.points[pointIdx];
        
        // Check multiple possible field names for speed limit (TomTom may use different naming)
        const pointLimit = 
          point.speedLimit || 
          point.speedLimitInKmh || 
          point.speedLimitKmh ||
          point.maxSpeed ||
          point.legalSpeed ||
          (point.speedLimitInMph ? Math.round(point.speedLimitInMph * 1.60934) : null); // Convert mph to km/h
        
        // Log first few points to see what data is available (debugging)
        if (legIdx === 0 && pointIdx < 3) {
          console.log(`🔍 Point ${pointIdx} data:`, {
            speedLimit: point.speedLimit,
            speedLimitInKmh: point.speedLimitInKmh,
            speedLimitKmh: point.speedLimitKmh,
            maxSpeed: point.maxSpeed,
            legalSpeed: point.legalSpeed,
            speedLimitInMph: point.speedLimitInMph,
            extracted: pointLimit
          });
        }
        
        if (pointLimit && pointLimit !== currentLimit) {
          // Speed limit changed - save previous segment if exists
          if (currentLimit !== null) {
            const currentDistance = totalDistance;
            speedLimits.push({
              start: (segmentStart/ routeLength) * 100,
              end: (currentDistance / routeLength) * 100,
              limit: currentLimit,
            });
          }
          
          // Start new segment
          currentLimit = pointLimit;
          segmentStart = totalDistance;
        }
        
        // Add distance to next point
        if (pointIdx < leg.points.length - 1 && leg.points[pointIdx + 1]) {
          totalDistance += leg.points[pointIdx].lengthInMeters || 0;
        }
      }
      
      // Close final segment in this leg
      if (currentLimit !== null) {
        speedLimits.push({
          start: (segmentStart / routeLength) * 100,
          end: 100,
          limit: currentLimit,
        });
      }
    }

    // Merge consecutive segments with same limit
    const mergedLimits: { start: number; end: number; limit: number }[] = [];
    for (const segment of speedLimits) {
      const lastSegment = mergedLimits[mergedLimits.length - 1];
      if (lastSegment && lastSegment.limit === segment.limit && Math.abs(lastSegment.end - segment.start) < 1) {
        // Extend the previous segment
        lastSegment.end = segment.end;
      } else {
        mergedLimits.push(segment);
      }
    }

    console.log(`🚦 Extracted ${mergedLimits.length} speed limit segments`);
    return mergedLimits;
    
  } catch (error) {
    console.error('Error extracting speed limits:', error);
    return speedLimits;
  }
};

/**
 * Get current speed limit based on route progress
 * @param roadLimits - Array of speed limit segments
 * @param progress - Current progress percentage (0-100)
 * @returns Speed limit in km/h (default 50)
 */
export const getCurrentSpeedLimit = (roadLimits: { start: number; end: number; limit: number }[], progress: number) => {
  for (const segment of roadLimits) {
    if (progress >= segment.start && progress <= segment.end) {
      return segment.limit;
    }
  }
  // Default to 50 km/h for urban roads if no specific limit found
  return 50;
};
