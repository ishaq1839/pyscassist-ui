import { ThemedText } from '@/components/themed-text';
import { useThemeColor } from '@/hooks/use-theme-color';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

interface Animated3DAvatarProps {
  avatarUrl?: string;
  isSpeaking?: boolean;
  isListening?: boolean;
  size?: number;
}

export function Animated3DAvatar({
  avatarUrl,
  isSpeaking = false,
  isListening = false,
  size = 200,
}: Animated3DAvatarProps) {
  const webViewRef = useRef<WebView>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const textColor = useThemeColor({}, 'text');
  const backgroundColor = useThemeColor({}, 'background');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');

  // Generate HTML using Google's model-viewer (much simpler and more reliable)
  const generateHTML = (glbUrl: string) => {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <script type="module" src="https://ajax.googleapis.com/ajax/libs/model-viewer/3.3.0/model-viewer.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent;
    }
    #avatar-container {
      width: 100%;
      height: 100%;
      display: flex;
      justify-content: center;
      align-items: center;
      background: transparent;
    }
    model-viewer {
      width: 100%;
      height: 100%;
      background: transparent;
    }
    #error-message {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: #ff0000;
      font-size: 12px;
      text-align: center;
      padding: 10px;
      display: none;
    }
    .breathing {
      animation: breathe 3s ease-in-out infinite;
    }
    .speaking {
      animation: speak 0.3s ease-in-out infinite;
    }
    .listening {
      animation: listen 1s ease-in-out infinite;
    }
    .blinking {
      animation: blink 4s ease-in-out infinite;
    }
    @keyframes breathe {
      0%, 100% { 
        transform: scale(1) translateY(0);
      }
      50% { 
        transform: scale(1.02) translateY(-2px);
      }
    }
    @keyframes speak {
      0%, 100% { 
        transform: scale(1.02) translateY(-2px);
      }
      50% { 
        transform: scale(1.05) translateY(-3px);
      }
    }
    @keyframes listen {
      0%, 100% { 
        transform: scale(1.02) translateY(-2px);
      }
      50% { 
        transform: scale(1.04) translateY(-2.5px);
      }
    }
    @keyframes blink {
      0%, 90%, 100% { 
        opacity: 1;
      }
      92%, 98% { 
        opacity: 0.3;
      }
    }
  </style>
</head>
<body>
  <div id="avatar-container">
    <model-viewer
      id="avatar-viewer"
      src="${glbUrl}"
      alt="3D Avatar"
      camera-controls="false"
      interaction-policy="allow-when-focused"
      style="width: 100%; height: 100%; background: transparent;"
      loading="auto"
      reveal="auto"
      camera-orbit="0deg 75deg 0.9m"
      camera-target="0m 1.5m 0m"
      field-of-view="45deg"
      min-camera-orbit="auto 60deg auto"
      max-camera-orbit="auto 85deg auto"
      disable-zoom
      environment-image="neutral"
      shadow-intensity="1"
    ></model-viewer>
    <div id="error-message">Error loading avatar</div>
  </div>
  <script>
    console.log('🎬 [3D Avatar] Initializing model-viewer...');
    console.log('📦 [3D Avatar] Avatar URL:', '${glbUrl}');
    
    let isSpeaking = false;
    let isListening = false;
    const viewer = document.getElementById('avatar-viewer');
    const container = document.getElementById('avatar-container');
    
    // Wait for model-viewer to load
    window.addEventListener('load', function() {
      if (viewer) {
        viewer.addEventListener('load', function() {
          console.log('✅ [3D Avatar] Model loaded successfully');
          
          // Try to play idle animation if available
          try {
            // Wait a bit for animations to be available
            setTimeout(function() {
              if (viewer.availableAnimations && viewer.availableAnimations.length > 0) {
                console.log('📦 [3D Avatar] Found animations:', viewer.availableAnimations);
                // Try to find idle animation
                const idleAnim = viewer.availableAnimations.find(name => {
                  const lower = name.toLowerCase();
                  return lower.includes('idle') || 
                         lower.includes('stand') ||
                         lower.includes('breath') ||
                         lower.includes('relax') ||
                         lower.includes('pose');
                }) || viewer.availableAnimations[0];
                
                if (idleAnim) {
                  viewer.animationName = idleAnim;
                  viewer.autoplay = true;
                  console.log('🎬 [3D Avatar] Playing idle animation:', idleAnim);
                }
              } else {
                console.warn('⚠️ [3D Avatar] No animations found in model');
                // Try to manually pose the avatar using JavaScript
                tryPoseAvatar(viewer);
              }
            }, 500);
          } catch (e) {
            console.warn('⚠️ [3D Avatar] Could not set animation:', e);
            tryPoseAvatar(viewer);
          }
          
          // Function to manually pose avatar if no animations
          function tryPoseAvatar(viewer) {
            try {
              // Access the Three.js scene
              if (viewer.model && viewer.model.scene) {
                const scene = viewer.model.scene;
                scene.traverse(function(child) {
                  if (child.isBone || child.isSkinnedMesh) {
                    // Try to adjust arm positions to natural pose
                    // This is a basic attempt - may not work for all models
                    if (child.name && (child.name.includes('Arm') || child.name.includes('arm'))) {
                      // Slightly rotate arms down from T-pose
                      if (child.rotation) {
                        child.rotation.x = -0.3; // Lower arms slightly
                      }
                    }
                  }
                });
                console.log('✅ [3D Avatar] Attempted to adjust pose');
              }
            } catch (e) {
              console.warn('⚠️ [3D Avatar] Could not manually pose avatar:', e);
            }
          }
          
          // Focus camera on face/upper body
          try {
            // Adjust camera to look at face from front - 75deg polar angle (looking slightly down at face)
            viewer.cameraOrbit = '0deg 75deg 0.9m';
            // Center on face/chest area (positive Y looks higher on the model)
            viewer.cameraTarget = '0m 1m 0m';
            viewer.fieldOfView = '45deg';
            // Disable auto-rotate
            viewer.autoRotate = false;
            // Make sure model is facing camera
            setTimeout(function() {
              try {
                if (viewer.model && viewer.model.scene) {
                  // Reset rotation to face forward
                  viewer.model.scene.rotation.y = 0;
                  viewer.model.scene.rotation.x = 0;
                  viewer.model.scene.rotation.z = 0;
                  console.log('📷 [3D Avatar] Model rotated to face camera');
                }
                // Also try to update the camera programmatically
                viewer.updateCamera();
              } catch (e) {
                console.warn('⚠️ [3D Avatar] Could not rotate model:', e);
              }
            }, 1000);
            console.log('📷 [3D Avatar] Camera adjusted to face view');
          } catch (e) {
            console.warn('⚠️ [3D Avatar] Could not adjust camera:', e);
          }
          
          // Try to apply a natural pose by adjusting the model
          try {
            // Access the model's scene and try to apply a pose
            if (viewer.model) {
              // Try to find and play an idle animation
              const scene = viewer.model;
              if (scene && scene.animations && scene.animations.length > 0) {
                console.log('📦 [3D Avatar] Found', scene.animations.length, 'animations in model');
              }
            }
          } catch (e) {
            console.warn('⚠️ [3D Avatar] Could not access model scene:', e);
          }
          
          // Start breathing animation
          container.classList.add('breathing');
          
          // Start blinking animation
          container.classList.add('blinking');
          
          window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'loaded' }));
        });
        
        viewer.addEventListener('error', function(event) {
          console.error('❌ [3D Avatar] Model load error:', event);
          document.getElementById('error-message').textContent = 'Failed to load 3D model';
          document.getElementById('error-message').style.display = 'block';
          window.ReactNativeWebView?.postMessage(JSON.stringify({ 
            type: 'error', 
            message: 'Failed to load 3D model' 
          }));
        });
      }
    });
    
    // Function to update animation state
    function updateAnimationState() {
      if (!viewer || !container) return;
      
      // Always keep breathing and blinking
      container.classList.add('breathing', 'blinking');
      
      // Remove speaking/listening classes
      container.classList.remove('speaking', 'listening');
      
      // Add appropriate animation class
      if (isSpeaking) {
        container.classList.add('speaking');
        // Try to play talking animation if available
        try {
          if (viewer.availableAnimations) {
            const talkAnim = viewer.availableAnimations.find(name => 
              name.toLowerCase().includes('talk') || 
              name.toLowerCase().includes('speak')
            );
            if (talkAnim) {
              viewer.animationName = talkAnim;
              viewer.autoplay = true;
            }
          }
        } catch (e) {
          console.warn('Could not set talking animation:', e);
        }
      } else if (isListening) {
        container.classList.add('listening');
        // Keep idle animation when listening
        try {
          if (viewer.availableAnimations) {
            const idleAnim = viewer.availableAnimations.find(name => 
              name.toLowerCase().includes('idle') || 
              name.toLowerCase().includes('stand')
            ) || viewer.availableAnimations[0];
            if (idleAnim) {
              viewer.animationName = idleAnim;
              viewer.autoplay = true;
            }
          }
        } catch (e) {
          console.warn('Could not set idle animation:', e);
        }
      } else {
        // Idle state - play idle animation
        try {
          if (viewer.availableAnimations) {
            const idleAnim = viewer.availableAnimations.find(name => 
              name.toLowerCase().includes('idle') || 
              name.toLowerCase().includes('stand') ||
              name.toLowerCase().includes('breath')
            ) || viewer.availableAnimations[0];
            if (idleAnim) {
              viewer.animationName = idleAnim;
              viewer.autoplay = true;
            }
          }
        } catch (e) {
          console.warn('Could not set idle animation:', e);
        }
      }
    }
    
    // Listen for messages from React Native
    window.addEventListener('message', function(event) {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        
        if (data.type === 'speaking') {
          isSpeaking = data.value;
          console.log('🎤 [3D Avatar] Speaking:', isSpeaking);
          updateAnimationState();
        } else if (data.type === 'listening') {
          isListening = data.value;
          console.log('👂 [3D Avatar] Listening:', isListening);
          updateAnimationState();
        }
      } catch (e) {
        console.error('❌ [3D Avatar] Error parsing message:', e);
      }
    });
    
    // Initial state
    updateAnimationState();
  </script>
</body>
</html>
    `;
  };

  // Send messages to WebView to control animations
  useEffect(() => {
    if (webViewRef.current && avatarUrl && !isLoading) {
      const message = JSON.stringify({
        type: 'speaking',
        value: isSpeaking,
      });
      webViewRef.current.postMessage(message);
    }
  }, [isSpeaking, avatarUrl, isLoading]);

  useEffect(() => {
    if (webViewRef.current && avatarUrl && !isLoading) {
      const message = JSON.stringify({
        type: 'listening',
        value: isListening,
      });
      webViewRef.current.postMessage(message);
    }
  }, [isListening, avatarUrl, isLoading]);

  if (!avatarUrl) {
    return (
      <View style={[styles.container, { width: size, height: size, backgroundColor }]}>
        <ThemedText style={[styles.placeholderText, { color: textColor }]}>
          No Avatar
        </ThemedText>
      </View>
    );
  }

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {isLoading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
          <ThemedText style={[styles.loadingText, { color: textColor }]}>
            Loading avatar...
          </ThemedText>
        </View>
      )}
      {hasError && (
        <View style={styles.errorContainer}>
          <ThemedText style={[styles.errorText, { color: textColor }]}>
            Failed to load avatar
          </ThemedText>
        </View>
      )}
      <WebView
        ref={webViewRef}
        source={{ html: generateHTML(avatarUrl) }}
        style={[styles.webview, { opacity: isLoading || hasError ? 0 : 1 }]}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error('❌ [Animated3DAvatar] WebView error:', nativeEvent);
          setHasError(true);
          setIsLoading(false);
        }}
        onLoadStart={() => {
          console.log('🔄 [Animated3DAvatar] Loading 3D avatar...');
          setIsLoading(true);
          setHasError(false);
        }}
        onLoadEnd={() => {
          console.log('✅ [Animated3DAvatar] WebView loaded');
        }}
        onMessage={(event) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            console.log('📨 [Animated3DAvatar] Message from WebView:', data);
            if (data.type === 'loaded') {
              setIsLoading(false);
              setHasError(false);
            } else if (data.type === 'error') {
              setHasError(true);
              setIsLoading(false);
              console.error('❌ [Animated3DAvatar] Error from WebView:', data.message);
            }
          } catch (e) {
            console.error('❌ [Animated3DAvatar] Error parsing message:', e);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 1000,
    overflow: 'hidden',
    backgroundColor: 'transparent',
    position: 'relative',
  },
  webview: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    zIndex: 1,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 12,
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    zIndex: 1,
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
    padding: 10,
  },
  placeholderText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
