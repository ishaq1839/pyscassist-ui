import { Animated3DAvatar } from '@/components/avatar/Animated3DAvatar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useChatWebSocket } from '@/hooks/useChatWebSocket';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addMessage, addOptimisticMessage, clearError, setCurrentChatFromListItem } from '@/store/slices/chatSlice';
import { store } from '@/store/store';
import { fetchAgentDetail } from '@/store/thunks/agentThunks';
import { fetchChatDetail, fetchChatHistory, fetchChats, sendMessage } from '@/store/thunks/chatThunks';
import { isSpeechToTextConfigured, transcribeAudio } from '@/utils/speechToText';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useFocusEffect } from '@react-navigation/native';
import { Audio } from 'expo-av';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface VoiceSettings {
  voiceId?: string;
  language?: string;
  rate?: number;
  pitch?: number;
}

export default function VoiceChatScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { chats, isLoading, error, currentChatMessages, currentChat } = useAppSelector((state) => state.chat);
  const { agents } = useAppSelector((state) => state.profile);
  const { user } = useAppSelector((state) => state.auth);
  const { currentAgent } = useAppSelector((state) => state.agent);

  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showText, setShowText] = useState(false);
  const [transcribedText, setTranscribedText] = useState<string>('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const transcriptScrollViewRef = useRef<ScrollView>(null);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const speechQueueRef = useRef<string[]>([]);
  const isProcessingQueueRef = useRef(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const cardBackgroundColor = useThemeColor(
    { light: '#FFFFFF', dark: '#1F2C34' },
    'background'
  );
  const metaTextColor = useThemeColor({ light: '#667781', dark: '#8696A0' }, 'text');

  // Filter chats to show only agent chats
  const agentChats = useMemo(() => {
    return chats.filter((chat) => chat.chatType === 'agent');
  }, [chats]);

  // Get agent map for display names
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

  // Get selected chat details
  const selectedChat = useMemo(() => {
    return chats.find((chat) => chat.chatId === selectedChatId);
  }, [chats, selectedChatId]);

  // Get agent details for voice settings
  const selectedAgent = useMemo(() => {
    if (!selectedChat?.agentId) return null;
    const allAgents = [
      ...(agents.therapist || []),
      ...(agents.counselor || []),
      ...(agents.friend || []),
      ...(agents.custom || []),
    ];
    return allAgents.find((agent) => agent.agentId === selectedChat.agentId) || null;
  }, [selectedChat, agents]);

  // Get voice settings from agent
  // Note: Profile agents don't have full details, so we use defaults
  // Voice settings would be stored in agent.selfProfile.permanentTraits.voiceSettings
  // when fetched from agent detail endpoint
  const getVoiceSettings = useCallback((): VoiceSettings => {
    // For now, use defaults since profile agents don't have full details
    // In the future, you could fetch agent detail to get voice settings
    // or store them in a separate cache
    return {
      language: 'en-US',
      rate: 1.0,
      pitch: 1.0,
    };
  }, []);

  // Request audio permissions
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Audio.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(
            'Permission Required',
            'Microphone permission is required for voice chat. Please enable it in settings.'
          );
        }
      } catch (err) {
        console.error('Error requesting audio permissions:', err);
      }
    })();
  }, []);

  // Set up audio mode
  useEffect(() => {
    (async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });
      } catch (err) {
        console.error('Error setting audio mode:', err);
      }
    })();
  }, []);

  // Fetch chats on mount and focus
  useEffect(() => {
    dispatch(fetchChats());
  }, [dispatch]);

  useFocusEffect(
    useCallback(() => {
      dispatch(fetchChats());
    }, [dispatch])
  );

  // WebSocket hook for real-time messages
  const {
    isConnected: wsConnected,
    sendMessage: wsSendMessage,
  } = useChatWebSocket({
    chatId: selectedChatId || undefined,
    enabled: !!selectedChatId,
    onAgentResponse: (response) => {
      // Handle agent response - speak it
      if (response.agentMessage && response.agentMessage.content) {
        speakText(response.agentMessage.content);
      }
      // Also add to messages if not already there
      const state = store.getState() as any;
      const messages = state.chat.currentChatMessages || [];
      const messageExists = messages.some((msg: any) => 
        msg.messageId === response.agentMessage?.messageId
      );
      if (!messageExists && response.agentMessage) {
        dispatch(addMessage(response.agentMessage));
      }
      // Scroll to bottom when agent responds
      setTimeout(() => {
        transcriptScrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    },
  });

  // Animate pulse when recording
  useEffect(() => {
    if (isRecording) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isRecording, pulseAnim]);

  // Speech-to-Text wrapper
  const transcribeAudioFile = async (uri: string): Promise<string> => {
    try {
      setIsTranscribing(true);
      
      if (!isSpeechToTextConfigured()) {
        throw new Error(
          'Speech-to-Text not configured. Please set EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY in your .env file.'
        );
      }

      const transcribed = await transcribeAudio(uri);
      setIsTranscribing(false);
      return transcribed;
    } catch (error) {
      setIsTranscribing(false);
      console.error('Error transcribing audio:', error);
      throw error;
    }
  };

  // Text-to-Speech function
  const speakText = useCallback((text: string) => {
    if (!text.trim()) return;

    // Add to queue
    speechQueueRef.current.push(text);
    processSpeechQueue();
  }, []);

  // Process speech queue
  const processSpeechQueue = useCallback(() => {
    if (isProcessingQueueRef.current || speechQueueRef.current.length === 0) {
      return;
    }

    isProcessingQueueRef.current = true;
    setIsSpeaking(true);

    const text = speechQueueRef.current.shift();
    if (!text) {
      isProcessingQueueRef.current = false;
      setIsSpeaking(false);
      return;
    }

    const voiceSettings = getVoiceSettings();

    Speech.speak(text, {
      language: voiceSettings.language,
      pitch: voiceSettings.pitch || 1.0,
      rate: voiceSettings.rate || 1.0,
      onDone: () => {
        // Process next item in queue
        setTimeout(() => {
          isProcessingQueueRef.current = false;
          if (speechQueueRef.current.length > 0) {
            processSpeechQueue();
          } else {
            setIsSpeaking(false);
          }
        }, 100);
      },
      onStopped: () => {
        isProcessingQueueRef.current = false;
        setIsSpeaking(false);
      },
      onError: (error) => {
        console.error('Speech error:', error);
        isProcessingQueueRef.current = false;
        setIsSpeaking(false);
        // Continue with next item
        if (speechQueueRef.current.length > 0) {
          processSpeechQueue();
        }
      },
    });
  }, [getVoiceSettings]);

  // Start recording
  const startRecording = async () => {
    try {
      if (isRecording) return;

      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Microphone permission is required.');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Use recording options compatible with Google Cloud Speech-to-Text
      // expo-av requires BOTH android and ios properties, even if we're on one platform
      // Google Cloud supports: LINEAR16 (PCM), FLAC, OGG_OPUS, AMR_WB, etc.
      const recordingOptions: Audio.RecordingOptions = {
        android: {
          // Use AMR_WB which is well supported by Google Cloud
          extension: '.3gp',
          outputFormat: Audio.AndroidOutputFormat.AMR_WB,
          audioEncoder: Audio.AndroidAudioEncoder.AMR_WB,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 128000,
        },
        ios: {
          // Use Linear PCM (WAV-like) which Google Cloud supports
          extension: '.caf',
          outputFormat: Audio.IOSOutputFormat.LINEARPCM,
          audioQuality: Audio.IOSAudioQuality.HIGH,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 128000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          // Use WebM with Opus codec
          mimeType: 'audio/webm;codecs=opus',
          bitsPerSecond: 128000,
        },
      };
      
      console.log('🎤 [Voice Chat] Recording options:', {
        platform: Platform.OS,
        options: recordingOptions,
      });

      const { recording: newRecording } = await Audio.Recording.createAsync(
        recordingOptions
      );

      console.log('🎤 [Voice Chat] Recording started');
      recordingRef.current = newRecording;
      setRecording(newRecording);
      setIsRecording(true);
    } catch (err) {
      console.error('❌ [Voice Chat] Failed to start recording:', err);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  // Stop recording and transcribe
  const stopRecording = async () => {
    try {
      if (!recordingRef.current) return;

      console.log('🛑 [Voice Chat] Stopping recording...');
      setIsRecording(false);
      
      const status = await recordingRef.current.getStatusAsync();
      console.log('📊 [Voice Chat] Recording status:', {
        durationMillis: status.durationMillis,
        canRecord: status.canRecord,
        isRecording: status.isRecording,
      });

      // Check if recording has minimum duration (at least 0.5 seconds)
      if (status.durationMillis && status.durationMillis < 500) {
        await recordingRef.current.stopAndUnloadAsync();
        recordingRef.current = null;
        setRecording(null);
        Alert.alert('Recording Too Short', 'Please record for at least half a second.');
        return;
      }

      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      console.log('💾 [Voice Chat] Recording saved to:', uri);
      if (uri) {
        console.log('📁 [Voice Chat] Audio file format:', uri.split('.').pop()?.toUpperCase() || 'unknown');
      }
      recordingRef.current = null;
      setRecording(null);

      if (uri) {
        setRecordingUri(uri);
        // Transcribe audio
        try {
          console.log('🔄 [Voice Chat] Starting transcription...');
          const transcribed = await transcribeAudioFile(uri);
          
          // Check if transcription was successful
          if (!transcribed || typeof transcribed !== 'string') {
            throw new Error('Transcription returned invalid result');
          }
          
          console.log('✅ [Voice Chat] Transcription successful:', transcribed);
          setTranscribedText(transcribed);
          
          // Send message if we have a selected chat
          if (selectedChatId && transcribed.trim()) {
            await sendVoiceMessage(transcribed);
          }
        } catch (error: unknown) {
          console.error('Transcription error:', error);
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          
          // Provide helpful error message for missing API key
          let alertMessage = errorMessage;
          if (errorMessage.includes('not configured') || errorMessage.includes('API key')) {
            alertMessage = 'Speech-to-Text is not configured. Please set EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY in your .env file and restart the app. See README.md for setup instructions.';
          }
          
          // Show fallback: allow user to edit transcribed text
          Alert.alert(
            'Transcription Failed',
            alertMessage || 'Could not transcribe audio. Please try again or use text input.',
            [
              {
                text: 'OK',
                onPress: () => {
                  setTranscribedText('');
                  setRecordingUri(null);
                },
              },
            ]
          );
        }
      }
    } catch (err) {
      console.error('Failed to stop recording:', err);
      Alert.alert('Error', 'Failed to stop recording.');
    }
  };

  // Send voice message
  const sendVoiceMessage = async (text: string) => {
    if (!selectedChatId || !text.trim() || !user?.userId) return;

    try {
      // Add optimistic message immediately so it appears in the transcript
      const tempMessageId = `temp-voice-${Date.now()}-${Math.random()}`;
      const maxSequenceNumber = currentChatMessages.length > 0 
        ? Math.max(...currentChatMessages.map(msg => msg.sequenceNumber || 0))
        : 0;
      
      dispatch(addOptimisticMessage({
        content: text.trim(),
        tempId: tempMessageId,
        sequenceNumber: maxSequenceNumber + 1,
      }));

      // Try WebSocket first
      if (wsConnected && wsSendMessage) {
        const sent = wsSendMessage(text);
        if (sent) {
          // Clear transcribed text after sending via WebSocket
          // The optimistic message will show in the transcript
          setTranscribedText('');
          setRecordingUri(null);
          return;
        }
      }

      // Fallback to REST API
      const result = await dispatch(
        sendMessage({
          chatId: selectedChatId,
          content: text.trim(),
        })
      ).unwrap();

      // Clear transcribed text after message is sent
      setTranscribedText('');
      setRecordingUri(null);

      // Speak agent response if available
      if (result.agentMessage?.content) {
        speakText(result.agentMessage.content);
      }
    } catch (error) {
      console.error('Error sending voice message:', error);
      Alert.alert('Error', 'Failed to send message. Please try again.');
      // Clear transcribed text on error
      setTranscribedText('');
      setRecordingUri(null);
    }
  };

  // Handle chat selection
  const handleChatSelect = (chatId: string) => {
    const chat = chats.find((c) => c.chatId === chatId);
    if (chat) {
      dispatch(setCurrentChatFromListItem(chat));
      setSelectedChatId(chatId);
      // Fetch chat detail and messages
      dispatch(fetchChatDetail(chatId));
      dispatch(fetchChatHistory({ chatId, limit: 50, offset: 0 }));
      // Fetch agent detail to get avatar if it's an agent chat
      if (chat.agentId) {
        dispatch(fetchAgentDetail(chat.agentId));
      }
    }
  };

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  // Get display name for chat
  const getChatDisplayName = (chat: any) => {
    if (chat.displayName) return chat.displayName;
    if (chat.chatType === 'agent' && chat.agentId) {
      return agentMap[chat.agentId] || 'Unknown Agent';
    }
    return 'Unknown';
  };

  const onRefresh = () => {
    dispatch(clearError());
    dispatch(fetchChats());
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
      <ThemedView style={styles.header}>
        <ThemedText type="title" style={styles.title}>
          Voice Chat
        </ThemedText>
        <TouchableOpacity
          style={[styles.toggleButton, { backgroundColor: showText ? tintColor : borderColor }]}
          onPress={() => setShowText(!showText)}
          activeOpacity={0.7}>
          <MaterialIcons
            name={showText ? 'visibility' : 'visibility-off'}
            size={20}
            color={showText ? '#fff' : textColor}
          />
        </TouchableOpacity>
      </ThemedView>

      {error && (
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText}>{error}</ThemedText>
        </ThemedView>
      )}

      {/* Chat Selection */}
      {!selectedChatId ? (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={onRefresh} />
          }>
          {isLoading && agentChats.length === 0 ? (
            <ThemedView style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={tintColor} />
              <ThemedText style={styles.loadingText}>Loading chats...</ThemedText>
            </ThemedView>
          ) : agentChats.length === 0 ? (
            <ThemedView style={styles.emptyContainer}>
              <MaterialIcons name="mic" size={64} color={textColor} style={{ opacity: 0.3 }} />
              <ThemedText style={[styles.emptyText, { color: textColor }]}>
                No agent chats yet
              </ThemedText>
              <ThemedText style={[styles.emptySubtext, { color: textColor }]}>
                Start a text chat with an agent first
              </ThemedText>
            </ThemedView>
          ) : (
            agentChats.map((chat) => (
              <TouchableOpacity
                key={chat.chatId}
                style={[styles.chatCard, { backgroundColor: cardBackgroundColor }]}
                onPress={() => handleChatSelect(chat.chatId)}
                activeOpacity={0.7}>
                <ThemedView style={styles.chatContent}>
                  <ThemedView style={styles.chatHeader}>
                    <ThemedText style={[styles.agentName, { color: textColor }]}>
                      {getChatDisplayName(chat)}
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
            ))
          )}
        </ScrollView>
      ) : (
        /* Voice Chat Interface */
        <View style={styles.voiceChatContainer}>
          {/* Selected Chat Info */}
          <ThemedView style={styles.selectedChatInfo}>
            <TouchableOpacity
              onPress={() => setSelectedChatId(null)}
              style={styles.backButton}>
              <MaterialIcons name="arrow-back" size={24} color={textColor} />
            </TouchableOpacity>
            <ThemedText style={[styles.selectedChatName, { color: textColor }]}>
              {selectedChat ? getChatDisplayName(selectedChat) : 'Voice Chat'}
            </ThemedText>
            {isSpeaking && (
              <View style={styles.speakingIndicator}>
                <MaterialIcons name="volume-up" size={20} color={tintColor} />
                <ThemedText style={[styles.speakingText, { color: tintColor }]}>
                  Speaking...
                </ThemedText>
              </View>
            )}
          </ThemedView>

          {/* Avatar Display */}
          <View style={styles.avatarContainer}>
            <Animated3DAvatar
              avatarUrl={currentAgent?.avatarUrl}
              isSpeaking={isSpeaking}
              isListening={isRecording}
              size={250}
            />
          </View>

          {/* Transcript (if enabled) */}
          {showText && (
            <ScrollView 
              ref={transcriptScrollViewRef}
              style={styles.transcriptContainer}
              contentContainerStyle={styles.transcriptContent}
              onContentSizeChange={() => {
                // Auto-scroll to bottom when content changes
                transcriptScrollViewRef.current?.scrollToEnd({ animated: true });
              }}>
              {currentChatMessages
                .filter((msg) => msg.chatId === selectedChatId)
                .sort((a, b) => {
                  // Sort by sequence number or timestamp
                  if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
                    return a.sequenceNumber - b.sequenceNumber;
                  }
                  return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
                })
                .map((msg) => {
                  const isCurrentUser = user?.userId && msg.userId === user.userId;
                  return (
                    <View
                      key={msg.messageId}
                      style={[
                        styles.messageBubble,
                        isCurrentUser ? styles.userMessage : styles.agentMessage,
                      ]}>
                      <ThemedText style={styles.messageText}>{msg.content}</ThemedText>
                      {msg.messageId.startsWith('temp-') && (
                        <ActivityIndicator size="small" color={tintColor} style={styles.sendingIndicator} />
                      )}
                    </View>
                  );
                })}
              {/* Show transcribed text while transcribing or before sending */}
              {transcribedText && (
                <View style={[styles.messageBubble, styles.userMessage]}>
                  <ThemedText style={styles.messageText}>{transcribedText}</ThemedText>
                  {isTranscribing && (
                    <View style={styles.processingContainer}>
                      <ActivityIndicator size="small" color={tintColor} />
                      <ThemedText style={[styles.processingText, { color: metaTextColor }]}>
                        Processing...
                      </ThemedText>
                    </View>
                  )}
                </View>
              )}
              {/* Show loader when transcribing but no text yet */}
              {isTranscribing && !transcribedText && (
                <View style={[styles.messageBubble, styles.userMessage]}>
                  <View style={styles.processingContainer}>
                    <ActivityIndicator size="small" color={tintColor} />
                    <ThemedText style={[styles.processingText, { color: metaTextColor }]}>
                      Transcribing audio...
                    </ThemedText>
                  </View>
                </View>
              )}
            </ScrollView>
          )}

          {/* Microphone Button */}
          <View style={styles.microphoneContainer}>
            <TouchableOpacity
              style={[
                styles.microphoneButton,
                { backgroundColor: isRecording ? '#FF3B30' : tintColor },
              ]}
              onPress={isRecording ? stopRecording : startRecording}
              disabled={isTranscribing || isSpeaking}
              activeOpacity={0.8}>
              <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                <MaterialIcons
                  name={isRecording ? 'stop' : 'mic'}
                  size={48}
                  color="#fff"
                />
              </Animated.View>
            </TouchableOpacity>
            <ThemedText style={[styles.microphoneHint, { color: metaTextColor }]}>
              {isRecording
                ? 'Tap to stop recording'
                : isTranscribing
                ? 'Transcribing...'
                : isSpeaking
                ? 'Agent is speaking...'
                : 'Tap to start recording'}
            </ThemedText>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  toggleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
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
  },
  emptySubtext: {
    fontSize: 14,
    opacity: 0.7,
    textAlign: 'center',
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
    padding: 16,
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
  voiceChatContainer: {
    flex: 1,
  },
  selectedChatInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
  },
  avatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    minHeight: 250,
  },
  backButton: {
    marginRight: 12,
    padding: 4,
  },
  selectedChatName: {
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
  },
  speakingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
  },
  speakingText: {
    fontSize: 12,
    marginLeft: 4,
  },
  transcriptContainer: {
    flex: 1,
  },
  transcriptContent: {
    padding: 16,
    paddingBottom: 20,
  },
  messageBubble: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    maxWidth: '80%',
  },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#DCF8C6',
  },
  agentMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
  },
  messageText: {
    fontSize: 15,
    color: '#111B21',
  },
  processingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  processingText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  sendingIndicator: {
    marginTop: 4,
  },
  microphoneContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  microphoneButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  microphoneHint: {
    marginTop: 16,
    fontSize: 14,
    textAlign: 'center',
  },
});
