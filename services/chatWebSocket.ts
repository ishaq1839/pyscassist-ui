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

interface GroupChatMessageResponse {
  type: 'group_chat_message';
  userMessage?: {
    messageId: string;
    groupChatId: string;
    userId: string;
    agentId: string | null;
    role: 'user' | 'agent';
    content: string;
    sequenceNumber: number;
    displayName: string;
    created_utc: string;
  };
  agentResponses?: Array<{
    agentId: string;
    agentName: string;
    message: {
      messageId: string;
      groupChatId: string;
      userId: string;
      agentId: string | null;
      role: 'user' | 'agent';
      content: string;
      sequenceNumber: number;
      displayName: string;
      created_utc: string;
    };
    respondedTo: string;
  }>;
  groupChatId: string;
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

// Typing indicator events
interface TypingStartEvent {
  type: 'typing_start';
  chatId?: string; // For single chats
  agentId?: string; // For agent typing
  participantType?: 'agent' | 'user'; // 'agent' for agent typing, 'user' for user typing
  displayName?: string; // Agent or user name
  data?: { // For group chats
    agentId?: string;
    userId?: string;
    type?: 'agent' | 'user';
    displayName?: string;
    groupChatId?: string;
  };
}

interface TypingStopEvent {
  type: 'typing_stop';
  chatId?: string; // For single chats
  agentId?: string; // For agent typing
  participantType?: 'agent' | 'user'; // 'agent' for agent typing, 'user' for user typing
  displayName?: string; // Agent or user name
  data?: { // For group chats
    agentId?: string;
    userId?: string;
    type?: 'agent' | 'user';
    displayName?: string;
    groupChatId?: string;
  };
}

// Message status events
interface MessageDeliveredEvent {
  type: 'message_delivered';
  messageId: string;
  chatId: string;
}

interface MessageReadEvent {
  type: 'message_read';
  data: {
    messageId: string;
    chatId: string;
    userId: string;
    displayName: string;
    readAt: string; // ISO 8601 timestamp
  };
}

export class ChatWebSocketService {
  private socket: Socket | null = null;
  private apiUrl: string;
  private store: Store;
  private onAgentResponseCallback?: (response: AgentResponse) => void;
  private onUserMessageCallback?: (response: UserMessageResponse) => void;
  private onGroupChatMessageCallback?: (response: GroupChatMessageResponse) => void;
  private onErrorCallback?: (error: ErrorResponse) => void;
  private onConnectionCallback?: (ack: ConnectionAck) => void;
  private onDisconnectCallback?: (reason: string) => void;
  // WhatsApp-like feature callbacks
  private onMessageDeliveredCallback?: (event: MessageDeliveredEvent) => void;
  private onMessageReadCallback?: (event: MessageReadEvent) => void;
  private onTypingStartCallback?: (event: TypingStartEvent) => void;
  private onTypingStopCallback?: (event: TypingStopEvent) => void;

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
      let connectionResolved = false;
      let ackTimeout: ReturnType<typeof setTimeout> | null = null;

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

        // Socket.IO built-in connect event (fires when socket connects)
        this.socket.on('connect', () => {
          console.log('✅ [WebSocket] Socket.IO connected, socket ID:', this.socket?.id);
          // If connection_ack doesn't come, we still consider it connected
          // Set a timeout to resolve if connection_ack doesn't arrive
          ackTimeout = setTimeout(() => {
            if (!connectionResolved && this.socket?.connected) {
              console.log('⚠️ [WebSocket] connection_ack not received, but socket is connected. Proceeding...');
              const ackData: ConnectionAck = {
                type: 'connection_ack',
                status: 'connected',
                userId: '', // Will be updated when connection_ack arrives
              };
              this.onConnectionCallback?.(ackData);
              connectionResolved = true;
              resolve();
            }
          }, 3000); // Wait 3 seconds for connection_ack
        });

        // Connection acknowledgment from server (preferred)
        this.socket.on('connection_ack', (data: ConnectionAck) => {
          console.log('✅ [WebSocket] Connection acknowledged by server:', data);
          // Clear the timeout if it exists
          if (ackTimeout) {
            clearTimeout(ackTimeout);
            ackTimeout = null;
          }
          if (!connectionResolved) {
            this.onConnectionCallback?.(data);
            connectionResolved = true;
            resolve();
          }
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

        // Group chat message
        this.socket.on('group_chat_message', (data: GroupChatMessageResponse) => {
          console.log('👥 [WebSocket] Group chat message received:', {
            groupChatId: data.groupChatId,
            userMessageId: data.userMessage?.messageId,
            agentResponseCount: data.agentResponses?.length || 0,
          });
          this.onGroupChatMessageCallback?.(data);
        });

        // Message delivered event
        this.socket.on('message_delivered', (data: MessageDeliveredEvent) => {
          if (!data) {
            console.warn('⚠️ [WebSocket] Invalid message_delivered data:', data);
            return;
          }
          console.log('✓ [WebSocket] Message delivered:', {
            messageId: data.messageId,
            chatId: data.chatId,
          });
          this.onMessageDeliveredCallback?.(data);
        });

        // Message read event
        this.socket.on('message_read', (data: MessageReadEvent) => {
          if (!data || !data.data) {
            console.warn('⚠️ [WebSocket] Invalid message_read data:', data);
            return;
          }
          console.log('✓✓ [WebSocket] Message read:', {
            messageId: data.data.messageId,
            chatId: data.data.chatId,
            userId: data.data.userId,
            displayName: data.data.displayName,
          });
          this.onMessageReadCallback?.(data);
        });

        // Typing start event (handles both single and group chats)
        this.socket.on('typing_start', (data: TypingStartEvent) => {
          if (!data) {
            console.warn('⚠️ [WebSocket] Invalid typing_start data:', data);
            return;
          }
          
          // Handle single chat format (chatId, agentId, participantType, displayName)
          if (data.chatId) {
            console.log('⌨️ [WebSocket] Typing start (single chat):', {
              chatId: data.chatId,
              agentId: data.agentId,
              participantType: data.participantType,
              displayName: data.displayName,
            });
            this.onTypingStartCallback?.(data);
            return;
          }
          
          // Handle group chat format (data object)
          if (data.data && data.data.groupChatId) {
            console.log('⌨️ [WebSocket] Typing start (group chat):', {
              agentId: data.data.agentId,
              userId: data.data.userId,
              type: data.data.type,
              displayName: data.data.displayName,
              groupChatId: data.data.groupChatId,
            });
            this.onTypingStartCallback?.(data);
            return;
          }
          
          console.warn('⚠️ [WebSocket] Invalid typing_start format:', data);
        });

        // Typing stop event (handles both single and group chats)
        this.socket.on('typing_stop', (data: TypingStopEvent) => {
          if (!data) {
            console.warn('⚠️ [WebSocket] Invalid typing_stop data:', data);
            return;
          }
          
          // Handle single chat format (chatId, agentId, participantType, displayName)
          if (data.chatId) {
            console.log('⌨️ [WebSocket] Typing stop (single chat):', {
              chatId: data.chatId,
              agentId: data.agentId,
              participantType: data.participantType,
              displayName: data.displayName,
            });
            this.onTypingStopCallback?.(data);
            return;
          }
          
          // Handle group chat format (data object)
          if (data.data && data.data.groupChatId) {
            console.log('⌨️ [WebSocket] Typing stop (group chat):', {
              agentId: data.data.agentId,
              userId: data.data.userId,
              type: data.data.type,
              displayName: data.data.displayName,
              groupChatId: data.data.groupChatId,
            });
            this.onTypingStopCallback?.(data);
            return;
          }
          
          console.warn('⚠️ [WebSocket] Invalid typing_stop format:', data);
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
          console.error('❌ [WebSocket] Connection error:', error.message, error);
          if (!connectionResolved) {
            reject(error);
          }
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
   * Send a message to the agent, user, or group chat
   */
  sendMessage(agentId: string | undefined, content: string, chatId?: string, recipientId?: string, groupChatId?: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('📤 [WebSocket] Sending message:', {
      agentId,
      recipientId,
      chatId,
      groupChatId,
      contentLength: content.length,
    });

    // Build payload based on chat type
    if (groupChatId) {
      // Group chat - use groupChatId
      this.socket.emit('send_message', {
        groupChatId,
        content,
      });
    } else if (chatId) {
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
      throw new Error('Either agentId, recipientId, chatId, or groupChatId must be provided');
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

  onGroupChatMessage(callback: (response: GroupChatMessageResponse) => void): void {
    this.onGroupChatMessageCallback = callback;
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
   * Send typing start indicator
   */
  sendTypingStart(chatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('⌨️ [WebSocket] Sending typing start:', {
      chatId,
    });

    this.socket.emit('typing_start', {
      chatId,
    });
  }

  /**
   * Send typing stop indicator
   */
  sendTypingStop(chatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('⌨️ [WebSocket] Sending typing stop:', {
      chatId,
    });

    this.socket.emit('typing_stop', {
      chatId,
    });
  }

  /**
   * Mark message as read
   */
  markMessageAsRead(messageId: string, chatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('✓✓ [WebSocket] Marking message as read:', {
      messageId,
      chatId,
    });

    this.socket.emit('message_read', {
      messageId,
      chatId,
    });
  }

  /**
   * Set callback for message delivered
   */
  onMessageDelivered(callback: (event: MessageDeliveredEvent) => void): void {
    this.onMessageDeliveredCallback = callback;
  }

  /**
   * Set callback for message read
   */
  onMessageRead(callback: (event: MessageReadEvent) => void): void {
    this.onMessageReadCallback = callback;
  }

  /**
   * Set callback for typing start
   */
  onTypingStart(callback: (event: TypingStartEvent) => void): void {
    this.onTypingStartCallback = callback;
  }

  /**
   * Set callback for typing stop
   */
  onTypingStop(callback: (event: TypingStopEvent) => void): void {
    this.onTypingStopCallback = callback;
  }

  /**
   * Check if socket is connected
   */
  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}
