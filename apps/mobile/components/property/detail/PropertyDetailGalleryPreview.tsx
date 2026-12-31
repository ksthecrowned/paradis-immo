import { colors, radii, spacing } from '@/constants/theme';
import type { PropertyMediaItem } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Text } from '@/components/ui/Text';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GALLERY_GAP = 8;
/** Une grande photo, puis deux vignettes. */
const PREVIEW_COUNT = 3;

function GalleryImage({
  source,
  square = false,
}: {
  source: ImageSourcePropType;
  square?: boolean;
}): React.JSX.Element {
  return (
    <View style={square ? styles.gallerySquareCell : styles.galleryLandscapeCell}>
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
    </View>
  );
}

function VideoPreviewTile({
  url,
  square = false,
  onPress,
}: {
  url: string;
  square?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      style={square ? styles.gallerySquareCell : styles.galleryLandscapeCell}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Lire la vidéo"
    >
      <View style={[StyleSheet.absoluteFill, styles.videoPlaceholder]} />
      <View style={styles.playBadge}>
        <Ionicons name="play" size={22} color={colors.onMedia} />
      </View>
      <Text style={styles.videoHint} numberOfLines={1}>
        Vidéo
      </Text>
    </Pressable>
  );
}

function VideoPlayerModal({
  url,
  visible,
  onClose,
}: {
  url: string;
  visible: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.videoModal, { paddingTop: insets.top }]}>
        <Pressable
          onPress={onClose}
          style={styles.videoClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
        >
          <Ionicons name="close" size={24} color={colors.onMedia} />
        </Pressable>
        <VideoView
          style={styles.videoPlayer}
          player={player}
          nativeControls
        />
      </View>
    </Modal>
  );
}

type Props = {
  propertyId: string;
  gallery: ImageSourcePropType[];
  previewPhotos: ImageSourcePropType[];
  mediaItems?: PropertyMediaItem[];
};

export function PropertyDetailGalleryPreview({
  propertyId,
  gallery,
  previewPhotos,
  mediaItems,
}: Props): React.JSX.Element {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const openGallery = (startIndex = 0): void => {
    router.push({
      pathname: '/property/[id]/gallery',
      params: { id: propertyId, index: String(startIndex) },
    });
  };

  const slots: Array<
    | { kind: 'photo'; source: ImageSourcePropType; index: number }
    | { kind: 'video'; url: string }
  > = [];

  if (mediaItems && mediaItems.length > 0) {
    for (const item of mediaItems.slice(0, PREVIEW_COUNT)) {
      if (item.type === 'VIDEO') {
        slots.push({ kind: 'video', url: item.url });
      } else {
        slots.push({
          kind: 'photo',
          source: { uri: item.url },
          index: slots.length,
        });
      }
    }
  } else {
    previewPhotos.slice(0, PREVIEW_COUNT).forEach((source, index) => {
      slots.push({ kind: 'photo', source, index });
    });
  }

  const left = slots.slice(0, 1);
  const right = slots.slice(1);
  const total = Math.max(gallery.length, mediaItems?.length ?? 0);
  const hidden = total - slots.length;

  if (slots.length === 0) return <></>;

  return (
    <>
      <Text style={styles.sectionTitle}>Photos</Text>
      <View style={styles.gallery}>
        <View style={styles.galleryLandscapeCol}>
          {left.map((slot, i) =>
            slot.kind === 'video' ? (
              <VideoPreviewTile
                key={`v-${i}`}
                url={slot.url}
                onPress={() => setVideoUrl(slot.url)}
              />
            ) : (
              <Pressable
                key={`p-${i}`}
                style={styles.galleryLandscapeCell}
                onPress={() => openGallery(slot.index)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Voir la photo ${slot.index + 1}`}
              >
                <GalleryImage source={slot.source} />
              </Pressable>
            ),
          )}
        </View>
        {right.length > 0 ? (
        <View style={styles.gallerySquareCol}>
          {right.map((slot, i) =>
            slot.kind === 'video' ? (
              <VideoPreviewTile
                key={`vr-${i}`}
                url={slot.url}
                square
                onPress={() => setVideoUrl(slot.url)}
              />
            ) : (
              <Pressable
                key={`pr-${i}`}
                style={styles.gallerySquareCell}
                onPress={() => openGallery(slot.index)}
                accessibilityRole="imagebutton"
                accessibilityLabel={
                  i === 1 && hidden > 0
                    ? `Voir les ${total} photos`
                    : `Voir la photo ${slot.index + 1}`
                }
              >
                <GalleryImage source={slot.source} square />
                {i === 1 && hidden > 0 ? (
                  <View style={styles.galleryMoreOverlay}>
                    <Text style={styles.galleryMoreText}>
                      + {hidden}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ),
          )}
        </View>
        ) : null}
      </View>
      {videoUrl ? (
        <VideoPlayerModal
          url={videoUrl}
          visible
          onClose={() => setVideoUrl(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
    letterSpacing: -0.2,
  },
  gallery: {
    height: 206,
    flexDirection: 'row',
    gap: GALLERY_GAP,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    backgroundColor: colors.surface,
  },
  galleryLandscapeCol: {
    flex: 2,
    gap: GALLERY_GAP,
  },
  gallerySquareCol: {
    flex: 1,
    gap: GALLERY_GAP,
  },
  galleryLandscapeCell: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  gallerySquareCell: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  galleryMoreOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 18, 15, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  galleryMoreText: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.onMedia,
    textAlign: 'center',
  },
  videoPlaceholder: {
    backgroundColor: '#1C1C1E',
  },
  playBadge: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoHint: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    fontSize: 11,
    fontWeight: '700',
    color: colors.onMedia,
  },
  videoModal: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
  },
  videoClose: {
    position: 'absolute',
    top: 12,
    right: 16,
    zIndex: 2,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  videoPlayer: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
});
