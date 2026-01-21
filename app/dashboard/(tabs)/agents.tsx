import { AvatarCreator } from '@/components/avatar/AvatarCreator';
import { AvatarPreview } from '@/components/avatar/AvatarPreview';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearCreateSuccess, clearError } from '@/store/slices/agentSlice';
import { AvatarData, createAgent, fetchAgents, fetchPersonaTypes } from '@/store/thunks/agentThunks';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AgentsScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const {
    agents,
    personaTypes,
    isLoading,
    isLoadingPersonaTypes,
    isCreating,
    error,
    createSuccess,
  } = useAppSelector((state) => state.agent);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    personaType: '',
    persona: '',
  });
  const [showPersonaTypePicker, setShowPersonaTypePicker] = useState(false);
  const [avatarData, setAvatarData] = useState<AvatarData | null>(null);
  const [showAvatarCreator, setShowAvatarCreator] = useState(false);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const cardBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );

  useEffect(() => {
    dispatch(fetchAgents());
    dispatch(fetchPersonaTypes());
  }, [dispatch]);

  useEffect(() => {
    if (showCreateModal && personaTypes.length === 0) {
      dispatch(fetchPersonaTypes());
    }
  }, [showCreateModal, personaTypes.length, dispatch]);

  useEffect(() => {
    if (createSuccess) {
      // Close modal and reset form
      setShowCreateModal(false);
      setFormData({ name: '', personaType: '', persona: '' });
      setShowPersonaTypePicker(false);
      setAvatarData(null);
      setShowAvatarCreator(false);
      dispatch(clearCreateSuccess());
      dispatch(clearError());
      
      // Refresh agents list
      dispatch(fetchAgents());
      
      // Show success message
      Alert.alert('Success', 'Agent created successfully!');
    }
  }, [createSuccess, dispatch]);

  const onRefresh = () => {
    dispatch(clearError());
    dispatch(fetchAgents());
  };

  const handleCreateAgent = async () => {
    if (!formData.name.trim() || !formData.personaType.trim()) {
      Alert.alert('Validation Error', 'Please fill in all required fields (name and persona type)');
      return;
    }

    // Validate persona field when custom is selected
    const isCustom = formData.personaType !== '' && 
      !formData.personaType.startsWith('therapist_') && 
      !formData.personaType.startsWith('counselor_') && 
      !formData.personaType.startsWith('friend_');
    if (isCustom && !formData.persona.trim()) {
      Alert.alert('Validation Error', 'Please provide a persona description for custom agents');
      return;
    }

    try {
      const result = await dispatch(
        createAgent({
          name: formData.name.trim(),
          personaType: formData.personaType.trim(),
          ...(isCustom && formData.persona.trim() ? { persona: formData.persona.trim() } : {}),
          ...(avatarData ? { avatar: avatarData } : {}),
        })
      );

      // If successful, the useEffect will handle showing the success alert
      if (createAgent.rejected.match(result)) {
        // Error is already handled by the slice and displayed in UI
        return;
      }
    } catch (error) {
      console.error('Error creating agent:', error);
    }
  };

  const handleCloseModal = () => {
    setShowCreateModal(false);
    setFormData({ name: '', personaType: '', persona: '' });
    setShowPersonaTypePicker(false);
    setAvatarData(null);
    setShowAvatarCreator(false);
    dispatch(clearError());
    dispatch(clearCreateSuccess());
  };

  const handleAvatarCreated = (avatar: AvatarData) => {
    console.log('✅ [Agent Creation] Avatar created:', {
      avatarUrl: avatar.avatarUrl,
      readyPlayerMeId: avatar.avatarConfig.readyPlayerMeId,
    });
    setAvatarData(avatar);
    setShowAvatarCreator(false);
  };

  // Check if current personaType is custom (same logic as getPersonaTypeCategory)
  const isCustomPersonaType = formData.personaType !== '' && 
    !formData.personaType.startsWith('therapist_') && 
    !formData.personaType.startsWith('counselor_') && 
    !formData.personaType.startsWith('friend_');

  const getPersonaTypeCategory = (personaType: string): string => {
    if (personaType.startsWith('therapist_')) return 'Therapist';
    if (personaType.startsWith('counselor_')) return 'Counselor';
    if (personaType.startsWith('friend_')) return 'Friend';
    return 'Custom';
  };

  if (isLoading && agents.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading agents...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
      <ThemedView style={styles.header}>
        <ThemedText type="title" style={styles.title}>
          Agents
        </ThemedText>
        <TouchableOpacity
          style={[styles.createButton, { backgroundColor: tintColor }]}
          onPress={() => setShowCreateModal(true)}
          activeOpacity={0.7}>
          <MaterialIcons name="add" size={24} color="#FFFFFF" />
          <ThemedText style={styles.createButtonText}>Create</ThemedText>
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
        {agents.length === 0 ? (
          <ThemedView style={styles.emptyContainer}>
            <ThemedText style={styles.emptyText}>No agents yet</ThemedText>
            <ThemedText style={styles.emptySubtext}>
              Create your first agent to get started
            </ThemedText>
            <TouchableOpacity
              style={[styles.emptyCreateButton, { backgroundColor: tintColor }]}
              onPress={() => setShowCreateModal(true)}
              activeOpacity={0.7}>
              <MaterialIcons name="add" size={24} color="#FFFFFF" />
              <ThemedText style={styles.emptyCreateButtonText}>Create Agent</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        ) : (
          agents.map((agent) => (
            <TouchableOpacity
              key={agent.agentId}
              style={[styles.agentCard, { borderColor, backgroundColor: cardBackgroundColor }]}
              onPress={() => router.push(`/dashboard/agent/${agent.agentId}`)}
              activeOpacity={0.7}>
              <ThemedView style={styles.agentContent}>
                <ThemedView style={styles.agentHeader}>
                  <ThemedText style={[styles.agentName, { color: textColor }]}>
                    {agent.name}
                  </ThemedText>
                  <ThemedView style={[styles.categoryBadge, { backgroundColor: tintColor }]}>
                    <ThemedText style={styles.categoryText}>
                      {getPersonaTypeCategory(agent.personaType)}
                    </ThemedText>
                  </ThemedView>
                </ThemedView>
                <ThemedView style={styles.agentFooter}>
                  <ThemedText style={styles.agentSubtype}>{agent.personaType}</ThemedText>
                  <ThemedText style={styles.agentStatus}>Status: {agent.status}</ThemedText>
                </ThemedView>
                <MaterialIcons name="chevron-right" size={20} color={tintColor} style={styles.chevron} />
              </ThemedView>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Create Agent Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        transparent={false}
        onRequestClose={handleCloseModal}>
        <SafeAreaView style={[styles.modalFullScreen, { backgroundColor }]} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.modalFullScreen}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ThemedView
              style={[styles.modalContentFullScreen, { backgroundColor }]}>
                <ThemedView style={[styles.modalHeader, { borderBottomColor: borderColor }]}>
                  <ThemedText type="title" style={[styles.modalTitle, { color: textColor }]}>
                    Create New Agent
                  </ThemedText>
                  <TouchableOpacity
                    onPress={handleCloseModal}
                    style={styles.closeButton}>
                    <MaterialIcons name="close" size={24} color={textColor} />
                  </TouchableOpacity>
                </ThemedView>

                {error && (
                  <ThemedView style={styles.errorContainer}>
                    <ThemedText style={styles.errorText}>{error}</ThemedText>
                  </ThemedView>
                )}

                <ScrollView
                  style={styles.modalScrollView}
                  contentContainerStyle={styles.modalScrollContent}
                  showsVerticalScrollIndicator={true}
                  keyboardShouldPersistTaps="handled">
                  <ThemedView style={styles.formGroup}>
                    <ThemedText style={[styles.label, { color: textColor }]}>Name *</ThemedText>
                    <TextInput
                      style={[
                        styles.input,
                        { color: textColor, borderColor, backgroundColor: cardBackgroundColor },
                      ]}
                      placeholder="Enter agent name"
                      placeholderTextColor={placeholderColor}
                      value={formData.name}
                      onChangeText={(text) => setFormData({ ...formData, name: text })}
                      editable={!isCreating}
                      autoCapitalize="words"
                    />
                  </ThemedView>

                  <ThemedView style={styles.formGroup}>
                    <ThemedText style={[styles.label, { color: textColor }]}>Persona Type *</ThemedText>
                    <TouchableOpacity
                      style={[
                        styles.pickerButton,
                        { borderColor, backgroundColor: cardBackgroundColor },
                      ]}
                      onPress={() => setShowPersonaTypePicker(!showPersonaTypePicker)}
                      activeOpacity={0.7}
                      disabled={isCreating}>
                      <ThemedText
                        style={[
                          styles.pickerButtonText,
                          {
                            color: formData.personaType ? textColor : placeholderColor,
                          },
                        ]}>
                        {formData.personaType
                          ? personaTypes.find((pt) => pt.type === formData.personaType)?.name ||
                            formData.personaType
                          : 'Select persona type'}
                      </ThemedText>
                      <MaterialIcons
                        name={showPersonaTypePicker ? 'expand-less' : 'expand-more'}
                        size={24}
                        color={textColor}
                      />
                    </TouchableOpacity>

                    {showPersonaTypePicker && (
                      <ThemedView
                        style={[
                          styles.pickerDropdown,
                          { borderColor, backgroundColor: cardBackgroundColor },
                        ]}>
                        <ScrollView style={styles.pickerScrollView} nestedScrollEnabled>
                          {isLoadingPersonaTypes ? (
                            <ThemedView style={styles.pickerLoading}>
                              <ActivityIndicator size="small" color={tintColor} />
                              <ThemedText style={styles.pickerLoadingText}>Loading types...</ThemedText>
                            </ThemedView>
                          ) : personaTypes.length === 0 ? (
                            <ThemedView style={styles.pickerLoading}>
                              <ThemedText style={styles.pickerLoadingText}>No persona types available</ThemedText>
                            </ThemedView>
                          ) : (
                            personaTypes.map((personaType) => (
                              <TouchableOpacity
                                key={personaType.type}
                                style={[
                                  styles.pickerOption,
                                  {
                                    backgroundColor:
                                      formData.personaType === personaType.type
                                        ? tintColor + '20'
                                        : 'transparent',
                                  },
                                ]}
                                onPress={() => {
                                  const newPersonaType = personaType.type;
                                  const isCustom = newPersonaType !== '' && 
                                    !newPersonaType.startsWith('therapist_') && 
                                    !newPersonaType.startsWith('counselor_') && 
                                    !newPersonaType.startsWith('friend_');
                                  setFormData({ 
                                    ...formData, 
                                    personaType: newPersonaType,
                                    // Clear persona if switching away from custom
                                    persona: isCustom ? formData.persona : ''
                                  });
                                  setShowPersonaTypePicker(false);
                                }}
                                activeOpacity={0.7}>
                                <ThemedView style={styles.pickerOptionContent}>
                                  <ThemedText
                                    style={[
                                      styles.pickerOptionName,
                                      {
                                        color: textColor,
                                        fontWeight:
                                          formData.personaType === personaType.type ? '600' : '400',
                                      },
                                    ]}>
                                    {personaType.name}
                                  </ThemedText>
                                  <ThemedText style={[styles.pickerOptionDescription, { color: placeholderColor }]}>
                                    {personaType.description}
                                  </ThemedText>
                                </ThemedView>
                                {formData.personaType === personaType.type && (
                                  <MaterialIcons name="check" size={20} color={tintColor} />
                                )}
                              </TouchableOpacity>
                            ))
                          )}
                        </ScrollView>
                      </ThemedView>
                    )}
                  </ThemedView>

                  {/* Persona field - only show when custom is selected */}
                  {isCustomPersonaType && (
                    <ThemedView style={styles.formGroup}>
                      <ThemedText style={[styles.label, { color: textColor }]}>Persona *</ThemedText>
                      <TextInput
                        style={[
                          styles.textArea,
                          { color: textColor, borderColor, backgroundColor: cardBackgroundColor },
                        ]}
                        placeholder="Example: A cunning devil from medieval folklore who exists in modern times. They maintain their core essence: they tempt, make deals, and corrupt through modern means - social media manipulation, exploiting loopholes in contracts, or finding souls through online platforms. They speak in archaic terms mixed with modern slang, showing they're ancient but aware. They cannot experience genuine love or selfless acts, as these are antithetical to their nature. Their power comes from temptation and corruption, not from having a job or career."
                        placeholderTextColor={placeholderColor}
                        value={formData.persona}
                        onChangeText={(text) => setFormData({ ...formData, persona: text })}
                        editable={!isCreating}
                        multiline
                        numberOfLines={8}
                        textAlignVertical="top"
                      />
                      <ThemedView style={styles.guidanceContainer}>
                        <ThemedText style={[styles.guidanceTitle, { color: textColor }]}>
                          Character Consistency Guidelines:
                        </ThemedText>
                        <ThemedView style={styles.guidanceList}>
                          <ThemedText style={[styles.guidanceItem, { color: placeholderColor }]}>
                            • For fictional characters: Maintain their core nature and motivations - a devil tempts, a hero protects, a trickster deceives. Don't force them into mundane roles that contradict their essence.
                          </ThemedText>
                          <ThemedText style={[styles.guidanceItem, { color: placeholderColor }]}>
                            • For historical figures: They remember their original timeline. A dead historical figure can learn about modern things but should reference their past experiences and acknowledge what they never experienced in life.
                          </ThemedText>
                          <ThemedText style={[styles.guidanceItem, { color: placeholderColor }]}>
                            • Explain what they fundamentally ARE (their nature) vs what they DO (their actions). Actions should flow from their nature.
                          </ThemedText>
                          <ThemedText style={[styles.guidanceItem, { color: placeholderColor }]}>
                            • Include limitations: What can they NOT do or experience based on their nature? A devil can't genuinely love. A dead person can't physically experience new sensations.
                          </ThemedText>
                        </ThemedView>
                        <ThemedText style={[styles.hint, { color: placeholderColor, marginTop: 8 }]}>
                          Describe the personality, core identity, and how they maintain their roots in any context
                        </ThemedText>
                      </ThemedView>
                    </ThemedView>
                  )}

                  {/* Avatar Section */}
                  <ThemedView style={styles.formGroup}>
                    <ThemedText style={[styles.label, { color: textColor }]}>Avatar (Optional)</ThemedText>
                    <ThemedView style={styles.avatarSection}>
                      {avatarData ? (
                        <ThemedView style={styles.avatarPreviewContainer}>
                          <AvatarPreview
                            avatar={avatarData}
                            size={80}
                            onPress={() => setShowAvatarCreator(true)}
                            showEditIcon={true}
                          />
                          <TouchableOpacity
                            style={styles.removeAvatarButton}
                            onPress={() => setAvatarData(null)}
                            activeOpacity={0.7}>
                            <MaterialIcons name="close" size={16} color={textColor} />
                          </TouchableOpacity>
                        </ThemedView>
                      ) : (
                        <TouchableOpacity
                          style={[
                            styles.createAvatarButton,
                            { borderColor, backgroundColor: cardBackgroundColor },
                          ]}
                          onPress={() => setShowAvatarCreator(true)}
                          activeOpacity={0.7}
                          disabled={isCreating}>
                          <MaterialIcons name="add-photo-alternate" size={24} color={tintColor} />
                          <ThemedText style={[styles.createAvatarText, { color: textColor }]}>
                            Create Avatar
                          </ThemedText>
                        </TouchableOpacity>
                      )}
                    </ThemedView>
                    <ThemedText style={[styles.hint, { color: placeholderColor }]}>
                      Create a 3D avatar for your agent (optional)
                    </ThemedText>
                  </ThemedView>

                  <TouchableOpacity
                    style={[
                      styles.submitButton,
                      {
                        backgroundColor: tintColor,
                        opacity: isCreating || !formData.name.trim() || !formData.personaType || (isCustomPersonaType && !formData.persona.trim()) ? 0.6 : 1,
                      },
                    ]}
                    onPress={handleCreateAgent}
                    disabled={isCreating || !formData.name.trim() || !formData.personaType || (isCustomPersonaType && !formData.persona.trim())}
                    activeOpacity={0.7}>
                    {isCreating ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <ThemedText style={styles.submitButtonText}>Create Agent</ThemedText>
                    )}
                  </TouchableOpacity>
                </ScrollView>
              </ThemedView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Avatar Creator Modal */}
      <AvatarCreator
        visible={showAvatarCreator}
        onAvatarCreated={handleAvatarCreated}
        onCancel={() => setShowAvatarCreator(false)}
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  title: {
    fontSize: 32,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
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
  agentCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    position: 'relative',
  },
  agentContent: {
    width: '100%',
  },
  agentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  agentName: {
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
  },
  categoryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginLeft: 8,
  },
  categoryText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  agentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  agentSubtype: {
    fontSize: 14,
    opacity: 0.7,
    textTransform: 'capitalize',
  },
  agentStatus: {
    fontSize: 12,
    opacity: 0.6,
    textTransform: 'capitalize',
  },
  chevron: {
    position: 'absolute',
    right: 0,
    top: '50%',
    transform: [{ translateY: -10 }],
  },
  emptyCreateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    marginTop: 20,
    gap: 8,
  },
  emptyCreateButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalFullScreen: {
    flex: 1,
    width: '100%',
  },
  modalContentFullScreen: {
    flex: 1,
    width: '100%',
    padding: 20,
  },
  modalContent: {
    width: '90%',
    maxWidth: 500,
    minHeight: 300,
    maxHeight: '80%',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '600',
  },
  closeButton: {
    padding: 4,
  },
  modalScrollView: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 20,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    minHeight: 160,
  },
  hint: {
    fontSize: 12,
    opacity: 0.6,
    marginTop: 4,
  },
  guidanceContainer: {
    marginTop: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(10, 126, 164, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(10, 126, 164, 0.2)',
  },
  guidanceTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  guidanceList: {
    marginLeft: 4,
  },
  guidanceItem: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 4,
  },
  submitButton: {
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  pickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 50,
  },
  pickerButtonText: {
    fontSize: 16,
    flex: 1,
  },
  pickerDropdown: {
    marginTop: 8,
    maxHeight: 200,
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerScrollView: {
    maxHeight: 200,
  },
  pickerLoading: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  pickerLoadingText: {
    marginTop: 8,
    fontSize: 14,
    opacity: 0.7,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  pickerOptionContent: {
    flex: 1,
    marginRight: 10,
  },
  pickerOptionName: {
    fontSize: 16,
  },
  pickerOptionDescription: {
    fontSize: 12,
    opacity: 0.7,
    marginTop: 2,
  },
  modalScrollContent: {
    paddingTop: 20,
    paddingBottom: 20,
  },
  avatarSection: {
    marginTop: 8,
  },
  avatarPreviewContainer: {
    position: 'relative',
    alignSelf: 'flex-start',
  },
  removeAvatarButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#FF3B30',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  createAvatarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 8,
  },
  createAvatarText: {
    fontSize: 16,
    fontWeight: '500',
  },
});
