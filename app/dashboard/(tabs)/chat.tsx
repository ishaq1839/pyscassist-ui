import { useEffect, useMemo, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchChats, sendMessage, fetchAvailableContacts } from '@/store/thunks/chatThunks';
import { clearError, setCurrentChatFromListItem } from '@/store/slices/chatSlice';

export default function ChatScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { chats, isLoading, error, availableContacts } = useAppSelector((state) => state.chat);
  const { agents } = useAppSelector((state) => state.profile);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  // WhatsApp-like card background
  const cardBackgroundColor = useThemeColor(
    { light: '#FFFFFF', dark: '#1F2C34' },
    'background'
  );
  const metaTextColor = useThemeColor({ light: '#667781', dark: '#8696A0' }, 'text');

  useEffect(() => {
    // Fetch chats and available contacts when component mounts
    dispatch(fetchChats());
    dispatch(fetchAvailableContacts({ limit: 100 }));
  }, [dispatch]);

  // Refresh chats when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      dispatch(fetchChats());
      dispatch(fetchAvailableContacts({ limit: 100 }));
    }, [dispatch])
  );

  const onRefresh = () => {
    dispatch(clearError());
    dispatch(fetchChats());
  };

  // Create a map of agentId to agent name
  const agentMap = useMemo(() => {
    const map: Record<string, string> = {};
    const allAgents = [
      ...(agents.therapist || []),
      ...(agents.counselor || []),
      ...(agents.friend || []),
      ...(agents.custom || []),
    ];
    allAgents.forEach((agent) => {
      map[agent.agentId] = agent.name;
    });
    return map;
  }, [agents]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return 'Today';
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      return `${days} days ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  const handleChatPress = (chatId: string) => {
    // Find the chat in the list and set it as current chat
    const chat = chats.find((c) => c.chatId === chatId);
    if (chat) {
      // Convert ChatListItem to ChatDetail format and set as current chat
      dispatch(setCurrentChatFromListItem(chat));
    }
    router.push(`/dashboard/chat/${chatId}`);
  };

  const handleNewChat = () => {
    // Navigate to new chat screen
    router.push('/dashboard/chat/new');
  };

  if (isLoading && chats.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading chats...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
      <ThemedView style={styles.header}>
        <ThemedText type="title" style={styles.title}>
          Chats
        </ThemedText>
        <TouchableOpacity
          style={[styles.newChatButton, { backgroundColor: tintColor }]}
          onPress={handleNewChat}
          activeOpacity={0.8}>
          <MaterialIcons name="add" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </ThemedView>

      {error && (
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText}>{error}</ThemedText>
        </ThemedView>
      )}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={onRefresh} />
        }>
        {chats.length === 0 ? (
          <ThemedView style={styles.emptyContainer}>
            <ThemedText style={styles.emptyText}>No chats yet</ThemedText>
            <ThemedText style={styles.emptySubtext}>
              Start a conversation with an agent
            </ThemedText>
          </ThemedView>
        ) : (
          chats.map((chat) => {
            // Use displayName from API response, fallback to computed name if not available
            let displayName = chat.displayName || 'Unknown';
            if (!displayName || displayName === 'Unknown') {
              // Fallback: compute display name if API didn't provide it
              if (chat.chatType === 'agent' && chat.agentId) {
                displayName = agentMap[chat.agentId] || 'Unknown Agent';
              } else if (chat.chatType === 'user' && chat.recipientId) {
                // Find the recipient in available contacts
                const recipient = availableContacts.find((c) => c.id === chat.recipientId);
                displayName = recipient?.displayName || 'Unknown User';
              }
            }
            return (
              <TouchableOpacity
                key={chat.chatId}
                style={[styles.chatCard, { backgroundColor: cardBackgroundColor }]}
                onPress={() => handleChatPress(chat.chatId)}
                activeOpacity={0.7}>
                <ThemedView style={styles.chatContent}>
                  <ThemedView style={styles.chatHeader}>
                    <ThemedText style={[styles.agentName, { color: textColor }]}>
                      {displayName}
                    </ThemedText>
                    <ThemedText style={[styles.chatDate, { color: metaTextColor }]}>
                      {formatDate(chat.updated_utc)}
                    </ThemedText>
                  </ThemedView>
                  <ThemedView style={styles.chatFooter}>
                    <ThemedText style={[styles.messageCount, { color: metaTextColor }]}>
                      {chat.messageCount} message{chat.messageCount !== 1 ? 's' : ''}
                    </ThemedText>
                    {chat.active && (
                      <ThemedView style={[styles.activeBadge, { backgroundColor: '#25D366' }]}>
                        <ThemedText style={styles.activeBadgeText}>Active</ThemedText>
                      </ThemedView>
                    )}
                  </ThemedView>
                </ThemedView>
              </TouchableOpacity>
            );
          })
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  title: {
    fontSize: 32,
  },
  newChatButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  errorContainer: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FF3B30',
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingTop: 0,
    paddingBottom: 40,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    opacity: 0.7,
  },
  chatCard: {
    marginBottom: 1,
    borderRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E0E0E0',
    overflow: 'hidden',
  },
  chatContent: {
    width: '100%',
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  agentName: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  chatDate: {
    fontSize: 12,
    opacity: 0.6,
  },
  chatFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  messageCount: {
    fontSize: 14,
    opacity: 0.7,
  },
  activeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
});
