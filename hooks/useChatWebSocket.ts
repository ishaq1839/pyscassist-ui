import { useEffect, useRef, useState, useCallback } from 'react';
import { ChatWebSocketService } from '../services/chatWebSocket';
import { useAppSelector } from '../store/hooks';
import { store } from '../store/store';
import { API_BASE_URL } from '../api/axiosConfig';

interface UseChatWebSocketOptions {
  agentId?: string; // For agent chats
  recipientId?: string; // For user-to-user chats (other user's ID)
  chatId?: string;
  groupChatId?: string; // For group chats
  enabled?: boolean;
  onAgentResponse?: (response: any) => void;
  onUserMessage?: (response: any) => void;
  onGroupChatMessage?: (response: any) => void;
  // WhatsApp-like feature callbacks
  onMessageDelivered?: (event: { type: string; messageId: string; chatId: string }) => void;
  onMessageRead?: (event: { type: string; data: { messageId: string; chatId: string; userId: string; displayName: string; readAt: string } }) => void;
  onTypingStart?: (event: { type: string; data: { userId: string; displayName: string; chatId: string } }) => void;
  onTypingStop?: (event: { type: string; data: { userId: string; displayName: string; chatId: string } }) => void;
}

export const useChatWebSocket = (options: UseChatWebSocketOptions) => {
  const { 
    agentId, 
    recipientId, 
    chatId, 
    groupChatId, 
    enabled = true, 
    onAgentResponse, 
    onUserMessage, 
    onGroupChatMessage,
    onMessageDelivered,
    onMessageRead,
    onTypingStart,
    onTypingStop,
  } = options;
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsServiceRef = useRef<ChatWebSocketService | null>(null);
  const { token } = useAppSelector((state) => state.auth);

  const sendMessage = useCallback((content: string) => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected()) {
      try {
        wsServiceRef.current.sendMessage(agentId, content, chatId, recipientId, groupChatId);
        return true;
      } catch (err: any) {
        setError(err.message || 'Failed to send message');
        return false;
      }
    } else {
      setError('WebSocket not connected');
      return false;
    }
  }, [agentId, recipientId, chatId, groupChatId]);

  const sendTypingStart = useCallback(() => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && chatId) {
      try {
        wsServiceRef.current.sendTypingStart(chatId);
        return true;
      } catch (err: any) {
        console.error('Failed to send typing start:', err);
        return false;
      }
    }
    return false;
  }, [chatId]);

  const sendTypingStop = useCallback(() => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && chatId) {
      try {
        wsServiceRef.current.sendTypingStop(chatId);
        return true;
      } catch (err: any) {
        console.error('Failed to send typing stop:', err);
        return false;
      }
    }
    return false;
  }, [chatId]);

  const markMessageAsRead = useCallback((messageId: string) => {
    if (wsServiceRef.current && wsServiceRef.current.isConnected() && chatId) {
      try {
        wsServiceRef.current.markMessageAsRead(messageId, chatId);
        return true;
      } catch (err: any) {
        console.error('Failed to mark message as read:', err);
        return false;
      }
    }
    return false;
  }, [chatId]);

  useEffect(() => {
    // Enable WebSocket if we have agentId, recipientId, chatId, or groupChatId
    if (!enabled || !token || (!agentId && !recipientId && !chatId && !groupChatId)) {
      return;
    }

    const initializeWebSocket = async () => {
      try {
        // Create WebSocket service
        const wsService = new ChatWebSocketService({
          apiUrl: API_BASE_URL,
          store,
        });

        // Set up callbacks
        wsService.onConnection(() => {
          setIsConnected(true);
          setError(null);
        });

        wsService.onAgentResponse((response) => {
          // Call the callback if provided
          if (onAgentResponse) {
            onAgentResponse(response);
          }
        });

        wsService.onUserMessage((response) => {
          // Call the callback if provided
          if (onUserMessage) {
            onUserMessage(response);
          }
        });

        wsService.onGroupChatMessage((response) => {
          // Call the callback if provided
          if (onGroupChatMessage) {
            onGroupChatMessage(response);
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
          console.error('❌ [WebSocket Hook] Error received:', error);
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
            console.log('🔄 [WebSocket] Server disconnected, will attempt to reconnect');
          }
        });

        // Connect
        await wsService.connect();
        wsServiceRef.current = wsService;

      } catch (err: any) {
        console.error('❌ [WebSocket Hook] Connection failed:', err);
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
  }, [enabled, token, agentId, recipientId, chatId, groupChatId]);

  return {
    isConnected,
    error,
    sendMessage,
    sendTypingStart,
    sendTypingStop,
    markMessageAsRead,
  };
};
