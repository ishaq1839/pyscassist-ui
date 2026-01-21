import { useEffect, useRef, useState, useCallback } from 'react';
import { GroupChatWebSocketService } from '../services/groupChatWebSocket';
import { useAppSelector } from '../store/hooks';
import { store } from '../store/store';
import { API_BASE_URL } from '../api/axiosConfig';

interface UseGroupChatWebSocketOptions {
  groupChatId?: string;
  enabled?: boolean;
  onGroupUserMessage?: (response: any) => void;
  onGroupAgentResponse?: (response: any) => void;
  onGroupMessage?: (response: any) => void;
  onAgentResponse?: (response: any) => void; // For continuous conversation mode
  onConversationEnded?: (response: any) => void; // For continuous conversation mode
  // WhatsApp-like feature callbacks
  onMessageDelivered?: (event: { type: string; messageId: string; groupChatId: string }) => void;
  onMessageRead?: (event: { type: string; data: { messageId: string; groupChatId: string; userId: string; displayName: string; readAt: string } }) => void;
  onTypingStart?: (event: { type: string; data: { userId: string; displayName: string; groupChatId: string } }) => void;
  onTypingStop?: (event: { type: string; data: { userId: string; displayName: string; groupChatId: string } }) => void;
}

export const useGroupChatWebSocket = (options: UseGroupChatWebSocketOptions) => {
  const { 
    groupChatId, 
    enabled = true, 
    onGroupUserMessage, 
    onGroupAgentResponse, 
    onGroupMessage, 
    onAgentResponse, 
    onConversationEnded,
    onMessageDelivered,
    onMessageRead,
    onTypingStart,
    onTypingStop,
  } = options;
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsServiceRef = useRef<GroupChatWebSocketService | null>(null);
  const { token } = useAppSelector((state) => state.auth);

  const sendMessage = useCallback((content: string) => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && groupChatId) {
      try {
        wsServiceRef.current.sendMessage(groupChatId, content);
        return true;
      } catch (err: any) {
        setError(err.message || 'Failed to send message');
        return false;
      }
    } else {
      setError('WebSocket not connected or groupChatId missing');
      return false;
    }
  }, [groupChatId]);

  const sendTypingStart = useCallback(() => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && groupChatId) {
      try {
        wsServiceRef.current.sendTypingStart(groupChatId);
        return true;
      } catch (err: any) {
        console.error('Failed to send typing start:', err);
        return false;
      }
    }
    return false;
  }, [groupChatId]);

  const sendTypingStop = useCallback(() => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && groupChatId) {
      try {
        wsServiceRef.current.sendTypingStop(groupChatId);
        return true;
      } catch (err: any) {
        console.error('Failed to send typing stop:', err);
        return false;
      }
    }
    return false;
  }, [groupChatId]);

  const markMessageAsRead = useCallback((messageId: string) => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && groupChatId) {
      try {
        wsServiceRef.current.markMessageAsRead(messageId, groupChatId);
        return true;
      } catch (err: any) {
        console.error('Failed to mark message as read:', err);
        return false;
      }
    }
    return false;
  }, [groupChatId]);

  const startConversation = useCallback((content: string, maxRounds: number = 3) => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && groupChatId) {
      try {
        wsServiceRef.current.startConversation(groupChatId, content, maxRounds);
        return true;
      } catch (err: any) {
        setError(err.message || 'Failed to start conversation');
        return false;
      }
    } else {
      setError('WebSocket not connected or groupChatId missing');
      return false;
    }
  }, [groupChatId]);

  const stopConversation = useCallback(() => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && groupChatId) {
      try {
        wsServiceRef.current.stopConversation(groupChatId);
        return true;
      } catch (err: any) {
        setError(err.message || 'Failed to stop conversation');
        return false;
      }
    } else {
      setError('WebSocket not connected or groupChatId missing');
      return false;
    }
  }, [groupChatId]);

  useEffect(() => {
    // Enable WebSocket if we have groupChatId
    if (!enabled || !token || !groupChatId) {
      return;
    }

    const initializeWebSocket = async () => {
      try {
        // Create WebSocket service
        const wsService = new GroupChatWebSocketService({
          apiUrl: API_BASE_URL,
          store,
        });

        // Set up callbacks
        wsService.onConnection(() => {
          setIsConnected(true);
          setError(null);
        });

        wsService.onGroupUserMessage((response) => {
          // Call the callback if provided
          if (onGroupUserMessage) {
            onGroupUserMessage(response);
          }
        });

        wsService.onGroupAgentResponse((response) => {
          // Call the callback if provided
          if (onGroupAgentResponse) {
            onGroupAgentResponse(response);
          }
        });

        wsService.onGroupMessage((response) => {
          // Call the callback if provided
          if (onGroupMessage) {
            onGroupMessage(response);
          }
        });

        wsService.onAgentResponse((response) => {
          // Call the callback if provided (for continuous conversation mode)
          if (onAgentResponse) {
            onAgentResponse(response);
          }
        });

        wsService.onConversationEnded((response) => {
          // Call the callback if provided (for continuous conversation mode)
          if (onConversationEnded) {
            onConversationEnded(response);
          }
        });

        wsService.onMessageDelivered((event) => {
          // Call the callback if provided
          if (onMessageDelivered) {
            onMessageDelivered(event);
          }
        });

        wsService.onMessageRead((event) => {
          // Call the callback if provided
          if (onMessageRead) {
            onMessageRead(event);
          }
        });

        wsService.onTypingStart((event) => {
          // Call the callback if provided
          if (onTypingStart) {
            onTypingStart(event);
          }
        });

        wsService.onTypingStop((event) => {
          // Call the callback if provided
          if (onTypingStop) {
            onTypingStop(event);
          }
        });

        wsService.onError((error) => {
          console.error('❌ [Group Chat WebSocket Hook] Error received:', error);
          // Set error message based on error type
          if (error.code === 'SEND_MESSAGE_ERROR') {
            setError(`Failed to send message: ${error.message}`);
            // Don't disconnect on send message errors - keep connection alive
            // The app can fallback to REST API
          } else if (error.code === 'AUTH_REQUIRED' || error.code === 'AUTH_FAILED') {
            setError('Authentication failed. Please login again.');
            setIsConnected(false);
          } else {
            setError(error.message);
            setIsConnected(false);
          }
        });

        wsService.onDisconnect((reason) => {
          setIsConnected(false);
          if (reason === 'io server disconnect') {
            // Server disconnected, try to reconnect
            console.log('🔄 [Group Chat WebSocket] Server disconnected, will attempt to reconnect');
          }
        });

        // Connect
        await wsService.connect();
        wsServiceRef.current = wsService;

      } catch (err: any) {
        console.error('❌ [Group Chat WebSocket Hook] Connection failed:', err);
        setError(err.message || 'Failed to connect to WebSocket');
        setIsConnected(false);
      }
    };

    initializeWebSocket();

    // Cleanup on unmount or when dependencies change
    return () => {
      if (wsServiceRef.current) {
        wsServiceRef.current.disconnect();
        wsServiceRef.current = null;
        setIsConnected(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, token, groupChatId]);

  return {
    isConnected,
    error,
    sendMessage,
    startConversation,
    stopConversation,
    sendTypingStart,
    sendTypingStop,
    markMessageAsRead,
  };
};
