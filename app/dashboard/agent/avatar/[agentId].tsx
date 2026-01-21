import { useEffect, useState } from 'react';
import {
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  View,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchAgentDetail, AvatarData, updateAgentAvatar } from '@/store/thunks/agentThunks';
import { AvatarCreator } from '@/components/avatar/AvatarCreator';

export default function AvatarDetailScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { currentAgent, isLoading } = useAppSelector((state) => state.agent);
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
  }, [agentId, dispatch]);

  const handleAvatarCreated = async (avatar: AvatarData) => {
    if (!agentId) return;
    
    try {
      console.log('💾 [Avatar Detail] Saving avatar to database...', {
        agentId,
        avatarUrl: avatar.avatarUrl,
      });
      
      const result = await dispatch(updateAgentAvatar({ agentId, avatar }));
      
      if (updateAgentAvatar.fulfilled.match(result)) {
        console.log('✅ [Avatar Detail] Avatar saved successfully');
        
        // Refresh agent detail to get updated data from server
        await dispatch(fetchAgentDetail(agentId));
        
        setShowAvatarCreator(false);
        Alert.alert('Success', 'Avatar updated successfully!');
      } else {
        const errorMessage = result.payload || 'Failed to update avatar';
        console.error('❌ [Avatar Detail] Avatar save failed:', errorMessage);
        Alert.alert('Error', errorMessage as string);
      }
    } catch (error) {
      console.error('❌ [Avatar Detail] Error updating avatar:', error);
      Alert.alert('Error', 'Failed to update avatar. Please try again.');
    }
  };

  // Get thumbnail URL from Ready Player Me
  // Ready Player Me provides thumbnails at: https://models.readyplayer.me/{id}.png
  const getThumbnailUrl = (glbUrl?: string): string | null => {
    if (!glbUrl) return null;
    
    // Extract ID from .glb URL: https://models.readyplayer.me/{id}.glb
    const match = glbUrl.match(/readyplayer\.me\/([^\/]+)\.glb/);
    if (match && match[1]) {
      return `https://models.readyplayer.me/${match[1]}.png`;
    }
    return null;
  };

  const thumbnailUrl = getThumbnailUrl(currentAgent?.avatarUrl);

  if (isLoading && !currentAgent) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading avatar...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
      {/* Header */}
      <ThemedView style={[styles.header, { borderBottomColor: borderColor }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={textColor} />
        </TouchableOpacity>
        <ThemedText type="title" style={[styles.title, { color: textColor }]}>
          Avatar Details
        </ThemedText>
        <ThemedView style={styles.headerSpacer} />
      </ThemedView>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}>
        
        {/* Avatar Preview */}
        <ThemedView style={styles.section}>
          <ThemedView style={[styles.avatarCard, { borderColor, backgroundColor: cardBackgroundColor }]}>
            {currentAgent?.avatarUrl ? (
              <>
                {thumbnailUrl ? (
                  <Image
                    source={{ uri: thumbnailUrl }}
                    style={styles.avatarImage}
                    resizeMode="contain"
                    onError={(error) => {
                      console.error('❌ [Avatar Detail] Failed to load thumbnail:', error);
                    }}
                  />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <MaterialIcons name="person" size={80} color={textColor} />
                    <ThemedText style={[styles.placeholderText, { color: textColor }]}>
                      3D Avatar Model
                    </ThemedText>
                  </View>
                )}
                <ThemedText style={[styles.avatarLabel, { color: textColor }]}>
                  {currentAgent.name}'s Avatar
                </ThemedText>
              </>
            ) : (
              <View style={styles.noAvatarContainer}>
                <MaterialIcons name="person-outline" size={80} color={textColor} />
                <ThemedText style={[styles.noAvatarText, { color: textColor }]}>
                  No Avatar Set
                </ThemedText>
                <ThemedText style={[styles.noAvatarSubtext, { color: textColor }]}>
                  Create an avatar for this agent
                </ThemedText>
              </View>
            )}
          </ThemedView>
        </ThemedView>

        {/* Avatar Information */}
        {currentAgent?.avatarUrl && (
          <ThemedView style={styles.section}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Avatar Information
            </ThemedText>
            <ThemedView style={[styles.card, { borderColor, backgroundColor: cardBackgroundColor }]}>
              <ThemedView style={styles.infoRow}>
                <ThemedText style={styles.label}>Model URL:</ThemedText>
                <ThemedText style={[styles.value, { color: textColor }]} numberOfLines={1}>
                  {currentAgent.avatarUrl}
                </ThemedText>
              </ThemedView>
              {currentAgent.avatarConfig?.readyPlayerMeId && (
                <ThemedView style={styles.infoRow}>
                  <ThemedText style={styles.label}>Ready Player Me ID:</ThemedText>
                  <ThemedText style={[styles.value, { color: textColor }]}>
                    {currentAgent.avatarConfig.readyPlayerMeId}
                  </ThemedText>
                </ThemedView>
              )}
              {currentAgent.avatarConfig?.customization && 
               Object.keys(currentAgent.avatarConfig.customization).length > 0 && (
                <ThemedView style={styles.infoRow}>
                  <ThemedText style={styles.label}>Customization:</ThemedText>
                  <ThemedText style={[styles.value, { color: textColor }]}>
                    {JSON.stringify(currentAgent.avatarConfig.customization, null, 2)}
                  </ThemedText>
                </ThemedView>
              )}
            </ThemedView>
          </ThemedView>
        )}

        {/* Actions */}
        <ThemedView style={styles.section}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: tintColor }]}
            onPress={() => setShowAvatarCreator(true)}
            activeOpacity={0.7}>
            <MaterialIcons
              name={currentAgent?.avatarUrl ? 'edit' : 'add-photo-alternate'}
              size={24}
              color="#FFFFFF"
            />
            <ThemedText style={styles.actionButtonText}>
              {currentAgent?.avatarUrl ? 'Edit Avatar' : 'Create Avatar'}
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </ScrollView>

      {/* Avatar Creator Modal */}
      <AvatarCreator
        visible={showAvatarCreator}
        onAvatarCreated={handleAvatarCreated}
        onCancel={() => setShowAvatarCreator(false)}
        initialAvatar={currentAgent?.avatarUrl ? {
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
  avatarCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 300,
  },
  avatarImage: {
    width: 250,
    height: 250,
    borderRadius: 125,
    marginBottom: 16,
  },
  avatarPlaceholder: {
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: 'rgba(0,0,0,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  placeholderText: {
    marginTop: 12,
    fontSize: 14,
    opacity: 0.7,
  },
  avatarLabel: {
    fontSize: 18,
    fontWeight: '600',
  },
  noAvatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  noAvatarText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  noAvatarSubtext: {
    fontSize: 14,
    opacity: 0.7,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  label: {
    fontSize: 14,
    opacity: 0.7,
    fontWeight: '500',
    flex: 1,
  },
  value: {
    fontSize: 14,
    fontWeight: '600',
    flex: 2,
    textAlign: 'right',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 12,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
