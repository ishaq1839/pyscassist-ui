/**
 * API Configuration Constants
 * 
 * To use environment variables:
 * 1. Create a .env file in the root of your project
 * 2. Add: EXPO_PUBLIC_API_URL=https://your-api-url.com
 * 3. Restart your Expo development server
 * 
 * For different environments, you can use:
 * - .env.development
 * - .env.production
 * - .env.local
 */

export const API_ENDPOINTS = {
  AUTH: {
    REGISTER: '/auth/register',
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
    REFRESH_TOKEN: '/auth/refresh',
    FORGOT_PASSWORD: '/auth/forgot-password',
    RESET_PASSWORD: '/auth/reset-password',
    PROFILE: '/auth/profile',
  },
  USER: {
    PROFILE: '/user/profile',
    UPDATE_PROFILE: '/user/profile',
    CHANGE_PASSWORD: '/user/change-password',
  },
  CHAT: {
    LIST: '/chat',
    SEND_MESSAGE: '/chat',
    GET_CHAT: (chatId: string) => `/chat/${chatId}`,
    GET_HISTORY: (chatId: string) => `/chat/${chatId}/history`,
    AVAILABLE_CONTACTS: '/chat/available-contacts',
    CREATE_CHAT_WITH_USER: (userId: string) => `/chat/user/${userId}`,
  },
  AGENT: {
    LIST: '/agent',
    CREATE: '/agent',
    GET_AGENT: (agentId: string) => `/agent/${agentId}`,
    PERSONA_TYPES: '/agent/persona-types',
    UPDATE_AVATAR: (agentId: string) => `/agent/${agentId}/avatar`,
  },
  GROUP_CHAT: {
    LIST: '/group-chat',
    CREATE: '/group-chat',
    GET_MESSAGES: (groupChatId: string) => `/group-chat/${groupChatId}/messages`,
    SEND_MESSAGE: '/group-chat/message',
    PARTICIPANTS: '/group-chat/participants',
  },
  // Add more endpoint groups as needed
} as const;

export const API_TIMEOUT = 60000; // 60 seconds
