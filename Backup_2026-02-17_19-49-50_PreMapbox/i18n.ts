import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import en from './locales/en.json';
import fr from './locales/fr.json';

// Get device language with safe fallback
const deviceLanguage = (Localization as any).locale?.split('-')[0] || 'en'; // e.g., "en-US" -> "en"

void i18n
  .use(initReactI18next)
  .init({
    compatibilityJSON: 'v4' as 'v4', // Support i18next v4 format
    resources: {
      en: { translation: en },
      fr: { translation: fr }
    },
    lng: deviceLanguage === 'fr' ? 'fr' : 'en', // Auto-detect: French or default to English
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false // React already escapes values
    }
  });

export default i18n;
