import { createAsyncThunk } from '@reduxjs/toolkit';
import { RegisterFormData, LoginFormData, User } from '../slices/authSlice';
import { apiClient } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';

interface AuthResponse {
  user: User;
  token: string;
  refreshToken?: string;
  message?: string;
}

/**
 * Register a new user
 * This thunk handles the async registration API call using axios
 */
export const registerUser = createAsyncThunk<
  AuthResponse,
  RegisterFormData,
  { rejectValue: string }
>(
  'auth/registerUser',
  async (formData: RegisterFormData, { rejectWithValue }) => {
    console.log('📝 [Register Thunk] Starting registration...', {
      endpoint: API_ENDPOINTS.AUTH.REGISTER,
      payload: {
        email: formData.email,
        firstName: formData.firstName,
        lastName: formData.lastName,
        displayName: formData.displayName,
        password: '[REDACTED]',
      },
      timestamp: new Date().toISOString(),
    });

    try {
      // Make API call using axios (interceptors handle errors automatically)
      const response = await apiClient.post<AuthResponse>(API_ENDPOINTS.AUTH.REGISTER, formData);
      
      const data = response.data;
      
      console.log('✅ [Register Thunk] Registration successful', {
        userId: data.user?.userId,
        email: data.user?.email,
        displayName: data.user?.displayName,
        hasToken: !!data.token,
        message: data.message,
        timestamp: new Date().toISOString(),
      });
      
      // Return the full response with user and token
      return {
        user: data.user,
        token: data.token,
        refreshToken: data.refreshToken ?? undefined,
        message: data.message,
      };
    } catch (error) {
      // Error is already handled by axios interceptor and formatted as Error
      // Just extract the message
      console.error('❌ [Register Thunk] Registration failed', {
        endpoint: API_ENDPOINTS.AUTH.REGISTER,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred during registration');
    }
  }
);

/**
 * Mock registration for development/testing
 * Use this when you don't have a backend yet
 */
export const registerUserMock = createAsyncThunk<
  AuthResponse,
  RegisterFormData,
  { rejectValue: string }
>(
  'auth/registerUserMock',
  async (formData: RegisterFormData, { rejectWithValue }) => {
    console.log('📝 [Register Mock Thunk] Starting mock registration...', {
      payload: {
        email: formData.email,
        firstName: formData.firstName,
        lastName: formData.lastName,
        displayName: formData.displayName,
        password: '[REDACTED]',
      },
      timestamp: new Date().toISOString(),
    });

    try {
      // Simulate API delay
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Simulate validation
      if (!formData.email || !formData.password) {
        console.error('❌ [Register Mock Thunk] Validation failed', {
          error: 'Email and password are required',
          timestamp: new Date().toISOString(),
        });
        return rejectWithValue('Email and password are required');
      }

      // Return mock user data matching API structure
      const mockUserId = `mock-${Date.now()}`;
      const now = new Date().toISOString();
      const mockResponse = {
        user: {
          userId: mockUserId,
          firstName: formData.firstName,
          lastName: formData.lastName || null,
          displayName: formData.displayName,
          email: formData.email,
          agentId: `agent-${mockUserId}`,
          created_utc: now,
          updated_utc: now,
        },
        token: 'mock-token-for-development',
        refreshToken: 'mock-refresh-token',
        message: 'User registered successfully',
      };

      console.log('✅ [Register Mock Thunk] Mock registration successful', {
        userId: mockResponse.user.userId,
        email: mockResponse.user.email,
        displayName: mockResponse.user.displayName,
        timestamp: new Date().toISOString(),
      });

      return mockResponse;
    } catch (error) {
      console.error('❌ [Register Mock Thunk] Mock registration failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred during registration');
    }
  }
);

/**
 * Login user
 * This thunk handles the async login API call using axios
 */
export const loginUser = createAsyncThunk<
  AuthResponse,
  LoginFormData,
  { rejectValue: string }
>(
  'auth/loginUser',
  async (formData: LoginFormData, { rejectWithValue }) => {
    console.log('🔐 [Login Thunk] Starting login...', {
      endpoint: API_ENDPOINTS.AUTH.LOGIN,
      payload: {
        email: formData.email,
        password: '[REDACTED]',
      },
      timestamp: new Date().toISOString(),
    });

    try {
      // Make API call using axios (interceptors handle errors automatically)
      const response = await apiClient.post<AuthResponse>(API_ENDPOINTS.AUTH.LOGIN, formData);
      
      const data = response.data;
      
      console.log('✅ [Login Thunk] Login successful', {
        userId: data.user?.userId,
        email: data.user?.email,
        displayName: data.user?.displayName,
        hasToken: !!data.token,
        message: data.message,
        timestamp: new Date().toISOString(),
      });
      
      // Return the full response with user and token
      return {
        user: data.user,
        token: data.token,
        refreshToken: data.refreshToken ?? undefined,
        message: data.message,
      };
    } catch (error) {
      // Error is already handled by axios interceptor and formatted as Error
      // Just extract the message
      console.error('❌ [Login Thunk] Login failed', {
        endpoint: API_ENDPOINTS.AUTH.LOGIN,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred during login');
    }
  }
);

/**
 * Mock login for development/testing
 * Use this when you don't have a backend yet
 */
export const loginUserMock = createAsyncThunk<
  AuthResponse,
  LoginFormData,
  { rejectValue: string }
>(
  'auth/loginUserMock',
  async (formData: LoginFormData, { rejectWithValue }) => {
    console.log('🔐 [Login Mock Thunk] Starting mock login...', {
      payload: {
        email: formData.email,
        password: '[REDACTED]',
      },
      timestamp: new Date().toISOString(),
    });

    try {
      // Simulate API delay
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Simulate validation
      if (!formData.email || !formData.password) {
        console.error('❌ [Login Mock Thunk] Validation failed', {
          error: 'Email and password are required',
          timestamp: new Date().toISOString(),
        });
        return rejectWithValue('Email and password are required');
      }

      // Return mock user data matching API structure
      const mockUserId = `mock-${Date.now()}`;
      const now = new Date().toISOString();
      const mockResponse = {
        user: {
          userId: mockUserId,
          firstName: 'John',
          lastName: 'Doe',
          displayName: 'John Doe',
          email: formData.email,
          agentId: `agent-${mockUserId}`,
          created_utc: now,
          updated_utc: now,
        },
        token: 'mock-token-for-development',
        refreshToken: 'mock-refresh-token',
        message: 'User logged in successfully',
      };

      console.log('✅ [Login Mock Thunk] Mock login successful', {
        userId: mockResponse.user.userId,
        email: mockResponse.user.email,
        displayName: mockResponse.user.displayName,
        timestamp: new Date().toISOString(),
      });

      return mockResponse;
    } catch (error) {
      console.error('❌ [Login Mock Thunk] Mock login failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred during login');
    }
  }
);
