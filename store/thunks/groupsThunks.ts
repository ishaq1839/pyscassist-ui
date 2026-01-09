import { createAsyncThunk } from '@reduxjs/toolkit';
import { apiClient } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';

// Group Chat interfaces based on API response
export interface GroupChat {
  groupChatId: string;
  name: string;
  displayName: string;
  userId: string;
  agentIds: string[];
  userIds: string[];
  messageCount: number;
  active: boolean;
  created_utc: string;
  updated_utc: string;
}

export interface GroupChatsResponse {
  groupChats: GroupChat[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Group Chat Message interfaces
export interface GroupChatMessage {
  messageId: string;
  groupChatId: string;
  userId: string;
  agentId: string | null;
  role: 'user' | 'agent';
  content: string;
  sequenceNumber: number;
  displayName: string;
  created_utc: string;
  // WhatsApp-like status fields
  readBy?: string[]; // Array of user IDs who have read this message
  delivered?: boolean; // true when delivered to all participants
  readByAll?: boolean; // true when all participants have read
  replyToAgentId?: string; // If replying to another agent
}

export interface GroupChatMessagesResponse {
  messages: GroupChatMessage[];
  hasMore: boolean;
}

export interface FetchGroupChatMessagesParams {
  groupChatId: string;
  limit?: number;
  offset?: number;
}

/**
 * Fetch group chats
 * GET /group-chat
 */
export const fetchGroupChats = createAsyncThunk<
  GroupChatsResponse,
  void,
  { rejectValue: string }
>(
  'groups/fetchGroupChats',
  async (_, { rejectWithValue }) => {
    console.log('👥 [Groups Thunk] Fetching group chats...', {
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<GroupChatsResponse>(
        API_ENDPOINTS.GROUP_CHAT.LIST
      );
      const data = response.data;

      console.log('✅ [Groups Thunk] Group chats fetched successfully', {
        groupChatCount: data.groupChats?.length || 0,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Groups Thunk] Fetch group chats failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching group chats');
    }
  }
);

// Group Chat Message interfaces
export interface GroupChatMessage {
  messageId: string;
  groupChatId: string;
  userId: string;
  agentId: string | null;
  role: 'user' | 'agent';
  content: string;
  sequenceNumber: number;
  displayName: string;
  created_utc: string;
  // WhatsApp-like status fields
  readBy?: string[]; // Array of user IDs who have read this message
  delivered?: boolean; // true when delivered to all participants
  readByAll?: boolean; // true when all participants have read
  replyToAgentId?: string; // If replying to another agent
}

export interface GroupChatMessagesResponse {
  messages: GroupChatMessage[];
  hasMore: boolean;
}

export interface FetchGroupChatMessagesParams {
  groupChatId: string;
  limit?: number;
  offset?: number;
}

/**
 * Fetch group chat messages
 * GET /group-chat/{groupChatId}/messages?limit=50&offset=0
 */
export const fetchGroupChatMessages = createAsyncThunk<
  GroupChatMessagesResponse,
  FetchGroupChatMessagesParams,
  { rejectValue: string }
>(
  'groups/fetchGroupChatMessages',
  async ({ groupChatId, limit = 50, offset = 0 }, { rejectWithValue }) => {
    console.log('💬 [Groups Thunk] Fetching group chat messages...', {
      groupChatId,
      limit,
      offset,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<GroupChatMessagesResponse>(
        API_ENDPOINTS.GROUP_CHAT.GET_MESSAGES(groupChatId),
        {
          params: {
            limit,
            offset,
          },
        }
      );
      const data = response.data;

      console.log('✅ [Groups Thunk] Group chat messages fetched successfully', {
        groupChatId,
        messageCount: data.messages?.length || 0,
        hasMore: data.hasMore,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Groups Thunk] Fetch group chat messages failed', {
        groupChatId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching group chat messages');
    }
  }
);

// Send group chat message request
export interface SendGroupChatMessageRequest {
  groupChatId: string;
  content: string;
}

// Agent response in group chat
export interface AgentResponse {
  agentId: string;
  agentName: string;
  message: GroupChatMessage;
  respondedTo: string;
}

// Send group chat message response
export interface SendGroupChatMessageResponse {
  userMessage: GroupChatMessage;
  agentResponses: AgentResponse[];
  groupChat: {
    groupChatId: string;
    name: string;
    displayName: string;
    userId: string;
    agentIds: string[];
    userIds: string[];
    groupChatType: string;
    messageCount: number;
    active: boolean;
    created_utc: string;
    updated_utc: string;
  };
  stopped: boolean;
  message?: string;
}

/**
 * Send group chat message
 * POST /group-chat/message
 */
export const sendGroupChatMessage = createAsyncThunk<
  SendGroupChatMessageResponse,
  SendGroupChatMessageRequest,
  { rejectValue: string }
>(
  'groups/sendGroupChatMessage',
  async ({ groupChatId, content }, { rejectWithValue }) => {
    console.log('💬 [Groups Thunk] Sending group chat message...', {
      groupChatId,
      contentLength: content.length,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.post<SendGroupChatMessageResponse>(
        API_ENDPOINTS.GROUP_CHAT.SEND_MESSAGE,
        {
          groupChatId,
          content,
        }
      );
      const data = response.data;

      console.log('✅ [Groups Thunk] Group chat message sent successfully', {
        groupChatId,
        userMessageId: data.userMessage?.messageId,
        agentResponseCount: data.agentResponses?.length || 0,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Groups Thunk] Send group chat message failed', {
        groupChatId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while sending group chat message');
    }
  }
);

// Participant interface
export interface Participant {
  id: string;
  type: 'agent' | 'user';
  displayName: string;
  agentName?: string; // Only for agents
}

// Participants response
export interface ParticipantsResponse {
  participants: Participant[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Fetch participants params
export interface FetchParticipantsParams {
  page?: number;
  limit?: number;
  search?: string;
}

// Create group chat request
export interface CreateGroupChatRequest {
  name: string;
  agentIds: string[];
  userIds: string[];
  agentOrder?: string[]; // Optional: order in which agents should respond
}

// Create group chat response (updated to match new API response)
export interface CreateGroupChatResponse {
  groupChatId: string;
  name: string;
  displayName: string;
  userId: string;
  agentIds: string[];
  userIds: string[];
  groupChatType: string;
  messageCount: number;
  active: boolean;
  created_utc: string;
  updated_utc: string;
}

/**
 * Fetch participants for group chat creation
 * GET /group-chat/participants?page=1&limit=2&search=...
 */
export const fetchParticipants = createAsyncThunk<
  ParticipantsResponse,
  FetchParticipantsParams,
  { rejectValue: string }
>(
  'groups/fetchParticipants',
  async ({ page = 1, limit = 100, search }, { rejectWithValue }) => {
    console.log('👥 [Groups Thunk] Fetching participants...', {
      page,
      limit,
      search,
      timestamp: new Date().toISOString(),
    });

    try {
      const endpoint = API_ENDPOINTS.GROUP_CHAT.PARTICIPANTS;
      
      if (!endpoint) {
        console.error('❌ [Groups Thunk] PARTICIPANTS endpoint is undefined');
        return rejectWithValue('Participants endpoint is not configured');
      }

      const params: Record<string, string | number> = {
        page,
        limit,
      };
      if (search && search.trim()) {
        params.search = search.trim();
      }

      console.log('🔍 [Groups Thunk] Using endpoint:', endpoint);

      const response = await apiClient.get<ParticipantsResponse>(
        endpoint,
        { params }
      );
      const data = response.data;

      console.log('✅ [Groups Thunk] Participants fetched successfully', {
        participantCount: data.participants?.length || 0,
        total: data.total,
        page: data.page,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Groups Thunk] Fetch participants failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching participants');
    }
  }
);

/**
 * Create a new group chat
 * POST /group-chat
 */
export const createGroupChat = createAsyncThunk<
  CreateGroupChatResponse,
  CreateGroupChatRequest,
  { rejectValue: string }
>(
  'groups/createGroupChat',
  async (request, { rejectWithValue }) => {
    console.log('👥 [Groups Thunk] Creating group chat...', {
      name: request.name,
      agentCount: request.agentIds.length,
      userCount: request.userIds.length,
      hasAgentOrder: !!request.agentOrder,
      timestamp: new Date().toISOString(),
    });

    try {
      // Ensure arrays are never undefined - Firestore doesn't accept undefined values
      const payload: {
        name: string;
        agentIds: string[];
        userIds: string[];
        agentOrder?: string[];
      } = {
        name: request.name,
        agentIds: request.agentIds || [],
        userIds: request.userIds || [],
      };

      // Only include agentOrder if it's provided and not empty
      if (request.agentOrder && request.agentOrder.length > 0) {
        payload.agentOrder = request.agentOrder;
      }

      const response = await apiClient.post<CreateGroupChatResponse>(
        API_ENDPOINTS.GROUP_CHAT.CREATE,
        payload
      );
      const data = response.data;

      console.log('✅ [Groups Thunk] Group chat created successfully', {
        groupChatId: data.groupChatId,
        name: data.name,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Groups Thunk] Create group chat failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while creating group chat');
    }
  }
);
