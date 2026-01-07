import { useEffect, useState, useMemo } from 'react';
import {
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { sendMessage, fetchAvailableContacts, createChatWithUser } from '@/store/thunks/chatThunks';
import { clearError } from '@/store/slices/chatSlice';

export default function NewChatScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const {
    availableContacts,
    availableContactsTotal,
    availableContactsPage,
    availableContactsTotalPages,
    isLoadingAvailableContacts,
    isSending,
    error: chatError,
  } = useAppSelector((state) => state.chat);

  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [initialMessage, setInitialMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const cardBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );

  // Debounce search query to avoid too many API calls
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      // Reset to page 1 when search changes
      if (searchQuery !== '') {
        setCurrentPage(1);
      }
      dispatch(
        fetchAvailableContacts({
          search: searchQuery || undefined,
          page: currentPage,
          limit: 20,
        })
      );
    }, searchQuery ? 500 : 0); // 500ms debounce for search, immediate for page changes

    return () => clearTimeout(timeoutId);
  }, [dispatch, searchQuery, currentPage]);

  const handleCreateChat = async () => {
    if (!selectedContactId || !initialMessage.trim()) {
      return;
    }

    // Find the selected contact
    const selectedContact = availableContacts.find((c) => c.id === selectedContactId);
    if (!selectedContact) {
      return;
    }

    try {
      let result;
      
      if (selectedContact.isAgent) {
        // Use agent endpoint: POST /chat with agentId
        result = await dispatch(
          sendMessage({
            agentId: selectedContact.id,
            content: initialMessage.trim(),
          })
        );
        
        if (sendMessage.fulfilled.match(result)) {
          // Navigate to the new chat
          if (result.payload.chat?.chatId) {
            router.replace(`/dashboard/chat/${result.payload.chat.chatId}`);
          }
        }
      } else {
        // Use user endpoint: POST /chat/user/{userId}
        result = await dispatch(
          createChatWithUser({
            userId: selectedContact.id,
            content: initialMessage.trim(),
          })
        );
        
        if (createChatWithUser.fulfilled.match(result)) {
          // Navigate to the new chat
          if (result.payload.chat?.chatId) {
            router.replace(`/dashboard/chat/${result.payload.chat.chatId}`);
          }
        }
      }
    } catch (error) {
      console.error('Error creating chat:', error);
    }
  };

  const isLoading = isLoadingAvailableContacts;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        {/* Header */}
        <ThemedView style={[styles.header, { borderBottomColor: borderColor }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={textColor} />
          </TouchableOpacity>
          <ThemedText type="title" style={[styles.headerTitle, { color: textColor }]}>
            New Chat
          </ThemedText>
          <ThemedView style={styles.headerSpacer} />
        </ThemedView>

        {/* Search Bar */}
        <ThemedView style={[styles.searchContainer, { borderBottomColor: borderColor }]}>
          <MaterialIcons name="search" size={20} color={placeholderColor} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: textColor }]}
            placeholder="Search contacts..."
            placeholderTextColor={placeholderColor}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearButton}>
              <MaterialIcons name="close" size={20} color={placeholderColor} />
            </TouchableOpacity>
          )}
        </ThemedView>

        {isLoading ? (
          <ThemedView style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={tintColor} />
            <ThemedText style={styles.loadingText}>Loading contacts...</ThemedText>
          </ThemedView>
        ) : (
          <>
            {/* Contacts List */}
            <ScrollView style={styles.agentsList} contentContainerStyle={styles.agentsListContent}>
              {availableContacts.length === 0 && !isLoading ? (
                <ThemedView style={styles.emptyContainer}>
                  <MaterialIcons name="person-off" size={48} color={placeholderColor} />
                  <ThemedText style={styles.emptyText}>
                    {searchQuery
                      ? 'No contacts found matching your search'
                      : 'No available contacts'}
                  </ThemedText>
                  <ThemedText style={styles.emptySubtext}>
                    {searchQuery
                      ? 'Try a different search term'
                      : 'Contacts will appear here when available'}
                  </ThemedText>
                </ThemedView>
              ) : (
                <>
                  <ThemedText style={styles.sectionTitle}>
                    Select a contact ({availableContactsTotal} total)
                  </ThemedText>
                  {availableContacts.map((contact) => (
                    <TouchableOpacity
                      key={contact.id}
                      style={[
                        styles.agentCard,
                        {
                          borderColor: selectedContactId === contact.id ? tintColor : borderColor,
                          backgroundColor:
                            selectedContactId === contact.id ? cardBackgroundColor : backgroundColor,
                        },
                      ]}
                      onPress={() => {
                        // Allow selecting both agents and users
                        setSelectedContactId(contact.id);
                      }}
                      activeOpacity={0.7}>
                      <ThemedView style={styles.agentCardContent}>
                        <ThemedView style={styles.agentInfo}>
                          <ThemedText style={[styles.agentName, { color: textColor }]}>
                            {contact.displayName}
                          </ThemedText>
                          <ThemedView style={styles.agentMeta}>
                            <ThemedView
                              style={[
                                styles.categoryBadge,
                                {
                                  backgroundColor: contact.isAgent ? tintColor : borderColor,
                                },
                              ]}>
                              <ThemedText
                                style={[
                                  styles.categoryText,
                                  { color: contact.isAgent ? '#FFFFFF' : textColor },
                                ]}>
                                {contact.isAgent ? 'Agent' : 'User'}
                              </ThemedText>
                            </ThemedView>
                            {contact.email && (
                              <ThemedText style={styles.agentSubtype}>{contact.email}</ThemedText>
                            )}
                          </ThemedView>
                        </ThemedView>
                        {selectedContactId === contact.id && (
                          <MaterialIcons name="check-circle" size={24} color={tintColor} />
                        )}
                      </ThemedView>
                    </TouchableOpacity>
                  ))}
                  {/* Pagination */}
                  {availableContactsTotalPages > 1 && (
                    <ThemedView style={styles.paginationContainer}>
                      <TouchableOpacity
                        style={[
                          styles.paginationButton,
                          { backgroundColor: currentPage === 1 ? borderColor : tintColor },
                        ]}
                        onPress={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}>
                        <MaterialIcons
                          name="chevron-left"
                          size={24}
                          color={currentPage === 1 ? placeholderColor : '#FFFFFF'}
                        />
                      </TouchableOpacity>
                      <ThemedText style={styles.paginationText}>
                        Page {currentPage} of {availableContactsTotalPages}
                      </ThemedText>
                      <TouchableOpacity
                        style={[
                          styles.paginationButton,
                          {
                            backgroundColor:
                              currentPage === availableContactsTotalPages ? borderColor : tintColor,
                          },
                        ]}
                        onPress={() =>
                          setCurrentPage((prev) => Math.min(availableContactsTotalPages, prev + 1))
                        }
                        disabled={currentPage === availableContactsTotalPages}>
                        <MaterialIcons
                          name="chevron-right"
                          size={24}
                          color={
                            currentPage === availableContactsTotalPages ? placeholderColor : '#FFFFFF'
                          }
                        />
                      </TouchableOpacity>
                    </ThemedView>
                  )}
                </>
              )}
            </ScrollView>

            {/* Message Input */}
            {selectedContactId && (
              <ThemedView style={[styles.inputContainer, { borderTopColor: borderColor }]}>
                <TextInput
                  style={[
                    styles.messageInput,
                    {
                      color: textColor,
                      borderColor,
                      backgroundColor: cardBackgroundColor,
                    },
                  ]}
                  placeholder="Type your initial message..."
                  placeholderTextColor={placeholderColor}
                  value={initialMessage}
                  onChangeText={setInitialMessage}
                  multiline
                  maxLength={500}
                  editable={!isSending}
                />
                <TouchableOpacity
                  style={[
                    styles.sendButton,
                    {
                      backgroundColor: initialMessage.trim() ? tintColor : borderColor,
                      opacity: initialMessage.trim() && !isSending ? 1 : 0.5,
                    },
                  ]}
                  onPress={handleCreateChat}
                  disabled={!initialMessage.trim() || isSending}
                  activeOpacity={0.7}>
                  {isSending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <MaterialIcons name="send" size={20} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              </ThemedView>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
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
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '600',
  },
  headerSpacer: {
    width: 40,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    backgroundColor: 'transparent',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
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
  agentsList: {
    flex: 1,
  },
  agentsListContent: {
    padding: 16,
    paddingBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
    opacity: 0.7,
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
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    opacity: 0.7,
    textAlign: 'center',
  },
  agentCard: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  agentCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  agentInfo: {
    flex: 1,
  },
  agentName: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 6,
  },
  agentMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  categoryText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  agentSubtype: {
    fontSize: 12,
    opacity: 0.7,
    textTransform: 'capitalize',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 12,
  },
  messageInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 100,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paginationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
    gap: 12,
  },
  paginationButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paginationText: {
    fontSize: 14,
    opacity: 0.7,
  },
  errorBanner: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#FF3B30',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorBannerText: {
    color: '#FF3B30',
    fontSize: 14,
    flex: 1,
    marginRight: 8,
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FF3B30',
    borderRadius: 6,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
