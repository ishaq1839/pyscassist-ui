import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  fetchChats,
  fetchChatDetail,
  fetchChatHistory,
  sendMessage,
  createChatWithUser,
  fetchAvailableContacts,
  ChatListItem,
  ChatDetail,
  Message,
  AvailableContact,
} from '../thunks/chatThunks';

export interface ChatState {
  chats: ChatListItem[];
  currentChat: ChatDetail | null;
  currentChatMessages: Message[];
  chatHistory: Message[];
  historyTotal: number;
  historyLimit: number;
  historyOffset: number;
  availableContacts: AvailableContact[];
  availableContactsTotal: number;
  availableContactsPage: number;
  availableContactsLimit: number;
  availableContactsTotalPages: number;
  isLoadingAvailableContacts: boolean;
  isLoading: boolean;
  isSending: boolean;
  isLoadingHistory: boolean;
  error: string | null;
  lastFetched: string | null;
}

const initialState: ChatState = {
  chats: [],
  currentChat: null,
  currentChatMessages: [],
  chatHistory: [],
  historyTotal: 0,
  historyLimit: 20,
  historyOffset: 0,
  availableContacts: [],
  availableContactsTotal: 0,
  availableContactsPage: 1,
  availableContactsLimit: 20,
  availableContactsTotalPages: 0,
  isLoadingAvailableContacts: false,
  isLoading: false,
  isSending: false,
  isLoadingHistory: false,
  error: null,
  lastFetched: null,
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearCurrentChat: (state) => {
      state.currentChat = null;
      state.currentChatMessages = [];
    },
    clearChatHistory: (state) => {
      state.chatHistory = [];
      state.historyTotal = 0;
      state.historyOffset = 0;
    },
    addMessage: (state, action: PayloadAction<Message>) => {
      // Add message to current chat messages if it matches current chat
      if (state.currentChat && action.payload.chatId === state.currentChat.chatId) {
        // Check if message already exists by messageId
        const existsById = state.currentChatMessages.some(
          (msg) => msg.messageId === action.payload.messageId
        );
        
        // Also check for duplicate by content and timestamp (within 2 seconds) to catch duplicates with different IDs
        const existsByContent = state.currentChatMessages.some(
          (msg) => 
            msg.content === action.payload.content &&
            msg.userId === action.payload.userId &&
            Math.abs(
              new Date(msg.created_utc).getTime() - new Date(action.payload.created_utc).getTime()
            ) < 2000 // Within 2 seconds
        );
        
        if (!existsById && !existsByContent) {
          console.log('➕ [Chat Slice] Adding message:', {
            messageId: action.payload.messageId,
            userId: action.payload.userId,
            content: action.payload.content.substring(0, 50),
          });
          state.currentChatMessages.push(action.payload);
        } else {
          console.log('⚠️ [Chat Slice] Message already exists, skipping:', {
            messageId: action.payload.messageId,
            existsById,
            existsByContent,
          });
        }
      }
    },
    addMessages: (state, action: PayloadAction<Message[]>) => {
      // Add multiple messages (e.g., from WebSocket agent_response)
      if (state.currentChat) {
        action.payload.forEach((message) => {
          if (message.chatId === state.currentChat?.chatId) {
            const exists = state.currentChatMessages.some(
              (msg) => msg.messageId === message.messageId
            );
            if (!exists) {
              state.currentChatMessages.push(message);
            }
          }
        });
      }
    },
    addOptimisticMessage: (state, action: PayloadAction<{ content: string; tempId: string; sequenceNumber?: number }>) => {
      // Add optimistic user message immediately while waiting for server response
      if (state.currentChat) {
        // Calculate sequence number: use provided one, or calculate from all messages
        let sequenceNumber = action.payload.sequenceNumber;
        if (sequenceNumber === undefined) {
          // Fallback: find max sequence number from current messages
          const maxSeq = state.currentChatMessages.length > 0
            ? Math.max(...state.currentChatMessages.map(msg => msg.sequenceNumber || 0))
            : 0;
          sequenceNumber = maxSeq + 1;
        }
        
        const optimisticMessage: Message = {
          messageId: action.payload.tempId,
          chatId: state.currentChat.chatId,
          userId: state.currentChat.userId,
          agentId: state.currentChat.agentId, // Optional - may be undefined for user chats
          role: 'user',
          content: action.payload.content,
          sequenceNumber: sequenceNumber,
          created_utc: new Date().toISOString(),
          delivered: false,
          readByAll: false,
          sendFailed: false,
        };
        state.currentChatMessages.push(optimisticMessage);
      }
    },
    replaceOptimisticMessage: (state, action: PayloadAction<{ tempId: string; realMessage: Message }>) => {
      // Replace optimistic message with real message from server
      if (state.currentChat) {
        // First check if the real message already exists (to avoid duplicates)
        const realMessageExists = state.currentChatMessages.some(
          (msg) => msg.messageId === action.payload.realMessage.messageId
        );
        
        if (realMessageExists) {
          // If real message already exists, just remove the optimistic message
          state.currentChatMessages = state.currentChatMessages.filter(
            (msg) => msg.messageId !== action.payload.tempId
          );
        } else {
          // Replace optimistic message with real message
          const index = state.currentChatMessages.findIndex(
            (msg) => msg.messageId === action.payload.tempId
          );
          if (index !== -1) {
            // Ensure delivered and readByAll are set to false if not provided
            const updatedMessage = {
              ...action.payload.realMessage,
              delivered: action.payload.realMessage.delivered ?? false,
              readByAll: action.payload.realMessage.readByAll ?? false,
              sendFailed: false,
            };
            state.currentChatMessages[index] = updatedMessage;
          }
        }
      }
    },
    updateMessageDelivered: (state, action: PayloadAction<{ messageId: string }>) => {
      const message = state.currentChatMessages.find((msg) => msg.messageId === action.payload.messageId);
      if (message) {
        message.delivered = true;
      }
    },
    updateMessageRead: (state, action: PayloadAction<{ messageId: string }>) => {
      const message = state.currentChatMessages.find((msg) => msg.messageId === action.payload.messageId);
      if (message) {
        message.readByAll = true;
      }
    },
    markMessageAsFailed: (state, action: PayloadAction<{ messageId: string }>) => {
      const message = state.currentChatMessages.find((msg) => msg.messageId === action.payload.messageId);
      if (message) {
        message.sendFailed = true;
      }
    },
    markMessageAsRetrying: (state, action: PayloadAction<{ messageId: string }>) => {
      const message = state.currentChatMessages.find((msg) => msg.messageId === action.payload.messageId);
      if (message) {
        message.sendFailed = false;
      }
    },
    setCurrentChat: (state, action: PayloadAction<string | null>) => {
      if (!action.payload) {
        state.currentChat = null;
        state.currentChatMessages = [];
      }
    },
    setCurrentChatFromListItem: (state, action: PayloadAction<ChatListItem>) => {
      // Clear previous chat messages when switching chats
      state.currentChatMessages = [];
      // Convert ChatListItem to ChatDetail format
      state.currentChat = {
        chatId: action.payload.chatId,
        userId: action.payload.userId,
        chatType: action.payload.chatType,
        messageCount: action.payload.messageCount,
        lastSummaryIndex: action.payload.lastSummaryIndex,
        active: action.payload.active,
        created_utc: action.payload.created_utc,
        updated_utc: action.payload.updated_utc,
        agentId: action.payload.agentId,
        recipientId: action.payload.recipientId,
        displayName: action.payload.displayName,
        agentName: action.payload.displayName, // Use displayName as agentName for now
      };
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch chats list
      .addCase(fetchChats.pending, (state) => {
        console.log('⏳ [Chat Slice] Fetch chats pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchChats.fulfilled, (state, action) => {
        console.log('✅ [Chat Slice] Chats fetched', {
          chatCount: action.payload.chats?.length || 0,
        });
        state.isLoading = false;
        state.chats = action.payload.chats || [];
        state.error = null;
        state.lastFetched = new Date().toISOString();
      })
      .addCase(fetchChats.rejected, (state, action) => {
        console.error('❌ [Chat Slice] Fetch chats rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Send message
      .addCase(sendMessage.pending, (state) => {
        console.log('⏳ [Chat Slice] Send message pending...');
        state.isSending = true;
        state.error = null;
      })
      .addCase(sendMessage.fulfilled, (state, action) => {
        console.log('✅ [Chat Slice] Message sent via REST API', {
          chatId: action.payload.chat.chatId,
          messageId: action.payload.message.messageId,
          userId: action.payload.message.userId,
        });
        state.isSending = false;
        
        // Add both user message and agent message to current chat messages
        // Note: If WebSocket is being used, the message might already be added via WebSocket response
        // So we need to check carefully to avoid duplicates
        if (state.currentChat && action.payload.message.chatId === state.currentChat.chatId) {
          // Check if messages already exist to avoid duplicates
          const userMessageExists = state.currentChatMessages.some(
            (msg) => msg.messageId === action.payload.message.messageId
          );
          
          // Also check if there's an optimistic message that should be replaced
          const optimisticMessage = state.currentChatMessages.find(
            (msg) => msg.messageId.startsWith('temp-') && 
                     msg.userId === action.payload.message.userId &&
                     msg.content === action.payload.message.content
          );
          
          if (optimisticMessage && !userMessageExists) {
            // Replace optimistic message with real message
            const index = state.currentChatMessages.findIndex(
              (msg) => msg.messageId === optimisticMessage.messageId
            );
            if (index !== -1) {
              console.log('🔄 [Chat Slice] Replacing optimistic message with REST API message:', action.payload.message.messageId);
              state.currentChatMessages[index] = action.payload.message;
            }
          } else if (!userMessageExists) {
            console.log('📝 [Chat Slice] Adding user message from REST API:', action.payload.message.messageId);
            state.currentChatMessages.push(action.payload.message);
          } else {
            console.log('⚠️ [Chat Slice] User message already exists, skipping:', action.payload.message.messageId);
            // Still try to remove optimistic message if it exists
            if (optimisticMessage) {
              state.currentChatMessages = state.currentChatMessages.filter(
                (msg) => msg.messageId !== optimisticMessage.messageId
              );
            }
          }
          
          // Add agent message if it exists
          if (action.payload.agentMessage) {
            const agentMessageExists = state.currentChatMessages.some(
              (msg) => msg.messageId === action.payload.agentMessage.messageId
            );
            
            if (!agentMessageExists) {
              console.log('📝 [Chat Slice] Adding agent message from REST API:', action.payload.agentMessage.messageId);
              state.currentChatMessages.push(action.payload.agentMessage);
            } else {
              console.log('⚠️ [Chat Slice] Agent message already exists, skipping:', action.payload.agentMessage.messageId);
            }
          }
        }
        
        // Update current chat info if it matches
        if (state.currentChat && action.payload.chat.chatId === state.currentChat.chatId) {
          state.currentChat = {
            ...state.currentChat,
            messageCount: action.payload.chat.messageCount,
            lastSummaryIndex: action.payload.chat.lastSummaryIndex,
            active: action.payload.chat.active,
            updated_utc: action.payload.chat.updated_utc,
            displayName: action.payload.chat.displayName || state.currentChat.displayName,
            agentName: action.payload.chat.agentName || state.currentChat.agentName,
            chatType: action.payload.chat.chatType || state.currentChat.chatType,
          };
        }
        
        // Update chat in chats list if it exists
        const chatIndex = state.chats.findIndex(
          (chat) => chat.chatId === action.payload.chat.chatId
        );
        if (chatIndex !== -1) {
          state.chats[chatIndex] = {
            ...state.chats[chatIndex],
            messageCount: action.payload.chat.messageCount,
            lastSummaryIndex: action.payload.chat.lastSummaryIndex,
            active: action.payload.chat.active,
            updated_utc: action.payload.chat.updated_utc,
          };
        } else {
          // Add new chat to list if it doesn't exist
          state.chats.push({
            chatId: action.payload.chat.chatId,
            userId: action.payload.chat.userId,
            chatType: action.payload.chat.chatType,
            messageCount: action.payload.chat.messageCount,
            lastSummaryIndex: action.payload.chat.lastSummaryIndex,
            active: action.payload.chat.active,
            created_utc: action.payload.chat.created_utc,
            updated_utc: action.payload.chat.updated_utc,
            agentId: action.payload.chat.agentId,
            recipientId: action.payload.chat.recipientId,
          });
        }
        
        state.error = null;
      })
      .addCase(sendMessage.rejected, (state, action) => {
        console.error('❌ [Chat Slice] Send message rejected', {
          error: action.payload,
        });
        state.isSending = false;
        state.error = action.payload as string;
      })
      // Create chat with user
      .addCase(createChatWithUser.pending, (state) => {
        console.log('⏳ [Chat Slice] Create chat with user pending...');
        state.isSending = true;
        state.error = null;
      })
      .addCase(createChatWithUser.fulfilled, (state, action) => {
        console.log('✅ [Chat Slice] Chat with user created', {
          chatId: action.payload.chat.chatId,
          messageId: action.payload.message.messageId,
        });
        state.isSending = false;
        // Add the new chat to the list if it doesn't exist
        const existingChatIndex = state.chats.findIndex(
          (chat) => chat.chatId === action.payload.chat.chatId
        );
        if (existingChatIndex === -1) {
          const newChat: ChatListItem = {
            chatId: action.payload.chat.chatId,
            userId: action.payload.chat.userId,
            chatType: action.payload.chat.chatType,
            messageCount: action.payload.chat.messageCount,
            lastSummaryIndex: action.payload.chat.lastSummaryIndex,
            active: action.payload.chat.active,
            created_utc: action.payload.chat.created_utc,
            updated_utc: action.payload.chat.updated_utc,
            agentId: action.payload.chat.agentId,
            recipientId: action.payload.chat.recipientId,
          };
          state.chats.unshift(newChat);
        }
        state.error = null;
      })
      .addCase(createChatWithUser.rejected, (state, action) => {
        console.error('❌ [Chat Slice] Create chat with user rejected', {
          error: action.payload,
        });
        state.isSending = false;
        state.error = action.payload as string;
      })
      // Fetch chat detail
      .addCase(fetchChatDetail.pending, (state) => {
        console.log('⏳ [Chat Slice] Fetch chat detail pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchChatDetail.fulfilled, (state, action) => {
        console.log('✅ [Chat Slice] Chat detail fetched', {
          chatId: action.payload.chat?.chatId,
          messageCount: action.payload.recentMessages?.length || 0,
        });
        state.isLoading = false;
        state.currentChat = action.payload.chat;
        
        // Merge new messages with existing ones to avoid duplicates and preserve optimistic messages
        // Only add messages that belong to the current chat
        const newMessages = (action.payload.recentMessages || []).filter(
          (msg) => msg.chatId === action.payload.chat.chatId
        );
        const existingMessageIds = new Set(state.currentChatMessages.map((msg) => msg.messageId));
        
        // Filter out messages that don't belong to the current chat
        state.currentChatMessages = state.currentChatMessages.filter(
          (msg) => msg.chatId === action.payload.chat.chatId
        );
        
        // Create a map of existing messages by messageId for quick lookup and updates
        const existingMessagesMap = new Map(
          state.currentChatMessages.map((msg) => [msg.messageId, msg])
        );
        
        // Add new messages that don't already exist, or update existing ones
        newMessages.forEach((newMsg) => {
          const existingMsg = existingMessagesMap.get(newMsg.messageId);
          if (!existingMsg) {
            // Message doesn't exist, add it
            state.currentChatMessages.push(newMsg);
            existingMessageIds.add(newMsg.messageId);
          } else {
            // Message exists, update it (in case server has newer data, but preserve position)
            const index = state.currentChatMessages.findIndex((msg) => msg.messageId === newMsg.messageId);
            if (index !== -1) {
              state.currentChatMessages[index] = newMsg;
            }
          }
        });
        
        // Remove any optimistic messages that have been replaced by real messages
        // Check if optimistic messages have corresponding real messages
        const optimisticMessages = state.currentChatMessages.filter((msg) => msg.messageId.startsWith('temp-'));
        optimisticMessages.forEach((optimisticMsg) => {
          // Check if there's a real message with matching content and userId within 5 seconds
          const hasRealMessage = state.currentChatMessages.some(
            (realMsg) =>
              !realMsg.messageId.startsWith('temp-') &&
              realMsg.userId === optimisticMsg.userId &&
              realMsg.content === optimisticMsg.content &&
              Math.abs(
                new Date(realMsg.created_utc).getTime() - new Date(optimisticMsg.created_utc).getTime()
              ) < 5000 // Within 5 seconds
          );
          
          if (hasRealMessage) {
            // Remove the optimistic message since we have the real one
            const index = state.currentChatMessages.findIndex((msg) => msg.messageId === optimisticMsg.messageId);
            if (index !== -1) {
              state.currentChatMessages.splice(index, 1);
            }
          }
        });
        
        // Sort messages by sequence number or timestamp
        state.currentChatMessages.sort((a, b) => {
          if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
            return a.sequenceNumber - b.sequenceNumber;
          }
          return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
        });
        
        state.error = null;
      })
      .addCase(fetchChatDetail.rejected, (state, action) => {
        console.error('❌ [Chat Slice] Fetch chat detail rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Fetch chat history
      .addCase(fetchChatHistory.pending, (state) => {
        console.log('⏳ [Chat Slice] Fetch chat history pending...');
        state.isLoadingHistory = true;
        state.error = null;
      })
      .addCase(fetchChatHistory.fulfilled, (state, action) => {
        console.log('✅ [Chat Slice] Chat history fetched', {
          messageCount: action.payload.messages?.length || 0,
          hasMore: action.payload.hasMore,
        });
        state.isLoadingHistory = false;
        
        // API returns messages in reverse chronological order (newest first)
        // We need to reverse them to get chronological order (oldest first)
        const messages = [...(action.payload.messages || [])].reverse();
        
        // Get the chatId from the first message (all messages should have the same chatId)
        const messageChatId = messages.length > 0 ? messages[0].chatId : null;
        
        // If offset is 0, replace all messages for this chat, otherwise prepend older messages
        if (state.historyOffset === 0 || state.chatHistory.length === 0) {
          // Replace with new messages - deduplicate by messageId and filter by chatId
          const messageMap = new Map<string, Message>();
          messages.forEach((msg) => {
            if (msg.chatId === messageChatId) {
              messageMap.set(msg.messageId, msg);
            }
          });
          state.chatHistory = Array.from(messageMap.values());
        } else {
          // Prepend older messages (deduplicated) - only if they belong to the same chat
          const existingMessageIds = new Set(state.chatHistory.map((msg) => msg.messageId));
          const newMessages = messages.filter(
            (msg) => !existingMessageIds.has(msg.messageId) && msg.chatId === messageChatId
          );
          state.chatHistory = [...newMessages, ...state.chatHistory];
        }
        
        // Filter out messages that don't belong to the current chat (if currentChat is set)
        if (state.currentChat && messageChatId) {
          state.chatHistory = state.chatHistory.filter(
            (msg) => msg.chatId === state.currentChat?.chatId
          );
        }
        
        // Sort by sequenceNumber and timestamp to ensure correct order
        // Handle duplicate sequenceNumbers by using timestamp as secondary sort
        state.chatHistory.sort((a, b) => {
          if (a.sequenceNumber !== undefined && b.sequenceNumber !== undefined) {
            if (a.sequenceNumber !== b.sequenceNumber) {
              return a.sequenceNumber - b.sequenceNumber;
            }
          }
          // If sequence numbers are equal (or undefined), sort by timestamp
          return new Date(a.created_utc).getTime() - new Date(b.created_utc).getTime();
        });
        
        state.error = null;
      })
      .addCase(fetchChatHistory.rejected, (state, action) => {
        console.error('❌ [Chat Slice] Fetch chat history rejected', {
          error: action.payload,
        });
        state.isLoadingHistory = false;
        state.error = action.payload as string;
      })
      // Fetch available contacts
      .addCase(fetchAvailableContacts.pending, (state) => {
        console.log('⏳ [Chat Slice] Fetch available contacts pending...');
        state.isLoadingAvailableContacts = true;
        state.error = null;
      })
      .addCase(fetchAvailableContacts.fulfilled, (state, action) => {
        console.log('✅ [Chat Slice] Available contacts fetched', {
          contactCount: action.payload.contacts?.length || 0,
          total: action.payload.total,
          page: action.payload.page,
        });
        state.isLoadingAvailableContacts = false;
        state.availableContacts = action.payload.contacts || [];
        state.availableContactsTotal = action.payload.total;
        state.availableContactsPage = action.payload.page;
        state.availableContactsLimit = action.payload.limit;
        state.availableContactsTotalPages = action.payload.totalPages;
        state.error = null;
      })
      .addCase(fetchAvailableContacts.rejected, (state, action) => {
        console.error('❌ [Chat Slice] Fetch available contacts rejected', {
          error: action.payload,
        });
        state.isLoadingAvailableContacts = false;
        state.error = action.payload as string;
      });
  },
});

export const {
  clearError,
  clearCurrentChat,
  clearChatHistory,
  addMessage,
  addMessages,
  addOptimisticMessage,
  replaceOptimisticMessage,
  setCurrentChat,
  setCurrentChatFromListItem,
  updateMessageDelivered,
  updateMessageRead,
  markMessageAsFailed,
  markMessageAsRetrying,
} = chatSlice.actions;
export default chatSlice.reducer;
