import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVITY_PROFILES } from '../constants/energyProfiles';
import { colors, radius, spacing } from '../constants/theme';
import type { ActivityId } from '../types';

// Icon for each activity (UI only, so it lives here rather than in the model config).
export const ACTIVITY_ICONS: Record<ActivityId, keyof typeof Ionicons.glyphMap> = {
  navigation: 'navigate',
  camera: 'camera',
  video_recording: 'videocam',
  gaming: 'game-controller',
  video_streaming: 'play-circle',
  social_media: 'chatbubbles',
  voice_call: 'call',
  music: 'musical-notes',
  web_browsing: 'globe',
  standby: 'moon',
};

const ACTIVITY_ORDER = Object.keys(ACTIVITY_PROFILES) as ActivityId[];

// Grid of chips; tapping one adds that activity to the end of the plan.
export default function ActivityPicker({ onAdd }: { onAdd: (activityId: ActivityId) => void }) {
  return (
    <View style={styles.grid}>
      {ACTIVITY_ORDER.map((activityId) => (
        <Pressable
          key={activityId}
          onPress={() => onAdd(activityId)}
          style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
          accessibilityLabel={`Add ${ACTIVITY_PROFILES[activityId].label}`}
        >
          <Ionicons name={ACTIVITY_ICONS[activityId]} size={16} color={colors.accent} />
          <Text style={styles.chipText}>{ACTIVITY_PROFILES[activityId].label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipPressed: { backgroundColor: colors.accentMuted, borderColor: colors.accent },
  chipText: { color: colors.textPrimary, fontSize: 13, fontWeight: '500' },
});