import type { ImageSourcePropType } from 'react-native';

export type OnboardingSlide = {
  id: string;
  title: string;
  subtitle: string;
  image: ImageSourcePropType;
};

export const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    id: 'find',
    title: 'Trouvez votre prochain chez-vous',
    subtitle:
      'Locations, séjours et ventes à Pointe-Noire et Brazzaville, avec les photos, le prix et le quartier.',
    image: require('@/assets/images/house4.jpg'),
  },
  {
    id: 'visit',
    title: 'Réservez votre visite en ligne',
    subtitle:
      'Choisissez un créneau. L’agence confirme, et vous recevez un rappel avant le rendez-vous.',
    image: require('@/assets/images/house2.jpg'),
  },
  {
    id: 'pay',
    title: 'Suivez vos loyers et vos reçus',
    subtitle:
      'Vos échéances, vos paiements et vos quittances restent dans votre cahier de loyer.',
    image: require('@/assets/images/house6.jpg'),
  },
];
