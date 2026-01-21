import { useEffect, useState, useRef, useMemo } from 'react';
import {
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Text,
  View,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Checkbox from 'expo-checkbox';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchGroupChatMessages, sendGroupChatMessage, GroupChatMessage } from '@/store/thunks/groupsThunks';
import { setCurrentGroupChat, clearGroupChatMessages, addMessage, addOptimisticMessage, replaceOptimisticMessage, updateMessageDelivered, updateMessageRead, updateMessageReadByAll, markMessageAsFailed, markMessageAsRetrying } from '@/store/slices/groupsSlice';
import { useGroupChatWebSocket } from '@/hooks/useGroupChatWebSocket';
import { store } from '@/store/store';

export default function GroupChatDetailScreen() {
  const { groupChatId } = useLocalSearchParams<{ groupChatId: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const scrollViewRef = useRef<ScrollView>(null);

  const { groupChats, currentGroupChatMessages, isLoadingMessages, messagesError, hasMoreMessages, isSendingMessage } = useAppSelector(
    (state) => state.groups
  );
  const { user } = useAppSelector((state) => state.auth);

  // Find the current group chat
  const currentGroupChat = useMemo(() => {
    return groupChats.find((gc) => gc.groupChatId === groupChatId);
  }, [groupChats, groupChatId]);

  const [messageText, setMessageText] = useState('');
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map()); // userId -> displayName
  const [isTyping, setIsTyping] = useState(false); // Track if current user is typing
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const readMessagesRef = useRef<Set<string>>(new Set()); // Track which messages we've marked as read
  const [isContinuousMode, setIsContinuousMode] = useState(false); // Continuous conversation checkbox state
  const [isContinuousActive, setIsContinuousActive] = useState(false); // Track if continuous conversation is currently active
  
  // Animated values for typing dots
  const dot1Anim = useRef(new Animated.Value(0.4)).current;
  const dot2Anim = useRef(new Animated.Value(0.4)).current;
  const dot3Anim = useRef(new Animated.Value(0.4)).current;

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const inputBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );
  const messageTimeColor = useThemeColor(
    { light: 'rgba(0, 0, 0, 0.5)', dark: 'rgba(255, 255, 255, 0.5)' },
    'text'
  );
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');

  // Get group chat title - same logic as groups list
  const groupChatTitle = useMemo(() => {
    if (!currentGroupChat) return 'Group Chat';
    // Use displayName from API response, fallback to name, then to generated title
    if (currentGroupChat.displayName) {
      return currentGroupChat.displayName;
    }
    if (currentGroupChat.name) {
      return currentGroupChat.name;
    }
    // Fallback: generate title based on member count
    const totalMembers = (currentGroupChat.agentIds?.length || 0) + (currentGroupChat.userIds?.length || 0);
    return totalMembers > 0 ? `Group Chat (${totalMembers} members)` : 'Group Chat';
  }, [currentGroupChat]);

  // WebSocket hook for group chats
  // Flow: When a user sends a message:
  // 1. User sends via send_message event
  // 2. Server broadcasts group_user_message to ALL users in group (real-time, before agent processing)
  // 3. Server processes with agents (async)
  // 4. Server broadcasts group_agent_response for each agent (as they respond)
  // 5. Server broadcasts group_message with complete summary (optional)
  const { 
    isConnected: wsConnected, 
    error: wsError, 
    sendMessage: wsSendMessage,
    startConversation: wsStartConversation,
    stopConversation: wsStopConversation,
    sendTypingStart,
    sendTypingStop,
    markMessageAsRead,
  } = useGroupChatWebSocket({
    groupChatId: groupChatId || undefined,
    enabled: !!groupChatId,
    onGroupUserMessage: (response) => {
      // Handle group_user_message events (user message broadcast)
      // This event is broadcast to ALL connected users in the group immediately after a user sends a message
      // Both the sender and all other users receive this event
      if (!response.message || response.message.groupChatId !== groupChatId) {
        return;
      }

      // Get current state
      const state = store.getState() as any;
      const messages = state.groups.currentGroupChatMessages || [];

      // Check if message already exists
      const messageExists = messages.some((msg: any) => msg.messageId === response.message.messageId);
      
      if (messageExists) {
        console.log('⚠️ [Group Chat] Message already exists, skipping:', response.message.messageId);
        return;
      }

      // Check if this is the current user's message (to replace optimistic message)
      const isCurrentUserMessage = response.message.userId === user?.userId;
      
      if (isCurrentUserMessage) {
        // This is the current user's message - find and update the local optimistic message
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
          console.log('🔄 [Group Chat] Updating local message with server response:', localMessage.messageId, '->', response.message.messageId);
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
        console.log('➕ [Group Chat] Adding other user message:', response.message.messageId);
        dispatch(addMessage(response.message));
      }
      
      // Scroll to bottom when new messages arrive
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    },
    onMessageDelivered: (event) => {
      // Update message status to delivered
      if (event.groupChatId === groupChatId) {
        dispatch(updateMessageDelivered({
          messageId: event.messageId,
          groupChatId: event.groupChatId,
        }));
      }
    },
    onMessageRead: (event) => {
      // Update message read status
      if (event.data.groupChatId === groupChatId) {
        dispatch(updateMessageRead({
          messageId: event.data.messageId,
          userId: event.data.userId,
          displayName: event.data.displayName,
          readAt: event.data.readAt,
        }));
        
        // Check if all participants have read the message
        // Get current message to check readBy array
        const state = store.getState() as any;
        const messages = state.groups.currentGroupChatMessages || [];
        const message = messages.find((msg: any) => msg.messageId === event.data.messageId);
        
        if (message && currentGroupChat) {
          const totalParticipants = (currentGroupChat.agentIds?.length || 0) + (currentGroupChat.userIds?.length || 0);
          const readByCount = message.readBy?.length || 0;
          
          // If all participants have read, mark as readByAll
          if (readByCount >= totalParticipants) {
            dispatch(updateMessageReadByAll({ messageId: event.data.messageId }));
          }
        }
      }
    },
    onTypingStart: (event) => {
      // Add user to typing list (ignore if it's the current user)
      if (event.data.groupChatId === groupChatId && event.data.userId !== user?.userId) {
        setTypingUsers(prev => {
          const newMap = new Map(prev);
          newMap.set(event.data.userId, event.data.displayName);
          return newMap;
        });
      }
    },
    onTypingStop: (event) => {
      // Remove user from typing list (ignore if it's the current user)
      if (event.data.groupChatId === groupChatId && event.data.userId !== user?.userId) {
        setTypingUsers(prev => {
          const newMap = new Map(prev);
          newMap.delete(event.data.userId);
          return newMap;
        });
      }
    },
    onGroupAgentResponse: (response) => {
      // Handle group_agent_response events (each agent response)
      // This event is broadcast to ALL connected users in the group as each agent generates a response
      // Multiple agents can respond to the same message, each response is broadcast separately
      // Structure: { type: "group_agent_response", data: { agentId, agentName, message }, groupChatId }
      if (!response.data || !response.data.message || response.data.message.groupChatId !== groupChatId) {
        return;
      }

      // Get current state
      const state = store.getState() as any;
      const messages = state.groups.currentGroupChatMessages || [];

      // Check if message already exists
      const messageExists = messages.some((msg: any) => msg.messageId === response.data.message.messageId);
      if (!messageExists) {
        // Add agent response message - this is broadcast to all users, so we just add it
        console.log('🤖 [Group Chat] Adding agent response:', response.data.agentName || response.data.agentId, response.data.message.messageId);
        dispatch(addMessage(response.data.message));
        
        // Scroll to bottom when new messages arrive
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
      } else {
        console.log('⚠️ [Group Chat] Agent response already exists, skipping:', response.data.message.messageId);
      }
    },
    onGroupMessage: (response) => {
      // Handle group_message events (complete response summary)
      // This event is broadcast to ALL connected users in the group after all agents have responded
      // Contains the user message and all agent responses in one payload (optional event)
      // Structure: { type: "group_message", data: { userMessage, agentResponses }, groupChatId }
      if (!response.data || (!response.data.userMessage && !response.data.agentResponses) || response.groupChatId !== groupChatId) {
        return;
      }

      // Get current state
      const state = store.getState() as any;
      const messages = state.groups.currentGroupChatMessages || [];

      // Handle user message
      if (response.data.userMessage) {
        const messageExists = messages.some((msg: any) => msg.messageId === response.data.userMessage.messageId);
        if (!messageExists) {
          dispatch(addMessage(response.data.userMessage));
        }
      }

      // Handle agent responses
      if (response.data.agentResponses) {
        response.data.agentResponses.forEach((agentResponse: any) => {
          const messageExists = messages.some((msg: any) => msg.messageId === agentResponse.message.messageId);
          if (!messageExists) {
            dispatch(addMessage(agentResponse.message));
          }
        });
      }

      // Scroll to bottom when new messages arrive
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    },
    onAgentResponse: (response) => {
      // Handle agent_response events (for continuous conversation mode)
      // This event is broadcast during continuous conversations
      if (!response.data || !response.data.message || response.data.message.groupChatId !== groupChatId) {
        return;
      }

      // Get current state
      const state = store.getState() as any;
      const messages = state.groups.currentGroupChatMessages || [];

      // Check if message already exists
      const messageExists = messages.some((msg: any) => msg.messageId === response.data.message.messageId);
      if (!messageExists) {
        // Ensure displayName is set - use agentName as fallback if displayName is missing or empty
        const messageToAdd = {
          ...response.data.message,
          displayName: response.data.message.displayName || response.data.agentName || `Agent ${response.data.agentId}`,
        };
        
        // Add agent response message
        console.log('🤖 [Group Chat] Adding continuous agent response:', response.data.agentName || response.data.agentId, messageToAdd.messageId);
        dispatch(addMessage(messageToAdd));
        
        // Scroll to bottom when new messages arrive
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
      } else {
        console.log('⚠️ [Group Chat] Continuous agent response already exists, skipping:', response.data.message.messageId);
      }
    },
    onConversationEnded: (response) => {
      // Handle conversation_ended events (for continuous conversation mode)
      if (response.groupChatId !== groupChatId) {
        return;
      }

      console.log('🛑 [Group Chat] Continuous conversation ended:', response.reason);
      setIsContinuousActive(false);
      
      // Optionally show a notification or update UI
      // You can add a toast/alert here if needed
    },
  });

  useEffect(() => {
    if (groupChatId) {
      // Set current group chat
      dispatch(setCurrentGroupChat(groupChatId));
      // Clear previous messages
      dispatch(clearGroupChatMessages());
      // Fetch group chat messages
      dispatch(fetchGroupChatMessages({ groupChatId, limit: 20, offset: 0 }));
    }

    return () => {
      // Cleanup: clear current group chat when leaving
      dispatch(setCurrentGroupChat(null));
    };
  }, [groupChatId, dispatch]);

  // Scroll to bottom when messages load
  useEffect(() => {
    if (currentGroupChatMessages.length > 0 && scrollViewRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: false });
      }, 100);
    }
  }, [currentGroupChatMessages.length]);

  // Mark messages as read when they become visible
  useEffect(() => {
    if (!wsConnected || !groupChatId || !user?.userId) return;

    // Mark all visible messages as read (only for messages from other users)
    currentGroupChatMessages.forEach((message) => {
      // Only mark messages from other users as read (not our own messages)
      if (message.userId !== user.userId && !readMessagesRef.current.has(message.messageId)) {
        markMessageAsRead(message.messageId);
        readMessagesRef.current.add(message.messageId);
      }
    });
  }, [currentGroupChatMessages, wsConnected, groupChatId, user?.userId, markMessageAsRead]);

  // Handle typing indicator - emit typing_start/typing_stop based on user input
  // Implementation follows spec: emit on first character, reset timer on each keystroke, auto-stop after 3s
  useEffect(() => {
    if (!wsConnected || !groupChatId) return;

    // Clear existing timer
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }

    const textLength = messageText.trim().length;

    // If input is empty, stop typing
    if (textLength === 0) {
      if (isTyping) {
        sendTypingStop();
        setIsTyping(false);
      }
      return;
    }

    // If this is the first character and we're not already typing, emit typing_start
    if (textLength === 1 && !isTyping) {
      sendTypingStart();
      setIsTyping(true);
    }

    // Reset timer on every keystroke (3 seconds of inactivity = typing_stop)
    typingTimeoutRef.current = setTimeout(() => {
      if (isTyping) {
        sendTypingStop();
        setIsTyping(false);
      }
    }, 3000); // 3 seconds of inactivity

    // Cleanup timer on unmount or when messageText changes
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, [messageText, wsConnected, groupChatId, isTyping, sendTypingStart, sendTypingStop]);

  // Cleanup typing timeout on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      // Send typing stop on unmount
      if (wsConnected && isTyping) {
        sendTypingStop();
        setIsTyping(false);
      }
    };
  }, [wsConnected, sendTypingStop, isTyping]);

  // Animate typing dots
  useEffect(() => {
    if (typingUsers.size > 0) {
      // Create staggered animation for the three dots
      const createAnimation = (animValue: Animated.Value, delay: number) => {
        return Animated.loop(
          Animated.sequence([
            Animated.delay(delay),
            Animated.timing(animValue, {
              toValue: 1,
              duration: 400,
              useNativeDriver: true,
            }),
            Animated.timing(animValue, {
              toValue: 0.4,
              duration: 400,
              useNativeDriver: true,
            }),
          ])
        );
      };

      const anim1 = createAnimation(dot1Anim, 0);
      const anim2 = createAnimation(dot2Anim, 150);
      const anim3 = createAnimation(dot3Anim, 300);

      Animated.parallel([anim1, anim2, anim3]).start();

      return () => {
        anim1.stop();
        anim2.stop();
        anim3.stop();
      };
    } else {
      // Reset to initial state when no one is typing
      dot1Anim.setValue(0.4);
      dot2Anim.setValue(0.4);
      dot3Anim.setValue(0.4);
    }
  }, [typingUsers.size, dot1Anim, dot2Anim, dot3Anim]);

  const formatMessageTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleSendMessage = async () => {
    if (!messageText.trim() || !groupChatId || isSendingMessage) {
      return;
    }

    const content = messageText.trim();
    const tempMessageId = `temp-${Date.now()}-${Math.random()}`;
    
    // Immediately add message locally - don't wait for API response
    if (!user?.userId) {
      console.error('❌ [Group Chat] Cannot send message: user not logged in');
      return;
    }
    
    // Calculate sequence number based on the highest sequence number in current messages
    const maxSequenceNumber = currentGroupChatMessages.length > 0 
      ? Math.max(...currentGroupChatMessages.map(msg => msg.sequenceNumber || 0))
      : 0;
    
    const localMessage: GroupChatMessage = {
      messageId: tempMessageId,
      groupChatId: groupChatId,
      userId: user.userId,
      agentId: null,
      role: 'user',
      content,
      sequenceNumber: maxSequenceNumber + 1,
      displayName: user.displayName || user.firstName || 'You',
      created_utc: new Date().toISOString(),
    };
    
    // Add message immediately to UI - this happens synchronously
    dispatch(addOptimisticMessage(localMessage));
    
    // Clear input immediately
    setMessageText('');
    
    // Send typing stop when message is sent
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTyping) {
      sendTypingStop();
      setIsTyping(false);
    }
    
    // Scroll to bottom immediately
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);

    // Try WebSocket first if connected, otherwise fallback to REST API
    if (wsConnected) {
      try {
        if (isContinuousMode) {
          // Continuous conversation mode
          const sent = wsStartConversation(content, 3); // maxRounds hardcoded to 3
          if (!sent) {
            // WebSocket send failed, mark message as failed
            dispatch(markMessageAsFailed({ messageId: tempMessageId }));
            return;
          }
          setIsContinuousActive(true);
          console.log('✅ [Group Chat] Continuous conversation started via WebSocket');
          // Note: In continuous mode, the user message might not be broadcast via group_user_message
          // The server will handle it as part of the continuous conversation
          return;
        } else {
          // Normal mode
          if (wsSendMessage) {
            const sent = wsSendMessage(content);
            if (!sent) {
              // WebSocket send failed, mark message as failed
              dispatch(markMessageAsFailed({ messageId: tempMessageId }));
              return;
            }
            // WebSocket send succeeded - response handlers will update the UI
            // The onGroupUserMessage handler will replace the optimistic message
            console.log('✅ [Group Chat] Message sent via WebSocket, response handlers will update UI');
            return;
          }
        }
      } catch (error) {
        console.warn('⚠️ [Group Chat] WebSocket send failed, falling back to REST API:', error);
        // Mark as failed if WebSocket throws an error
        dispatch(markMessageAsFailed({ messageId: tempMessageId }));
      }
    }

    // Fallback to REST API
    try {
      const result = await dispatch(
        sendGroupChatMessage({
          groupChatId,
          content,
        })
      );
      
      // Update local message with server response
      if (sendGroupChatMessage.fulfilled.match(result)) {
        if (result.payload.userMessage) {
          // Find and update the local message
          dispatch(replaceOptimisticMessage({
            tempId: tempMessageId,
            realMessage: result.payload.userMessage,
          }));
        }
        // Add agent responses if they exist
        if (result.payload.agentResponses) {
          result.payload.agentResponses.forEach((agentResponse: any) => {
            dispatch(addMessage(agentResponse.message));
          });
        }
      } else {
        // REST API send failed
        dispatch(markMessageAsFailed({ messageId: tempMessageId }));
      }

      // Scroll to bottom after sending
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error) {
      console.error('Error sending message:', error);
      // Mark message as failed
      dispatch(markMessageAsFailed({ messageId: tempMessageId }));
    }
  };

  const handleRetryMessage = async (message: GroupChatMessage) => {
    if (!groupChatId || isSendingMessage) {
      return;
    }

    // Mark message as retrying (remove failed status)
    dispatch(markMessageAsRetrying({ messageId: message.messageId }));

    // Try WebSocket first if connected, otherwise fallback to REST API
    if (wsConnected && wsSendMessage) {
      try {
        const sent = wsSendMessage(message.content);
        if (sent) {
          console.log('✅ [Group Chat] Retry message sent via WebSocket');
          return;
        }
      } catch (error) {
        console.warn('⚠️ [Group Chat] WebSocket retry failed, falling back to REST API:', error);
      }
    }

    // Fallback to REST API
    try {
      const result = await dispatch(
        sendGroupChatMessage({
          groupChatId,
          content: message.content,
        })
      );
      
      // Update message with server response
      if (sendGroupChatMessage.fulfilled.match(result)) {
        if (result.payload.userMessage) {
          // Replace the failed message with the new successful message
          dispatch(replaceOptimisticMessage({
            tempId: message.messageId,
            realMessage: result.payload.userMessage,
          }));
        }
        // Add agent responses if they exist
        if (result.payload.agentResponses) {
          result.payload.agentResponses.forEach((agentResponse: any) => {
            dispatch(addMessage(agentResponse.message));
          });
        }
      } else {
        // Retry failed again
        dispatch(markMessageAsFailed({ messageId: message.messageId }));
      }
    } catch (error) {
      console.error('Error retrying message:', error);
      // Mark message as failed again
      dispatch(markMessageAsFailed({ messageId: message.messageId }));
    }
  };

  if (isLoadingMessages && currentGroupChatMessages.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={styles.loadingText}>Loading messages...</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  if (!currentGroupChat) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
        <ThemedView style={styles.errorContainer}>
          <ThemedText style={[styles.errorText, { color: textColor }]}>
            {messagesError || 'Group chat not found'}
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
      {/* Header */}
      <View style={[styles.header, { backgroundColor: '#075E54', borderBottomColor: 'rgba(0,0,0,0.1)' }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>
            {groupChatTitle}
          </Text>
          <Text style={styles.headerSubtitle}>
            {currentGroupChat.agentIds.length + currentGroupChat.userIds.length} members
          </Text>
        </View>
        <TouchableOpacity style={styles.headerIconButton}>
          <MaterialIcons name="videocam" size={24} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIconButton}>
          <MaterialIcons name="call" size={24} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIconButton}>
          <MaterialIcons name="more-vert" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* WebSocket connection status indicator - subtle */}
      {wsConnected !== undefined && !wsConnected && (
        <ThemedView style={styles.wsStatusBar}>
          <ThemedText style={styles.wsStatusText}>
            Connecting...
          </ThemedText>
        </ThemedView>
      )}

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={true}
          nestedScrollEnabled={true}
          keyboardShouldPersistTaps="handled">
          {currentGroupChatMessages.length === 0 ? (
            <ThemedView style={styles.emptyContainer}>
              <ThemedText style={styles.emptyText}>
                No messages yet
              </ThemedText>
              <ThemedText style={styles.emptySubtext}>
                Start the conversation
              </ThemedText>
            </ThemedView>
          ) : (
            currentGroupChatMessages.map((message, index) => {
              // Check if message is from current logged-in user AND it's a user message (not agent)
              // Only user messages (agentId is null) from logged-in user are "sent"
              const isCurrentUser = user?.userId && message.userId === user.userId && message.agentId === null;
              const isAgent = message.role === 'agent';
              
              // Check if previous message is from same sender (for grouping)
              const prevMessage = index > 0 ? currentGroupChatMessages[index - 1] : null;
              const isSameSender = prevMessage && 
                prevMessage.userId === message.userId && 
                prevMessage.agentId === message.agentId;
              const showSenderName = !isCurrentUser && !isSameSender;

              return (
                <View
                  key={message.messageId}
                  style={[
                    styles.messageWrapper,
                    isCurrentUser ? styles.messageWrapperRight : styles.messageWrapperLeft,
                    isSameSender && styles.messageGrouped,
                  ]}>
                  {showSenderName && (
                    <Text style={styles.senderName} numberOfLines={1}>
                      {message.displayName}
                    </Text>
                  )}
                  <View
                    style={[
                      styles.messageBubble,
                      isCurrentUser ? styles.messageBubbleSent : styles.messageBubbleReceived,
                    ]}>
                    <Text
                      style={[
                        styles.messageText,
                        isCurrentUser ? styles.messageTextSent : styles.messageTextReceived,
                      ]}>
                      {message.content}
                    </Text>
                    <View style={styles.messageFooter}>
                      <View style={styles.messageFooterContent}>
                        <Text
                          style={[
                            styles.messageTime,
                            isCurrentUser ? styles.messageTimeSent : styles.messageTimeReceived,
                          ]}>
                          {formatMessageTime(message.created_utc)}
                          {/* Message status indicators (only for current user's messages) - inline with timestamp */}
                          {isCurrentUser && !message.sendFailed && (
                            <Text
                              style={[
                                styles.messageStatus,
                                {
                                  color: message.readByAll
                                    ? '#34B7F1' // Blue for read by all (WhatsApp blue)
                                    : message.delivered
                                    ? 'rgba(17, 27, 33, 0.6)' // Gray for delivered
                                    : 'rgba(17, 27, 33, 0.4)', // Light gray for pending
                                },
                              ]}>
                              {' '}{message.readByAll ? '✓✓' : message.delivered ? '✓' : ''}
                            </Text>
                          )}
                        </Text>
                        {/* Retry button for failed messages */}
                        {isCurrentUser && message.sendFailed && (
                          <TouchableOpacity
                            style={styles.retryButton}
                            onPress={() => handleRetryMessage(message)}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <MaterialIcons name="refresh" size={16} color="#F44336" />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Typing Indicator */}
        {typingUsers.size > 0 && (
          <View style={styles.typingIndicator}>
            <View style={styles.typingBubble}>
              <View style={styles.typingDots}>
                <Animated.View style={[styles.typingDot, { opacity: dot1Anim }]} />
                <Animated.View style={[styles.typingDot, { opacity: dot2Anim }]} />
                <Animated.View style={[styles.typingDot, { opacity: dot3Anim }]} />
              </View>
              <Text style={styles.typingText}>
                {(() => {
                  const typingArray = Array.from(typingUsers.values());
                  if (typingArray.length === 1) {
                    return `${typingArray[0]} is typing...`;
                  } else if (typingArray.length === 2) {
                    return `${typingArray[0]}, ${typingArray[1]} are typing...`;
                  } else {
                    return `${typingArray[0]}, ${typingArray[1]}, and ${typingArray.length - 2} other${typingArray.length - 2 === 1 ? '' : 's'} are typing...`;
                  }
                })()}
              </Text>
            </View>
          </View>
        )}

        {/* Continuous Conversation Checkbox and Stop Button */}
        <View style={styles.continuousModeContainer}>
          <View style={styles.checkboxContainer}>
            <Checkbox
              value={isContinuousMode}
              onValueChange={(value) => {
                setIsContinuousMode(value);
                // If unchecking while continuous conversation is active, stop it
                if (!value && isContinuousActive && wsConnected && wsStopConversation) {
                  wsStopConversation();
                  setIsContinuousActive(false);
                }
              }}
              color={isContinuousMode ? '#25D366' : undefined}
              disabled={isContinuousActive}
            />
            <Text style={styles.checkboxLabel}>Allow Continuous Conversation</Text>
          </View>
          {isContinuousActive && (
            <TouchableOpacity
              style={styles.stopButton}
              onPress={() => {
                if (wsConnected && wsStopConversation) {
                  wsStopConversation();
                  setIsContinuousActive(false);
                }
              }}>
              <MaterialIcons name="stop" size={18} color="#fff" />
              <Text style={styles.stopButtonText}>Stop</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Input */}
        <View style={styles.inputContainer}>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              value={messageText}
              onChangeText={setMessageText}
              placeholder="Type a message..."
              placeholderTextColor="#8696A0"
              multiline
              maxLength={1000}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                { backgroundColor: messageText.trim() && !isSendingMessage ? '#25D366' : '#8696A0' },
              ]}
              onPress={handleSendMessage}
              disabled={!messageText.trim() || isSendingMessage}>
              {isSendingMessage ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <MaterialIcons
                  name="send"
                  size={24}
                  color="#fff"
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#ECE5DD',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#667781',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#ECE5DD',
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
    color: '#667781',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    paddingTop: Platform.OS === 'ios' ? 50 : 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  backButton: {
    marginRight: 8,
    padding: 8,
  },
  headerContent: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '600',
    color: '#fff',
    backgroundColor: 'transparent',
  },
  headerSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 2,
    backgroundColor: 'transparent',
  },
  headerIconButton: {
    padding: 8,
    marginLeft: 4,
  },
  keyboardView: {
    flex: 1,
  },
  messagesContainer: {
    flex: 1,
    backgroundColor: '#ECE5DD',
  },
  messagesContent: {
    paddingHorizontal: 8,
    paddingVertical: 12,
    paddingBottom: 8,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
    color: '#667781',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#8696A0',
  },
  messageWrapper: {
    marginBottom: 2,
    maxWidth: '75%',
    backgroundColor: 'transparent',
  },
  messageWrapperLeft: {
    alignSelf: 'flex-start',
  },
  messageWrapperRight: {
    alignSelf: 'flex-end',
  },
  messageGrouped: {
    marginTop: 1,
  },
  senderName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#667781',
    marginBottom: 2,
    marginLeft: 4,
    backgroundColor: 'transparent',
  },
  messageBubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    overflow: 'hidden',
    borderWidth: 0,
  },
  messageBubbleSent: {
    backgroundColor: '#DCF8C6',
    borderBottomRightRadius: 2,
    borderWidth: 0,
  },
  messageBubbleReceived: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 2,
    borderWidth: 0,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  messageTextSent: {
    color: '#111B21',
  },
  messageTextReceived: {
    color: '#111B21',
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 2,
    gap: 4,
    backgroundColor: 'transparent',
  },
  messageFooterContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  messageTime: {
    fontSize: 11,
    color: '#667781',
    backgroundColor: 'transparent',
  },
  messageTimeSent: {
    color: 'rgba(17, 27, 33, 0.6)',
    backgroundColor: 'transparent',
  },
  messageTimeReceived: {
    color: '#667781',
    backgroundColor: 'transparent',
  },
  messageStatus: {
    fontSize: 14,
    marginLeft: 2,
  },
  retryButton: {
    padding: 4,
    marginLeft: 4,
  },
  typingIndicator: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: '#ECE5DD',
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECE5DD',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    maxWidth: 200,
    borderBottomLeftRadius: 4,
  },
  typingDots: {
    flexDirection: 'row',
    marginRight: 8,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#8696A0',
    marginHorizontal: 1.5,
  },
  typingDot1: {
    opacity: 0.4,
  },
  typingDot2: {
    opacity: 0.6,
  },
  typingDot3: {
    opacity: 0.8,
  },
  typingText: {
    fontSize: 13,
    color: '#667781',
    fontStyle: 'italic',
    backgroundColor: 'transparent',
  },
  continuousModeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECE5DD',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.1)',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  checkboxLabel: {
    marginLeft: 8,
    fontSize: 14,
    color: '#111B21',
  },
  stopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F44336',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
  },
  stopButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  inputContainer: {
    backgroundColor: '#ECE5DD',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderTopWidth: 0,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: 'transparent',
    borderRadius: 24,
    paddingHorizontal: 4,
    paddingVertical: 4,
    minHeight: 48,
    borderWidth: 0,
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: '#111B21',
    maxHeight: 100,
    minHeight: 40,
    backgroundColor: '#fff',
    borderRadius: 24,
  },
  inputIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#25D366',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  wsStatusBar: {
    backgroundColor: '#F0F2F5',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.08)',
  },
  wsStatusText: {
    fontSize: 12,
    textAlign: 'center',
    color: '#667781',
  },
  backButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
