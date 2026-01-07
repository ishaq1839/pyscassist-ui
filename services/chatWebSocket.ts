import { io, Socket } from 'socket.io-client';
import type { Store } from '@reduxjs/toolkit';

interface ChatWebSocketConfig {
  apiUrl: string; // e.g., 'http://localhost:3001' or 'https://your-api.com'
  store: Store; // Redux store to get auth token
}

interface AgentResponse {
  type: 'agent_response';
  userMessage: {
    messageId: string;
    chatId: string;
    userId: string;
    agentId: string;
    role: 'user';
    content: string;
    sequenceNumber: number;
    created_utc: string;
  };
  agentMessage: {
    messageId: string;
    chatId: string;
    userId: string;
    agentId: string;
    role: 'agent';
    content: string;
    sequenceNumber: number;
    created_utc: string;
  };
  chatId: string;
}

interface UserMessageResponse {
  type: 'user_message';
  message: {
    messageId: string;
    chatId: string;
    userId: string;
    agentId: string;
    role: 'user';
    content: string;
    sequenceNumber: number;
    created_utc: string;
  };
  chatId: string;
}

interface ErrorResponse {
  type: 'error';
  message: string;
  code: 'AUTH_REQUIRED' | 'AUTH_FAILED' | 'SEND_MESSAGE_ERROR';
}

interface ConnectionAck {
  type: 'connection_ack';
  status: 'connected';
  userId: string;
}

export class ChatWebSocketService {
  private socket: Socket | null = null;
  private apiUrl: string;
  private store: Store;
  private onAgentResponseCallback?: (response: AgentResponse) => void;
  private onUserMessageCallback?: (response: UserMessageResponse) => void;
  private onErrorCallback?: (error: ErrorResponse) => void;
  private onConnectionCallback?: (ack: ConnectionAck) => void;
  private onDisconnectCallback?: (reason: string) => void;

  constructor(config: ChatWebSocketConfig) {
    this.apiUrl = config.apiUrl;
    this.store = config.store;
  }

  /**
   * Get auth token from Redux store
   */
  private getAuthToken(): string | null {
    const state = this.store.getState() as any;
    return state.auth?.token || null;
  }

  /**
   * Connect to WebSocket server
   */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const token = this.getAuthToken();
        if (!token) {
          reject(new Error('No authentication token found'));
          return;
        }

        // Use http:// or https:// (not ws://) for Socket.IO
        const url = this.apiUrl.replace(/^ws:\/\//, 'http://').replace(/^wss:\/\//, 'https://');
        
        console.log('🔌 [WebSocket] Connecting to:', `${url}/chat`);
        
        this.socket = io(`${url}/chat`, {
          auth: {
            token: token,
          },
          query: {
            token: token,
          },
          transports: ['websocket', 'polling'], // Fallback to polling if websocket fails
          reconnection: true,
          reconnectionDelay: 1000,
          reconnectionAttempts: 5,
          reconnectionDelayMax: 5000,
        });

        // Connection acknowledgment
        this.socket.on('connection_ack', (data: ConnectionAck) => {
          console.log('✅ [WebSocket] Connected:', data);
          this.onConnectionCallback?.(data);
          resolve();
        });

        // Agent response
        this.socket.on('agent_response', (data: AgentResponse) => {
          console.log('📨 [WebSocket] Agent response received:', {
            chatId: data.chatId,
            userMessageId: data.userMessage.messageId,
            agentMessageId: data.agentMessage?.messageId,
          });
          this.onAgentResponseCallback?.(data);
        });

        // User message (for user-to-user chats)
        this.socket.on('user_message', (data: UserMessageResponse) => {
          console.log('📨 [WebSocket] User message received:', {
            chatId: data.chatId,
            messageId: data.message.messageId,
            userId: data.message.userId,
          });
          this.onUserMessageCallback?.(data);
        });

        // Errors
        this.socket.on('error', (error: ErrorResponse) => {
          console.error('❌ [WebSocket] Error:', error);
          this.onErrorCallback?.(error);
          if (error.code === 'AUTH_REQUIRED' || error.code === 'AUTH_FAILED') {
            reject(new Error(error.message));
          }
          // Don't reject on SEND_MESSAGE_ERROR - let the callback handle it
          // so the app can fallback to REST API
        });

        // Connection errors
        this.socket.on('connect_error', (error) => {
          console.error('❌ [WebSocket] Connection error:', error.message);
          reject(error);
        });

        // Disconnect
        this.socket.on('disconnect', (reason) => {
          console.log('🔌 [WebSocket] Disconnected:', reason);
          this.onDisconnectCallback?.(reason);
        });

        // Reconnection events
        this.socket.on('reconnect', (attemptNumber) => {
          console.log('🔄 [WebSocket] Reconnected after', attemptNumber, 'attempts');
        });

        this.socket.on('reconnect_attempt', (attemptNumber) => {
          console.log('🔄 [WebSocket] Reconnection attempt', attemptNumber);
        });

        this.socket.on('reconnect_error', (error) => {
          console.error('❌ [WebSocket] Reconnection error:', error);
        });

        this.socket.on('reconnect_failed', () => {
          console.error('❌ [WebSocket] Reconnection failed');
        });

      } catch (error) {
        console.error('❌ [WebSocket] Connection setup error:', error);
        reject(error);
      }
    });
  }

  /**
   * Send a message to the agent or user
   */
  sendMessage(agentId: string | undefined, content: string, chatId?: string, recipientId?: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('📤 [WebSocket] Sending message:', {
      agentId,
      recipientId,
      chatId,
      contentLength: content.length,
    });

    // Build payload based on chat type
    if (chatId) {
      // Existing chat - use chatId (works for both agent and user chats)
      this.socket.emit('send_message', {
        chatId,
        content,
      });
    } else if (recipientId && !agentId) {
      // New user-to-user chat - use recipientId
      this.socket.emit('send_message', {
        recipientId,
        content,
      });
    } else if (agentId) {
      // Agent chat - use agentId
      this.socket.emit('send_message', {
        agentId,
        content,
      });
    } else {
      throw new Error('Either agentId, recipientId, or chatId must be provided');
    }
  }

  /**
   * Disconnect from WebSocket server
   */
  disconnect(): void {
    if (this.socket) {
      console.log('🔌 [WebSocket] Disconnecting...');
      this.socket.disconnect();
      this.socket = null;
    }
  }

  /**
   * Set callback for agent responses
   */
  onAgentResponse(callback: (response: AgentResponse) => void): void {
    this.onAgentResponseCallback = callback;
  }

  onUserMessage(callback: (response: UserMessageResponse) => void): void {
    this.onUserMessageCallback = callback;
  }

  /**
   * Set callback for errors
   */
  onError(callback: (error: ErrorResponse) => void): void {
    this.onErrorCallback = callback;
  }

  /**
   * Set callback for connection acknowledgment
   */
  onConnection(callback: (ack: ConnectionAck) => void): void {
    this.onConnectionCallback = callback;
  }

  /**
   * Set callback for disconnect
   */
  onDisconnect(callback: (reason: string) => void): void {
    this.onDisconnectCallback = callback;
  }

  /**
   * Check if socket is connected
   */
  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}
