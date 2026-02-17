import React, { memo, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
  Dimensions,
  Alert,
} from 'react-native';
import type {
  EcoScoreBreakdown,
  EcoTripSummary,
  EcoStats,
  DrivingEvent,
} from '../hooks/useEcoDriving';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ─────────────────────────────────────────────────────────────────────────────
// Score Ring — circular progress indicator
// ─────────────────────────────────────────────────────────────────────────────
const ScoreRing = memo(({ score, size = 120, label }: { score: number; size?: number; label?: string }) => {
  const color = useMemo(() => {
    if (score >= 85) return '#22C55E';
    if (score >= 70) return '#84CC16';
    if (score >= 55) return '#EAB308';
    if (score >= 40) return '#F97316';
    return '#EF4444';
  }, [score]);

  const grade = useMemo(() => {
    if (score >= 90) return 'A+';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    if (score >= 50) return 'D';
    return 'F';
  }, [score]);

  return (
    <View style={[scoreRingStyles.container, { width: size, height: size }]}>
      <View style={[scoreRingStyles.outerRing, {
        width: size, height: size, borderRadius: size / 2,
        borderColor: 'rgba(100, 116, 139, 0.2)',
      }]}>
        <View style={[scoreRingStyles.progressRing, {
          width: size, height: size, borderRadius: size / 2,
          borderColor: color,
          borderRightColor: score < 75 ? 'transparent' : color,
          borderBottomColor: score < 50 ? 'transparent' : color,
          borderLeftColor: score < 25 ? 'transparent' : color,
        }]} />
        <View style={[scoreRingStyles.innerCircle, {
          width: size - 12, height: size - 12, borderRadius: (size - 12) / 2,
        }]}>
          <Text style={[scoreRingStyles.scoreText, { fontSize: size * 0.28, color }]}>{score}</Text>
          <Text style={[scoreRingStyles.gradeText, { fontSize: size * 0.14 }]}>{grade}</Text>
          {label && <Text style={scoreRingStyles.labelText}>{label}</Text>}
        </View>
      </View>
    </View>
  );
});

const scoreRingStyles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  outerRing: {
    borderWidth: 6, alignItems: 'center', justifyContent: 'center',
    position: 'relative',
  },
  progressRing: {
    position: 'absolute', borderWidth: 6,
    transform: [{ rotate: '-45deg' }],
  },
  innerCircle: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    alignItems: 'center', justifyContent: 'center',
  },
  scoreText: { fontWeight: '900' },
  gradeText: { color: '#94A3B8', fontWeight: '700', marginTop: -2 },
  labelText: { color: '#64748B', fontSize: 10, fontWeight: '600', marginTop: 2 },
});

// ─────────────────────────────────────────────────────────────────────────────
// Score Bar — horizontal progress bar for individual metrics
// ─────────────────────────────────────────────────────────────────────────────
const ScoreBar = memo(({ label, score, icon }: { label: string; score: number; icon: string }) => {
  const color = useMemo(() => {
    if (score >= 85) return '#22C55E';
    if (score >= 70) return '#84CC16';
    if (score >= 55) return '#EAB308';
    if (score >= 40) return '#F97316';
    return '#EF4444';
  }, [score]);

  return (
    <View style={barStyles.container}>
      <View style={barStyles.labelRow}>
        <Text style={barStyles.icon}>{icon}</Text>
        <Text style={barStyles.label}>{label}</Text>
        <Text style={[barStyles.scoreValue, { color }]}>{score}</Text>
      </View>
      <View style={barStyles.track}>
        <View style={[barStyles.fill, { width: `${score}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
});

const barStyles = StyleSheet.create({
  container: { marginBottom: 14 },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  icon: { fontSize: 16, marginRight: 8 },
  label: { color: '#CBD5E1', fontSize: 13, fontWeight: '600', flex: 1 },
  scoreValue: { fontSize: 14, fontWeight: '800' },
  track: {
    height: 8, backgroundColor: 'rgba(100, 116, 139, 0.15)',
    borderRadius: 4, overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 4 },
});

// ─────────────────────────────────────────────────────────────────────────────
// G-Force Live Display
// ─────────────────────────────────────────────────────────────────────────────
const GForceLive = memo(({ gForce, isHarsh }: { gForce: { x: number; y: number; z: number }; isHarsh: boolean }) => {
  const maxG = Math.sqrt(gForce.x ** 2 + gForce.y ** 2 + gForce.z ** 2);
  const dotX = Math.max(-1, Math.min(1, gForce.x)) * 40;
  const dotY = Math.max(-1, Math.min(1, gForce.y)) * 40;

  const dotColor = useMemo(() => {
    if (maxG >= 0.5) return '#EF4444';
    if (maxG >= 0.3) return '#F97316';
    if (maxG >= 0.15) return '#EAB308';
    return '#22C55E';
  }, [maxG]);

  return (
    <View style={[gStyles.container, isHarsh && gStyles.harshBorder]}>
      <Text style={gStyles.title}>Live G-Force</Text>
      <View style={gStyles.crosshairBox}>
        {/* Crosshair lines */}
        <View style={gStyles.hLine} />
        <View style={gStyles.vLine} />
        {/* Zones */}
        <View style={[gStyles.zone, gStyles.zoneGreen]} />
        <View style={[gStyles.zone, gStyles.zoneYellow]} />
        {/* Dot */}
        <View
          style={[
            gStyles.dot,
            {
              backgroundColor: dotColor,
              transform: [{ translateX: dotX }, { translateY: -dotY }],
              shadowColor: dotColor,
            },
          ]}
        />
      </View>
      <View style={gStyles.valuesRow}>
        <Text style={gStyles.valueText}>Lat: {gForce.x.toFixed(2)}g</Text>
        <Text style={gStyles.valueText}>Fwd: {gForce.y.toFixed(2)}g</Text>
        <Text style={[gStyles.totalValue, { color: dotColor }]}>{maxG.toFixed(2)}g</Text>
      </View>
    </View>
  );
});

const gStyles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(100, 116, 139, 0.2)',
    padding: 14,
    alignItems: 'center',
  },
  harshBorder: { borderColor: '#EF4444', borderWidth: 2 },
  title: { color: '#94A3B8', fontSize: 12, fontWeight: '700', marginBottom: 10 },
  crosshairBox: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderWidth: 1, borderColor: 'rgba(100, 116, 139, 0.3)',
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
  },
  hLine: {
    position: 'absolute', width: '100%', height: 1,
    backgroundColor: 'rgba(100, 116, 139, 0.3)',
  },
  vLine: {
    position: 'absolute', width: 1, height: '100%',
    backgroundColor: 'rgba(100, 116, 139, 0.3)',
  },
  zone: { position: 'absolute', borderRadius: 100, borderWidth: 1 },
  zoneGreen: {
    width: 30, height: 30,
    borderColor: 'rgba(34, 197, 94, 0.2)',
  },
  zoneYellow: {
    width: 60, height: 60,
    borderColor: 'rgba(234, 179, 8, 0.15)',
  },
  dot: {
    width: 14, height: 14, borderRadius: 7,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8, shadowRadius: 6,
    elevation: 4,
  },
  valuesRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    width: '100%', marginTop: 10, paddingHorizontal: 4,
  },
  valueText: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  totalValue: { fontSize: 13, fontWeight: '800' },
});

// ─────────────────────────────────────────────────────────────────────────────
// Event Card
// ─────────────────────────────────────────────────────────────────────────────
const EventCard = memo(({ event }: { event: DrivingEvent }) => {
  const icon = useMemo(() => {
    switch (event.type) {
      case 'harsh_accel': return '🏎️';
      case 'harsh_brake': return '🛑';
      case 'harsh_corner': return '↩️';
      case 'extreme_event': return '⚠️';
      case 'speeding': return '🚨';
      case 'long_idle': return '⏰';
      default: return '❓';
    }
  }, [event.type]);

  const severityColor = useMemo(() => {
    switch (event.severity) {
      case 'severe': return '#EF4444';
      case 'moderate': return '#F97316';
      case 'mild': return '#EAB308';
    }
  }, [event.severity]);

  const time = new Date(event.timestamp);
  const timeStr = `${time.getHours().toString().padStart(2, '0')}:${time.getMinutes().toString().padStart(2, '0')}:${time.getSeconds().toString().padStart(2, '0')}`;

  return (
    <View style={[eventStyles.card, { borderLeftColor: severityColor }]}>
      <Text style={eventStyles.icon}>{icon}</Text>
      <View style={eventStyles.info}>
        <Text style={eventStyles.desc}>{event.description}</Text>
        <Text style={eventStyles.time}>{timeStr} • {event.speedAtEvent.toFixed(0)} km/h</Text>
      </View>
      <View style={[eventStyles.severityBadge, { backgroundColor: severityColor + '30' }]}>
        <Text style={[eventStyles.severityText, { color: severityColor }]}>
          {event.severity.toUpperCase()}
        </Text>
      </View>
    </View>
  );
});

const eventStyles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: 10, borderLeftWidth: 3,
    paddingVertical: 10, paddingHorizontal: 12,
    marginBottom: 8,
  },
  icon: { fontSize: 20, marginRight: 10 },
  info: { flex: 1 },
  desc: { color: '#E2E8F0', fontSize: 12, fontWeight: '600' },
  time: { color: '#64748B', fontSize: 11, marginTop: 2 },
  severityBadge: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  severityText: { fontSize: 9, fontWeight: '800' },
});

// ─────────────────────────────────────────────────────────────────────────────
// Stats Card (lifetime / weekly stats)
// ─────────────────────────────────────────────────────────────────────────────
const StatsSection = memo(({ stats }: { stats: EcoStats }) => {
  const trendIcon = stats.weeklyTrend === 'improving' ? '📈' :
    stats.weeklyTrend === 'declining' ? '📉' : '➡️';
  const trendColor = stats.weeklyTrend === 'improving' ? '#22C55E' :
    stats.weeklyTrend === 'declining' ? '#EF4444' : '#94A3B8';

  const totalHours = Math.floor(stats.totalDrivingTimeMs / 3600000);
  const totalMins = Math.floor((stats.totalDrivingTimeMs % 3600000) / 60000);

  return (
    <View style={statsStyles.container}>
      <Text style={statsStyles.sectionTitle}>📊 Lifetime Statistics</Text>

      <View style={statsStyles.grid}>
        <View style={statsStyles.statBox}>
          <Text style={statsStyles.statValue}>{stats.totalTrips}</Text>
          <Text style={statsStyles.statLabel}>Trips</Text>
        </View>
        <View style={statsStyles.statBox}>
          <Text style={statsStyles.statValue}>{stats.totalDistanceKm.toFixed(0)}</Text>
          <Text style={statsStyles.statLabel}>km Driven</Text>
        </View>
        <View style={statsStyles.statBox}>
          <Text style={statsStyles.statValue}>{totalHours}h {totalMins}m</Text>
          <Text style={statsStyles.statLabel}>Drive Time</Text>
        </View>
        <View style={statsStyles.statBox}>
          <Text style={[statsStyles.statValue, { color: '#22C55E' }]}>{stats.bestScore}</Text>
          <Text style={statsStyles.statLabel}>Best Score</Text>
        </View>
      </View>

      {/* Weekly Trend */}
      <View style={statsStyles.trendRow}>
        <Text style={statsStyles.trendLabel}>Weekly Average</Text>
        <View style={statsStyles.trendValueRow}>
          <Text style={[statsStyles.trendValue, { color: trendColor }]}>
            {stats.weeklyAvgScore}
          </Text>
          <Text style={{ fontSize: 16 }}> {trendIcon}</Text>
          <Text style={[statsStyles.trendDirection, { color: trendColor }]}>
            {stats.weeklyTrend}
          </Text>
        </View>
      </View>

      {/* Weekly chart (simple bar chart) */}
      {stats.weeklyScores.length > 0 && (
        <View style={statsStyles.chartContainer}>
          <Text style={statsStyles.chartTitle}>Last 7 Days</Text>
          <View style={statsStyles.chartRow}>
            {stats.weeklyScores.map((day, i) => {
              const barH = Math.max(4, (day.score / 100) * 60);
              const barColor = day.score >= 80 ? '#22C55E' :
                day.score >= 60 ? '#EAB308' : '#EF4444';
              return (
                <View key={i} style={statsStyles.chartBar}>
                  <Text style={statsStyles.chartBarValue}>{day.score}</Text>
                  <View style={[statsStyles.chartBarFill, {
                    height: barH, backgroundColor: barColor,
                  }]} />
                  <Text style={statsStyles.chartBarLabel}>
                    {day.date.split('-').slice(1).join('/')}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* Event Totals */}
      <Text style={[statsStyles.sectionTitle, { marginTop: 16 }]}>⚡ Total Events</Text>
      <View style={statsStyles.eventGrid}>
        <View style={[statsStyles.eventBox, { borderColor: 'rgba(249, 115, 22, 0.3)' }]}>
          <Text style={statsStyles.eventEmoji}>🏎️</Text>
          <Text style={statsStyles.eventCount}>{stats.totalHarshAccel}</Text>
          <Text style={statsStyles.eventLabel}>Hard Accel</Text>
        </View>
        <View style={[statsStyles.eventBox, { borderColor: 'rgba(239, 68, 68, 0.3)' }]}>
          <Text style={statsStyles.eventEmoji}>🛑</Text>
          <Text style={statsStyles.eventCount}>{stats.totalHarshBrake}</Text>
          <Text style={statsStyles.eventLabel}>Hard Brake</Text>
        </View>
        <View style={[statsStyles.eventBox, { borderColor: 'rgba(234, 179, 8, 0.3)' }]}>
          <Text style={statsStyles.eventEmoji}>↩️</Text>
          <Text style={statsStyles.eventCount}>{stats.totalHarshCorner}</Text>
          <Text style={statsStyles.eventLabel}>Sharp Turn</Text>
        </View>
        <View style={[statsStyles.eventBox, { borderColor: 'rgba(239, 68, 68, 0.3)' }]}>
          <Text style={statsStyles.eventEmoji}>🚨</Text>
          <Text style={statsStyles.eventCount}>{stats.totalSpeedingEvents}</Text>
          <Text style={statsStyles.eventLabel}>Speeding</Text>
        </View>
      </View>
    </View>
  );
});

const statsStyles = StyleSheet.create({
  container: { marginTop: 8 },
  sectionTitle: { color: '#F1F5F9', fontSize: 15, fontWeight: '800', marginBottom: 12 },
  grid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10,
  },
  statBox: {
    flex: 1, minWidth: '45%',
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: 10, padding: 12, alignItems: 'center',
  },
  statValue: { color: '#F1F5F9', fontSize: 20, fontWeight: '900' },
  statLabel: { color: '#64748B', fontSize: 11, fontWeight: '600', marginTop: 2 },
  trendRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: 10, padding: 12, marginTop: 10,
  },
  trendLabel: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  trendValueRow: { flexDirection: 'row', alignItems: 'center' },
  trendValue: { fontSize: 22, fontWeight: '900' },
  trendDirection: { fontSize: 12, fontWeight: '700', marginLeft: 4, textTransform: 'capitalize' },
  chartContainer: {
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: 10, padding: 12, marginTop: 10,
  },
  chartTitle: { color: '#94A3B8', fontSize: 12, fontWeight: '700', marginBottom: 10 },
  chartRow: {
    flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end',
    height: 80,
  },
  chartBar: { alignItems: 'center', flex: 1 },
  chartBarValue: { color: '#94A3B8', fontSize: 10, fontWeight: '700', marginBottom: 4 },
  chartBarFill: { width: 16, borderRadius: 4 },
  chartBarLabel: { color: '#475569', fontSize: 9, fontWeight: '600', marginTop: 4 },
  eventGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8,
  },
  eventBox: {
    flex: 1, minWidth: '45%',
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderWidth: 1, borderRadius: 10,
    padding: 10, alignItems: 'center',
  },
  eventEmoji: { fontSize: 22, marginBottom: 4 },
  eventCount: { color: '#F1F5F9', fontSize: 20, fontWeight: '900' },
  eventLabel: { color: '#64748B', fontSize: 10, fontWeight: '600', marginTop: 2 },
});

// ─────────────────────────────────────────────────────────────────────────────
// Trip History Card
// ─────────────────────────────────────────────────────────────────────────────
const TripCard = memo(({ trip }: { trip: EcoTripSummary }) => {
  const durationMin = Math.floor(trip.durationMs / 60000);
  const hours = Math.floor(durationMin / 60);
  const mins = durationMin % 60;
  const timeStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  const scoreColor = trip.score.overall >= 80 ? '#22C55E' :
    trip.score.overall >= 60 ? '#EAB308' : '#EF4444';

  const dateObj = new Date(trip.startTime);
  const dateStr = `${dateObj.getDate().toString().padStart(2, '0')}/${(dateObj.getMonth() + 1).toString().padStart(2, '0')}`;
  const startTime = `${dateObj.getHours().toString().padStart(2, '0')}:${dateObj.getMinutes().toString().padStart(2, '0')}`;

  return (
    <View style={tripStyles.card}>
      <View style={tripStyles.scoreCol}>
        <Text style={[tripStyles.scoreText, { color: scoreColor }]}>{trip.score.overall}</Text>
        <Text style={tripStyles.scoreLabel}>Score</Text>
      </View>
      <View style={tripStyles.infoCol}>
        <Text style={tripStyles.dateText}>{dateStr} at {startTime}</Text>
        <Text style={tripStyles.detailText}>
          {timeStr} • {trip.distanceKm.toFixed(1)} km • Avg {trip.avgSpeedKmh.toFixed(0)} km/h
        </Text>
        <View style={tripStyles.eventRow}>
          {trip.totalHarshBrake > 0 && (
            <Text style={tripStyles.eventBadge}>🛑 {trip.totalHarshBrake}</Text>
          )}
          {trip.totalHarshAccel > 0 && (
            <Text style={tripStyles.eventBadge}>🏎️ {trip.totalHarshAccel}</Text>
          )}
          {trip.totalHarshCorner > 0 && (
            <Text style={tripStyles.eventBadge}>↩️ {trip.totalHarshCorner}</Text>
          )}
          {trip.totalHarshBrake === 0 && trip.totalHarshAccel === 0 && trip.totalHarshCorner === 0 && (
            <Text style={tripStyles.cleanBadge}>✨ Clean trip!</Text>
          )}
        </View>
      </View>
    </View>
  );
});

const tripStyles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: 12, padding: 12, marginBottom: 8,
  },
  scoreCol: { alignItems: 'center', marginRight: 14, width: 50 },
  scoreText: { fontSize: 24, fontWeight: '900' },
  scoreLabel: { color: '#64748B', fontSize: 10, fontWeight: '600' },
  infoCol: { flex: 1 },
  dateText: { color: '#CBD5E1', fontSize: 13, fontWeight: '700' },
  detailText: { color: '#64748B', fontSize: 11, marginTop: 2 },
  eventRow: { flexDirection: 'row', marginTop: 4, gap: 8 },
  eventBadge: { color: '#94A3B8', fontSize: 11 },
  cleanBadge: { color: '#22C55E', fontSize: 11, fontWeight: '600' },
});

// ─────────────────────────────────────────────────────────────────────────────
// Main Eco Driving Screen (Full modal)
// ─────────────────────────────────────────────────────────────────────────────
interface EcoDrivingScreenProps {
  visible: boolean;
  onClose: () => void;
  isMonitoring: boolean;
  currentScore: EcoScoreBreakdown;
  events: DrivingEvent[];
  tripSummary: EcoTripSummary | null;
  ecoStats: EcoStats | null;
  tripHistory: EcoTripSummary[];
  currentGForce: { x: number; y: number; z: number };
  isHarshEvent: boolean;
  lastEventType: string | null;
  onStartMonitoring: () => void;
  onStopMonitoring: () => void;
}

export const EcoDrivingScreen = memo(({
  visible,
  onClose,
  isMonitoring,
  currentScore,
  events,
  tripSummary,
  ecoStats,
  tripHistory,
  currentGForce,
  isHarshEvent,
  lastEventType,
  onStartMonitoring,
  onStopMonitoring,
}: EcoDrivingScreenProps) => {
  if (!visible) return null;

  const recentEvents = events.slice(-20).reverse();

  return (
    <Modal visible={true} transparent animationType="slide" onRequestClose={onClose}>
      <View style={screenStyles.overlay}>
        <View style={screenStyles.panel}>
          {/* Header */}
          <View style={screenStyles.header}>
            <View>
              <Text style={screenStyles.headerTitle}>🌿 Eco Driving Monitor</Text>
              <Text style={screenStyles.headerSubtitle}>
                {isMonitoring ? 'Monitoring driving behaviour...' : 'Driving behaviour analysis'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={screenStyles.closeButton}>
              <Text style={screenStyles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={screenStyles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* ── Live Monitoring Section ── */}
            {isMonitoring && (
              <>
                {/* Overall Score Ring */}
                <View style={screenStyles.scoreSection}>
                  <ScoreRing score={currentScore.overall} size={130} label="Overall" />
                </View>

                {/* Score Breakdown */}
                <View style={screenStyles.section}>
                  <Text style={screenStyles.sectionTitle}>Score Breakdown</Text>
                  <ScoreBar label="Acceleration" score={currentScore.acceleration} icon="🏎️" />
                  <ScoreBar label="Braking" score={currentScore.braking} icon="🛑" />
                  <ScoreBar label="Cornering" score={currentScore.cornering} icon="↩️" />
                  <ScoreBar label="Speed Efficiency" score={currentScore.speed} icon="⏱️" />
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, paddingHorizontal: 4 }}>
                    <Text style={{ color: '#64748B', fontSize: 12 }}>🅿️ Idle time: info only (not scored — engine state unknown)</Text>
                  </View>
                </View>

                {/* G-Force Live */}
                <View style={screenStyles.section}>
                  <GForceLive gForce={currentGForce} isHarsh={isHarshEvent} />
                </View>

                {/* Live Events Feed */}
                {recentEvents.length > 0 && (
                  <View style={screenStyles.section}>
                    <Text style={screenStyles.sectionTitle}>
                      Recent Events ({events.length} total)
                    </Text>
                    {recentEvents.slice(0, 5).map((event) => (
                      <EventCard key={event.id} event={event} />
                    ))}
                  </View>
                )}

                {/* Stop Button */}
                <TouchableOpacity
                  style={screenStyles.stopButton}
                  onPress={() => {
                    Alert.alert(
                      'Stop Monitoring',
                      'Stop eco driving monitoring and save trip summary?',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Stop & Save', onPress: onStopMonitoring },
                      ]
                    );
                  }}
                >
                  <Text style={screenStyles.stopButtonText}>⏹ Stop Monitoring</Text>
                </TouchableOpacity>
              </>
            )}

            {/* ── Not Monitoring — Show Trip Summary or Stats ── */}
            {!isMonitoring && (
              <>
                {/* Last Trip Summary */}
                {tripSummary && (
                  <View style={screenStyles.section}>
                    <Text style={screenStyles.sectionTitle}>🏁 Last Trip Summary</Text>
                    <View style={screenStyles.tripSummaryHeader}>
                      <ScoreRing score={tripSummary.score.overall} size={100} label="Trip Score" />
                      <View style={screenStyles.tripSummaryInfo}>
                        <Text style={screenStyles.tripStatText}>
                          📏 {tripSummary.distanceKm.toFixed(1)} km
                        </Text>
                        <Text style={screenStyles.tripStatText}>
                          ⏱️ {Math.floor(tripSummary.durationMs / 60000)} min
                        </Text>
                        <Text style={screenStyles.tripStatText}>
                          🔝 Max {tripSummary.maxSpeedKmh.toFixed(0)} km/h
                        </Text>
                        <Text style={screenStyles.tripStatText}>
                          📊 Avg {tripSummary.avgSpeedKmh.toFixed(0)} km/h
                        </Text>
                      </View>
                    </View>

                    {/* Score Breakdown */}
                    <View style={{ marginTop: 14 }}>
                      <ScoreBar label="Acceleration" score={tripSummary.score.acceleration} icon="🏎️" />
                      <ScoreBar label="Braking" score={tripSummary.score.braking} icon="🛑" />
                      <ScoreBar label="Cornering" score={tripSummary.score.cornering} icon="↩️" />
                      <ScoreBar label="Speed Efficiency" score={tripSummary.score.speed} icon="⏱️" />
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, paddingHorizontal: 4 }}>
                        <Text style={{ color: '#64748B', fontSize: 12 }}>🅿️ Stationary time: {Math.floor(tripSummary.totalIdleTimeMs / 60000)} min (info only)</Text>
                      </View>
                    </View>

                    {/* Events from this trip */}
                    {tripSummary.events.length > 0 && (
                      <View style={{ marginTop: 12 }}>
                        <Text style={screenStyles.subsectionTitle}>
                          Events ({tripSummary.events.length})
                        </Text>
                        {tripSummary.events.slice(0, 10).map((event) => (
                          <EventCard key={event.id} event={event} />
                        ))}
                      </View>
                    )}
                  </View>
                )}

                {/* Statistics */}
                {ecoStats && (
                  <View style={screenStyles.section}>
                    <StatsSection stats={ecoStats} />
                  </View>
                )}

                {/* Trip History */}
                {tripHistory.length > 0 && (
                  <View style={screenStyles.section}>
                    <Text style={screenStyles.sectionTitle}>📋 Trip History</Text>
                    {tripHistory.slice(0, 10).map((trip) => (
                      <TripCard key={trip.id} trip={trip} />
                    ))}
                  </View>
                )}

                {/* No data yet */}
                {!tripSummary && !ecoStats && tripHistory.length === 0 && (
                  <View style={screenStyles.emptyState}>
                    <Text style={screenStyles.emptyIcon}>🌿</Text>
                    <Text style={screenStyles.emptyTitle}>No Driving Data Yet</Text>
                    <Text style={screenStyles.emptyText}>
                      Start monitoring to track your driving behaviour.{'\n'}
                      The app uses your phone's accelerometer and GPS{'\n'}
                      to detect harsh braking, acceleration, cornering,{'\n'}
                      speed efficiency, and idling.
                    </Text>
                  </View>
                )}

                {/* Start Button */}
                <TouchableOpacity
                  style={screenStyles.startButton}
                  onPress={onStartMonitoring}
                >
                  <Text style={screenStyles.startButtonText}>🌿 Start Eco Monitoring</Text>
                </TouchableOpacity>

                {/* Info Card */}
                <View style={screenStyles.infoCard}>
                  <Text style={screenStyles.infoTitle}>What's Monitored?</Text>
                  <Text style={screenStyles.infoItem}>📱 Accelerometer — detects harsh braking, acceleration & cornering forces</Text>
                  <Text style={screenStyles.infoItem}>📍 GPS Speed — tracks speed consistency and eco-efficient driving range</Text>
                  <Text style={screenStyles.infoItem}>⏰ Stationary Time — tracked for info only, not scored (engine state cannot be detected by phone)</Text>
                  <Text style={screenStyles.infoItem}>🎯 Scoring — 5 categories weighted for overall eco driving score</Text>
                  <Text style={screenStyles.infoItem}>📊 History — tracks trends over days/weeks to show improvement</Text>
                </View>
              </>
            )}

            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Eco Mini Badge (optional small indicator on map)
// ─────────────────────────────────────────────────────────────────────────────
interface EcoMiniBadgeProps {
  isMonitoring: boolean;
  score: number;
  isHarshEvent: boolean;
  onPress: () => void;
}

export const EcoMiniBadge = memo(({ isMonitoring, score, isHarshEvent, onPress }: EcoMiniBadgeProps) => {
  if (!isMonitoring) return null;

  const color = score >= 80 ? '#22C55E' : score >= 60 ? '#EAB308' : '#EF4444';

  return (
    <TouchableOpacity
      style={[badgeStyles.container, isHarshEvent && { borderColor: '#EF4444' }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={badgeStyles.emoji}>🌿</Text>
      <Text style={[badgeStyles.score, { color }]}>{score}</Text>
    </TouchableOpacity>
  );
});

const badgeStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 6,
    right: 16,
    zIndex: 1000,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(100, 116, 139, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  emoji: { fontSize: 14 },
  score: { fontSize: 14, fontWeight: '900' },
});

// ─── Main Screen Styles ───
const screenStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  panel: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.98)',
    marginTop: 30,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(100, 116, 139, 0.15)',
  },
  headerTitle: { color: '#F1F5F9', fontSize: 18, fontWeight: '900' },
  headerSubtitle: { color: '#64748B', fontSize: 12, fontWeight: '600', marginTop: 2 },
  closeButton: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(100, 116, 139, 0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  closeText: { color: '#94A3B8', fontSize: 18, fontWeight: '700' },
  scrollContent: { flex: 1, paddingHorizontal: 20 },
  scoreSection: { alignItems: 'center', paddingVertical: 20 },
  section: {
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderRadius: 16, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: 'rgba(100, 116, 139, 0.1)',
  },
  sectionTitle: { color: '#F1F5F9', fontSize: 15, fontWeight: '800', marginBottom: 12 },
  subsectionTitle: { color: '#CBD5E1', fontSize: 13, fontWeight: '700', marginBottom: 8 },
  tripSummaryHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 20,
  },
  tripSummaryInfo: { flex: 1 },
  tripStatText: { color: '#CBD5E1', fontSize: 13, fontWeight: '600', marginBottom: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { color: '#F1F5F9', fontSize: 18, fontWeight: '800', marginBottom: 8 },
  emptyText: { color: '#64748B', fontSize: 13, textAlign: 'center', lineHeight: 20 },
  startButton: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.4)',
    borderRadius: 14, paddingVertical: 16, alignItems: 'center',
    marginBottom: 14,
  },
  startButtonText: { color: '#4ADE80', fontSize: 16, fontWeight: '800' },
  stopButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 14, paddingVertical: 16, alignItems: 'center',
    marginTop: 8, marginBottom: 14,
  },
  stopButtonText: { color: '#FCA5A5', fontSize: 15, fontWeight: '800' },
  infoCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderRadius: 14, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: 'rgba(100, 116, 139, 0.1)',
  },
  infoTitle: { color: '#CBD5E1', fontSize: 14, fontWeight: '800', marginBottom: 10 },
  infoItem: { color: '#64748B', fontSize: 12, lineHeight: 20, marginBottom: 4 },
});
