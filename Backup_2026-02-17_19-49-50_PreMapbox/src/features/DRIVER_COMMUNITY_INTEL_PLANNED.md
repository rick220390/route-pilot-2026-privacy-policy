# Driver Community Intelligence System — Planned Feature

> **Status:** Planned for future release  
> **Created:** February 17, 2026  
> **Priority:** High — Core differentiator feature  

---

## Overview

A collaborative, crowd-sourced intelligence platform where professional drivers contribute real-world road knowledge that is processed by our render server and delivered to clients (fleet operators, dispatch teams, route planners) via **Magic Buttons** — contextual one-tap action overlays on the map.

This builds on top of the existing **Driver Behavioural Learning** system (Eco Driving Monitor) which already tracks harsh braking zones, difficult cornering spots, and speed pattern anomalies. The next step is aggregating this data across all drivers and surfacing it as actionable intelligence.

---

## Two-Layer Architecture

### Layer 1: Passive Learning (Automatic)
Data collected automatically from the Eco Driving Monitor & GPS telemetry:

- **Stressful Roads** — Routes where multiple drivers consistently show harsh braking, sharp cornering, or speed drops
- **Problem Intersections** — Junctions with repeated harsh events across drivers
- **Speed Pattern Anomalies** — Roads where actual speeds consistently differ from posted limits (congestion, road conditions)
- **Difficult Manoeuvres** — Tight turns, narrow passages where large vehicles struggle (detected via slow speeds + high cornering g-force)
- **Time-Based Patterns** — Roads that are fine at night but problematic during school hours, rush hour, etc.

### Layer 2: Active Reporting (Driver-Submitted via Magic Buttons)
Drivers tap **Magic Buttons** on the map to report real-world conditions:

| Magic Button | Icon | Description |
|---|---|---|
| 🅿️ **Parking Area** | Parking pin | Mark safe/legal parking spots for buses & trucks (with capacity estimate, surface type, overnight allowed) |
| 🚫 **Road Unsuitable** | Warning triangle | Flag roads unsuitable for buses/trucks (low bridge, narrow width, weight restriction, tight turns) |
| ⚠️ **Hazard Alert** | Hazard icon | Temporary hazards: road works, flooding, pothole, fallen tree |
| 📏 **Height/Width Restriction** | Ruler icon | Report actual measured restrictions (bridges, tunnels, narrow lanes) |
| 🚛 **Truck/Bus Only Info** | Vehicle icon | Mark roads with vehicle-specific rules (bus lanes, truck routes, loading zones, time windows) |
| ☕ **Rest Stop Quality** | Star rating | Rate rest stops: facilities, safety, noise level, space for large vehicles |
| 📸 **Photo Report** | Camera icon | Attach photo evidence to any report (unclear signage, road damage, parking layout) |
| 💬 **Driver Note** | Speech bubble | Free-text note pinned to a location (e.g., "Gate code is 4521", "Use rear entrance after 6pm") |

---

## Magic Buttons — UX Design

### On-Map Quick Report
- Floating action button (FAB) on map → expands to radial menu of Magic Buttons
- One tap to drop a pin at current location
- Optional: add details, photo, severity rating
- Auto-attaches: GPS coords, timestamp, vehicle type, road name, direction of travel

### Confirmation & Validation
- Reports from multiple drivers on same location increase confidence score
- Reports auto-expire after configurable period (hazards: 24h, parking: 6 months, restrictions: 1 year)
- Drivers can upvote/downvote existing reports ("Still accurate" / "No longer valid")
- Minimum driver reputation score required (based on app usage history) to prevent spam

---

## Render Server — Client Delivery

### Data Flow
```
Drivers (App) → API → Render Server (aggregation + ML) → Client Dashboard / API
```

### What Clients Receive
1. **Heat Maps** — Stressful road zones overlaid on route planning maps
2. **Route Risk Scores** — Per-route difficulty rating based on aggregated driver data
3. **Smart Alerts** — Real-time push when a planned route has new hazard/restriction reports
4. **Parking Finder** — Driver-verified parking locations near delivery/pickup points
5. **Vehicle Suitability** — "This route is flagged as unsuitable for vehicles over 12m" warnings
6. **Time-Aware Routing** — "Avoid School Street between 08:00-09:00 and 14:30-15:30"
7. **Driver Notes Feed** — Relevant location-pinned notes for upcoming routes

### Client Integration Options
- **Web Dashboard** — Map-based view with all overlays and filters
- **API Endpoints** — RESTful API for integration into existing fleet management systems
- **Webhook Alerts** — Real-time notifications for route-relevant changes
- **Export** — CSV/GeoJSON export of all data for offline analysis

---

## Data Model (Draft)

### DriverReport
```typescript
interface DriverReport {
  id: string;
  driverId: string;
  type: 'parking' | 'road_unsuitable' | 'hazard' | 'restriction' | 'vehicle_specific' | 'rest_stop' | 'photo' | 'note';
  location: { lat: number; lng: number };
  roadName?: string;
  direction?: 'northbound' | 'southbound' | 'eastbound' | 'westbound' | 'both';
  severity?: 'info' | 'warning' | 'critical';
  details: Record<string, any>; // type-specific fields
  photos?: string[];           // uploaded image URLs
  vehicleType: 'bus' | 'truck' | 'van' | 'any';
  timestamp: number;
  expiresAt?: number;
  confidence: number;          // 0-100, increases with confirmations
  upvotes: number;
  downvotes: number;
  status: 'active' | 'expired' | 'disputed' | 'verified';
}
```

### StressfulRoad (Auto-Generated)
```typescript
interface StressfulRoad {
  id: string;
  roadSegment: { start: LatLng; end: LatLng };
  roadName: string;
  stressScore: number;         // 0-100
  eventTypes: ('harsh_braking' | 'sharp_cornering' | 'speed_anomaly')[];
  driverCount: number;         // how many drivers contributed data
  timePatterns?: {             // optional time-based patterns
    peakStressHours: string[];
    lowStressHours: string[];
  };
  lastUpdated: number;
}
```

---

## Implementation Phases

### Phase 1: Local Collection
- Add Magic Button FAB to map UI
- Store reports locally in AsyncStorage
- Display own reports on map with icons

### Phase 2: Server Sync
- Build API endpoints for report submission
- Sync reports when online
- Basic deduplication and clustering on server

### Phase 3: Community Layer
- Display other drivers' reports on map (filtered by vehicle type)
- Upvote/downvote mechanism
- Report expiry and cleanup

### Phase 4: Behavioural Aggregation
- Aggregate Eco Driving data across all drivers
- Auto-generate StressfulRoad segments
- ML-based pattern detection (time-of-day, weather correlation)

### Phase 5: Client Render Server
- Build client-facing dashboard
- Heat map generation
- Route risk scoring API
- Webhook/alert system for fleet operators

### Phase 6: Advanced Intelligence
- Predictive routing (avoid stress zones)
- Driver-specific recommendations based on experience level
- Seasonal pattern detection
- Integration with live traffic data for enhanced accuracy

---

## Technical Considerations

- **Privacy:** Driver reports are anonymised before sharing — no driver ID exposed to clients
- **Offline Support:** Reports queued locally, synced when connectivity restored
- **Moderation:** Automated + manual review for inappropriate content
- **Localisation:** Support for multiple languages in driver notes
- **Map Rendering:** Custom map tiles with overlay layers for client dashboard
- **Rate Limiting:** Prevent report spam (max 20 reports/hour per driver)
- **Storage:** Photos compressed and stored in cloud bucket, referenced by URL

---

## Dependencies
- Render server infrastructure (Node.js / Python backend)
- Cloud database (PostgreSQL + PostGIS for geospatial queries)
- Image storage (S3-compatible bucket)
- Push notification service for client alerts
- Existing: Eco Driving Monitor data (useEcoDriving.ts), GPS telemetry, HERE Maps API
