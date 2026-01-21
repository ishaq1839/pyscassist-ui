import { AvatarCreator } from '@/components/avatar/AvatarCreator';
import { AvatarPreview } from '@/components/avatar/AvatarPreview';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearAgent, clearError } from '@/store/slices/agentSlice';
import { AvatarData, fetchAgentDetail, updateAgentAvatar } from '@/store/thunks/agentThunks';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AgentDetailScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { currentAgent, isLoading, error } = useAppSelector((state) => state.agent);
  const [showAvatarCreator, setShowAvatarCreator] = useState(false);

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

  const handleAvatarCreated = async (avatar: AvatarData) => {
    if (!agentId) return;
    
    try {
      console.log('💾 [Agent Detail] Saving avatar to database...', {
        agentId,
        avatarUrl: avatar.avatarUrl,
      });
      
      const result = await dispatch(updateAgentAvatar({ agentId, avatar }));
      
      if (updateAgentAvatar.fulfilled.match(result)) {
        console.log('✅ [Agent Detail] Avatar saved successfully');
        
        // Refresh agent detail to get updated data from server
        await dispatch(fetchAgentDetail(agentId));
        
        setShowAvatarCreator(false);
        Alert.alert('Success', 'Avatar saved successfully!');
      } else {
        const errorMessage = result.payload || 'Failed to update avatar';
        console.error('❌ [Agent Detail] Avatar save failed:', errorMessage);
        Alert.alert('Error', errorMessage as string);
      }
    } catch (error) {
      console.error('❌ [Agent Detail] Error updating avatar:', error);
      Alert.alert('Error', 'Failed to update avatar. Please try again.');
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
        {/* Avatar Section */}
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Avatar
          </ThemedText>
          <ThemedView style={[styles.card, { borderColor, backgroundColor: cardBackgroundColor }]}>
            <ThemedView style={styles.avatarContainer}>
              <AvatarPreview
                avatarUrl={currentAgent.avatarUrl}
                size={120}
                onPress={() => {
                  // Navigate to avatar detail screen instead of opening editor
                  if (currentAgent.avatarUrl) {
                    router.push(`/dashboard/agent/avatar/${agentId}`);
                  } else {
                    // If no avatar, open creator
                    setShowAvatarCreator(true);
                  }
                }}
                showEditIcon={false}
              />
              <TouchableOpacity
                style={[styles.avatarButton, { backgroundColor: tintColor }]}
                onPress={() => {
                  if (currentAgent.avatarUrl) {
                    router.push(`/dashboard/agent/avatar/${agentId}`);
                  } else {
                    setShowAvatarCreator(true);
                  }
                }}
                activeOpacity={0.7}>
                <MaterialIcons
                  name={currentAgent.avatarUrl ? 'visibility' : 'add-photo-alternate'}
                  size={20}
                  color="#FFFFFF"
                />
                <ThemedText style={styles.avatarButtonText}>
                  {currentAgent.avatarUrl ? 'View Avatar' : 'Create Avatar'}
                </ThemedText>
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>
        </ThemedView>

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

      {/* Avatar Creator Modal */}
      <AvatarCreator
        visible={showAvatarCreator}
        onAvatarCreated={handleAvatarCreated}
        onCancel={() => setShowAvatarCreator(false)}
        initialAvatar={currentAgent.avatarUrl ? {
          avatarUrl: currentAgent.avatarUrl,
          avatarConfig: currentAgent.avatarConfig || {
            readyPlayerMeId: '',
            customization: {},
          },
        } : undefined}
      />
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
  avatarContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  avatarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
    gap: 8,
  },
  avatarButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
