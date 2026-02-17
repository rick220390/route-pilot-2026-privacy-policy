import React, { memo, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { formatTime, formatTimeShort } from '../hooks/useDriverCompliance';
import type { RestStopSuggestion, DriverActivityState } from '../hooks/useDriverCompliance';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ─── Max limits for progress bars ───
const MAX_CONTINUOUS_MS = 4.5 * 60 * 60 * 1000;
const MAX_DAILY_MS_DEFAULT = 9 * 60 * 60 * 1000;
const MAX_DAILY_MS_EXTENDED = 10 * 60 * 60 * 1000;
const BREAK_REQUIRED_MS = 45 * 60 * 1000;

// ─────────────────────────────────────────────────────────────────────────────
// Compliance Mini Bar  (always visible at top when shift is active)
// ─────────────────────────────────────────────────────────────────────────────
interface ComplianceMiniBarProps {
  shiftActive: boolean;
  activityState: DriverActivityState;
  continuousDrivingMs: number;
  dailyDrivingMs: number;
  timeUntilBreakRequired: number;
  warningLevel: 'none' | 'info' | 'warning' | 'urgent' | 'violation';
  warningMessage: string;
  currentBreakMs: number;
  onPress: () => void;
}

export const ComplianceMiniBar = memo(({
  shiftActive,
  activityState,
  continuousDrivingMs,
  dailyDrivingMs,
  timeUntilBreakRequired,
  warningLevel,
  warningMessage,
  currentBreakMs,
  onPress,
}: ComplianceMiniBarProps) => {
  if (!shiftActive) return null;

  const progress = Math.min(1, continuousDrivingMs / MAX_CONTINUOUS_MS);
  const isOnBreak = activityState === 'on_break';
  const isStopped = activityState === 'stopped';

  const statusLabel = useMemo(() => {
    if (isOnBreak) return '⏸ BREAK';
    if (isStopped) return '⏹ STOPPED';
    return '🚛 DRIVING';
  }, [isOnBreak, isStopped]);

  const barColor = useMemo(() => {
    if (warningLevel === 'violation') return '#EF4444';
    if (warningLevel === 'urgent') return '#F97316';
    if (warningLevel === 'warning') return '#EAB308';
    if (isOnBreak) return '#22C55E';
    if (isStopped) return '#94A3B8';
    return '#3B82F6';
  }, [warningLevel, isOnBreak, isStopped]);

  const bgColor = useMemo(() => {
    if (warningLevel === 'violation') return 'rgba(239, 68, 68, 0.15)';
    if (warningLevel === 'urgent') return 'rgba(249, 115, 22, 0.15)';
    if (warningLevel === 'warning') return 'rgba(234, 179, 8, 0.12)';
    return 'rgba(15, 23, 42, 0.9)';
  }, [warningLevel]);

  return (
    <TouchableOpacity
      style={[miniStyles.container, { backgroundColor: bgColor, borderColor: barColor }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={miniStyles.row}>
        {/* Left: Status indicator */}
        <View style={miniStyles.leftSection}>
          <View style={[miniStyles.statusDot, { backgroundColor: barColor }]} />
          <Text style={miniStyles.statusLabel}>
            {statusLabel}
          </Text>
        </View>

        {/* Center: Time info */}
        <View style={miniStyles.centerSection}>
          {isOnBreak ? (
            <Text style={miniStyles.timeText}>
              Break: {formatTime(currentBreakMs)}
              {currentBreakMs < BREAK_REQUIRED_MS && (
                <Text style={{ color: '#94A3B8' }}> / 45m</Text>
              )}
            </Text>
          ) : (
            <Text style={miniStyles.timeText}>
              {formatTimeShort(continuousDrivingMs)}
              <Text style={{ color: '#94A3B8', fontSize: 11 }}> / 4:30</Text>
              {'  '}
              <Text style={{ color: '#64748B', fontSize: 11 }}>
                Today: {formatTimeShort(dailyDrivingMs)}
              </Text>
            </Text>
          )}
        </View>

        {/* Right: Time remaining */}
        <View style={miniStyles.rightSection}>
          {!isOnBreak && timeUntilBreakRequired < 60 * 60 * 1000 && (
            <Text style={[miniStyles.countdown, { color: barColor }]}>
              {Math.ceil(timeUntilBreakRequired / 60000)}m
            </Text>
          )}
          <Text style={miniStyles.expandIcon}>▼</Text>
        </View>
      </View>

      {/* Progress bar */}
      <View style={miniStyles.progressTrack}>
        <View
          style={[miniStyles.progressFill, { width: `${progress * 100}%`, backgroundColor: barColor }]}
        />
      </View>

      {/* Warning message */}
      {warningMessage && warningLevel !== 'none' && warningLevel !== 'info' && (
        <Text style={[miniStyles.warningText, { color: barColor }]} numberOfLines={1}>
          {warningMessage}
        </Text>
      )}
    </TouchableOpacity>
  );
});

const miniStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 6,
    left: 12,
    right: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    zIndex: 1000,
    elevation: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 0,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusLabel: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  centerSection: {
    flex: 1,
    alignItems: 'center',
  },
  timeText: {
    color: '#F1F5F9',
    fontSize: 14,
    fontWeight: '600',
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countdown: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  expandIcon: {
    color: '#64748B',
    fontSize: 10,
  },
  progressTrack: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  warningText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 5,
    textAlign: 'center',
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Compliance Detail Panel (full screen modal with all legal info)
// ─────────────────────────────────────────────────────────────────────────────
interface ComplianceDetailPanelProps {
  visible: boolean;
  onClose: () => void;
  shiftActive: boolean;
  shiftStartTime: number | null;
  activityState: DriverActivityState;
  continuousDrivingMs: number;
  dailyDrivingMs: number;
  weeklyDrivingMs: number;
  biweeklyDrivingMs: number;
  currentBreakMs: number;
  accumulatedBreakMs: number;
  timeUntilBreakRequired: number;
  timeUntilDailyLimit: number;
  warningLevel: string;
  warningMessage: string;
  suggestedRestStop: RestStopSuggestion | null;
  nearbyRestStops: RestStopSuggestion[];
  onEndShift: () => void;
  onLogBreak: (minutes: number) => void;
  onSearchRestStops: () => void;
  onNavigateToStop: (stop: RestStopSuggestion) => void;
}

export const ComplianceDetailPanel = memo(({
  visible,
  onClose,
  shiftActive,
  shiftStartTime,
  activityState,
  continuousDrivingMs,
  dailyDrivingMs,
  weeklyDrivingMs,
  biweeklyDrivingMs,
  currentBreakMs,
  accumulatedBreakMs,
  timeUntilBreakRequired,
  timeUntilDailyLimit,
  warningLevel,
  warningMessage,
  suggestedRestStop,
  nearbyRestStops,
  onEndShift,
  onLogBreak,
  onSearchRestStops,
  onNavigateToStop,
}: ComplianceDetailPanelProps) => {
  if (!visible) return null;

  const shiftDurationMs = shiftStartTime ? Date.now() - shiftStartTime : 0;
  const isOnBreak = activityState === 'on_break';
  const isStopped = activityState === 'stopped';

  const statusInfo = useMemo(() => {
    if (isOnBreak) return { label: '⏸ ON BREAK', color: '#4ADE80', bg: 'rgba(34, 197, 94, 0.2)' };
    if (isStopped) return { label: '⏹ STOPPED', color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.2)' };
    return { label: '🚛 DRIVING', color: '#60A5FA', bg: 'rgba(59, 130, 246, 0.2)' };
  }, [isOnBreak, isStopped]);

  return (
    <Modal visible={true} transparent animationType="slide" onRequestClose={onClose}>
      <View style={detailStyles.overlay}>
        <View style={detailStyles.panel}>
          {/* Header */}
          <View style={detailStyles.header}>
            <View>
              <Text style={detailStyles.headerTitle}>🛡️ EU 561/2006 Compliance</Text>
              <Text style={detailStyles.headerSubtitle}>Driver Hours & Rest Monitoring</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={detailStyles.closeButton}>
              <Text style={detailStyles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={detailStyles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Warning Banner */}
            {warningMessage && warningLevel !== 'none' && (
              <View style={[detailStyles.warningBanner, {
                backgroundColor: warningLevel === 'violation' ? 'rgba(239, 68, 68, 0.2)' :
                  warningLevel === 'urgent' ? 'rgba(249, 115, 22, 0.2)' :
                  warningLevel === 'warning' ? 'rgba(234, 179, 8, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                borderColor: warningLevel === 'violation' ? '#EF4444' :
                  warningLevel === 'urgent' ? '#F97316' :
                  warningLevel === 'warning' ? '#EAB308' : '#3B82F6',
              }]}>
                <Text style={[detailStyles.warningBannerText, {
                  color: warningLevel === 'violation' ? '#FCA5A5' :
                    warningLevel === 'urgent' ? '#FDBA74' :
                    warningLevel === 'warning' ? '#FDE047' : '#93C5FD',
                }]}>{warningMessage}</Text>
              </View>
            )}

            {/* Current Status */}
            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Current Status</Text>
              <View style={detailStyles.statusRow}>
                <View style={[detailStyles.statusBadge, {
                  backgroundColor: statusInfo.bg,
                }]}>
                  <Text style={[detailStyles.statusBadgeText, {
                    color: statusInfo.color,
                  }]}>
                    {statusInfo.label}
                  </Text>
                </View>
                <Text style={detailStyles.shiftTime}>
                  Shift: {formatTime(shiftDurationMs)}
                </Text>
              </View>
            </View>

            {/* Driving Times */}
            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Driving Times</Text>

              {/* Continuous Driving */}
              <ProgressRow
                label="Continuous Driving"
                current={continuousDrivingMs}
                max={MAX_CONTINUOUS_MS}
                color="#3B82F6"
                warningAt={0.75}
              />

              {/* Daily Driving */}
              <ProgressRow
                label="Daily Driving"
                current={dailyDrivingMs}
                max={MAX_DAILY_MS_DEFAULT}
                color="#8B5CF6"
                warningAt={0.8}
                extendedMax={MAX_DAILY_MS_EXTENDED}
              />

              {/* Weekly Driving */}
              <ProgressRow
                label="Weekly Driving"
                current={weeklyDrivingMs}
                max={56 * 60 * 60 * 1000}
                color="#06B6D4"
                warningAt={0.85}
              />

              {/* Bi-weekly Driving */}
              <ProgressRow
                label="Bi-weekly (Fortnight)"
                current={biweeklyDrivingMs}
                max={90 * 60 * 60 * 1000}
                color="#14B8A6"
                warningAt={0.85}
              />
            </View>

            {/* Break Status */}
            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Break Status</Text>

              {isOnBreak ? (
                <View>
                  <ProgressRow
                    label="Current Break"
                    current={currentBreakMs}
                    max={BREAK_REQUIRED_MS}
                    color="#22C55E"
                    warningAt={2} // Never warn on breaks (good thing!)
                    invert
                  />
                  {currentBreakMs >= BREAK_REQUIRED_MS && (
                    <Text style={detailStyles.breakCompleteText}>
                      ✅ Break requirement fulfilled! Ready to drive.
                    </Text>
                  )}
                </View>
              ) : (
                <View>
                  <View style={detailStyles.infoRow}>
                    <Text style={detailStyles.infoLabel}>Break required in</Text>
                    <Text style={[detailStyles.infoValue, {
                      color: timeUntilBreakRequired < 15 * 60 * 1000 ? '#EF4444' :
                        timeUntilBreakRequired < 30 * 60 * 1000 ? '#F97316' : '#22C55E',
                    }]}>
                      {formatTime(timeUntilBreakRequired)}
                    </Text>
                  </View>
                  <View style={detailStyles.infoRow}>
                    <Text style={detailStyles.infoLabel}>Daily limit in</Text>
                    <Text style={[detailStyles.infoValue, {
                      color: timeUntilDailyLimit < 60 * 60 * 1000 ? '#F97316' : '#22C55E',
                    }]}>
                      {formatTime(timeUntilDailyLimit)}
                    </Text>
                  </View>
                  {accumulatedBreakMs > 0 && (
                    <View style={detailStyles.infoRow}>
                      <Text style={detailStyles.infoLabel}>Split break accumulated</Text>
                      <Text style={detailStyles.infoValue}>{formatTime(accumulatedBreakMs)} / 45m</Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Suggested Rest Stop */}
            {suggestedRestStop && (
              <View style={detailStyles.section}>
                <Text style={detailStyles.sectionTitle}>💡 Suggested Rest Stop</Text>
                <TouchableOpacity
                  style={[detailStyles.restStopCard, {
                    borderColor: suggestedRestStop.urgency === 'urgent' ? '#F97316' : '#3B82F6',
                  }]}
                  onPress={() => onNavigateToStop(suggestedRestStop)}
                >
                  <Text style={detailStyles.restStopName}>{suggestedRestStop.name}</Text>
                  <Text style={detailStyles.restStopInfo}>
                    📍 {suggestedRestStop.distanceKm} km  •  ⏱ {suggestedRestStop.etaMinutes} min
                  </Text>
                  <Text style={detailStyles.restStopReason}>{suggestedRestStop.reason}</Text>
                  <View style={detailStyles.navigateButton}>
                    <Text style={detailStyles.navigateText}>Navigate Here →</Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}

            {/* Nearby Rest Stops */}
            {nearbyRestStops.length > 0 && (
              <View style={detailStyles.section}>
                <Text style={detailStyles.sectionTitle}>Nearby Rest Stops</Text>
                {nearbyRestStops.slice(0, 5).map((stop, idx) => (
                  <TouchableOpacity
                    key={`${stop.latitude}-${stop.longitude}-${idx}`}
                    style={detailStyles.restStopListItem}
                    onPress={() => onNavigateToStop(stop)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={detailStyles.restStopListName}>{stop.name}</Text>
                      <Text style={detailStyles.restStopListInfo}>
                        {stop.distanceKm} km  •  ~{stop.etaMinutes} min
                      </Text>
                    </View>
                    <Text style={detailStyles.restStopListArrow}>→</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={detailStyles.searchMoreButton} onPress={onSearchRestStops}>
                  <Text style={detailStyles.searchMoreText}>🔍 Search for more rest stops</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* EU Regulation Reference */}
            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>📋 EU 561/2006 Rules</Text>
              <View style={detailStyles.rulesList}>
                <RuleRow rule="Max continuous driving" value="4h 30m" sub="then 45 min break" />
                <RuleRow rule="Break can be split" value="15m + 30m" sub="in that order" />
                <RuleRow rule="Max daily driving" value="9h" sub="extendable to 10h twice/week" />
                <RuleRow rule="Max weekly driving" value="56h" sub="" />
                <RuleRow rule="Max bi-weekly driving" value="90h" sub="across 2 consecutive weeks" />
                <RuleRow rule="Min daily rest" value="11h" sub="reducible to 9h, 3x/week" />
                <RuleRow rule="Min weekly rest" value="45h" sub="reducible to 24h every other week" />
              </View>
            </View>

            {/* Actions */}
            <View style={[detailStyles.section, { marginBottom: 30 }]}>
              <Text style={detailStyles.sectionTitle}>Actions</Text>
              <View style={detailStyles.actionRow}>
                <TouchableOpacity style={detailStyles.actionButton} onPress={() => onLogBreak(15)}>
                  <Text style={detailStyles.actionButtonText}>Log 15m Break</Text>
                </TouchableOpacity>
                <TouchableOpacity style={detailStyles.actionButton} onPress={() => onLogBreak(30)}>
                  <Text style={detailStyles.actionButtonText}>Log 30m Break</Text>
                </TouchableOpacity>
                <TouchableOpacity style={detailStyles.actionButton} onPress={() => onLogBreak(45)}>
                  <Text style={detailStyles.actionButtonText}>Log 45m Break</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={detailStyles.endShiftButton} onPress={onEndShift}>
                <Text style={detailStyles.endShiftText}>🔴 End Shift</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

// ─── Progress Row Sub-component ───
const ProgressRow = memo(({ label, current, max, color, warningAt, extendedMax, invert }: {
  label: string;
  current: number;
  max: number;
  color: string;
  warningAt: number;
  extendedMax?: number;
  invert?: boolean;
}) => {
  const progress = Math.min(1, current / max);
  const isWarning = invert ? false : progress >= warningAt;
  const isOver = progress >= 1;
  const displayColor = isOver ? '#EF4444' : isWarning ? '#EAB308' : color;

  return (
    <View style={detailStyles.progressRow}>
      <View style={detailStyles.progressHeader}>
        <Text style={detailStyles.progressLabel}>{label}</Text>
        <Text style={[detailStyles.progressValue, { color: displayColor }]}>
          {formatTime(current)}
          <Text style={{ color: '#64748B' }}> / {formatTime(max)}</Text>
          {extendedMax && <Text style={{ color: '#475569', fontSize: 10 }}> (ext: {formatTime(extendedMax)})</Text>}
        </Text>
      </View>
      <View style={detailStyles.progressBarTrack}>
        <View style={[detailStyles.progressBarFill, {
          width: `${Math.min(100, progress * 100)}%`,
          backgroundColor: displayColor,
        }]} />
        {extendedMax && (
          <View style={[detailStyles.extendedMarker, { left: `${(max / extendedMax) * 100}%` }]} />
        )}
      </View>
    </View>
  );
});

// ─── Rule Row Sub-component ───
const RuleRow = memo(({ rule, value, sub }: { rule: string; value: string; sub: string }) => (
  <View style={detailStyles.ruleRow}>
    <Text style={detailStyles.ruleLabel}>{rule}</Text>
    <View style={{ alignItems: 'flex-end' }}>
      <Text style={detailStyles.ruleValue}>{value}</Text>
      {sub ? <Text style={detailStyles.ruleSub}>{sub}</Text> : null}
    </View>
  </View>
));

// ─── Detail Panel Styles ───
const detailStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  panel: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    minHeight: '60%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  headerTitle: {
    color: '#F1F5F9',
    fontSize: 20,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    color: '#94A3B8',
    fontSize: 18,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  warningBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  warningBannerText: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  section: {
    marginTop: 22,
  },
  sectionTitle: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  shiftTime: {
    color: '#94A3B8',
    fontSize: 13,
  },
  progressRow: {
    marginBottom: 14,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  progressValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  extendedMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  breakCompleteText: {
    color: '#4ADE80',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  infoLabel: {
    color: '#94A3B8',
    fontSize: 13,
  },
  infoValue: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '700',
  },
  restStopCard: {
    backgroundColor: 'rgba(59, 130, 246, 0.08)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  restStopName: {
    color: '#F1F5F9',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  restStopInfo: {
    color: '#94A3B8',
    fontSize: 13,
    marginBottom: 6,
  },
  restStopReason: {
    color: '#CBD5E1',
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 10,
  },
  navigateButton: {
    backgroundColor: '#3B82F6',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  navigateText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  restStopListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  restStopListName: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  restStopListInfo: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  restStopListArrow: {
    color: '#3B82F6',
    fontSize: 18,
    fontWeight: '700',
    marginLeft: 10,
  },
  searchMoreButton: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  searchMoreText: {
    color: '#3B82F6',
    fontSize: 13,
    fontWeight: '600',
  },
  rulesList: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 12,
    padding: 12,
  },
  ruleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  ruleLabel: {
    color: '#94A3B8',
    fontSize: 12,
    flex: 1,
  },
  ruleValue: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  ruleSub: {
    color: '#475569',
    fontSize: 10,
    marginTop: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  actionButton: {
    flex: 1,
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '700',
  },
  endShiftButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  endShiftText: {
    color: '#FCA5A5',
    fontSize: 15,
    fontWeight: '800',
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// "Still Driving?" Prompt  (appears when driver stopped and state is ambiguous)
// ─────────────────────────────────────────────────────────────────────────────
interface StillDrivingPromptProps {
  visible: boolean;
  onStillDriving: () => void;
  onOnBreak: () => void;
}

export const StillDrivingPrompt = memo(({ visible, onStillDriving, onOnBreak }: StillDrivingPromptProps) => {
  if (!visible) return null;

  return (
    <View style={promptStyles.container}>
      <View style={promptStyles.card}>
        <Text style={promptStyles.icon}>🚏</Text>
        <Text style={promptStyles.title}>Are you still driving?</Text>
        <Text style={promptStyles.subtitle}>
          You've been stopped. Is this traffic/a bus stop, or are you taking a break?
        </Text>
        <View style={promptStyles.buttonRow}>
          <TouchableOpacity
            style={[promptStyles.button, promptStyles.trafficButton]}
            onPress={onStillDriving}
          >
            <Text style={promptStyles.trafficButtonText}>🚦 Traffic / Bus Stop</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[promptStyles.button, promptStyles.breakButton]}
            onPress={onOnBreak}
          >
            <Text style={promptStyles.breakButtonText}>☕ On Break</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
});

const promptStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 120,
    left: 16,
    right: 16,
    zIndex: 1002,
    elevation: 12,
  },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.5)',
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  icon: {
    fontSize: 32,
    marginBottom: 8,
  },
  title: {
    color: '#F1F5F9',
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 18,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  trafficButton: {
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
  },
  trafficButtonText: {
    color: '#60A5FA',
    fontSize: 13,
    fontWeight: '700',
  },
  breakButton: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  breakButtonText: {
    color: '#4ADE80',
    fontSize: 13,
    fontWeight: '700',
  },
});
