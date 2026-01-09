import { createAsyncThunk } from '@reduxjs/toolkit';
import { apiClient } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';

// Chat list response
export interface ChatListItem {
  chatId: string;
  userId: string;
  lastSummaryIndex: number;
  active: boolean;
  chatType: 'user' | 'agent';
  created_utc: string;
  messageCount: number;
  updated_utc: string;
  agentId?: string; // Present for agent chats
  recipientId?: string; // Present for user chats (the other user's ID)
  displayName?: string; // Display name for the chat (agent name or user name)
  userName?: string; // Current user's name
  is_typing?: boolean; // Whether the other party is typing
}

export interface ChatListResponse {
  chats: ChatListItem[];
}

// Message interface
export interface Message {
  messageId: string;
  chatId: string;
  userId: string;
  agentId?: string; // Optional - not present for user-to-user messages
  role: 'user' | 'agent';
  content: string;
  sequenceNumber: number;
  created_utc: string;
  delivered?: boolean; // Message delivery status
  readByAll?: boolean; // Message read status (for one-on-one chats, this means read by recipient)
  sendFailed?: boolean; // Whether message sending failed
}

// Chat detail response
export interface ChatDetail {
  chatId: string;
  userId: string;
  chatType: 'user' | 'agent';
  messageCount: number;
  lastSummaryIndex: number;
  active: boolean;
  created_utc: string;
  updated_utc: string;
  agentId?: string; // Present for agent chats
  recipientId?: string; // Present for user chats (the other user's ID)
  displayName?: string; // Display name for the chat (agent name or user name)
  userName?: string; // Current user's name
  is_typing?: boolean; // Whether the other party is typing
}

export interface ChatDetailResponse {
  chat: ChatDetail;
  recentMessages: Message[];
}

// Send message request
export interface SendMessageRequest {
  agentId?: string; // Required for new chats
  chatId?: string; // Required for existing chats
  content: string;
}

// Send message response - includes user message, agent response, and chat info
export interface SendMessageResponse {
  message: Message;
  agentMessage?: Message; // Optional - may not be present if agent hasn't responded yet
  chat: {
    chatId: string;
    userId: string;
    agentId?: string;
    recipientId?: string;
    chatType: 'user' | 'agent';
    messageCount: number;
    lastSummaryIndex: number;
    active: boolean;
    created_utc: string;
    updated_utc: string;
    displayName?: string;
    agentName?: string;
  };
}

// Chat history response
export interface ChatHistoryResponse {
  messages: Message[];
  hasMore: boolean;
}

// Available contact interface
export interface AvailableContact {
  id: string;
  name: string;
  email?: string;
  isAgent: boolean;
  displayName: string;
}

// Available contacts response
export interface AvailableContactsResponse {
  contacts: AvailableContact[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Available contacts request parameters
export interface AvailableContactsParams {
  search?: string;
  page?: number;
  limit?: number;
}

/**
 * Fetch list of chats
 */
export const fetchChats = createAsyncThunk<
  ChatListResponse,
  void,
  { rejectValue: string }
>(
  'chat/fetchChats',
  async (_, { rejectWithValue }) => {
    console.log('💬 [Chat Thunk] Fetching chats...', {
      endpoint: API_ENDPOINTS.CHAT.LIST,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<ChatListResponse>(API_ENDPOINTS.CHAT.LIST);
      const data = response.data;

      console.log('✅ [Chat Thunk] Chats fetched successfully', {
        chatCount: data.chats?.length || 0,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Chat Thunk] Fetch chats failed', {
        endpoint: API_ENDPOINTS.CHAT.LIST,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching chats');
    }
  }
);

/**
 * Fetch available contacts (agents and users) for starting new chats
 */
export const fetchAvailableContacts = createAsyncThunk<
  AvailableContactsResponse,
  AvailableContactsParams | void,
  { rejectValue: string }
>(
  'chat/fetchAvailableContacts',
  async (params = {}, { rejectWithValue }) => {
    console.log('💬 [Chat Thunk] Fetching available contacts...', {
      endpoint: API_ENDPOINTS.CHAT.AVAILABLE_CONTACTS,
      params,
      timestamp: new Date().toISOString(),
    });

    try {
      // Build query parameters
      const queryParams = new URLSearchParams();
      if (params.search) {
        queryParams.append('search', params.search);
      }
      if (params.page !== undefined) {
        queryParams.append('page', params.page.toString());
      }
      if (params.limit !== undefined) {
        queryParams.append('limit', params.limit.toString());
      }

      const url = `${API_ENDPOINTS.CHAT.AVAILABLE_CONTACTS}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
      const response = await apiClient.get<AvailableContactsResponse>(url);
      const data = response.data;

      console.log('✅ [Chat Thunk] Available contacts fetched successfully', {
        contactCount: data.contacts?.length || 0,
        total: data.total,
        page: data.page,
        totalPages: data.totalPages,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Chat Thunk] Fetch available contacts failed', {
        endpoint: API_ENDPOINTS.CHAT.AVAILABLE_CONTACTS,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching available contacts');
    }
  }
);

/**
 * Send a message to an agent
 */
export const sendMessage = createAsyncThunk<
  SendMessageResponse,
  SendMessageRequest,
  { rejectValue: string }
>(
  'chat/sendMessage',
  async (formData: SendMessageRequest, { rejectWithValue }) => {
    // Validate that either chatId or agentId is provided
    if (!formData.chatId && !formData.agentId) {
      return rejectWithValue('Either chatId or agentId must be provided');
    }

    // Build payload based on what's available
    const payload = formData.chatId
      ? { chatId: formData.chatId, content: formData.content }
      : { agentId: formData.agentId, content: formData.content };

    console.log('💬 [Chat Thunk] Sending message...', {
      endpoint: API_ENDPOINTS.CHAT.SEND_MESSAGE,
      chatId: formData.chatId,
      agentId: formData.agentId,
      contentLength: formData.content.length,
      payload,
      timestamp: new Date().toISOString(),
    });

    try {
      // Send POST request with chatId (for existing chats) or agentId (for new chats)
      const response = await apiClient.post<SendMessageResponse>(
        API_ENDPOINTS.CHAT.SEND_MESSAGE,
        payload
      );
      const data = response.data;

      console.log('✅ [Chat Thunk] Message sent successfully', {
        chatId: data.chat?.chatId,
        messageId: data.message?.messageId,
        agentMessageId: data.agentMessage?.messageId,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Chat Thunk] Send message failed', {
        endpoint: API_ENDPOINTS.CHAT.SEND_MESSAGE,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while sending message');
    }
  }
);

/**
 * Create a chat with a user
 * Uses POST /chat/user/{userId} endpoint
 */
export interface CreateChatWithUserRequest {
  userId: string;
  content: string;
}

export const createChatWithUser = createAsyncThunk<
  SendMessageResponse,
  CreateChatWithUserRequest,
  { rejectValue: string }
>(
  'chat/createChatWithUser',
  async (formData: CreateChatWithUserRequest, { rejectWithValue }) => {
    console.log('💬 [Chat Thunk] Creating chat with user...', {
      endpoint: API_ENDPOINTS.CHAT.CREATE_CHAT_WITH_USER(formData.userId),
      userId: formData.userId,
      contentLength: formData.content.length,
      timestamp: new Date().toISOString(),
    });

    try {
      // Send POST request to /chat/user/{userId} with content
      const response = await apiClient.post<SendMessageResponse>(
        API_ENDPOINTS.CHAT.CREATE_CHAT_WITH_USER(formData.userId),
        {
          content: formData.content,
        }
      );
      const data = response.data;

      console.log('✅ [Chat Thunk] Chat with user created successfully', {
        chatId: data.chat?.chatId,
        messageId: data.message?.messageId,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Chat Thunk] Create chat with user failed', {
        endpoint: API_ENDPOINTS.CHAT.CREATE_CHAT_WITH_USER(formData.userId),
        userId: formData.userId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while creating chat with user');
    }
  }
);

/**
 * Get chat details with recent messages
 */
export const fetchChatDetail = createAsyncThunk<
  ChatDetailResponse,
  string,
  { rejectValue: string }
>(
  'chat/fetchChatDetail',
  async (chatId: string, { rejectWithValue }) => {
    console.log('💬 [Chat Thunk] Fetching chat detail...', {
      endpoint: API_ENDPOINTS.CHAT.GET_CHAT(chatId),
      chatId,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<ChatDetailResponse>(
        API_ENDPOINTS.CHAT.GET_CHAT(chatId)
      );
      const data = response.data;

      console.log('✅ [Chat Thunk] Chat detail fetched successfully', {
        chatId: data.chat?.chatId,
        messageCount: data.recentMessages?.length || 0,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Chat Thunk] Fetch chat detail failed', {
        endpoint: API_ENDPOINTS.CHAT.GET_CHAT(chatId),
        chatId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching chat detail');
    }
  }
);

/**
 * Get chat history with pagination
 */
export const fetchChatHistory = createAsyncThunk<
  ChatHistoryResponse,
  { chatId: string; limit?: number; offset?: number },
  { rejectValue: string }
>(
  'chat/fetchChatHistory',
  async ({ chatId, limit = 20, offset = 0 }, { rejectWithValue }) => {
    const endpoint = `${API_ENDPOINTS.CHAT.GET_HISTORY(chatId)}?limit=${limit}&offset=${offset}`;
    
    console.log('💬 [Chat Thunk] Fetching chat history...', {
      endpoint,
      chatId,
      limit,
      offset,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<ChatHistoryResponse>(endpoint);
      const data = response.data;

      console.log('✅ [Chat Thunk] Chat history fetched successfully', {
        chatId,
        messageCount: data.messages?.length || 0,
        hasMore: data.hasMore,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Chat Thunk] Fetch chat history failed', {
        endpoint,
        chatId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching chat history');
    }
  }
);
