import { useEffect } from 'react';
import {
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchProfile } from '@/store/thunks/profileThunks';
import { fetchAgentDetail } from '@/store/thunks/agentThunks';
import { clearError } from '@/store/slices/profileSlice';
import { logout } from '@/store/slices/authSlice';
import { clearProfile } from '@/store/slices/profileSlice';
import { clearCurrentChat } from '@/store/slices/chatSlice';
import { storage } from '@/utils/storage';

export default function ProfileScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { basicInfo, agents, isLoading, error } = useAppSelector(
    (state) => state.profile
  );
  const { user } = useAppSelector((state) => state.auth);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');

  useEffect(() => {
    // Fetch profile when component mounts
    dispatch(fetchProfile());
  }, [dispatch]);

  const onRefresh = () => {
    dispatch(clearError());
    dispatch(fetchProfile());
  };

  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            // Check if remember me is enabled
            const rememberMe = await storage.getRememberMe();
            
            // Clear all state
            dispatch(logout());
            dispatch(clearProfile());
            dispatch(clearCurrentChat());
            
            // Only clear storage if remember me is not checked
            // This allows biometric login to restore session if remember me was enabled
            if (!rememberMe) {
              await storage.clearAll();
              console.log('ℹ️ [Logout] Cleared all stored credentials');
            } else {
              console.log('ℹ️ [Logout] Keeping credentials for biometric login (Remember me enabled)');
            }
            
            // Navigate to login
            router.replace('/Authorizations/login');
          },
        },
      ]
    );
  };

  const totalAgents =
    (agents.therapist?.length || 0) +
    (agents.counselor?.length || 0) +
    (agents.friend?.length || 0) +
    (agents.custom?.length || 0);

  if (isLoading && !basicInfo) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading profile...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={onRefresh} />
        }>
      <ThemedView style={styles.header}>
        <ThemedText type="title" style={styles.title}>
          Profile
        </ThemedText>
        <TouchableOpacity
          style={[styles.logoutButton, { borderColor }]}
          onPress={handleLogout}
          activeOpacity={0.7}>
          <MaterialIcons name="logout" size={20} color="#FF3B30" />
          <ThemedText style={styles.logoutButtonText}>Logout</ThemedText>
        </TouchableOpacity>
      </ThemedView>

      {error && (
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText}>{error}</ThemedText>
        </ThemedView>
      )}

      {basicInfo && (
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Basic Information
          </ThemedText>
          <ThemedView style={[styles.card, { borderColor }]}>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Display Name:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {basicInfo.displayName}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Full Name:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {basicInfo.fullName}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>Email:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor }]}>
                {basicInfo.email}
              </ThemedText>
            </ThemedView>
            <ThemedView style={styles.infoRow}>
              <ThemedText style={styles.label}>User ID:</ThemedText>
              <ThemedText style={[styles.value, { color: textColor, fontSize: 12 }]}>
                {basicInfo.userId}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>
      )}

      <ThemedView style={styles.section}>
        <ThemedText type="subtitle" style={styles.sectionTitle}>
          Agents Overview
        </ThemedText>
        <ThemedView style={[styles.card, { borderColor }]}>
          <ThemedView style={styles.statsContainer}>
            <ThemedView style={styles.statItem}>
              <ThemedText style={styles.statNumber}>{totalAgents}</ThemedText>
              <ThemedText style={styles.statLabel}>Total Agents</ThemedText>
            </ThemedView>
            <ThemedView style={styles.statItem}>
              <ThemedText style={styles.statNumber}>
                {agents.therapist?.length || 0}
              </ThemedText>
              <ThemedText style={styles.statLabel}>Therapist</ThemedText>
            </ThemedView>
            <ThemedView style={styles.statItem}>
              <ThemedText style={styles.statNumber}>
                {agents.counselor?.length || 0}
              </ThemedText>
              <ThemedText style={styles.statLabel}>Counselor</ThemedText>
            </ThemedView>
            <ThemedView style={styles.statItem}>
              <ThemedText style={styles.statNumber}>
                {agents.friend?.length || 0}
              </ThemedText>
              <ThemedText style={styles.statLabel}>Friend</ThemedText>
            </ThemedView>
            <ThemedView style={styles.statItem}>
              <ThemedText style={styles.statNumber}>
                {agents.custom?.length || 0}
              </ThemedText>
              <ThemedText style={styles.statLabel}>Custom</ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>
      </ThemedView>

      {agents.therapist && agents.therapist.length > 0 && (
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Therapist Agents
          </ThemedText>
          {agents.therapist.map((agent) => (
            <TouchableOpacity
              key={agent.agentId}
              style={[styles.agentCard, { borderColor }]}
              onPress={() => router.push(`/dashboard/agent/${agent.agentId}`)}
              activeOpacity={0.7}>
              <ThemedText style={[styles.agentName, { color: textColor }]}>
                {agent.name}
              </ThemedText>
              <ThemedText style={styles.agentSubtype}>{agent.subtype}</ThemedText>
              <ThemedText style={styles.agentStatus}>Status: {agent.status}</ThemedText>
              <MaterialIcons name="chevron-right" size={20} color={tintColor} style={styles.chevron} />
            </TouchableOpacity>
          ))}
        </ThemedView>
      )}

      {agents.friend && agents.friend.length > 0 && (
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Friend Agents
          </ThemedText>
          {agents.friend.map((agent) => (
            <TouchableOpacity
              key={agent.agentId}
              style={[styles.agentCard, { borderColor }]}
              onPress={() => router.push(`/dashboard/agent/${agent.agentId}`)}
              activeOpacity={0.7}>
              <ThemedText style={[styles.agentName, { color: textColor }]}>
                {agent.name}
              </ThemedText>
              <ThemedText style={styles.agentSubtype}>{agent.subtype}</ThemedText>
              <ThemedText style={styles.agentStatus}>Status: {agent.status}</ThemedText>
              {agent.context.reminders && agent.context.reminders.length > 0 && (
                <ThemedText style={styles.reminderCount}>
                  {agent.context.reminders.length} reminder(s)
                </ThemedText>
              )}
              <MaterialIcons name="chevron-right" size={20} color={tintColor} style={styles.chevron} />
            </TouchableOpacity>
          ))}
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
  logoutButtonText: {
    color: '#FF3B30',
    fontSize: 14,
    fontWeight: '600',
  },
  errorContainer: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#FF3B30',
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 12,
    fontSize: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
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
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    marginVertical: 8,
    minWidth: 80,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    opacity: 0.7,
    textTransform: 'uppercase',
  },
  agentCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    position: 'relative',
  },
  chevron: {
    position: 'absolute',
    right: 16,
    top: '50%',
    transform: [{ translateY: -10 }],
  },
  agentName: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  agentSubtype: {
    fontSize: 14,
    opacity: 0.7,
    marginBottom: 4,
    textTransform: 'capitalize',
  },
  agentStatus: {
    fontSize: 12,
    opacity: 0.6,
    marginTop: 4,
    textTransform: 'capitalize',
  },
  reminderCount: {
    fontSize: 12,
    opacity: 0.6,
    marginTop: 8,
    fontStyle: 'italic',
  },
});
