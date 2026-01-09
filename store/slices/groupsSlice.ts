import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { fetchGroupChats, fetchGroupChatMessages, sendGroupChatMessage, createGroupChat, fetchParticipants, GroupChat, GroupChatMessage, Participant } from '../thunks/groupsThunks';

export interface GroupsState {
  groupChats: GroupChat[];
  isLoading: boolean;
  error: string | null;
  lastFetched: string | null;
  // Pagination metadata
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  // Current group chat messages
  currentGroupChatId: string | null;
  currentGroupChatMessages: GroupChatMessage[];
  isLoadingMessages: boolean;
  messagesError: string | null;
  messagesOffset: number;
  hasMoreMessages: boolean;
  // Sending message state
  isSendingMessage: boolean;
  sendMessageError: string | null;
  // Creating group chat state
  isCreating: boolean;
  createError: string | null;
  createSuccess: boolean;
}

const initialState: GroupsState = {
  groupChats: [],
  isLoading: false,
  error: null,
  lastFetched: null,
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 0,
  // Current group chat messages
  currentGroupChatId: null,
  currentGroupChatMessages: [],
  isLoadingMessages: false,
  messagesError: null,
  messagesOffset: 0,
  hasMoreMessages: false,
  // Sending message state
  isSendingMessage: false,
  sendMessageError: null,
  // Creating group chat state
  isCreating: false,
  createError: null,
  createSuccess: false,
  // Participants for group chat creation
  participants: [],
  isLoadingParticipants: false,
  participantsError: null,
  participantsTotal: 0,
  participantsPage: 1,
  participantsLimit: 100,
  participantsTotalPages: 0,
};

const groupsSlice = createSlice({
  name: 'groups',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearCreateError: (state) => {
      state.createError = null;
    },
    clearCreateSuccess: (state) => {
      state.createSuccess = false;
    },
    clearGroupChats: (state) => {
      state.groupChats = [];
      state.lastFetched = null;
    },
    setCurrentGroupChat: (state, action: PayloadAction<string | null>) => {
      state.currentGroupChatId = action.payload;
      if (!action.payload) {
        state.currentGroupChatMessages = [];
        state.messagesOffset = 0;
        state.hasMoreMessages = false;
      }
    },
    clearGroupChatMessages: (state) => {
      state.currentGroupChatMessages = [];
      state.messagesOffset = 0;
      state.hasMoreMessages = false;
      state.messagesError = null;
    },
    addMessage: (state, action: PayloadAction<GroupChatMessage>) => {
      // Only add message if it matches the current group chat
      if (state.currentGroupChatId && action.payload.groupChatId === state.currentGroupChatId) {
        // Check if message already exists by messageId
        const existsById = state.currentGroupChatMessages.some(
          (msg) => msg.messageId === action.payload.messageId
        );
        
        if (!existsById) {
          state.currentGroupChatMessages.push(action.payload);
          
          // Sort messages by sequenceNumber and timestamp
          state.currentGroupChatMessages.sort((a, b) => {
            if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
              if (a.sequenceNumber !== b.sequenceNumber) {
                return a.sequenceNumber - b.sequenceNumber;
              }
            }
            return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
          });
        }
      }
    },
    addOptimisticMessage: (state, action: PayloadAction<GroupChatMessage>) => {
      // Add optimistic user message immediately while waiting for server response
      if (state.currentGroupChatId && action.payload.groupChatId === state.currentGroupChatId) {
        // Check if message already exists
        const existsById = state.currentGroupChatMessages.some(
          (msg) => msg.messageId === action.payload.messageId
        );
        
        if (!existsById) {
          state.currentGroupChatMessages.push(action.payload);
          
          // Sort messages by sequenceNumber and timestamp
          state.currentGroupChatMessages.sort((a, b) => {
            if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
              if (a.sequenceNumber !== b.sequenceNumber) {
                return a.sequenceNumber - b.sequenceNumber;
              }
            }
            return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
          });
        }
      }
    },
    replaceOptimisticMessage: (state, action: PayloadAction<{ tempId: string; realMessage: GroupChatMessage }>) => {
      // Replace optimistic message with real message from server
      if (state.currentGroupChatId && action.payload.realMessage.groupChatId === state.currentGroupChatId) {
        // First check if the real message already exists (to avoid duplicates)
        const realMessageExists = state.currentGroupChatMessages.some(
          (msg) => msg.messageId === action.payload.realMessage.messageId
        );
        
        if (realMessageExists) {
          // If real message already exists, just remove the optimistic message
          state.currentGroupChatMessages = state.currentGroupChatMessages.filter(
            (msg) => msg.messageId !== action.payload.tempId
          );
        } else {
          // Replace optimistic message with real message
          const index = state.currentGroupChatMessages.findIndex(
            (msg) => msg.messageId === action.payload.tempId
          );
          
          if (index !== -1) {
            state.currentGroupChatMessages[index] = action.payload.realMessage;
            
            // Sort messages by sequenceNumber and timestamp
            state.currentGroupChatMessages.sort((a, b) => {
              if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
                if (a.sequenceNumber !== b.sequenceNumber) {
                  return a.sequenceNumber - b.sequenceNumber;
                }
              }
              return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
            });
          } else {
            // Optimistic message not found, just add the real message
            state.currentGroupChatMessages.push(action.payload.realMessage);
            
            // Sort messages
            state.currentGroupChatMessages.sort((a, b) => {
              if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
                if (a.sequenceNumber !== b.sequenceNumber) {
                  return a.sequenceNumber - b.sequenceNumber;
                }
              }
              return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
            });
          }
        }
      }
    },
    updateMessageDelivered: (state, action: PayloadAction<{ messageId: string; groupChatId: string }>) => {
      const { messageId } = action.payload;
      const message = state.currentGroupChatMessages.find(msg => msg.messageId === messageId);
      if (message) {
        message.delivered = true;
      }
    },
    updateMessageRead: (state, action: PayloadAction<{ messageId: string; userId: string; displayName: string; readAt: string }>) => {
      const { messageId, userId } = action.payload;
      const message = state.currentGroupChatMessages.find(msg => msg.messageId === messageId);
      if (message) {
        if (!message.readBy) {
          message.readBy = [];
        }
        // Add userId if not already in the array
        if (!message.readBy.includes(userId)) {
          message.readBy.push(userId);
        }
      }
    },
    updateMessageReadByAll: (state, action: PayloadAction<{ messageId: string }>) => {
      const { messageId } = action.payload;
      const message = state.currentGroupChatMessages.find(msg => msg.messageId === messageId);
      if (message) {
        message.readByAll = true;
      }
    },
    markMessageAsFailed: (state, action: PayloadAction<{ messageId: string }>) => {
      const { messageId } = action.payload;
      const message = state.currentGroupChatMessages.find(msg => msg.messageId === messageId);
      if (message) {
        message.sendFailed = true;
        message.delivered = false;
      }
    },
    markMessageAsRetrying: (state, action: PayloadAction<{ messageId: string }>) => {
      const { messageId } = action.payload;
      const message = state.currentGroupChatMessages.find(msg => msg.messageId === messageId);
      if (message) {
        message.sendFailed = false;
        message.delivered = false;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch group chats
      .addCase(fetchGroupChats.pending, (state) => {
        console.log('⏳ [Groups Slice] Fetch group chats pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchGroupChats.fulfilled, (state, action) => {
        console.log('✅ [Groups Slice] Group chats fetched', {
          groupChatCount: action.payload?.groupChats?.length || 0,
          total: action.payload?.total || 0,
          page: action.payload?.page || 1,
        });
        state.isLoading = false;
        state.groupChats = action.payload?.groupChats || [];
        state.total = action.payload?.total || 0;
        state.page = action.payload?.page || 1;
        state.limit = action.payload?.limit || 20;
        state.totalPages = action.payload?.totalPages || 0;
        state.error = null;
        state.lastFetched = new Date().toISOString();
      })
      .addCase(fetchGroupChats.rejected, (state, action) => {
        console.error('❌ [Groups Slice] Fetch group chats rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Fetch group chat messages
      .addCase(fetchGroupChatMessages.pending, (state) => {
        console.log('⏳ [Groups Slice] Fetch group chat messages pending...');
        state.isLoadingMessages = true;
        state.messagesError = null;
      })
      .addCase(fetchGroupChatMessages.fulfilled, (state, action) => {
        console.log('✅ [Groups Slice] Group chat messages fetched', {
          messageCount: action.payload?.messages?.length || 0,
          hasMore: action.payload?.hasMore,
        });
        state.isLoadingMessages = false;
        
        // API returns messages in reverse chronological order (newest first)
        // We need to reverse them to get chronological order (oldest first)
        const messages = [...(action.payload?.messages || [])].reverse();
        
        // Get the groupChatId from the first message (all messages should have the same groupChatId)
        const messageGroupChatId = messages.length > 0 ? messages[0].groupChatId : null;
        
        // If offset is 0, replace all messages for this chat, otherwise prepend older messages
        if (state.messagesOffset === 0 || state.currentGroupChatMessages.length === 0) {
          // Replace with new messages - deduplicate by messageId and filter by groupChatId
          const messageMap = new Map<string, GroupChatMessage>();
          messages.forEach((msg) => {
            if (msg.groupChatId === messageGroupChatId) {
              messageMap.set(msg.messageId, msg);
            }
          });
          state.currentGroupChatMessages = Array.from(messageMap.values());
        } else {
          // Prepend older messages (deduplicated) - only if they belong to the same chat
          const existingMessageIds = new Set(state.currentGroupChatMessages.map((msg) => msg.messageId));
          const newMessages = messages.filter(
            (msg) => !existingMessageIds.has(msg.messageId) && msg.groupChatId === messageGroupChatId
          );
          state.currentGroupChatMessages = [...newMessages, ...state.currentGroupChatMessages];
        }
        
        // Filter out messages that don't belong to the current group chat
        if (state.currentGroupChatId) {
          state.currentGroupChatMessages = state.currentGroupChatMessages.filter(
            (msg) => msg.groupChatId === state.currentGroupChatId
          );
        }
        
        // Sort by sequenceNumber and timestamp to ensure correct order
        state.currentGroupChatMessages.sort((a, b) => {
          if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
            if (a.sequenceNumber !== b.sequenceNumber) {
              return a.sequenceNumber - b.sequenceNumber;
            }
          }
          // If sequence numbers are equal (or undefined), sort by timestamp
          return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
        });
        
        state.hasMoreMessages = action.payload?.hasMore || false;
        state.messagesOffset = state.currentGroupChatMessages.length;
        state.messagesError = null;
      })
      .addCase(fetchGroupChatMessages.rejected, (state, action) => {
        console.error('❌ [Groups Slice] Fetch group chat messages rejected', {
          error: action.payload,
        });
        state.isLoadingMessages = false;
        state.messagesError = action.payload as string;
      })
      // Send group chat message
      .addCase(sendGroupChatMessage.pending, (state) => {
        console.log('⏳ [Groups Slice] Send group chat message pending...');
        state.isSendingMessage = true;
        state.sendMessageError = null;
      })
      .addCase(sendGroupChatMessage.fulfilled, (state, action) => {
        console.log('✅ [Groups Slice] Group chat message sent', {
          userMessageId: action.payload.userMessage?.messageId,
          agentResponseCount: action.payload.agentResponses?.length || 0,
        });
        state.isSendingMessage = false;
        
        // Add the user message to current group chat messages if it matches
        if (state.currentGroupChatId && action.payload.userMessage.groupChatId === state.currentGroupChatId) {
          const userMessageExists = state.currentGroupChatMessages.some(
            (msg) => msg.messageId === action.payload.userMessage.messageId
          );
          
          if (!userMessageExists) {
            state.currentGroupChatMessages.push(action.payload.userMessage);
          }
        }
        
        // Add agent responses to current group chat messages
        if (state.currentGroupChatId && action.payload.agentResponses) {
          action.payload.agentResponses.forEach((agentResponse) => {
            if (agentResponse.message.groupChatId === state.currentGroupChatId) {
              const agentMessageExists = state.currentGroupChatMessages.some(
                (msg) => msg.messageId === agentResponse.message.messageId
              );
              
              if (!agentMessageExists) {
                state.currentGroupChatMessages.push(agentResponse.message);
              }
            }
          });
        }
        
        // Sort messages by sequenceNumber and timestamp
        state.currentGroupChatMessages.sort((a, b) => {
          if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
            if (a.sequenceNumber !== b.sequenceNumber) {
              return a.sequenceNumber - b.sequenceNumber;
            }
          }
          return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
        });
        
        // Update group chat in list if provided
        if (action.payload.groupChat) {
          const groupChatIndex = state.groupChats.findIndex(
            (gc) => gc.groupChatId === action.payload.groupChat.groupChatId
          );
          if (groupChatIndex !== -1) {
            state.groupChats[groupChatIndex].name = action.payload.groupChat.name;
            state.groupChats[groupChatIndex].displayName = action.payload.groupChat.displayName;
            state.groupChats[groupChatIndex].messageCount = action.payload.groupChat.messageCount;
            state.groupChats[groupChatIndex].updated_utc = action.payload.groupChat.updated_utc;
            state.groupChats[groupChatIndex].agentIds = action.payload.groupChat.agentIds;
            state.groupChats[groupChatIndex].userIds = action.payload.groupChat.userIds;
          }
        }
        
        state.sendMessageError = null;
      })
      .addCase(sendGroupChatMessage.rejected, (state, action) => {
        console.error('❌ [Groups Slice] Send group chat message rejected', {
          error: action.payload,
        });
        state.isSendingMessage = false;
        state.sendMessageError = action.payload as string;
      })
      // Create group chat
      .addCase(createGroupChat.pending, (state) => {
        console.log('⏳ [Groups Slice] Create group chat pending...');
        state.isCreating = true;
        state.createError = null;
        state.createSuccess = false;
      })
      .addCase(createGroupChat.fulfilled, (state, action) => {
        console.log('✅ [Groups Slice] Group chat created', {
          groupChatId: action.payload.groupChatId,
          name: action.payload.name,
        });
        state.isCreating = false;
        state.createError = null;
        state.createSuccess = true;
        
        // Convert response to GroupChat format and add to list
        const newGroupChat: GroupChat = {
          groupChatId: action.payload.groupChatId,
          name: action.payload.name,
          displayName: action.payload.displayName,
          userId: action.payload.userId,
          agentIds: action.payload.agentIds,
          userIds: action.payload.userIds,
          messageCount: action.payload.messageCount,
          active: action.payload.active,
          created_utc: action.payload.created_utc,
          updated_utc: action.payload.updated_utc,
        };
        
        const exists = state.groupChats.some(
          (gc) => gc.groupChatId === newGroupChat.groupChatId
        );
        if (!exists) {
          state.groupChats.unshift(newGroupChat);
        }
      })
      .addCase(createGroupChat.rejected, (state, action) => {
        console.error('❌ [Groups Slice] Create group chat rejected', {
          error: action.payload,
        });
        state.isCreating = false;
        state.createError = action.payload as string;
        state.createSuccess = false;
      })
      // Fetch participants
      .addCase(fetchParticipants.pending, (state) => {
        console.log('⏳ [Groups Slice] Fetch participants pending...');
        state.isLoadingParticipants = true;
        state.participantsError = null;
      })
      .addCase(fetchParticipants.fulfilled, (state, action) => {
        console.log('✅ [Groups Slice] Participants fetched', {
          participantCount: action.payload.participants?.length || 0,
          total: action.payload.total,
        });
        state.isLoadingParticipants = false;
        state.participants = action.payload.participants || [];
        state.participantsTotal = action.payload.total;
        state.participantsPage = action.payload.page;
        state.participantsLimit = action.payload.limit;
        state.participantsTotalPages = action.payload.totalPages;
        state.participantsError = null;
      })
      .addCase(fetchParticipants.rejected, (state, action) => {
        console.error('❌ [Groups Slice] Fetch participants rejected', {
          error: action.payload,
        });
        state.isLoadingParticipants = false;
        state.participantsError = action.payload as string;
      });
  },
});

export const { clearError, clearGroupChats, setCurrentGroupChat, clearGroupChatMessages, addMessage, addOptimisticMessage, replaceOptimisticMessage, updateMessageDelivered, updateMessageRead, updateMessageReadByAll, markMessageAsFailed, markMessageAsRetrying, clearCreateError, clearCreateSuccess } = groupsSlice.actions;
export default groupsSlice.reducer;
