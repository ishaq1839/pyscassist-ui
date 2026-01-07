import { useEffect, useState, useRef, useMemo } from 'react';
import {
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchChatDetail, sendMessage, fetchChatHistory, Message, fetchAvailableContacts } from '@/store/thunks/chatThunks';
import { clearError, clearChatHistory, clearCurrentChat, addMessages, addOptimisticMessage, replaceOptimisticMessage, addMessage, setCurrentChatFromListItem } from '@/store/slices/chatSlice';
import { useChatWebSocket } from '@/hooks/useChatWebSocket';
import { store } from '@/store/store';

export default function ChatDetailScreen() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const scrollViewRef = useRef<ScrollView>(null);

  const { currentChat, currentChatMessages, chatHistory, isLoading, isSending, isLoadingHistory, error, availableContacts, chats } = useAppSelector(
    (state) => state.chat
  );
  const { agents } = useAppSelector((state) => state.profile);
  const { user } = useAppSelector((state) => state.auth);
  
  // Determine if this is a user-to-user chat or agent chat using chatType
  const isUserChat = useMemo(() => {
    return currentChat?.chatType === 'user';
  }, [currentChat?.chatType]);
  
  // Get the userId for user chats (recipientId) or agentId for agent chats
  const otherUserId = useMemo(() => {
    if (isUserChat) {
      return currentChat?.recipientId;
    }
    return undefined;
  }, [isUserChat, currentChat?.recipientId]);

  const [messageText, setMessageText] = useState('');
  const [useWebSocket, setUseWebSocket] = useState(true); // Toggle between WebSocket and REST

  // Merge current messages with history for display, removing duplicates
  // Only show messages that belong to the current chat
  const allMessages = useMemo(() => {
    if (!currentChat || !chatId) {
      return [];
    }
    
    const messageMap = new Map<string, Message>();
    
    // Add chat history messages first (older messages) - filter by chatId
    chatHistory
      .filter((msg) => msg.chatId === chatId)
      .forEach((msg) => {
        // Use messageId as key to prevent duplicates
        if (!messageMap.has(msg.messageId)) {
          messageMap.set(msg.messageId, msg);
        }
      });
    
    // Add current chat messages (newer messages, will overwrite duplicates) - filter by chatId
    currentChatMessages
      .filter((msg) => msg.chatId === chatId)
      .forEach((msg) => {
        messageMap.set(msg.messageId, msg);
      });
    
    // Convert map to array and sort by sequence number or timestamp
    return Array.from(messageMap.values()).sort((a, b) => {
      // Sort by sequence number if available, otherwise by timestamp
      if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
        if (a.sequenceNumber !== b.sequenceNumber) {
          return a.sequenceNumber - b.sequenceNumber;
        }
        // If sequence numbers are equal, sort by timestamp
        return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
      }
      return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
    });
  }, [chatHistory, currentChatMessages, currentChat, chatId]);

  // WebSocket hook - enabled for both agent and user chats
  const { isConnected: wsConnected, error: wsError, sendMessage: wsSendMessage } = useChatWebSocket({
    agentId: isUserChat ? undefined : (currentChat?.agentId || undefined),
    recipientId: isUserChat ? otherUserId : undefined,
    chatId: currentChat?.chatId,
    enabled: !!currentChat && useWebSocket && (isUserChat ? !!otherUserId : !!currentChat?.agentId),
    onAgentResponse: (response) => {
      // Handle agent_response events (for agent chats only)
      // Response contains userMessage (sent) and agentMessage (agent's response)
      
      // Get current state
      const state = store.getState() as any;
      const messages = state.chat.currentChatMessages || [];
      
      // Handle user message (current user's sent message) - update the local message with server response
      if (response.userMessage) {
        const isCurrentUserMessage = response.userMessage.userId === user?.userId;
        const messageExists = messages.some((msg: any) => msg.messageId === response.userMessage.messageId);
        
        if (isCurrentUserMessage && !messageExists) {
          // Find the local message (temp ID) that matches this content
          const localMessage = [...messages]
            .reverse()
            .find((msg: any) => 
              msg.role === 'user' && 
              msg.messageId.startsWith('temp-') &&
              msg.userId === user?.userId &&
              msg.content === response.userMessage.content
            );
          
          if (localMessage) {
            // Update the local message with server response (replace temp ID with real ID)
            dispatch(replaceOptimisticMessage({
              tempId: localMessage.messageId,
              realMessage: response.userMessage,
            }));
          } else {
            // No local message found, just add the server message
            dispatch(addMessage(response.userMessage));
          }
        } else if (!messageExists) {
          // Not current user's message, just add it
          dispatch(addMessage(response.userMessage));
        }
      }
      
      // Handle agent response message
      if (response.agentMessage) {
        const messageExists = messages.some((msg: any) => msg.messageId === response.agentMessage.messageId);
        if (!messageExists) {
          dispatch(addMessage(response.agentMessage));
        }
      }
    },
    onUserMessage: (response) => {
      // Handle user_message events (for user-to-user chats)
      // Response contains message (the user's message) and chatId
      // Both sender and recipient receive this event
      
      if (!response.message) {
        console.warn('⚠️ [Chat] onUserMessage received without message');
        return;
      }
      
      // Get current state
      const state = store.getState() as any;
      const messages = state.chat.currentChatMessages || [];
      
      // Check if message already exists to avoid duplicates
      const messageExists = messages.some((msg: any) => msg.messageId === response.message.messageId);
      if (messageExists) {
        console.log('⚠️ [Chat] Message already exists, skipping:', response.message.messageId);
        return;
      }
      
      const isCurrentUserMessage = response.message.userId === user?.userId;
      
      if (isCurrentUserMessage) {
        // This is the current user's message - find and update the local message
        const localMessage = [...messages]
          .reverse()
          .find((msg: any) => 
            msg.role === 'user' && 
            msg.messageId.startsWith('temp-') &&
            msg.userId === user?.userId &&
            msg.content === response.message.content
          );
        
        if (localMessage) {
          // Update the local message with server response (replace temp ID with real ID)
          console.log('🔄 [Chat] Updating local message with server response:', localMessage.messageId, '->', response.message.messageId);
          dispatch(replaceOptimisticMessage({
            tempId: localMessage.messageId,
            realMessage: response.message,
          }));
        } else {
          // No local message found, just add the server message
          dispatch(addMessage(response.message));
        }
      } else {
        // This is another user's message - just add it
        console.log('➕ [Chat] Adding other user message:', response.message.messageId);
        dispatch(addMessage(response.message));
      }
    },
  });

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const inputBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );
  // Message time color - theme-aware
  const messageTimeColor = useThemeColor(
    { light: 'rgba(0, 0, 0, 0.5)', dark: 'rgba(255, 255, 255, 0.5)' },
    'text'
  );

  useEffect(() => {
    if (chatId) {
      // Only clear if switching to a different chat
      if (currentChat && currentChat.chatId !== chatId) {
        dispatch(clearChatHistory());
        dispatch(clearCurrentChat()); // Clear current chat messages
      } else if (!currentChat) {
        // If no current chat is set, clear history but don't clear currentChat
        // (it will be set from the chat list or fetched)
        dispatch(clearChatHistory());
      }
      
      // Reset scroll state
      setHasScrolledToBottom(false);
      setIsAtBottom(true);
      
      // If currentChat doesn't match chatId, we need to set it
      // This handles cases where navigation happens before setCurrentChatFromListItem
      if (!currentChat || currentChat.chatId !== chatId) {
        // Try to find the chat in the chats list
        const chatFromList = chats.find((c) => c.chatId === chatId);
        if (chatFromList) {
          dispatch(setCurrentChatFromListItem(chatFromList));
        }
      }
      
      // Fetch chat history when opening chat
      dispatch(fetchChatHistory({ chatId, limit: 20, offset: 0 }));
      // Fetch available contacts to get recipient names for user chats
      dispatch(fetchAvailableContacts({ limit: 100 }));
    }
  }, [chatId, dispatch, currentChat, chats]);

  // Track if user is at bottom of scroll
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);

  // Scroll to bottom when chat is first opened or when history is loaded
  useEffect(() => {
    if (chatHistory.length > 0 && !hasScrolledToBottom) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: false });
        setHasScrolledToBottom(true);
        setIsAtBottom(true);
      }, 300);
    }
  }, [chatHistory.length, hasScrolledToBottom]);

  // Scroll to bottom when new messages arrive (only if user is at bottom)
  useEffect(() => {
    if (allMessages.length > 0 && isAtBottom) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [allMessages.length, isAtBottom]);

  // Auto-disable WebSocket if "Agent not found" error occurs
  useEffect(() => {
    if (wsError && wsError.includes('Agent not found')) {
      console.warn('⚠️ [Chat] Agent not found error detected, disabling WebSocket and using REST API');
      setUseWebSocket(false);
    }
  }, [wsError]);

  const onRefresh = () => {
    if (chatId) {
      dispatch(clearError());
      dispatch(fetchChatDetail(chatId));
    }
  };

  const handleSendMessage = async () => {
    if (!messageText.trim() || !currentChat || (isSending && !useWebSocket)) {
      return;
    }

    const content = messageText.trim();
    const tempMessageId = `temp-${Date.now()}-${Math.random()}`;
    
    // Immediately add message locally - don't wait for API response
    // Always use the current logged-in user's userId to ensure correct side rendering
    if (!user?.userId) {
      console.error('❌ [Chat] Cannot send message: user not logged in');
      return;
    }
    
    // Calculate sequence number based on the highest sequence number in all messages
    const maxSequenceNumber = allMessages.length > 0 
      ? Math.max(...allMessages.map(msg => msg.sequenceNumber || 0))
      : 0;
    
    const localMessage: Message = {
      messageId: tempMessageId,
      chatId: currentChat.chatId,
      userId: user.userId, // Always use current logged-in user's ID
      agentId: currentChat.agentId, // Optional - may be undefined for user chats
      role: 'user',
      content,
      sequenceNumber: maxSequenceNumber + 1, // Use max + 1 to ensure correct ordering
      created_utc: new Date().toISOString(),
    };
    
    // Add message immediately to UI - this happens synchronously
    dispatch(addMessage(localMessage));
    
    // Clear input immediately
    setMessageText('');
    
    // Now send to server in the background (non-blocking)

    // Try WebSocket first if connected, fallback to REST API
    if (useWebSocket && wsConnected) {
      try {
        // Validate agentId or userId before sending
        if (isUserChat && !otherUserId) {
          console.warn('⚠️ [Chat] Invalid userId for user chat, falling back to REST API');
          throw new Error('Invalid user ID');
        }
        if (!isUserChat && (!currentChat.agentId || currentChat.agentId.trim() === '')) {
          console.warn('⚠️ [Chat] Invalid agentId, falling back to REST API');
          throw new Error('Invalid agent ID');
        }

        const success = wsSendMessage(content);
        if (!success) {
          // WebSocket failed, fallback to REST API
          console.log('⚠️ [Chat] WebSocket send failed, falling back to REST API');
          const result = await dispatch(
            sendMessage({
              chatId: currentChat.chatId,
              content,
            })
          );
          
          // Update local message with server response and add agent message
          if (sendMessage.fulfilled.match(result)) {
            if (result.payload.message) {
              // Find and update the local message
              dispatch(replaceOptimisticMessage({
                tempId: tempMessageId,
                realMessage: result.payload.message,
              }));
            }
            // Add agent message if it exists (for agent chats)
            if (result.payload.agentMessage && result.payload.chat.chatType === 'agent') {
              dispatch(addMessage(result.payload.agentMessage));
            }
          }
        } else {
          // WebSocket send succeeded - response handlers will update the UI
          // Don't fetch chat detail to avoid overwriting messages and causing duplicates
          console.log('✅ [Chat] Message sent via WebSocket, response handlers will update UI');
        }
      } catch (error) {
        console.error('❌ [Chat] WebSocket error, falling back to REST API:', error);
        // Fallback to REST API
        const result = await dispatch(
          sendMessage({
            chatId: currentChat.chatId,
            content,
          })
        );
        
        // Update local message with server response and add agent message
        if (sendMessage.fulfilled.match(result)) {
          if (result.payload.message) {
            // Find and update the local message
            dispatch(replaceOptimisticMessage({
              tempId: tempMessageId,
              realMessage: result.payload.message,
            }));
          }
          // Add agent message if it exists (for agent chats)
          if (result.payload.agentMessage && result.payload.chat.chatType === 'agent') {
            dispatch(addMessage(result.payload.agentMessage));
          }
        }
      }
    } else {
      // Use REST API
      try {
        const result = await dispatch(
          sendMessage({
            chatId: currentChat.chatId,
            content,
          })
        );

        // Update local message with server response and add agent message
        if (sendMessage.fulfilled.match(result)) {
          if (result.payload.message) {
            // Find and update the local message
            dispatch(replaceOptimisticMessage({
              tempId: tempMessageId,
              realMessage: result.payload.message,
            }));
          }
          // Add agent message if it exists (for agent chats)
          if (result.payload.agentMessage && result.payload.chat.chatType === 'agent') {
            dispatch(addMessage(result.payload.agentMessage));
          }
        }
      } catch (error) {
        console.error('Error sending message:', error);
      }
    }
  };

  const loadMoreMessages = async () => {
    if (!chatId || isLoadingHistory || allMessages.length === 0) {
      return;
    }

    try {
      const previousScrollHeight = scrollViewRef.current?.contentSize?.height || 0;
      
      await dispatch(
        fetchChatHistory({
          chatId,
          limit: 20,
          offset: chatHistory.length,
        })
      );
      
      // After loading more messages, maintain scroll position
      setTimeout(() => {
        const newScrollHeight = scrollViewRef.current?.contentSize?.height || 0;
        const scrollDifference = newScrollHeight - previousScrollHeight;
        if (scrollDifference > 0) {
          scrollViewRef.current?.scrollTo({
            y: scrollDifference,
            animated: false,
          });
        }
      }, 100);
    } catch (error) {
      console.error('Error loading more messages:', error);
    }
  };

  // Handle scroll events to detect when user is at bottom and load more when scrolling up
  const handleScroll = (event: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const paddingToBottom = 100; // Consider "at bottom" if within 100px
    const isNearBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom;
    setIsAtBottom(isNearBottom);
    
    // Load more messages when scrolling to top (within 50px of top)
    if (contentOffset.y <= 50 && !isLoadingHistory && chatHistory.length > 0) {
      loadMoreMessages();
    }
  };

  // Get chat title (agent name or recipient name)
  const chatTitle = useMemo(() => {
    if (!currentChat) return 'Chat';
    
    // Use displayName from API response if available
    if (currentChat.displayName) {
      return currentChat.displayName;
    }
    
    // Fallback: compute display name if API didn't provide it
    if (currentChat.chatType === 'user' && currentChat.recipientId) {
      // For user chats, find the recipient in available contacts
      const recipient = availableContacts.find((c) => c.id === currentChat.recipientId);
      return recipient?.displayName || 'User';
    } else if (currentChat.chatType === 'agent' && currentChat.agentId) {
      // For agent chats, find the agent in profile
      const allAgents = [
        ...(agents.therapist || []),
        ...(agents.counselor || []),
        ...(agents.friend || []),
        ...(agents.custom || []),
      ];
      const agent = allAgents.find((a) => a.agentId === currentChat.agentId);
      return agent?.name || 'Agent';
    }
    
    return 'Chat';
  }, [currentChat, agents, availableContacts]);

  const formatMessageTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (isLoading && !currentChat) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading chat...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  if (!currentChat) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top']}>
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={styles.errorText}>
            {error || 'Chat not found'}
          </ThemedText>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: tintColor }]}
            onPress={() => router.back()}>
            <ThemedText style={styles.backButtonText}>Go Back</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        {/* Header */}
        <ThemedView style={[styles.header, { borderBottomColor: borderColor }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButtonHeader}>
            <ThemedText style={[styles.backText, { color: tintColor }]}>← Back</ThemedText>
          </TouchableOpacity>
          <ThemedText style={[styles.headerTitle, { color: textColor }]}>
            {chatTitle}
          </ThemedText>
          <ThemedView style={styles.headerSpacer} />
        </ThemedView>

        {(error || (wsError && !wsError.includes('Failed to send message'))) && (
          <ThemedView style={styles.errorBanner}>
            <ThemedText style={styles.errorBannerText}>
              {error || (wsError && !wsError.includes('Failed to send message') ? wsError : '') || 'Connection error'}
            </ThemedText>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                dispatch(clearError());
                if (chatId) {
                  dispatch(fetchChatDetail(chatId));
                }
              }}>
              <ThemedText style={styles.retryButtonText}>Retry</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        )}
        {wsError && wsError.includes('Agent not found') && (
          <ThemedView style={[styles.errorBanner, { backgroundColor: '#FFF3E0', borderBottomColor: '#FF9800' }]}>
            <ThemedText style={[styles.errorBannerText, { color: '#E65100' }]}>
              ⚠️ Agent not found. Using REST API instead.
            </ThemedText>
          </ThemedView>
        )}

        {/* WebSocket connection status indicator */}
        {useWebSocket && (
          <ThemedView style={[
            styles.wsStatusBar,
            { backgroundColor: wsConnected ? '#E8F5E9' : '#FFF3E0', borderBottomColor: wsConnected ? '#4CAF50' : '#FF9800' }
          ]}>
            <ThemedText style={[
              styles.wsStatusText,
              { color: wsConnected ? '#2E7D32' : '#E65100' }
            ]}>
              {wsConnected ? '🟢 Real-time connected' : '🟡 Connecting...'}
            </ThemedText>
          </ThemedView>
        )}

        {/* Messages */}
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={onRefresh} />
          }
          onScroll={handleScroll}
          scrollEventThrottle={400}
          showsVerticalScrollIndicator={true}>
          {allMessages.length === 0 ? (
            <ThemedView style={styles.emptyMessages}>
              <ThemedText style={styles.emptyText}>No messages yet</ThemedText>
              <ThemedText style={styles.emptySubtext}>
                Start the conversation
              </ThemedText>
            </ThemedView>
          ) : (
            allMessages.map((message, index) => {
              // For user-to-user chats, determine if message is from current user or recipient
              // For agent chats, user messages are from current user, agent messages are from agent
              const isCurrentUserMessage = message.userId === user?.userId;
              const isUser = isUserChat ? isCurrentUserMessage : message.role === 'user';
              
              // Debug logging for message side determination
              if (process.env.NODE_ENV === 'development' && message.messageId.startsWith('temp-')) {
                console.log('🔍 [Chat] Rendering local message:', {
                  messageId: message.messageId,
                  messageUserId: message.userId,
                  currentUserId: user?.userId,
                  isCurrentUserMessage,
                  isUserChat,
                  messageRole: message.role,
                  isUser,
                  content: message.content.substring(0, 30),
                });
              }
              
              // Debug: Log message details to help identify duplicates
              if (process.env.NODE_ENV === 'development') {
                const duplicateIndex = allMessages.findIndex(
                  (msg, idx) => 
                    idx !== index && 
                    msg.content === message.content && 
                    Math.abs(new Date(msg.created_utc).getTime() - new Date(message.created_utc).getTime()) < 2000 &&
                    msg.userId !== message.userId
                );
                if (duplicateIndex !== -1) {
                  console.warn('⚠️ [Chat] Duplicate message detected with different userId:', {
                    messageId: message.messageId,
                    duplicateMessageId: allMessages[duplicateIndex].messageId,
                    messageUserId: message.userId,
                    duplicateUserId: allMessages[duplicateIndex].userId,
                    currentUserId: user?.userId,
                    content: message.content,
                  });
                }
              }
              
              const showTime =
                index === 0 ||
                new Date(message.created_utc).getTime() -
                  new Date(allMessages[index - 1].created_utc).getTime() >
                  300000; // 5 minutes

              return (
                <ThemedView key={message.messageId}>
                  {showTime && (
                    <ThemedView style={styles.timeContainer}>
                      <ThemedText style={styles.timeText}>
                        {formatMessageTime(message.created_utc)}
                      </ThemedText>
                    </ThemedView>
                  )}
                  <ThemedView
                    style={[
                      styles.messageContainer,
                      isUser ? styles.userMessageContainer : styles.agentMessageContainer,
                    ]}>
                    <ThemedView
                      style={[
                        styles.messageBubble,
                        isUser
                          ? [styles.userMessage, { backgroundColor: tintColor }]
                          : [
                              styles.agentMessage,
                              { backgroundColor: inputBackgroundColor, borderColor },
                            ],
                      ]}>
                      <ThemedText
                        style={[
                          styles.messageText,
                          { color: isUser ? '#FFFFFF' : textColor },
                        ]}>
                        {message.content}
                      </ThemedText>
                      {/* Show message time below each message (like WhatsApp) */}
                      <ThemedText
                        style={[
                          styles.messageTime,
                          { 
                            color: isUser 
                              ? 'rgba(255, 255, 255, 0.7)' 
                              : messageTimeColor
                          },
                        ]}>
                        {formatMessageTime(message.created_utc)}
                      </ThemedText>
                    </ThemedView>
                  </ThemedView>
                </ThemedView>
              );
            })
          )}
          {isLoadingHistory && (
            <ThemedView style={styles.loadingMore}>
              <ActivityIndicator size="small" color={tintColor} />
            </ThemedView>
          )}
        </ScrollView>

        {/* Input Area */}
        <ThemedView style={[styles.inputContainer, { borderTopColor: borderColor }]}>
          <TextInput
            style={[
              styles.input,
              {
                color: textColor,
                backgroundColor: inputBackgroundColor,
                borderColor,
              },
            ]}
            placeholder="Type a message..."
            placeholderTextColor={placeholderColor}
            value={messageText}
            onChangeText={setMessageText}
            multiline
            maxLength={1000}
            editable={!isSending}
          />
          <TouchableOpacity
            style={[
              styles.sendButton,
              {
                backgroundColor: messageText.trim() ? tintColor : borderColor,
                opacity: messageText.trim() && !isSending ? 1 : 0.5,
              },
            ]}
            onPress={handleSendMessage}
            disabled={!messageText.trim() || isSending}
            activeOpacity={0.7}>
            {isSending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <ThemedText style={styles.sendButtonText}>Send</ThemedText>
            )}
          </TouchableOpacity>
        </ThemedView>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    marginBottom: 20,
    textAlign: 'center',
  },
  backButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButtonHeader: {
    padding: 8,
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  headerSpacer: {
    width: 60,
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
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 20,
  },
  emptyMessages: {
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
  timeContainer: {
    alignItems: 'center',
    marginVertical: 12,
  },
  timeText: {
    fontSize: 12,
    opacity: 0.5,
  },
  messageContainer: {
    marginBottom: 8,
  },
  userMessageContainer: {
    alignItems: 'flex-end',
  },
  agentMessageContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
  },
  userMessage: {
    borderBottomRightRadius: 4,
  },
  agentMessage: {
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
    marginBottom: 4,
  },
  messageTime: {
    fontSize: 11,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  loadingMore: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 12,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 100,
  },
  sendButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  wsStatusBar: {
    padding: 8,
    borderBottomWidth: 1,
  },
  wsStatusText: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
});
