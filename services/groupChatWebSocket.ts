import { io, Socket } from 'socket.io-client';
import type { Store } from '@reduxjs/toolkit';

interface GroupChatWebSocketConfig {
  apiUrl: string; // e.g., 'http://localhost:3001' or 'https://your-api.com'
  store: Store; // Redux store to get auth token
}

interface GroupUserMessage {
  type: 'group_user_message';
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
  groupChatId: string;
}

interface GroupAgentResponse {
  type: 'group_agent_response';
  data: {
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
    respondedTo?: string;
  };
  groupChatId: string;
}

interface GroupMessage {
  type: 'group_message';
  data: {
    userMessage: {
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
    agentResponses: Array<{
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
      respondedTo?: string;
    }>;
  };
  groupChatId: string;
}

// Continuous conversation mode events
interface AgentResponse {
  type: 'agent_response';
  data: {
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
  };
}

interface ConversationEnded {
  type: 'conversation_ended';
  reason: string;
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
  data: {
    userId: string;
    displayName: string;
    groupChatId: string;
  };
}

interface TypingStopEvent {
  type: 'typing_stop';
  data: {
    userId: string;
    displayName: string;
    groupChatId: string;
  };
}

// Message status events
interface MessageDeliveredEvent {
  type: 'message_delivered';
  messageId: string;
  groupChatId: string;
}

interface MessageReadEvent {
  type: 'message_read';
  data: {
    messageId: string;
    groupChatId: string;
    userId: string;
    displayName: string;
    readAt: string; // ISO 8601 timestamp
  };
}

export class GroupChatWebSocketService {
  private socket: Socket | null = null;
  private apiUrl: string;
  private store: Store;
  private onGroupUserMessageCallback?: (response: GroupUserMessage) => void;
  private onGroupAgentResponseCallback?: (response: GroupAgentResponse) => void;
  private onGroupMessageCallback?: (response: GroupMessage) => void;
  private onAgentResponseCallback?: (response: AgentResponse) => void;
  private onConversationEndedCallback?: (response: ConversationEnded) => void;
  private onErrorCallback?: (error: ErrorResponse) => void;
  private onConnectionCallback?: (ack: ConnectionAck) => void;
  private onDisconnectCallback?: (reason: string) => void;
  // WhatsApp-like feature callbacks
  private onMessageDeliveredCallback?: (event: MessageDeliveredEvent) => void;
  private onMessageReadCallback?: (event: MessageReadEvent) => void;
  private onTypingStartCallback?: (event: TypingStartEvent) => void;
  private onTypingStopCallback?: (event: TypingStopEvent) => void;

  constructor(config: GroupChatWebSocketConfig) {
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
        
        console.log('🔌 [Group Chat WebSocket] Connecting to:', `${url}/group-chat`);
        
        this.socket = io(`${url}/group-chat`, {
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
          console.log('✅ [Group Chat WebSocket] Connected:', data);
          this.onConnectionCallback?.(data);
          resolve();
        });

        // Group user message (user message broadcast)
        this.socket.on('group_user_message', (data: GroupUserMessage) => {
          if (!data || !data.message) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid group_user_message data:', data);
            return;
          }
          console.log('📨 [Group Chat WebSocket] Group user message received:', {
            groupChatId: data.groupChatId,
            messageId: data.message.messageId,
            userId: data.message.userId,
          });
          this.onGroupUserMessageCallback?.(data);
        });

        // Group agent response (each agent response)
        this.socket.on('group_agent_response', (data: GroupAgentResponse) => {
          if (!data || !data.data || !data.data.message) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid group_agent_response data:', data);
            return;
          }
          console.log('🤖 [Group Chat WebSocket] Group agent response received:', {
            groupChatId: data.groupChatId,
            agentId: data.data.agentId,
            agentName: data.data.agentName,
            messageId: data.data.message.messageId,
          });
          this.onGroupAgentResponseCallback?.(data);
        });

        // Group message (complete response summary)
        this.socket.on('group_message', (data: GroupMessage) => {
          if (!data || !data.data) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid group_message data:', data);
            return;
          }
          console.log('👥 [Group Chat WebSocket] Group message received:', {
            groupChatId: data.groupChatId,
            userMessageId: data.data.userMessage?.messageId,
            agentResponseCount: data.data.agentResponses?.length || 0,
          });
          this.onGroupMessageCallback?.(data);
        });

        // Agent response (for continuous conversation mode)
        this.socket.on('agent_response', (data: AgentResponse) => {
          if (!data || !data.data || !data.data.message) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid agent_response data:', data);
            return;
          }
          console.log('🤖 [Group Chat WebSocket] Agent response (continuous mode) received:', {
            agentId: data.data.agentId,
            agentName: data.data.agentName,
            messageId: data.data.message.messageId,
          });
          this.onAgentResponseCallback?.(data);
        });

        // Conversation ended (for continuous conversation mode)
        this.socket.on('conversation_ended', (data: ConversationEnded) => {
          if (!data) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid conversation_ended data:', data);
            return;
          }
          console.log('🛑 [Group Chat WebSocket] Conversation ended:', {
            groupChatId: data.groupChatId,
            reason: data.reason,
          });
          this.onConversationEndedCallback?.(data);
        });

        // Message delivered event
        this.socket.on('message_delivered', (data: MessageDeliveredEvent) => {
          if (!data) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid message_delivered data:', data);
            return;
          }
          console.log('✓ [Group Chat WebSocket] Message delivered:', {
            messageId: data.messageId,
            groupChatId: data.groupChatId,
          });
          this.onMessageDeliveredCallback?.(data);
        });

        // Message read event
        this.socket.on('message_read', (data: MessageReadEvent) => {
          if (!data || !data.data) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid message_read data:', data);
            return;
          }
          console.log('✓✓ [Group Chat WebSocket] Message read:', {
            messageId: data.data.messageId,
            groupChatId: data.data.groupChatId,
            userId: data.data.userId,
            displayName: data.data.displayName,
          });
          this.onMessageReadCallback?.(data);
        });

        // Typing start event
        this.socket.on('typing_start', (data: TypingStartEvent) => {
          if (!data || !data.data) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid typing_start data:', data);
            return;
          }
          console.log('⌨️ [Group Chat WebSocket] User typing:', {
            userId: data.data.userId,
            displayName: data.data.displayName,
            groupChatId: data.data.groupChatId,
          });
          this.onTypingStartCallback?.(data);
        });

        // Typing stop event
        this.socket.on('typing_stop', (data: TypingStopEvent) => {
          if (!data || !data.data) {
            console.warn('⚠️ [Group Chat WebSocket] Invalid typing_stop data:', data);
            return;
          }
          console.log('⌨️ [Group Chat WebSocket] User stopped typing:', {
            userId: data.data.userId,
            displayName: data.data.displayName,
            groupChatId: data.data.groupChatId,
          });
          this.onTypingStopCallback?.(data);
        });

        // Errors
        this.socket.on('error', (error: ErrorResponse) => {
          console.error('❌ [Group Chat WebSocket] Error:', error);
          this.onErrorCallback?.(error);
          if (error.code === 'AUTH_REQUIRED' || error.code === 'AUTH_FAILED') {
            reject(new Error(error.message));
          }
        });

        // Disconnect
        this.socket.on('disconnect', (reason) => {
          console.log('🔌 [Group Chat WebSocket] Disconnected:', reason);
          this.onDisconnectCallback?.(reason);
        });

        // Reconnection events
        this.socket.on('reconnect', (attemptNumber) => {
          console.log('🔄 [Group Chat WebSocket] Reconnected after', attemptNumber, 'attempts');
        });

        this.socket.on('reconnect_attempt', (attemptNumber) => {
          console.log('🔄 [Group Chat WebSocket] Reconnection attempt', attemptNumber);
        });

        this.socket.on('reconnect_error', (error) => {
          console.error('❌ [Group Chat WebSocket] Reconnection error:', error);
        });

        this.socket.on('reconnect_failed', () => {
          console.error('❌ [Group Chat WebSocket] Reconnection failed');
        });

      } catch (error) {
        console.error('❌ [Group Chat WebSocket] Connection setup error:', error);
        reject(error);
      }
    });
  }

  /**
   * Send a message to the group chat
   * 
   * Flow:
   * 1. Client emits 'send_message' with { groupChatId, content }
   * 2. Server saves message and broadcasts 'group_user_message' to ALL users in group
   * 3. Server processes with agents (async)
   * 4. Server broadcasts 'group_agent_response' for each agent as they respond
   * 5. Server broadcasts 'group_message' with complete summary (optional)
   */
  sendMessage(groupChatId: string, content: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('📤 [Group Chat WebSocket] Sending message:', {
      groupChatId,
      contentLength: content.length,
    });

    // Emit send_message event - server will broadcast to all users in the group
    this.socket.emit('send_message', {
      groupChatId,
      content,
    });
  }

  /**
   * Start continuous conversation
   */
  startConversation(groupChatId: string, content: string, maxRounds: number = 3): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('🚀 [Group Chat WebSocket] Starting conversation:', {
      groupChatId,
      contentLength: content.length,
      maxRounds,
    });

    this.socket.emit('start_conversation', {
      groupChatId,
      content,
      maxRounds,
    });
  }

  /**
   * Stop active conversation
   */
  stopConversation(groupChatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('🛑 [Group Chat WebSocket] Stopping conversation:', {
      groupChatId,
    });

    this.socket.emit('stop_conversation', {
      groupChatId,
    });
  }

  /**
   * Send typing start indicator
   */
  sendTypingStart(groupChatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('⌨️ [Group Chat WebSocket] Sending typing start:', {
      groupChatId,
    });

    this.socket.emit('typing_start', {
      groupChatId,
    });
  }

  /**
   * Send typing stop indicator
   */
  sendTypingStop(groupChatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('⌨️ [Group Chat WebSocket] Sending typing stop:', {
      groupChatId,
    });

    this.socket.emit('typing_stop', {
      groupChatId,
    });
  }

  /**
   * Mark message as read
   */
  markMessageAsRead(messageId: string, groupChatId: string): void {
    if (!this.socket || !this.socket.connected) {
      throw new Error('WebSocket not connected');
    }

    console.log('✓✓ [Group Chat WebSocket] Marking message as read:', {
      messageId,
      groupChatId,
    });

    this.socket.emit('message_read', {
      messageId,
      groupChatId,
    });
  }

  /**
   * Disconnect from WebSocket server
   */
  disconnect(): void {
    if (this.socket) {
      console.log('🔌 [Group Chat WebSocket] Disconnecting...');
      this.socket.disconnect();
      this.socket = null;
    }
  }

  /**
   * Set callback for group user messages
   */
  onGroupUserMessage(callback: (response: GroupUserMessage) => void): void {
    this.onGroupUserMessageCallback = callback;
  }

  /**
   * Set callback for group agent responses
   */
  onGroupAgentResponse(callback: (response: GroupAgentResponse) => void): void {
    this.onGroupAgentResponseCallback = callback;
  }

  /**
   * Set callback for group messages (complete summary)
   */
  onGroupMessage(callback: (response: GroupMessage) => void): void {
    this.onGroupMessageCallback = callback;
  }

  /**
   * Set callback for agent responses (continuous conversation mode)
   */
  onAgentResponse(callback: (response: AgentResponse) => void): void {
    this.onAgentResponseCallback = callback;
  }

  /**
   * Set callback for conversation ended (continuous conversation mode)
   */
  onConversationEnded(callback: (response: ConversationEnded) => void): void {
    this.onConversationEndedCallback = callback;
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
