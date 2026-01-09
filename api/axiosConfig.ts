import axios, { AxiosError, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type { Store } from '@reduxjs/toolkit';
import { API_TIMEOUT, API_ENDPOINTS } from './constants';
import { storage } from '@/utils/storage';
import { setToken, setRefreshToken, logout } from '@/store/slices/authSlice';

// Base URL - Update this with your actual API base URL
// 
// IMPORTANT: For mobile/Expo apps, localhost won't work!
// - Use your computer's IP address instead: http://192.168.x.x:3001
// - Or use a tunnel service like ngrok
// - Or deploy to a server and use that URL
//
// To find your IP address:
// - Mac/Linux: run `ifconfig` or `ipconfig getifaddr en0`
// - Windows: run `ipconfig` and look for IPv4 Address
// - Or check your network settings
//
// You can also use environment variables:
// 1. Create a .env file in the ui/ directory
// 2. Add: EXPO_PUBLIC_API_URL=http://YOUR_IP_ADDRESS:3001
// 3. Restart Expo: npm start -- --clear
//
// Example: EXPO_PUBLIC_API_URL=http://192.168.1.100:3001
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://a4048b9d9ce5.ngrok-free.app';

// Log the API base URL on initialization (for debugging)
console.log('🔧 [API Config] Base URL:', API_BASE_URL);
if (API_BASE_URL.includes('localhost') && typeof window !== 'undefined') {
  console.warn('⚠️ [API Config] Using localhost - this may not work on mobile devices!');
  console.warn('⚠️ [API Config] Use your computer\'s IP address instead (e.g., http://192.168.1.100:3001)');
}

// Store reference - will be set after store is created
let storeInstance: Store | null = null;

// Function to set store instance (called after store is created)
export const setStoreInstance = (store: Store) => {
  storeInstance = store;
};

// Track refresh state to prevent multiple simultaneous refresh calls
let isRefreshing = false;
let refreshPromise: Promise<{ token: string; refreshToken?: string }> | null = null;

// Helper to refresh token using refreshToken from storage
const refreshAuthToken = async (): Promise<{ token: string; refreshToken?: string }> => {
  if (!storeInstance) {
    throw new Error('Store not initialized');
  }

  const currentRefreshToken = await storage.getRefreshToken();
  if (!currentRefreshToken) {
    throw new Error('No refresh token available');
  }

  console.log('🔄 [API Refresh] Attempting to refresh token...');

  try {
    const refreshUrl = `${API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH_TOKEN}`;

    const response = await axios.post<{ token: string; refreshToken?: string; message?: string }>(
      refreshUrl,
      { refreshToken: currentRefreshToken },
      {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(API_BASE_URL.includes('ngrok') && { 'ngrok-skip-browser-warning': 'true' }),
        },
        timeout: API_TIMEOUT,
      }
    );

    console.log('🔄 [API Refresh] Refresh request sent', {
      endpoint: API_ENDPOINTS.AUTH.REFRESH_TOKEN,
      hasRefreshToken: !!currentRefreshToken,
      timestamp: new Date().toISOString(),
    });

    const data = response.data;

    if (!data.token) {
      throw new Error('Token not received in refresh response');
    }

    // Persist and update store
    storeInstance.dispatch(setToken(data.token));
    storage.saveToken(data.token);
    if (data.refreshToken) {
      storeInstance.dispatch(setRefreshToken(data.refreshToken));
      storage.saveRefreshToken(data.refreshToken);
    }

    console.log('✅ [API Refresh] Token refreshed successfully', {
      message: data.message,
      hasNewRefreshToken: !!data.refreshToken,
    });

    return {
      token: data.token,
      refreshToken: data.refreshToken,
    };
  } catch (error) {
    console.error('❌ [API Refresh] Token refresh failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    // If refresh fails, logout the user
    if (storeInstance) {
      storeInstance.dispatch(logout());
      await storage.clearAll();
    }
    
    throw error;
  }
};

// Create axios instance with default config
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    // Add ngrok-specific headers to bypass browser warning
    ...(API_BASE_URL.includes('ngrok') && {
      'ngrok-skip-browser-warning': 'true',
    }),
  },
});

// Request interceptor - runs before every request
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Get auth token from Redux store (lazy access to avoid circular dependency)
    // TODO: For persistent token storage across app restarts, use AsyncStorage or expo-secure-store
    // Example: const token = await SecureStore.getItemAsync('authToken');
    if (storeInstance) {
      const state = storeInstance.getState();
      const token = (state as any).auth?.token;
    
      // Add authorization header if token exists
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    // Log outgoing request
    const requestUrl = `${config.baseURL}${config.url}`;
    console.log('🚀 [API Request]', {
      method: config.method?.toUpperCase(),
      url: requestUrl,
      endpoint: config.url,
      headers: {
        ...config.headers,
        Authorization: config.headers.Authorization ? '[REDACTED]' : undefined,
      },
      data: config.data,
      timestamp: new Date().toISOString(),
    });

    // Add ngrok-specific headers if using ngrok
    if (API_BASE_URL.includes('ngrok') && config.headers) {
      config.headers['ngrok-skip-browser-warning'] = 'true';
    }

    // You can add other headers, modify request data, etc. here
    // For example, add request ID, timestamp, etc.
    // config.headers['X-Request-ID'] = generateRequestId();

    return config;
  },
  (error: AxiosError) => {
    // Handle request error (e.g., network error before request is sent)
    console.error('❌ [API Request Error]', {
      message: error.message,
      config: error.config ? {
        method: error.config.method?.toUpperCase(),
        url: `${error.config.baseURL}${error.config.url}`,
      } : 'No config',
      timestamp: new Date().toISOString(),
    });
    return Promise.reject(error);
  }
);

// Response interceptor - runs after every response
apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    // Log successful response
    const requestUrl = response.config.url ? `${response.config.baseURL}${response.config.url}` : 'Unknown';
    console.log('✅ [API Response Success]', {
      method: response.config.method?.toUpperCase(),
      url: requestUrl,
      endpoint: response.config.url,
      status: response.status,
      statusText: response.statusText,
      data: response.data,
      headers: response.headers,
      timestamp: new Date().toISOString(),
    });

    // Handle successful responses
    // You can modify response data here if needed
    return response;
  },
  async (error: AxiosError) => {
    // Log error response
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      const status = error.response.status;
      const data = error.response.data as any;
      const requestUrl = error.config?.url ? `${error.config.baseURL}${error.config.url}` : 'Unknown';

      console.error('❌ [API Response Error]', {
        method: error.config?.method?.toUpperCase(),
        url: requestUrl,
        endpoint: error.config?.url,
        status: status,
        statusText: error.response.statusText,
        errorData: data,
        headers: error.response.headers,
        timestamp: new Date().toISOString(),
      });

      // Check for authentication-related error messages (even if status is not 401)
      const errorMessage = data?.message || data?.error?.message || '';
      const isAuthError = 
        status === 401 ||
        errorMessage.toLowerCase().includes('not logged in') ||
        errorMessage.toLowerCase().includes('user not logged in') ||
        errorMessage.toLowerCase().includes('unauthorized') ||
        errorMessage.toLowerCase().includes('token expired') ||
        errorMessage.toLowerCase().includes('token invalid') ||
        errorMessage.toLowerCase().includes('authentication failed') ||
        errorMessage.toLowerCase().includes('invalid token');

      if (isAuthError) {
        // Unauthorized or authentication error - try to refresh the token automatically
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
        
        // Skip refresh if this is already a refresh token request or already retried
        if (originalRequest.url?.includes(API_ENDPOINTS.AUTH.REFRESH_TOKEN) || originalRequest._retry) {
          // Refresh failed or already retried, logout user
          if (storeInstance) {
            storeInstance.dispatch(logout());
            storage.clearAll().catch(console.error);
          }
          return Promise.reject(
            new Error(data?.message || 'Authentication failed. Please login again.')
          );
        }

        // Mark request as retried to prevent infinite loops
        originalRequest._retry = true;

        // If already refreshing, wait for that promise
        if (isRefreshing) {
          if (refreshPromise) {
            try {
              await refreshPromise;
              // Retry original request with new token
              if (originalRequest.headers) {
                const state = storeInstance?.getState() as any;
                const newToken = state?.auth?.token;
                if (newToken) {
                  originalRequest.headers.Authorization = `Bearer ${newToken}`;
                }
              }
              console.log('🔄 [API Interceptor] Retrying original request after token refresh (queued)');
              return apiClient(originalRequest);
            } catch (refreshError) {
              return Promise.reject(
                new Error('Token refresh failed. Please login again.')
              );
            }
          }
        }

        // Start refresh process
        console.log('🔄 [API Interceptor] Authentication error detected, refreshing token...', {
          status,
          errorMessage,
          endpoint: originalRequest.url,
        });
        
        isRefreshing = true;
        refreshPromise = refreshAuthToken();

        try {
          await refreshPromise;
          isRefreshing = false;
          refreshPromise = null;

          // Retry original request with new token
          if (originalRequest.headers) {
            const state = storeInstance?.getState() as any;
            const newToken = state?.auth?.token;
            if (newToken) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
          }
          
          console.log('🔄 [API Interceptor] Retrying original request after token refresh');
          return apiClient(originalRequest);
        } catch (refreshError) {
          isRefreshing = false;
          refreshPromise = null;
          
          // Refresh failed, logout user
          if (storeInstance) {
            storeInstance.dispatch(logout());
            storage.clearAll().catch(console.error);
          }
          
          return Promise.reject(
            new Error('Token refresh failed. Please login again.')
          );
        }
      }

      switch (status) {
        case 400:
          // Bad Request - validation errors, etc.
          return Promise.reject(
            new Error(data?.message || 'Invalid request. Please check your input.')
          );
        case 403:
          // Forbidden - user doesn't have permission
          return Promise.reject(
            new Error(data?.message || 'You do not have permission to perform this action.')
          );
        case 404:
          // Not Found
          return Promise.reject(
            new Error(data?.message || 'The requested resource was not found.')
          );
        case 422:
          // Unprocessable Entity - validation errors
          return Promise.reject(
            new Error(data?.message || 'Validation failed. Please check your input.')
          );
        case 429:
          // Too Many Requests - rate limiting
          return Promise.reject(
            new Error(data?.message || 'Too many requests. Please try again later.')
          );
        case 500:
          // Internal Server Error
          return Promise.reject(
            new Error(data?.message || 'Server error. Please try again later.')
          );
        case 502:
        case 503:
        case 504:
          // Bad Gateway, Service Unavailable, Gateway Timeout
          // Check for ngrok-specific errors
          const isNgrokError = data?.errorCode?.includes('ERR_NGROK') || 
                               error.response?.headers?.['ngrok-error-code'] ||
                               requestUrl.includes('ngrok');
          
          if (isNgrokError) {
            const ngrokErrorCode = data?.errorCode || error.response?.headers?.['ngrok-error-code'] || 'ERR_NGROK_UNKNOWN';
            console.error('⚠️ [API Error] Ngrok tunnel issue detected', {
              ngrokErrorCode,
              message: 'Ngrok tunnel may be down or restarting. Please check your ngrok connection.',
              timestamp: new Date().toISOString(),
            });
            return Promise.reject(
              new Error('Ngrok tunnel unavailable. Please check your ngrok connection and try again.')
            );
          }
          
          return Promise.reject(
            new Error(data?.message || 'Service temporarily unavailable. Please try again later.')
          );
        default:
          return Promise.reject(
            new Error(data?.message || `An error occurred (${status}). Please try again.`)
          );
      }
    } else if (error.request) {
      // The request was made but no response was received
      // This usually means network error or server is down
      const requestUrl = error.config?.url ? `${error.config.baseURL}${error.config.url}` : 'Unknown';
      const isLocalhost = requestUrl.includes('localhost') || requestUrl.includes('127.0.0.1');
      const isNgrok = requestUrl.includes('ngrok');
      
      console.error('❌ [API Network Error]', {
        method: error.config?.method?.toUpperCase(),
        url: requestUrl,
        endpoint: error.config?.url,
        message: 'No response received from server',
        errorCode: error.code,
        errorMessage: error.message,
        timeout: error.config?.timeout,
        timestamp: new Date().toISOString(),
      });

      // Provide helpful error message for localhost issues
      if (isLocalhost) {
        console.error('💡 [API Network Error] Troubleshooting tips:');
        console.error('   1. Make sure your API server is running on port 3001');
        console.error('   2. If testing on a mobile device/emulator, use your computer\'s IP address instead of localhost');
        console.error('   3. Check firewall settings - port 3001 might be blocked');
        console.error('   4. Verify the API server is accessible from your network');
        return Promise.reject(
          new Error('Cannot connect to API server. If using localhost, try using your computer\'s IP address instead (e.g., http://192.168.1.100:3001). Make sure the API server is running.')
        );
      }

      // Provide helpful error message for ngrok issues
      if (isNgrok) {
        console.error('💡 [API Network Error] Ngrok troubleshooting tips:');
        console.error('   1. Check if your ngrok tunnel is still active (ngrok URL may have expired)');
        console.error('   2. Verify the ngrok URL is correct and accessible');
        console.error('   3. Check if ngrok requires authentication or has rate limits');
        console.error('   4. Try restarting your ngrok tunnel');
        return Promise.reject(
          new Error('Cannot connect to API server. The ngrok tunnel may have expired or the server is unreachable. Please check your ngrok connection and try again.')
        );
      }

      // Check for timeout
      if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
        return Promise.reject(
          new Error(`Request timed out after ${error.config?.timeout || API_TIMEOUT}ms. The server may be slow or unreachable. Please try again.`)
        );
      }

      // Check for network connectivity
      if (error.code === 'ERR_NETWORK' || error.message.includes('Network Error')) {
        return Promise.reject(
          new Error('Network error. Please check your internet connection and ensure the API server is accessible.')
        );
      }

      return Promise.reject(
        new Error(`Network error: ${error.message || 'Unable to connect to server'}. Please check your internet connection and try again.`)
      );
    } else {
      // Something happened in setting up the request that triggered an error
      console.error('❌ [API Setup Error]', {
        message: error.message,
        config: error.config ? {
          method: error.config.method?.toUpperCase(),
          url: `${error.config.baseURL}${error.config.url}`,
        } : 'No config',
        timestamp: new Date().toISOString(),
      });
      return Promise.reject(
        new Error(error.message || 'An unexpected error occurred. Please try again.')
      );
    }
  }
);

// Export types for use in other files
export type { AxiosError, AxiosRequestConfig, AxiosResponse };
