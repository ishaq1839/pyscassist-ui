import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const USER_KEY = 'auth_user';
const REMEMBER_ME_KEY = 'remember_me';
const SAVED_EMAIL_KEY = 'saved_email';

/**
 * Secure storage utilities for authentication
 */
export const storage = {
  /**
   * Save authentication token
   */
  async saveToken(token: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } catch (error) {
      console.error('Error saving token:', error);
      throw error;
    }
  },

  /**
   * Get authentication token
   */
  async getToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(TOKEN_KEY);
    } catch (error) {
      console.error('Error getting token:', error);
      return null;
    }
  },

  /**
   * Remove authentication token
   */
  async removeToken(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch (error) {
      console.error('Error removing token:', error);
    }
  },

  /**
   * Save refresh token
   */
  async saveRefreshToken(token: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
    } catch (error) {
      console.error('Error saving refresh token:', error);
    }
  },

  /**
   * Get refresh token
   */
  async getRefreshToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('Error getting refresh token:', error);
      return null;
    }
  },

  /**
   * Remove refresh token
   */
  async removeRefreshToken(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('Error removing refresh token:', error);
    }
  },

  /**
   * Save user data
   */
  async saveUser(user: any): Promise<void> {
    try {
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    } catch (error) {
      console.error('Error saving user:', error);
      throw error;
    }
  },

  /**
   * Get user data
   */
  async getUser(): Promise<any | null> {
    try {
      const userString = await SecureStore.getItemAsync(USER_KEY);
      return userString ? JSON.parse(userString) : null;
    } catch (error) {
      console.error('Error getting user:', error);
      return null;
    }
  },

  /**
   * Remove user data
   */
  async removeUser(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(USER_KEY);
    } catch (error) {
      console.error('Error removing user:', error);
    }
  },

  /**
   * Save remember me preference
   */
  async saveRememberMe(remember: boolean): Promise<void> {
    try {
      await SecureStore.setItemAsync(REMEMBER_ME_KEY, remember.toString());
    } catch (error) {
      console.error('Error saving remember me:', error);
    }
  },

  /**
   * Get remember me preference
   */
  async getRememberMe(): Promise<boolean> {
    try {
      const value = await SecureStore.getItemAsync(REMEMBER_ME_KEY);
      return value === 'true';
    } catch (error) {
      console.error('Error getting remember me:', error);
      return false;
    }
  },

  /**
   * Save email for remember me
   */
  async saveEmail(email: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(SAVED_EMAIL_KEY, email);
    } catch (error) {
      console.error('Error saving email:', error);
    }
  },

  /**
   * Get saved email
   */
  async getSavedEmail(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(SAVED_EMAIL_KEY);
    } catch (error) {
      console.error('Error getting saved email:', error);
      return null;
    }
  },

  /**
   * Clear all auth data
   */
  async clearAll(): Promise<void> {
    try {
      await Promise.all([
        this.removeToken(),
        this.removeRefreshToken(),
        this.removeUser(),
        SecureStore.deleteItemAsync(REMEMBER_ME_KEY),
        SecureStore.deleteItemAsync(SAVED_EMAIL_KEY),
      ]);
    } catch (error) {
      console.error('Error clearing storage:', error);
    }
  },
};
