import { colors, radii, spacing } from '@/constants/theme';
import { isGrayscaleCard } from '@/lib/listing-status';
import type { Property } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import {
  Image,
  type ImageSourcePropType,
  type ImageStyle,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { PropertyCardBadges } from './PropertyCardBadges';

type Props = {
  property: Property;
  compact: boolean;
  favorited: boolean;
  onToggleFavorite: () => void;
  imageSource: ImageSourcePropType | null;
};

export function PropertyCardImage({
  property,
  compact,
  favorited,
  onToggleFavorite,
  imageSource,
}: Props): React.JSX.Element {
  const grayscale = isGrayscaleCard(property);

  return (
    <View style={[styles.imageWrap, compact && styles.imageWrapCompact]}>
      {imageSource ? (
        <Image
          source={imageSource}
          style={[
            compact ? styles.imageCompact : styles.image,
            grayscale
              ? ({ filter: 'grayscale(100%)' } as ImageStyle)
              : undefined,
          ]}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            compact ? styles.imageCompact : styles.image,
            styles.imageEmpty,
          ]}
        />
      )}

      {!compact ? (
        <PropertyCardBadges.Overlay property={property} />
      ) : null}

      {!compact ? (
        <Pressable
          style={styles.favoriteBtn}
          onPress={(e) => {
            e.stopPropagation?.();
            onToggleFavorite();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={
            favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'
          }
        >
          <Ionicons
            name={favorited ? 'heart' : 'heart-outline'}
            size={20}
            color={favorited ? colors.primary : colors.onMedia}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  imageWrap: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 21,
  },
  imageWrapCompact: {
    width: 108,
    height: 108,
    flexShrink: 0,
  },
  image: {
    width: '100%',
    height: 214,
  },
  imageCompact: {
    width: 108,
    height: 108,
  },
  imageEmpty: {
    backgroundColor: colors.primaryMuted,
  },
  favoriteBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(10,18,15,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
