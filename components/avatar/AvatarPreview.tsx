import { useThemeColor } from '@/hooks/use-theme-color';
import { AvatarData } from '@/store/thunks/agentThunks';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';

interface AvatarPreviewProps {
  avatar?: AvatarData;
  size?: number;
  onPress?: () => void;
  showEditIcon?: boolean;
}

export function AvatarPreview({
  avatar,
  avatarUrl: directAvatarUrl,
  size = 100,
  onPress,
  showEditIcon = false,
}: AvatarPreviewProps) {
  const borderColor = useThemeColor({ light: '#E0E0E0', dark: '#333' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const cardBackgroundColor = useThemeColor(
    { light: '#F5F5F5', dark: '#1E1E1E' },
    'background'
  );

  const containerStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: 2,
    borderColor: borderColor,
    backgroundColor: cardBackgroundColor,
    overflow: 'hidden' as const,
  };

  // Get avatar URL - support both nested avatar object and direct avatarUrl prop
  const glbUrl = directAvatarUrl || avatar?.avatarUrl;
  
  // Convert .glb URL to thumbnail URL (Ready Player Me provides .png thumbnails)
  const getThumbnailUrl = (url?: string): string | null => {
    if (!url) return null;
    // Extract ID from .glb URL: https://models.readyplayer.me/{id}.glb
    const match = url.match(/readyplayer\.me\/([^\/]+)\.glb/);
    if (match && match[1]) {
      return `https://models.readyplayer.me/${match[1]}.png`;
    }
    return null;
  };

  const thumbnailUrl = getThumbnailUrl(glbUrl);

  const content = (
    <View style={[styles.container, containerStyle]}>
      {thumbnailUrl ? (
        <Image
          source={{ uri: thumbnailUrl }}
          style={styles.image}
          resizeMode="cover"
          onError={(error) => {
            console.error('❌ [AvatarPreview] Failed to load thumbnail:', error);
          }}
        />
      ) : glbUrl ? (
        // If we have a .glb URL but no thumbnail, show a placeholder with model icon
        <View style={styles.placeholder}>
          <MaterialIcons name="3d-rotation" size={size * 0.4} color={placeholderColor} />
        </View>
      ) : (
        <View style={styles.placeholder}>
          <MaterialIcons name="person" size={size * 0.5} color={placeholderColor} />
        </View>
      )}
      {showEditIcon && onPress && (
        <View style={styles.editIconContainer}>
          <MaterialIcons name="edit" size={16} color="#FFFFFF" />
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editIconContainer: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#0a7ea4',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
