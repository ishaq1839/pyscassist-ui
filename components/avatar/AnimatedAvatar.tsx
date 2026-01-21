import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, Image, Animated } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useThemeColor } from '@/hooks/use-theme-color';

interface AnimatedAvatarProps {
  avatarUrl?: string;
  isSpeaking?: boolean;
  isListening?: boolean;
  size?: number;
}

export function AnimatedAvatar({
  avatarUrl,
  isSpeaking = false,
  isListening = false,
  size = 200,
}: AnimatedAvatarProps) {
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const cardBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );

  // Animation values
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const blinkOpacity = useRef(new Animated.Value(1)).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  // Convert .glb URL to thumbnail URL
  const getThumbnailUrl = (url?: string): string | null => {
    if (!url) return null;
    const match = url.match(/readyplayer\.me\/([^\/]+)\.glb/);
    if (match && match[1]) {
      return `https://models.readyplayer.me/${match[1]}.png`;
    }
    return null;
  };

  const thumbnailUrl = getThumbnailUrl(avatarUrl);

  // Main scale animation - handles speaking, listening, and breathing
  useEffect(() => {
    // Stop any existing animation
    if (animationRef.current) {
      animationRef.current.stop();
      animationRef.current = null;
    }

    let animation: Animated.CompositeAnimation;

    if (isSpeaking) {
      // Speaking animation - rapid pulse to simulate mouth movement
      console.log('🎤 [AnimatedAvatar] Starting speaking animation');
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 1.1,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 0.95,
            duration: 200,
            useNativeDriver: true,
          }),
        ])
      );
      animationRef.current = animation;
      animation.start();
    } else if (isListening) {
      // Listening animation - subtle attention pulse
      console.log('👂 [AnimatedAvatar] Starting listening animation');
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 1.05,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      animationRef.current = animation;
      animation.start();
    } else {
      // Breathing animation - subtle scale when idle (always running)
      console.log('💨 [AnimatedAvatar] Starting breathing animation');
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 1.04,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      );
      animationRef.current = animation;
      animation.start();
    }

    return () => {
      if (animationRef.current) {
        console.log('🛑 [AnimatedAvatar] Stopping animation');
        animationRef.current.stop();
        animationRef.current = null;
      }
    };
  }, [isSpeaking, isListening, scaleAnim]);

  // Blinking animation - periodic eye blinks
  useEffect(() => {
    if (!isSpeaking) {
      const blinkInterval = setInterval(() => {
        Animated.sequence([
          Animated.timing(blinkOpacity, {
            toValue: 0.3,
            duration: 100,
            useNativeDriver: true,
          }),
          Animated.timing(blinkOpacity, {
            toValue: 1,
            duration: 100,
            useNativeDriver: true,
          }),
        ]).start();
      }, 3000 + Math.random() * 2000); // Random blink every 3-5 seconds

      return () => clearInterval(blinkInterval);
    }
  }, [isSpeaking, blinkOpacity]);


  const containerStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Animated.View
        style={[
          styles.avatarWrapper,
          containerStyle,
          {
            transform: [{ scale: scaleAnim }],
            opacity: blinkOpacity,
          },
        ]}>
        {thumbnailUrl ? (
          <Image
            source={{ uri: thumbnailUrl }}
            style={[styles.avatarImage, containerStyle]}
            resizeMode="cover"
            onError={(error) => {
              console.error('❌ [AnimatedAvatar] Failed to load thumbnail:', error);
            }}
          />
        ) : (
          <View style={[styles.placeholder, containerStyle, { backgroundColor: cardBackgroundColor }]}>
            <MaterialIcons name="person" size={size * 0.5} color={placeholderColor} />
          </View>
        )}
      </Animated.View>
      
      {/* Speaking indicator ring */}
      {isSpeaking && (
        <Animated.View
          style={[
            styles.speakingRing,
            containerStyle,
            {
              transform: [{ scale: scaleAnim }],
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  avatarWrapper: {
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  speakingRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#0a7ea4',
    borderRadius: 1000,
    opacity: 0.5,
  },
});
