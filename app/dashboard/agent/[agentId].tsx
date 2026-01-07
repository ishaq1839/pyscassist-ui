import { useEffect } from 'react';
import {
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchAgentDetail } from '@/store/thunks/agentThunks';
import { clearError, clearAgent } from '@/store/slices/agentSlice';

export default function AgentDetailScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { currentAgent, isLoading, error } = useAppSelector((state) => state.agent);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const cardBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );

  useEffect(() => {
    if (agentId) {
      dispatch(fetchAgentDetail(agentId));
    }

    return () => {
      // Clear agent when leaving screen
      dispatch(clearAgent());
    };
  }, [agentId, dispatch]);

  const onRefresh = () => {
    if (agentId) {
      dispatch(clearError());
      dispatch(fetchAgentDetail(agentId));
    }
  };

  if (isLoading && !currentAgent) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading agent...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  if (!currentAgent) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={textColor} />
          </TouchableOpacity>
          <ThemedText type="title" style={styles.title}>
            Agent Details
          </ThemedText>
          <ThemedView style={styles.headerSpacer} />
        </ThemedView>
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText}>
            {error || 'Agent not found'}
          </ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
      {/* Header */}
      <ThemedView style={[styles.header, { borderBottomColor: borderColor }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={textColor} />
        </TouchableOpacity>
        <ThemedText type="title" style={[styles.title, { color: textColor }]}>
          {currentAgent.name}
        </ThemedText>
        <ThemedView style={styles.headerSpacer} />
      </ThemedView>

      {error && (
        <ThemedView style={styles.errorBanner}>
          <ThemedText style={styles.errorBannerText}>{error}</ThemedText>
        </ThemedView>
      )}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={onRefresh} />
        }>
        {/* Basic Info */}
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Basic Information
          </ThemedText>
          <ThemedView style={[styles.card, { borderColor, backgroundColor: cardBackgroundColor }]}>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Name:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {currentAgent.name}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Status:</ThemedText>
              <ThemedView style={[styles.statusBadge, { backgroundColor: currentAgent.status === 'active' ? '#4CAF50' : '#FF9800' }]}>
                <ThemedText style={styles.statusText}>{currentAgent.status}</ThemedText>
              </ThemedView>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Persona Type:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {currentAgent.personaType}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Known Users:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {currentAgent.knownUsersCount}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Known Agents:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {currentAgent.knownAgentsCount}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>

        {/* Persona */}
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Persona
          </ThemedText>
          <ThemedView style={[styles.card, { borderColor, backgroundColor: cardBackgroundColor }]}>
            <ThemedText style={[styles.personaText, { color: textColor }]}>
              {currentAgent.persona}
            </ThemedText>
          </ThemedView>
        </ThemedView>

        {/* Self Profile */}
        {currentAgent.selfProfile && (
          <ThemedView style={styles.section}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Profile
            </ThemedText>
            <ThemedView style={[styles.card, { borderColor, backgroundColor: cardBackgroundColor }]}>
              {/* Likes */}
              {currentAgent.selfProfile.likes && currentAgent.selfProfile.likes.length > 0 && (
                <ThemedView style={styles.profileSection}>
                  <ThemedText style={styles.profileLabel}>Likes:</ThemedText>
                  <ThemedView style={styles.tagsContainer}>
                    {currentAgent.selfProfile.likes.map((like, index) => (
                      <ThemedView key={index} style={[styles.tag, { backgroundColor: tintColor }]}>
                        <ThemedText style={styles.tagText}>{like}</ThemedText>
                      </ThemedView>
                    ))}
                  </ThemedView>
                </ThemedView>
              )}

              {/* Dislikes */}
              {currentAgent.selfProfile.dislikes && currentAgent.selfProfile.dislikes.length > 0 && (
                <ThemedView style={styles.profileSection}>
                  <ThemedText style={styles.profileLabel}>Dislikes:</ThemedText>
                  <ThemedView style={styles.tagsContainer}>
                    {currentAgent.selfProfile.dislikes.map((dislike, index) => (
                      <ThemedView key={index} style={[styles.tag, { backgroundColor: '#FF3B30' }]}>
                        <ThemedText style={styles.tagText}>{dislike}</ThemedText>
                      </ThemedView>
                    ))}
                  </ThemedView>
                </ThemedView>
              )}

              {/* Traits */}
              {currentAgent.selfProfile.traits && currentAgent.selfProfile.traits.length > 0 && (
                <ThemedView style={styles.profileSection}>
                  <ThemedText style={styles.profileLabel}>Traits:</ThemedText>
                  <ThemedView style={styles.tagsContainer}>
                    {currentAgent.selfProfile.traits.map((trait, index) => (
                      <ThemedView key={index} style={[styles.tag, { backgroundColor: borderColor }]}>
                        <ThemedText style={[styles.tagText, { color: textColor }]}>{trait}</ThemedText>
                      </ThemedView>
                    ))}
                  </ThemedView>
                </ThemedView>
              )}

              {/* Experience */}
              {currentAgent.selfProfile.experience && (
                <ThemedView style={styles.profileSection}>
                  <ThemedText style={styles.profileLabel}>Experience:</ThemedText>
                  <ThemedText style={[styles.experienceText, { color: textColor }]}>
                    {currentAgent.selfProfile.experience}
                  </ThemedText>
                </ThemedView>
              )}

              {/* Hobbies */}
              {currentAgent.selfProfile.personalInfo?.hobbies && currentAgent.selfProfile.personalInfo.hobbies.length > 0 && (
                <ThemedView style={styles.profileSection}>
                  <ThemedText style={styles.profileLabel}>Hobbies:</ThemedText>
                  <ThemedView style={styles.tagsContainer}>
                    {currentAgent.selfProfile.personalInfo.hobbies.map((hobby, index) => (
                      <ThemedView key={index} style={[styles.tag, { backgroundColor: tintColor }]}>
                        <ThemedText style={styles.tagText}>{hobby}</ThemedText>
                      </ThemedView>
                    ))}
                  </ThemedView>
                </ThemedView>
              )}

              {/* Interests */}
              {currentAgent.selfProfile.personalInfo?.interests && currentAgent.selfProfile.personalInfo.interests.length > 0 && (
                <ThemedView style={styles.profileSection}>
                  <ThemedText style={styles.profileLabel}>Interests:</ThemedText>
                  <ThemedView style={styles.tagsContainer}>
                    {currentAgent.selfProfile.personalInfo.interests.map((interest, index) => (
                      <ThemedView key={index} style={[styles.tag, { backgroundColor: tintColor }]}>
                        <ThemedText style={styles.tagText}>{interest}</ThemedText>
                      </ThemedView>
                    ))}
                  </ThemedView>
                </ThemedView>
              )}
            </ThemedView>
          </ThemedView>
        )}

        {/* Memory Summary */}
        {currentAgent.memorySummary && (
          <ThemedView style={styles.section}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Memory Summary
            </ThemedText>
            <ThemedView style={[styles.card, { borderColor, backgroundColor: cardBackgroundColor }]}>
              <ThemedText style={[styles.memoryText, { color: textColor }]}>
                {currentAgent.memorySummary}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '600',
  },
  headerSpacer: {
    width: 40,
  },
  errorBanner: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#FF3B30',
  },
  errorBannerText: {
    color: '#FF3B30',
    fontSize: 14,
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 12,
    fontSize: 18,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  label: {
    fontSize: 14,
    opacity: 0.7,
    fontWeight: '500',
  },
  value: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  personaText: {
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  profileSection: {
    marginBottom: 16,
  },
  profileLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    opacity: 0.8,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  tagText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '500',
  },
  experienceText: {
    fontSize: 14,
    lineHeight: 20,
  },
  memoryText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
