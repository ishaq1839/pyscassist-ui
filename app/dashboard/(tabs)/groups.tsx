import { useEffect, useState, useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchGroupChats, createGroupChat, fetchParticipants } from '@/store/thunks/groupsThunks';
import { clearError, clearCreateError, clearCreateSuccess } from '@/store/slices/groupsSlice';

export default function GroupsScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const {
    groupChats,
    isLoading,
    error,
    isCreating,
    createError,
    createSuccess,
    participants,
    isLoadingParticipants,
    participantsError,
  } = useAppSelector((state) => state.groups);
  const { user } = useAppSelector((state) => state.auth);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    selectedAgentIds: [] as string[],
    selectedUserIds: [] as string[],
    agentOrder: [] as string[],
  });

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  // WhatsApp-like card background
  const cardBackgroundColor = useThemeColor(
    { light: '#FFFFFF', dark: '#1F2C34' },
    'background'
  );

  useEffect(() => {
    // Fetch group chats when component mounts
    dispatch(fetchGroupChats());
  }, [dispatch]);

  // Refresh group chats when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      dispatch(fetchGroupChats());
    }, [dispatch])
  );

  // Fetch participants when modal opens
  useEffect(() => {
    if (showCreateModal) {
      dispatch(fetchParticipants({ page: 1, limit: 100, search: searchQuery || undefined }));
    }
  }, [showCreateModal, dispatch]);

  // Debounced search for participants
  useEffect(() => {
    if (!showCreateModal) return;

    const timeoutId = setTimeout(() => {
      dispatch(fetchParticipants({ page: 1, limit: 100, search: searchQuery || undefined }));
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery, showCreateModal, dispatch]);

  // Handle create success
  useEffect(() => {
    if (createSuccess) {
      setShowCreateModal(false);
      setFormData({
        name: '',
        selectedAgentIds: [],
        selectedUserIds: [],
        agentOrder: [],
      });
      dispatch(clearCreateSuccess());
      dispatch(clearCreateError());
      dispatch(fetchGroupChats());
      Alert.alert('Success', 'Group chat created successfully!');
    }
  }, [createSuccess, dispatch]);

  // Filter out current user from participants
  const availableParticipants = useMemo(() => {
    return participants.filter((participant) => participant.id !== user?.userId);
  }, [participants, user?.userId]);

  // Separate agents and users
  const availableAgents = useMemo(() => {
    return availableParticipants.filter((p) => p.type === 'agent');
  }, [availableParticipants]);

  const availableUsers = useMemo(() => {
    return availableParticipants.filter((p) => p.type === 'user');
  }, [availableParticipants]);

  const onRefresh = () => {
    dispatch(clearError());
    dispatch(fetchGroupChats());
  };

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

  const handleGroupChatPress = (groupChatId: string) => {
    router.push(`/dashboard/group-chat/${groupChatId}`);
  };

  const getGroupChatTitle = (groupChat: any) => {
    // Use displayName from API response, fallback to name, then to generated title
    if (groupChat.displayName) {
      return groupChat.displayName;
    }
    if (groupChat.name) {
      return groupChat.name;
    }
    // Fallback: generate title based on member count
    const totalMembers = (groupChat.agentIds?.length || 0) + (groupChat.userIds?.length || 0);
    return `Group Chat (${totalMembers} members)`;
  };

  const handleToggleAgent = (agentId: string) => {
    setFormData((prev) => {
      const isSelected = prev.selectedAgentIds.includes(agentId);
      const newAgentIds = isSelected
        ? prev.selectedAgentIds.filter((id) => id !== agentId)
        : [...prev.selectedAgentIds, agentId];
      
      // Update agentOrder to match selected agents (maintain order)
      // If agentOrder is empty or doesn't match, initialize it with newAgentIds
      let newAgentOrder: string[];
      if (prev.agentOrder.length === 0 || prev.agentOrder.length !== newAgentIds.length) {
        newAgentOrder = [...newAgentIds];
      } else {
        // Maintain existing order, but filter out removed agents and add new ones at the end
        newAgentOrder = prev.agentOrder.filter((id) => newAgentIds.includes(id));
        const newAgents = newAgentIds.filter((id) => !prev.agentOrder.includes(id));
        newAgentOrder = [...newAgentOrder, ...newAgents];
      }
      
      return {
        ...prev,
        selectedAgentIds: newAgentIds,
        agentOrder: newAgentOrder,
      };
    });
  };

  const handleMoveAgentUp = (index: number) => {
    if (index === 0) return; // Already at top
    
    setFormData((prev) => {
      // Use agentOrder if available, otherwise use selectedAgentIds
      const currentOrder = prev.agentOrder.length > 0 ? prev.agentOrder : prev.selectedAgentIds;
      const newOrder = [...currentOrder];
      
      // Swap with previous item
      [newOrder[index], newOrder[index - 1]] = [newOrder[index - 1], newOrder[index]];
      
      return {
        ...prev,
        selectedAgentIds: newOrder, // Update selectedAgentIds to match new order
        agentOrder: newOrder, // Update agentOrder
      };
    });
  };

  const handleMoveAgentDown = (index: number) => {
    setFormData((prev) => {
      if (index === prev.selectedAgentIds.length - 1) return prev; // Already at bottom
      
      // Use agentOrder if available, otherwise use selectedAgentIds
      const currentOrder = prev.agentOrder.length > 0 ? prev.agentOrder : prev.selectedAgentIds;
      const newOrder = [...currentOrder];
      
      // Swap with next item
      [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
      
      return {
        ...prev,
        selectedAgentIds: newOrder, // Update selectedAgentIds to match new order
        agentOrder: newOrder, // Update agentOrder
      };
    });
  };

  const handleToggleUser = (userId: string) => {
    setFormData((prev) => {
      const isSelected = prev.selectedUserIds.includes(userId);
      return {
        ...prev,
        selectedUserIds: isSelected
          ? prev.selectedUserIds.filter((id) => id !== userId)
          : [...prev.selectedUserIds, userId],
      };
    });
  };

  const handleCreateGroupChat = async () => {
    if (!formData.name.trim()) {
      Alert.alert('Validation Error', 'Please enter a group chat name');
      return;
    }

    if (formData.selectedAgentIds.length === 0 && formData.selectedUserIds.length === 0) {
      Alert.alert('Validation Error', 'Please select at least one agent or user');
      return;
    }

    // Ensure logged-in user is always included in userIds
    const finalUserIds = user?.userId
      ? [...new Set([user.userId, ...formData.selectedUserIds])]
      : formData.selectedUserIds || [];

    // Ensure arrays are never undefined - always send empty arrays if no selection
    const finalAgentIds = formData.selectedAgentIds || [];
    const finalUserIdsArray = finalUserIds || [];

    try {
      await dispatch(
        createGroupChat({
          name: formData.name.trim(),
          agentIds: finalAgentIds,
          userIds: finalUserIdsArray,
          agentOrder: formData.agentOrder && formData.agentOrder.length > 0 ? formData.agentOrder : undefined,
        })
      ).unwrap();
    } catch (error) {
      console.error('Error creating group chat:', error);
    }
  };

  const handleCloseModal = () => {
    setShowCreateModal(false);
    setSearchQuery('');
    setFormData({
      name: '',
      selectedAgentIds: [],
      selectedUserIds: [],
      agentOrder: [],
    });
    dispatch(clearCreateError());
    dispatch(clearCreateSuccess());
  };

  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const inputBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );
  const metaTextColor = useThemeColor({ light: '#667781', dark: '#8696A0' }, 'text');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
      <ThemedView style={styles.header}>
        <ThemedView style={styles.headerRow}>
          <ThemedText type="title" style={[styles.headerTitle, { color: textColor }]}>
            Group Chats
          </ThemedText>
          <TouchableOpacity
            style={[styles.createButton, { backgroundColor: tintColor }]}
            onPress={() => setShowCreateModal(true)}
            activeOpacity={0.7}>
            <MaterialIcons name="add" size={24} color="#fff" />
            <ThemedText style={styles.createButtonText}>Create</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </ThemedView>

      {isLoading && groupChats.length === 0 ? (
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading group chats...</ThemedText>
        </ThemedView>
      ) : error ? (
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={[styles.errorText, { color: textColor }]}>
            {error}
          </ThemedText>
          <TouchableOpacity
            style={[styles.retryButton, { backgroundColor: tintColor }]}
            onPress={onRefresh}>
            <ThemedText style={styles.retryButtonText}>Retry</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      ) : groupChats.length === 0 ? (
        <ThemedView style={styles.emptyContainer}>
          <MaterialIcons name="group" size={64} color={textColor} style={{ opacity: 0.3 }} />
          <ThemedText style={[styles.emptyText, { color: textColor }]}>
            No group chats yet
          </ThemedText>
          <ThemedText style={[styles.emptySubtext, { color: textColor }]}>
            Create a group chat to get started
          </ThemedText>
        </ThemedView>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor={tintColor} />
          }>
          {groupChats.map((groupChat) => {
            const title = getGroupChatTitle(groupChat);
            return (
              <TouchableOpacity
                key={groupChat.groupChatId}
                style={[styles.groupChatCard, { backgroundColor: cardBackgroundColor }]}
                onPress={() => handleGroupChatPress(groupChat.groupChatId)}
                activeOpacity={0.7}>
                <ThemedView style={styles.groupChatContent}>
                  <ThemedView style={styles.groupChatHeader}>
                    <ThemedView style={[styles.groupChatIcon, { backgroundColor: '#25D366' }]}>
                      <MaterialIcons name="group" size={24} color="#fff" />
                    </ThemedView>
                    <ThemedView style={styles.groupChatInfo}>
                      <ThemedText style={[styles.groupChatName, { color: textColor }]} numberOfLines={1}>
                        {title}
                      </ThemedText>
                      <ThemedText style={[styles.groupChatMeta, { color: metaTextColor }]}>
                        {groupChat.messageCount} messages • {formatDate(groupChat.updated_utc)}
                      </ThemedText>
                    </ThemedView>
                    <MaterialIcons name="chevron-right" size={24} color={metaTextColor} style={{ opacity: 0.5 }} />
                  </ThemedView>
                </ThemedView>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Create Group Chat Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={handleCloseModal}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={handleCloseModal}>
            <ThemedView
              style={[styles.modalContent, { backgroundColor }]}
              onStartShouldSetResponder={() => true}
              onTouchEnd={(e) => {
                e.stopPropagation();
              }}>
              <ThemedView style={styles.modalHeader}>
                <ThemedText type="subtitle" style={[styles.modalTitle, { color: textColor }]}>
                  Create Group Chat
                </ThemedText>
                <TouchableOpacity onPress={handleCloseModal} style={styles.closeButton}>
                  <MaterialIcons name="close" size={24} color={textColor} />
                </TouchableOpacity>
              </ThemedView>

              <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
                {/* Name Input */}
                <ThemedView style={styles.formSection}>
                  <ThemedText style={[styles.label, { color: textColor }]}>Group Name *</ThemedText>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: inputBackgroundColor,
                        color: textColor,
                        borderColor,
                      },
                    ]}
                    placeholder="Enter group chat name"
                    placeholderTextColor={placeholderColor}
                    value={formData.name}
                    onChangeText={(text) => setFormData((prev) => ({ ...prev, name: text }))}
                    maxLength={100}
                  />
                </ThemedView>

                {/* Search Input */}
                <ThemedView style={styles.formSection}>
                  <ThemedText style={[styles.label, { color: textColor }]}>Search Participants</ThemedText>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: inputBackgroundColor,
                        color: textColor,
                        borderColor,
                      },
                    ]}
                    placeholder="Search agents or users..."
                    placeholderTextColor={placeholderColor}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                </ThemedView>

                {/* Participants Selection */}
                <ThemedView style={styles.formSection}>
                  <ThemedText style={[styles.label, { color: textColor }]}>
                    Select Participants ({formData.selectedAgentIds.length + formData.selectedUserIds.length} selected)
                  </ThemedText>
                  
                  {isLoadingParticipants ? (
                    <ThemedView style={styles.loadingParticipantsContainer}>
                      <ActivityIndicator size="small" color={tintColor} />
                      <ThemedText style={[styles.loadingParticipantsText, { color: textColor }]}>
                        Loading participants...
                      </ThemedText>
                    </ThemedView>
                  ) : participantsError ? (
                    <ThemedView style={styles.errorContainer}>
                      <ThemedText style={styles.errorText}>{participantsError}</ThemedText>
                    </ThemedView>
                  ) : availableParticipants.length === 0 ? (
                    <ThemedText style={[styles.emptySelectionText, { color: textColor }]}>
                      No participants found
                    </ThemedText>
                  ) : (
                    <ThemedView style={styles.selectionContainer}>
                      {availableParticipants.map((participant) => {
                        // Categorize by type: agent -> agentIds, user -> userIds
                        const isAgent = participant.type === 'agent';
                        const isUser = participant.type === 'user';
                        const isSelected = isAgent
                          ? formData.selectedAgentIds.includes(participant.id)
                          : isUser
                          ? formData.selectedUserIds.includes(participant.id)
                          : false;
                        
                        return (
                          <TouchableOpacity
                            key={participant.id}
                            style={[
                              styles.selectionItem,
                              {
                                backgroundColor: isSelected ? tintColor : inputBackgroundColor,
                                borderColor: isSelected ? tintColor : borderColor,
                              },
                            ]}
                            onPress={() => {
                              // Always use the correct handler based on participant type
                              if (participant.type === 'agent') {
                                handleToggleAgent(participant.id);
                              } else if (participant.type === 'user') {
                                handleToggleUser(participant.id);
                              }
                            }}
                            activeOpacity={0.7}>
                            <MaterialIcons
                              name={isSelected ? 'check-circle' : 'radio-button-unchecked'}
                              size={20}
                              color={isSelected ? '#fff' : textColor}
                            />
                            <MaterialIcons
                              name={isAgent ? 'smart-toy' : 'person'}
                              size={20}
                              color={isSelected ? '#fff' : textColor}
                              style={{ marginLeft: 4 }}
                            />
                            <ThemedText
                              style={[
                                styles.selectionItemText,
                                { color: isSelected ? '#fff' : textColor },
                              ]}>
                              {participant.displayName}
                              {isAgent && participant.agentName && participant.agentName !== participant.displayName && (
                                <ThemedText style={{ opacity: 0.7 }}> ({participant.agentName})</ThemedText>
                              )}
                            </ThemedText>
                          </TouchableOpacity>
                        );
                      })}
                    </ThemedView>
                  )}
                </ThemedView>

                {/* Agent Order (if agents selected) */}
                {formData.selectedAgentIds.length > 1 && (
                  <ThemedView style={styles.formSection}>
                    <ThemedText style={[styles.label, { color: textColor }]}>
                      Agent Response Order (Optional)
                    </ThemedText>
                    <ThemedText style={[styles.hintText, { color: textColor }]}>
                      Agents will respond in this order. Use arrows to reorder.
                    </ThemedText>
                    <ThemedView style={styles.orderContainer}>
                      {formData.selectedAgentIds.map((agentId, index) => {
                        const participant = availableAgents.find((p) => p.id === agentId);
                        return (
                          <ThemedView
                            key={agentId}
                            style={[
                              styles.orderItem,
                              {
                                backgroundColor: inputBackgroundColor,
                                borderColor,
                              },
                            ]}>
                            <MaterialIcons name="drag-handle" size={20} color={textColor} />
                            <ThemedText style={[styles.orderItemText, { color: textColor }]}>
                              {index + 1}. {participant?.displayName || agentId}
                            </ThemedText>
                            <ThemedView style={styles.orderControls}>
                              <TouchableOpacity
                                style={[
                                  styles.orderButton,
                                  index === 0 && styles.orderButtonDisabled,
                                ]}
                                onPress={() => handleMoveAgentUp(index)}
                                disabled={index === 0}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                <MaterialIcons
                                  name="arrow-upward"
                                  size={18}
                                  color={index === 0 ? borderColor : textColor}
                                />
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[
                                  styles.orderButton,
                                  index === formData.selectedAgentIds.length - 1 && styles.orderButtonDisabled,
                                ]}
                                onPress={() => handleMoveAgentDown(index)}
                                disabled={index === formData.selectedAgentIds.length - 1}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                <MaterialIcons
                                  name="arrow-downward"
                                  size={18}
                                  color={index === formData.selectedAgentIds.length - 1 ? borderColor : textColor}
                                />
                              </TouchableOpacity>
                            </ThemedView>
                          </ThemedView>
                        );
                      })}
                    </ThemedView>
                  </ThemedView>
                )}

                {/* Error Message */}
                {createError && (
                  <ThemedView style={styles.errorContainer}>
                    <ThemedText style={styles.errorText}>{createError}</ThemedText>
                  </ThemedView>
                )}

                {/* Create Button */}
                <TouchableOpacity
                  style={[
                    styles.submitButton,
                    {
                      backgroundColor:
                        formData.name.trim() &&
                        (formData.selectedAgentIds.length > 0 || formData.selectedUserIds.length > 0) &&
                        !isCreating
                          ? tintColor
                          : borderColor,
                    },
                  ]}
                  onPress={handleCreateGroupChat}
                  disabled={
                    !formData.name.trim() ||
                    (formData.selectedAgentIds.length === 0 && formData.selectedUserIds.length === 0) ||
                    isCreating
                  }>
                  {isCreating ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <ThemedText style={styles.submitButtonText}>Create Group Chat</ThemedText>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </ThemedView>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 0,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    opacity: 0.7,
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
    marginBottom: 16,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    opacity: 0.7,
    textAlign: 'center',
  },
  groupChatCard: {
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupChatContent: {
    padding: 16,
    paddingVertical: 12,
  },
  groupChatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  groupChatIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  groupChatInfo: {
    flex: 1,
  },
  groupChatName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  groupChatMeta: {
    fontSize: 14,
    opacity: 0.6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    minHeight: 400,
    paddingTop: 20,
    flex: 1,
  },
  modalScrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  closeButton: {
    padding: 4,
  },
  formSection: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  hintText: {
    fontSize: 12,
    opacity: 0.7,
    marginBottom: 8,
    fontStyle: 'italic',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    minHeight: 48,
  },
  selectionContainer: {
    gap: 8,
  },
  selectionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
  },
  selectionItemText: {
    fontSize: 16,
    flex: 1,
  },
  emptySelectionText: {
    fontSize: 14,
    opacity: 0.6,
    textAlign: 'center',
    padding: 16,
  },
  orderContainer: {
    gap: 8,
    marginTop: 8,
  },
  orderItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
  },
  orderItemText: {
    fontSize: 16,
    flex: 1,
  },
  orderControls: {
    flexDirection: 'row',
    gap: 4,
  },
  orderButton: {
    padding: 4,
    borderRadius: 4,
  },
  orderButtonDisabled: {
    opacity: 0.3,
  },
  errorContainer: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: {
    color: '#C62828',
    fontSize: 14,
  },
  submitButton: {
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 32,
    marginTop: 8,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  loadingParticipantsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  loadingParticipantsText: {
    fontSize: 14,
    opacity: 0.7,
  },
});
