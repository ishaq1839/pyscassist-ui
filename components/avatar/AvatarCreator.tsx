import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { AvatarData } from '@/store/thunks/agentThunks';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, { useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

interface AvatarCreatorProps {
  visible: boolean;
  onAvatarCreated: (avatarData: AvatarData) => void;
  onCancel: () => void;
  initialAvatar?: AvatarData;
}

export function AvatarCreator({
  visible,
  onAvatarCreated,
  onCancel,
  initialAvatar,
}: AvatarCreatorProps) {
  const webViewRef = useRef<WebView>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');

  // Ready Player Me URL with frameApi parameter
  const readyPlayerMeUrl = 'https://readyplayer.me/avatar?frameApi';

  // Injected JavaScript to properly handle Ready Player Me events
  const injectedJavaScript = `
    (function() {
      console.log('🚀 [RPM] Injected script loaded');
      
      // Method 1: Listen for window.postMessage from Ready Player Me
      window.addEventListener('message', function(event) {
        console.log('📨 [RPM] Window message received:', event.data, event.origin);
        
        // Send to React Native
        if (window.ReactNativeWebView) {
          try {
            const messageData = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'window-message',
              data: messageData,
              origin: event.origin
            }));
          } catch (e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'window-message',
              data: event.data
            }));
          }
        }
      });

      // Method 2: Override postMessage to catch Ready Player Me calls
      const originalPostMessage = window.postMessage;
      window.postMessage = function(message, targetOrigin) {
        console.log('📤 [RPM] postMessage called:', message, targetOrigin);
        if (window.ReactNativeWebView) {
          try {
            const msgData = typeof message === 'string' ? JSON.parse(message) : message;
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'post-message',
              data: msgData
            }));
          } catch (e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'post-message',
              data: message
            }));
          }
        }
        return originalPostMessage.call(this, message, targetOrigin);
      };

      // Method 3: Listen for Ready Player Me SDK events
      if (window.ReadyPlayerMe) {
        console.log('✅ [RPM] ReadyPlayerMe SDK found');
      }

      // Method 4: Check for avatar data in localStorage/sessionStorage
      setInterval(function() {
        try {
          const avatarData = localStorage.getItem('rpm-avatar') || sessionStorage.getItem('rpm-avatar');
          if (avatarData && window.ReactNativeWebView) {
            console.log('💾 [RPM] Found avatar in storage:', avatarData);
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'storage-avatar',
              data: JSON.parse(avatarData)
            }));
            localStorage.removeItem('rpm-avatar');
            sessionStorage.removeItem('rpm-avatar');
          }
        } catch (e) {
          // Ignore
        }
      }, 1000);

      // Method 5: Monitor URL changes for avatar completion
      let lastUrl = window.location.href;
      setInterval(function() {
        if (window.location.href !== lastUrl) {
          lastUrl = window.location.href;
          console.log('🔗 [RPM] URL changed:', lastUrl);
          
          // Check if URL contains avatar info
          const urlParams = new URLSearchParams(window.location.search);
          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          const avatarUrl = urlParams.get('avatarUrl') || urlParams.get('url') || 
                          hashParams.get('avatarUrl') || hashParams.get('url');
          
          if (avatarUrl && window.ReactNativeWebView) {
            console.log('✅ [RPM] Avatar URL found in URL:', avatarUrl);
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'url-avatar',
              url: avatarUrl
            }));
          }
        }
      }, 500);
    })();
    true;
  `;

  const handleWebViewMessage = (event: any) => {
    try {
      const rawMessage = event.nativeEvent.data;
      console.log('📨 [AvatarCreator] Raw message received:', rawMessage, typeof rawMessage);
      
      let avatarUrl: string | null = null;
      let readyPlayerMeId: string | null = null;
      let messageData: any = null;
      
      // First, check if message is a direct URL string (Ready Player Me sends URL directly)
      // Remove quotes if present (JSON stringified string)
      let messageStr = typeof rawMessage === 'string' ? rawMessage.trim() : String(rawMessage);
      // Remove surrounding quotes if present
      if ((messageStr.startsWith('"') && messageStr.endsWith('"')) || 
          (messageStr.startsWith("'") && messageStr.endsWith("'"))) {
        messageStr = messageStr.slice(1, -1);
      }
      
      // Check if it's a URL (starts with http and contains readyplayer.me)
      if (messageStr.startsWith('http') && messageStr.includes('readyplayer.me')) {
        avatarUrl = messageStr;
        console.log('✅ [AvatarCreator] Detected direct URL string:', avatarUrl);
      } else {
        // Try to parse as JSON
        try {
          messageData = typeof rawMessage === 'string' ? JSON.parse(rawMessage) : rawMessage;
          console.log('📨 [AvatarCreator] Parsed as JSON:', messageData, typeof messageData);
          
          // Check if parsed result is a string URL (Ready Player Me sends JSON-stringified URLs)
          if (typeof messageData === 'string' && messageData.includes('readyplayer.me')) {
            avatarUrl = messageData;
            console.log('✅ [AvatarCreator] Detected URL string from JSON parse:', avatarUrl);
          } else if (typeof messageData === 'object' && messageData !== null) {
            // Handle messages from injected script (object format)
            const messageType = messageData?.type;
            let data = messageData?.data || messageData;
            
            // Extract avatar URL based on message type
            if (messageType === 'url-avatar') {
              avatarUrl = messageData.url;
            } else if (messageType === 'storage-avatar') {
              avatarUrl = data?.url || data?.avatarUrl;
              readyPlayerMeId = data?.id || data?.avatarId;
            } else if (messageType === 'window-message' || messageType === 'post-message') {
              // Handle Ready Player Me SDK messages
              const eventType = data?.type || data?.event || data?.name;
              avatarUrl = data?.url || data?.data?.url || data?.avatarUrl || data?.avatar?.url;
              readyPlayerMeId = data?.id || data?.data?.id || data?.avatarId || data?.avatar?.id;
              
              // Check for specific Ready Player Me event types
              if (
                eventType === 'v1.avatar.exported' ||
                eventType === 'v1.avatar.created' ||
                eventType === 'avatar.exported' ||
                eventType === 'avatar.created' ||
                eventType === 'AVATAR_EXPORT'
              ) {
                // This is a valid avatar creation event
              } else if (!avatarUrl) {
                // Not an avatar creation event, skip
                console.log('⚠️ [AvatarCreator] Non-avatar message:', eventType);
                return;
              }
            } else {
              // Direct Ready Player Me message (no wrapper) - check if it has URL
              const eventType = data?.type || data?.event || data?.name;
              avatarUrl = data?.url || data?.data?.url || data?.avatarUrl || data?.avatar?.url;
              readyPlayerMeId = data?.id || data?.data?.id || data?.avatarId || data?.avatar?.id;
            }
          }
        } catch (parseError) {
          // Not JSON - check if it's a URL string
          if (typeof rawMessage === 'string' && rawMessage.includes('readyplayer.me')) {
            avatarUrl = rawMessage.trim();
            // Remove quotes if present
            if ((avatarUrl.startsWith('"') && avatarUrl.endsWith('"')) || 
                (avatarUrl.startsWith("'") && avatarUrl.endsWith("'"))) {
              avatarUrl = avatarUrl.slice(1, -1);
            }
            console.log('✅ [AvatarCreator] Detected URL string (parse error):', avatarUrl);
          } else {
            console.log('⚠️ [AvatarCreator] Could not parse message:', rawMessage, parseError);
            return;
          }
        }
      }
      
      // If we have an avatar URL, create the avatar data
      if (avatarUrl) {
        // Extract ID from URL if not already extracted
        if (!readyPlayerMeId) {
          // Pattern: https://models.readyplayer.me/{id}.glb
          const urlMatch = avatarUrl.match(/readyplayer\.me\/([a-f0-9]+)\.glb/);
          if (urlMatch && urlMatch[1]) {
            readyPlayerMeId = urlMatch[1];
          } else {
            // Fallback: try to extract any ID pattern
            const idMatch = avatarUrl.match(/\/([a-f0-9]{24})\.glb/);
            if (idMatch && idMatch[1]) {
              readyPlayerMeId = idMatch[1];
            } else {
              readyPlayerMeId = `rpm-${Date.now()}`;
            }
          }
        }
        
        // Extract customization data if available
        const customization = messageData?.customization || messageData?.data?.customization || messageData?.avatar?.customization || {};
        
        // Create avatar data object matching backend API structure
        const avatarData: AvatarData = {
          avatarUrl: avatarUrl,
          avatarConfig: {
            readyPlayerMeId: readyPlayerMeId,
            customization: {
              gender: customization.gender || messageData?.gender,
              outfit: customization.outfit || messageData?.outfit,
              hair: customization.hair || messageData?.hair,
              skinColor: customization.skinColor || messageData?.skinColor,
              // Include any other customization fields
              ...customization,
            },
          },
        };
        
        console.log('✅ [AvatarCreator] Avatar created successfully:', {
          avatarUrl,
          readyPlayerMeId: avatarData.avatarConfig.readyPlayerMeId,
        });
        
        onAvatarCreated(avatarData);
        return;
      }
      
      // Log unhandled messages for debugging
      console.log('⚠️ [AvatarCreator] Message received but no avatar URL found:', rawMessage);
    } catch (error) {
      console.error('❌ [AvatarCreator] Error parsing WebView message:', error, event.nativeEvent.data);
    }
  };

  const handleNavigationStateChange = (navState: any) => {
    setCanGoBack(navState.canGoBack);
    setIsLoading(navState.loading);
    
    // Check if URL contains avatar data (fallback method)
    const url = navState.url || '';
    console.log('🔗 [AvatarCreator] Navigation changed:', url);
    
    // Ready Player Me might include avatar URL in query params or hash
    try {
      const urlObj = new URL(url);
      const avatarUrl = urlObj.searchParams.get('avatarUrl') || urlObj.searchParams.get('url');
      const avatarId = urlObj.searchParams.get('avatarId') || urlObj.searchParams.get('id');
      
      if (avatarUrl && !url.includes('readyplayer.me/avatar')) {
        // Avatar URL found in navigation
        console.log('✅ [AvatarCreator] Avatar URL found in navigation:', avatarUrl);
        
        const avatarData: AvatarData = {
          avatarUrl: avatarUrl,
          avatarConfig: {
            readyPlayerMeId: avatarId || `rpm-${Date.now()}`,
            customization: {},
          },
        };
        
        onAvatarCreated(avatarData);
      }
    } catch (error) {
      // URL parsing failed, ignore
    }
  };

  const handleGoBack = () => {
    if (canGoBack && webViewRef.current) {
      webViewRef.current.goBack();
    } else {
      onCancel();
    }
  };

  const handleClose = () => {
    Alert.alert(
      'Cancel Avatar Creation',
      'Are you sure you want to cancel? Your progress will be lost.',
      [
        { text: 'Continue Editing', style: 'cancel' },
        {
          text: 'Cancel',
          style: 'destructive',
          onPress: onCancel,
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}>
      <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['top', 'bottom']}>
        <ThemedView style={[styles.header, { borderBottomColor: borderColor }]}>
          <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
            <MaterialIcons name={canGoBack ? 'arrow-back' : 'close'} size={24} color={textColor} />
          </TouchableOpacity>
          <ThemedText type="title" style={[styles.title, { color: textColor }]}>
            Create Avatar
          </ThemedText>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <MaterialIcons name="close" size={24} color={textColor} />
          </TouchableOpacity>
        </ThemedView>

        {isLoading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={tintColor} />
            <ThemedText style={[styles.loadingText, { color: textColor }]}>
              Loading avatar creator...
            </ThemedText>
          </View>
        )}

        <WebView
          ref={webViewRef}
          source={{ uri: readyPlayerMeUrl }}
          style={styles.webView}
          onMessage={handleWebViewMessage}
          onNavigationStateChange={handleNavigationStateChange}
          onLoadStart={() => {
            setIsLoading(true);
            console.log('🔄 [AvatarCreator] WebView loading started');
          }}
          onLoadEnd={() => {
            setIsLoading(false);
            console.log('✅ [AvatarCreator] WebView loaded');
          }}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.error('❌ [AvatarCreator] WebView error:', nativeEvent);
            Alert.alert(
              'Error',
              'Failed to load avatar creator. Please check your internet connection and try again.',
              [{ text: 'OK', onPress: onCancel }]
            );
          }}
          injectedJavaScript={injectedJavaScript}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          scalesPageToFit={true}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          originWhitelist={['*']}
          mixedContentMode="always"
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  closeButton: {
    padding: 4,
  },
  webView: {
    flex: 1,
  },
  loadingContainer: {
    position: 'absolute',
    top: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
});
