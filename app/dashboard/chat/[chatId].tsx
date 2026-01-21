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
  Text,
  View,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchChatDetail, sendMessage, fetchChatHistory, Message, fetchAvailableContacts } from '@/store/thunks/chatThunks';
import { clearError, clearChatHistory, clearCurrentChat, addMessages, addOptimisticMessage, replaceOptimisticMessage, addMessage, setCurrentChatFromListItem, updateMessageDelivered, updateMessageRead, markMessageAsFailed, markMessageAsRetrying } from '@/store/slices/chatSlice';
import { useChatWebSocket } from '@/hooks/useChatWebSocket';
import { store } from '@/store/store';
import { storage } from '@/utils/storage';
import { fetchProfile } from '@/store/thunks/profileThunks';
import { API_BASE_URL } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';
import axios from 'axios';
import { setToken, setRefreshToken, setUser } from '@/store/slices/authSlice';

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
  const [isTyping, setIsTyping] = useState(false); // Track if current user is typing
  const [otherUserTyping, setOtherUserTyping] = useState(false); // Track if other user is typing (user-to-user chats only)
  const [agentTyping, setAgentTyping] = useState<{ agentId: string; displayName: string } | null>(null); // Track if agent is typing
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const agentTypingTimeoutRef = useRef<NodeJS.Timeout | null>(null); // Timeout to clear agent typing if no stop event
  const readMessagesRef = useRef<Set<string>>(new Set()); // Track which messages we've marked as read
  
  // Animated values for typing dots
  const dot1Anim = useRef(new Animated.Value(0.4)).current;
  const dot2Anim = useRef(new Animated.Value(0.4)).current;
  const dot3Anim = useRef(new Animated.Value(0.4)).current;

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
  const { 
    isConnected: wsConnected, 
    error: wsError, 
    sendMessage: wsSendMessage,
    sendTypingStart,
    sendTypingStop,
    markMessageAsRead: wsMarkMessageAsRead,
  } = useChatWebSocket({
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
        
        // Clear agent typing indicator when agent message arrives
        setAgentTyping(null);
        if (agentTypingTimeoutRef.current) {
          clearTimeout(agentTypingTimeoutRef.current);
          agentTypingTimeoutRef.current = null;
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
    onMessageDelivered: (event) => {
      // Handle message delivered event
      if (event.messageId && event.chatId === currentChat?.chatId) {
        dispatch(updateMessageDelivered({ messageId: event.messageId }));
      }
    },
    onMessageRead: (event) => {
      // Handle message read event
      if (event.data?.messageId && event.data.chatId === currentChat?.chatId) {
        dispatch(updateMessageRead({ messageId: event.data.messageId }));
      }
    },
    onTypingStart: (event) => {
      // Handle typing start event
      if (!currentChat?.chatId) return;
      
      console.log('⌨️ [Chat] Typing start event received:', event);
      
      // For single chat format (direct properties)
      if (event.chatId === currentChat.chatId) {
        // Agent typing (for agent chats)
        if (event.participantType === 'agent' && event.agentId && event.displayName) {
          console.log('🤖 [Chat] Agent typing:', event.displayName);
          setAgentTyping({ agentId: event.agentId, displayName: event.displayName });
          
          // Clear agent typing after 5 seconds if no stop event
          if (agentTypingTimeoutRef.current) {
            clearTimeout(agentTypingTimeoutRef.current);
          }
          agentTypingTimeoutRef.current = setTimeout(() => {
            setAgentTyping(null);
          }, 5000);
        }
        // User typing (for user-to-user chats) - check participantType instead of userId
        else if (isUserChat && event.participantType === 'user') {
          console.log('👤 [Chat] User typing');
          setOtherUserTyping(true);
        }
      }
      // For nested data format (group chat style, but might be used for single chats too)
      else if (event.data?.chatId === currentChat.chatId) {
        if (event.data.participantType === 'agent' && event.data.agentId && event.data.displayName) {
          console.log('🤖 [Chat] Agent typing (nested format):', event.data.displayName);
          setAgentTyping({ agentId: event.data.agentId, displayName: event.data.displayName });
          
          if (agentTypingTimeoutRef.current) {
            clearTimeout(agentTypingTimeoutRef.current);
          }
          agentTypingTimeoutRef.current = setTimeout(() => {
            setAgentTyping(null);
          }, 5000);
        } else if (isUserChat && (event.data.type === 'user' || event.data.participantType === 'user')) {
          console.log('👤 [Chat] User typing (nested format)');
          setOtherUserTyping(true);
        }
      }
    },
    onTypingStop: (event) => {
      // Handle typing stop event
      if (!currentChat?.chatId) return;
      
      console.log('⌨️ [Chat] Typing stop event received:', event);
      
      // For single chat format (direct properties)
      if (event.chatId === currentChat.chatId) {
        // Agent typing stop
        if (event.participantType === 'agent' && event.agentId) {
          console.log('🤖 [Chat] Agent stopped typing');
          setAgentTyping(null);
          if (agentTypingTimeoutRef.current) {
            clearTimeout(agentTypingTimeoutRef.current);
            agentTypingTimeoutRef.current = null;
          }
        }
        // User typing stop - check participantType instead of userId
        else if (isUserChat && event.participantType === 'user') {
          console.log('👤 [Chat] User stopped typing');
          setOtherUserTyping(false);
        }
      }
      // For nested data format
      else if (event.data?.chatId === currentChat.chatId) {
        if (event.data.participantType === 'agent' && event.data.agentId) {
          console.log('🤖 [Chat] Agent stopped typing (nested format)');
          setAgentTyping(null);
          if (agentTypingTimeoutRef.current) {
            clearTimeout(agentTypingTimeoutRef.current);
            agentTypingTimeoutRef.current = null;
          }
        } else if (isUserChat && (event.data.type === 'user' || event.data.participantType === 'user')) {
          console.log('👤 [Chat] User stopped typing (nested format)');
          setOtherUserTyping(false);
        }
      }
    },
  });

  // Handle typing detection for current user
  useEffect(() => {
    if (!currentChat?.chatId || !sendTypingStart || !sendTypingStop) return;

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (messageText.length === 0 && isTyping) {
      // User cleared the message, stop typing
      sendTypingStop();
      setIsTyping(false);
    } else if (messageText.length === 1 && !isTyping) {
      // User started typing
      sendTypingStart();
      setIsTyping(true);
    }

    // Set timeout to stop typing after 3 seconds of inactivity
    if (messageText.length > 0) {
      typingTimeoutRef.current = setTimeout(() => {
        if (isTyping) {
          sendTypingStop();
          setIsTyping(false);
        }
      }, 3000);
    }

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [messageText, isTyping, currentChat?.chatId, sendTypingStart, sendTypingStop]);

  // Cleanup typing on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (isTyping && sendTypingStop) {
        sendTypingStop();
      }
    };
  }, []);

  // Animate typing dots (for both user and agent typing)
  useEffect(() => {
    const isTypingActive = otherUserTyping || !!agentTyping;
    if (isTypingActive) {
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
      // Reset to initial state when not typing
      dot1Anim.setValue(0.4);
      dot2Anim.setValue(0.4);
      dot3Anim.setValue(0.4);
    }
  }, [otherUserTyping, agentTyping, dot1Anim, dot2Anim, dot3Anim]);

  // Mark messages as read when viewing chat
  useEffect(() => {
    if (!currentChat?.chatId || !wsMarkMessageAsRead || !user?.userId) return;

    // Mark unread messages from other user as read
    const unreadMessages = allMessages.filter(
      (msg) => 
        msg.userId !== user.userId && 
        !msg.readByAll && 
        !readMessagesRef.current.has(msg.messageId)
    );

    unreadMessages.forEach((msg) => {
      wsMarkMessageAsRead(msg.messageId);
      readMessagesRef.current.add(msg.messageId);
    });
  }, [allMessages, currentChat?.chatId, wsMarkMessageAsRead, user?.userId]);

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

  // Helper function to attempt token refresh and restore user session
  const attemptTokenRefresh = async (): Promise<boolean> => {
    try {
      const refreshToken = await storage.getRefreshToken();
      if (!refreshToken) {
        console.warn('⚠️ [Chat] No refresh token available');
        return false;
      }

      console.log('🔄 [Chat] Attempting to refresh token and restore session...');

      // Refresh the token
      const refreshUrl = `${API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH_TOKEN}`;
      const refreshResponse = await axios.post<{ token: string; refreshToken?: string; message?: string }>(
        refreshUrl,
        { refreshToken },
        {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(API_BASE_URL.includes('ngrok') && { 'ngrok-skip-browser-warning': 'true' }),
          },
        }
      );

      if (!refreshResponse.data.token) {
        console.error('❌ [Chat] Token not received in refresh response');
        return false;
      }

      // Update token in store
      dispatch(setToken(refreshResponse.data.token));
      await storage.saveToken(refreshResponse.data.token);
      if (refreshResponse.data.refreshToken) {
        dispatch(setRefreshToken(refreshResponse.data.refreshToken));
        await storage.saveRefreshToken(refreshResponse.data.refreshToken);
      }

      // Fetch user profile to restore user session
      const profileResult = await dispatch(fetchProfile());
      if (fetchProfile.fulfilled.match(profileResult) && profileResult.payload.basicInfo) {
        dispatch(setUser(profileResult.payload.basicInfo));
        console.log('✅ [Chat] Token refreshed and user session restored');
        return true;
      } else {
        console.error('❌ [Chat] Failed to fetch user profile after token refresh');
        return false;
      }
    } catch (error) {
      console.error('❌ [Chat] Token refresh failed:', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  };

  const handleSendMessage = async () => {
    if (!messageText.trim() || !currentChat || (isSending && !useWebSocket)) {
      return;
    }

    const content = messageText.trim();
    const tempMessageId = `temp-${Date.now()}-${Math.random()}`;
    
    // Check if user is logged in, if not try to refresh token
    let currentUser = user;
    if (!currentUser?.userId) {
      console.log('🔄 [Chat] User not found, attempting token refresh...');
      const refreshed = await attemptTokenRefresh();
      if (!refreshed) {
        console.error('❌ [Chat] Cannot send message: user not logged in and token refresh failed');
        return;
      }
      // After refresh, get the updated user from store
      const state = store.getState() as any;
      currentUser = state.auth?.user;
      if (!currentUser?.userId) {
        console.error('❌ [Chat] User still not available after token refresh');
        return;
      }
    }
    
    // Calculate sequence number based on the highest sequence number in all messages
    const maxSequenceNumber = allMessages.length > 0 
      ? Math.max(...allMessages.map(msg => msg.sequenceNumber || 0))
      : 0;
    
    // Add optimistic message immediately to UI with correct sequence number
    dispatch(addOptimisticMessage({
      content,
      tempId: tempMessageId,
      sequenceNumber: maxSequenceNumber + 1,
    }));
    
    // Clear input immediately
    setMessageText('');
    
    // Stop typing if user was typing
    if (isTyping && sendTypingStop) {
      sendTypingStop();
      setIsTyping(false);
    }
    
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
          // WebSocket failed, mark message as failed and fallback to REST API
          dispatch(markMessageAsFailed({ messageId: tempMessageId }));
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
          } else if (sendMessage.rejected.match(result)) {
            // REST API also failed, keep failed status
            dispatch(markMessageAsFailed({ messageId: tempMessageId }));
          }
        } else {
          // WebSocket send succeeded - response handlers will update the UI
          console.log('✅ [Chat] Message sent via WebSocket, response handlers will update UI');
        }
      } catch (error) {
        console.error('❌ [Chat] WebSocket error, falling back to REST API:', error);
        // Mark message as failed
        dispatch(markMessageAsFailed({ messageId: tempMessageId }));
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
        } else if (sendMessage.rejected.match(result)) {
          // REST API also failed, keep failed status
          dispatch(markMessageAsFailed({ messageId: tempMessageId }));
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
        } else if (sendMessage.rejected.match(result)) {
          // REST API failed, mark message as failed
          dispatch(markMessageAsFailed({ messageId: tempMessageId }));
        }
      } catch (error) {
        console.error('Error sending message:', error);
        dispatch(markMessageAsFailed({ messageId: tempMessageId }));
      }
    }
    
    // Scroll to bottom after sending
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleRetryMessage = async (messageToRetry: Message) => {
    if (!currentChat?.chatId || !user?.userId) {
      console.error('❌ [Chat] Cannot retry message: chatId or user not available');
      return;
    }

    // Mark message as retrying (remove failed status)
    dispatch(markMessageAsRetrying({ messageId: messageToRetry.messageId }));

    // Attempt to resend the message
    const content = messageToRetry.content;
    const tempMessageId = messageToRetry.messageId; // Use original temp ID for replacement

    // Try WebSocket first if connected, otherwise fallback to REST API
    if (wsConnected && wsSendMessage) {
      try {
        const sent = wsSendMessage(content);
        if (!sent) {
          // WebSocket send failed, mark message as failed again
          dispatch(markMessageAsFailed({ messageId: tempMessageId }));
          return;
        }
        console.log('✅ [Chat] Message retried via WebSocket, response handlers will update UI');
        return;
      } catch (error) {
        console.warn('⚠️ [Chat] WebSocket retry failed, falling back to REST API:', error);
        dispatch(markMessageAsFailed({ messageId: tempMessageId }));
      }
    }

    // Fallback to REST API
    try {
      const result = await dispatch(
        sendMessage({
          chatId: currentChat.chatId,
          content,
        })
      );

      if (sendMessage.fulfilled.match(result)) {
        if (result.payload.message) {
          dispatch(replaceOptimisticMessage({
            tempId: tempMessageId,
            realMessage: result.payload.message,
          }));
        }
        if (result.payload.agentMessage && result.payload.chat.chatType === 'agent') {
          dispatch(addMessage(result.payload.agentMessage));
        }
      } else if (sendMessage.rejected.match(result)) {
        dispatch(markMessageAsFailed({ messageId: tempMessageId }));
      }
    } catch (error) {
      console.error('Error retrying message via REST API:', error);
      dispatch(markMessageAsFailed({ messageId: tempMessageId }));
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
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#075E54" />
          <Text style={styles.loadingText}>Loading chat...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!currentChat) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>
            {error || 'Chat not found'}
          </Text>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: '#075E54' }]}
            onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: '#075E54', borderBottomColor: 'rgba(0,0,0,0.1)' }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButtonHeader}>
            <MaterialIcons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>
              {chatTitle}
            </Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>

        {(error || (wsError && !wsError.includes('Failed to send message'))) && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>
              {error || (wsError && !wsError.includes('Failed to send message') ? wsError : '') || 'Connection error'}
            </Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                dispatch(clearError());
                if (chatId) {
                  dispatch(fetchChatDetail(chatId));
                }
              }}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {wsError && wsError.includes('Agent not found') && (
          <View style={[styles.errorBanner, { backgroundColor: '#FFF3E0', borderBottomColor: '#FF9800' }]}>
            <Text style={[styles.errorBannerText, { color: '#E65100' }]}>
              ⚠️ Agent not found. Using REST API instead.
            </Text>
          </View>
        )}

        {/* WebSocket connection status indicator - subtle */}
        {useWebSocket && wsConnected !== undefined && !wsConnected && (
          <View style={styles.wsStatusBar}>
            <Text style={styles.wsStatusText}>
              Connecting...
            </Text>
          </View>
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
                <View key={message.messageId} style={{ backgroundColor: 'transparent' }}>
                  {showTime && (
                    <View style={styles.timeContainer}>
                      <Text style={styles.timeText}>
                        {formatMessageTime(message.created_utc)}
                      </Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.messageContainer,
                      isUser ? styles.userMessageContainer : styles.agentMessageContainer,
                    ]}>
                    <View
                      style={[
                        styles.messageBubble,
                        isUser
                          ? styles.userMessage
                          : styles.agentMessage,
                      ]}>
                      <Text
                        style={[
                          styles.messageText,
                          isUser ? styles.messageTextSent : styles.messageTextReceived,
                        ]}>
                        {message.content}
                      </Text>
                      {/* Show message time below each message (like WhatsApp) */}
                      <View style={styles.messageFooterContent}>
                        <Text
                          style={[
                            styles.messageTime,
                            isUser ? styles.messageTimeSent : styles.messageTimeReceived,
                          ]}>
                          {formatMessageTime(message.created_utc)}
                          {/* Message status indicators (only for current user's messages) */}
                          {isUser && !message.sendFailed && (
                            <Text
                              style={[
                                styles.messageStatus,
                                {
                                  color: message.readByAll
                                    ? '#34B7F1' // Blue for read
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
                        {isUser && message.sendFailed && (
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
          {/* Typing indicator for agent (agent chats) */}
          {!isUserChat && agentTyping && (
            <View style={styles.typingIndicator}>
              <View style={styles.typingBubble}>
                <View style={styles.typingDots}>
                  <Animated.View style={[styles.typingDot, { opacity: dot1Anim }]} />
                  <Animated.View style={[styles.typingDot, { opacity: dot2Anim }]} />
                  <Animated.View style={[styles.typingDot, { opacity: dot3Anim }]} />
                </View>
                <Text style={styles.typingText}>
                  {agentTyping.displayName} is typing...
                </Text>
              </View>
            </View>
          )}
          {/* Typing indicator for user (user-to-user chats) */}
          {isUserChat && otherUserTyping && (
            <View style={styles.typingIndicator}>
              <View style={styles.typingBubble}>
                <View style={styles.typingDots}>
                  <Animated.View style={[styles.typingDot, { opacity: dot1Anim }]} />
                  <Animated.View style={[styles.typingDot, { opacity: dot2Anim }]} />
                  <Animated.View style={[styles.typingDot, { opacity: dot3Anim }]} />
                </View>
                <Text style={styles.typingText}>
                  {chatTitle} is typing...
                </Text>
              </View>
            </View>
          )}
          {isLoadingHistory && (
            <View style={styles.loadingMore}>
              <ActivityIndicator size="small" color="#075E54" />
            </View>
          )}
        </ScrollView>

        {/* Input Area */}
        <View style={styles.inputContainer}>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              placeholder="Type a message..."
              placeholderTextColor="#8696A0"
              value={messageText}
              onChangeText={setMessageText}
              multiline
              maxLength={1000}
              editable={!isSending}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                { backgroundColor: messageText.trim() && !isSending ? '#25D366' : '#8696A0' },
              ]}
              onPress={handleSendMessage}
              disabled={!messageText.trim() || isSending}
              activeOpacity={0.7}>
              {isSending ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <MaterialIcons name="send" size={24} color="#fff" />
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
    backgroundColor: '#ECE5DD',
  },
  messagesContent: {
    paddingHorizontal: 8,
    paddingVertical: 12,
    paddingBottom: 8,
  },
  emptyMessages: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    backgroundColor: 'transparent',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
    color: '#667781',
    backgroundColor: 'transparent',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#8696A0',
    backgroundColor: 'transparent',
  },
  timeContainer: {
    alignItems: 'center',
    marginVertical: 12,
    backgroundColor: 'transparent',
  },
  timeText: {
    fontSize: 12,
    color: '#667781',
    backgroundColor: 'transparent',
  },
  messageContainer: {
    marginBottom: 2,
    maxWidth: '75%',
    backgroundColor: 'transparent',
  },
  userMessageContainer: {
    alignSelf: 'flex-end',
  },
  agentMessageContainer: {
    alignSelf: 'flex-start',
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
  userMessage: {
    backgroundColor: '#DCF8C6',
    borderBottomRightRadius: 2,
  },
  agentMessage: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 2,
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
  messageTime: {
    fontSize: 11,
    marginTop: 2,
    alignSelf: 'flex-end',
    backgroundColor: 'transparent',
  },
  messageTimeSent: {
    color: 'rgba(17, 27, 33, 0.6)',
  },
  messageTimeReceived: {
    color: '#667781',
  },
  messageFooterContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 2,
    backgroundColor: 'transparent',
  },
  messageStatus: {
    fontSize: 11,
    marginLeft: 4,
  },
  retryButton: {
    marginLeft: 8,
    padding: 4,
  },
  typingIndicator: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'transparent',
  },
  typingIndicator: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: 'transparent',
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
  typingText: {
    fontSize: 13,
    color: '#667781',
    fontStyle: 'italic',
    backgroundColor: 'transparent',
  },
  wsStatusBar: {
    backgroundColor: '#FFA500',
    paddingVertical: 6,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  wsStatusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
  loadingMore: {
    paddingVertical: 12,
    alignItems: 'center',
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
});
