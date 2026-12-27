export type ModuleRoute =
  | 'dashboard'
  | 'qr'
  | 'social'
  | 'profile'
  | 'resizer'
  | 'scanner'
  | 'beamdrop'
  | 'library'
  | 'json'
  | 'settings';

export type QrContentType =
  | 'url'
  | 'text'
  | 'phone'
  | 'email'
  | 'sms'
  | 'wifi'
  | 'vcard'
  | 'geo'
  | 'whatsapp'
  | 'social'
  | 'custom_url';

export type EcLevel = 'L' | 'M' | 'Q' | 'H';
export type QrPattern = 'square' | 'rounded' | 'dots' | 'diamond';
export type QrEyeStyle = 'square' | 'rounded' | 'circle';
export type LogoBgType = 'transparent' | 'white' | 'custom';
export type LogoShape = 'square' | 'rounded' | 'circle';

export interface QrDesignConfig {
  foreground: string;
  background: string;
  useGradient: boolean;
  gradientColor: string;
  gradientType: 'linear' | 'radial';
  eyeFrameColor: string;
  eyeBallColor: string;
  pattern: QrPattern;
  eyeStyle: QrEyeStyle;
  size: number;
  margin: number;
  errorCorrection: EcLevel;
}

export interface QrLogoConfig {
  enabled: boolean;
  source: 'none' | 'builtin' | 'upload';
  builtinId?: string;
  dataUrl?: string;
  scale: number; // 0.08 .. 0.35
  offsetX: number; // -0.2 .. 0.2
  offsetY: number; // -0.2 .. 0.2
  bgType: LogoBgType;
  bgColor: string;
  borderWidth: number;
  borderColor: string;
  shape: LogoShape;
  padding: number;
}

export interface QrContentState {
  qrType: QrContentType;
  fields: Record<string, string>;
  encodedContent: string;
}

export interface SocialLinkItem {
  id: string;
  platform: string;
  title: string;
  url: string;
  enabled: boolean;
}

export interface SocialProfileTheme {
  backgroundColor: string;
  backgroundImage?: string;
  textColor: string;
  buttonColor: string;
  buttonTextColor: string;
  buttonShape: 'sharp' | 'rounded' | 'pill';
  fontFamily: 'sans' | 'serif' | 'mono';
  layout: 'centered' | 'card' | 'minimal';
}

export interface SocialProfileConfig {
  name: string;
  bio: string;
  avatarDataUrl?: string;
  email?: string;
  phone?: string;
  website?: string;
  hostedUrl?: string;
  links: SocialLinkItem[];
  theme: SocialProfileTheme;
}

export interface SavedRecord {
  id: string;
  version: '1.0';
  type: 'qr_config' | 'social_profile';
  name: string;
  createdAt: string;
  updatedAt: string;
  qr?: QrContentState;
  design: QrDesignConfig;
  logo: QrLogoConfig;
  profile?: SocialProfileConfig;
}

export interface SessionStats {
  qrGenerated: number;
  profilesCreated: number;
  documentsScanned: number;
}

export interface AppSettings {
  defaultFormat: 'png' | 'jpg' | 'svg' | 'pdf';
  defaultResolution: number;
  autoHighEcWithLogo: boolean;
  showScanabilityWarnings: boolean;
}

export const DEFAULT_DESIGN: QrDesignConfig = {
  foreground: '#0f172a',
  background: '#ffffff',
  useGradient: false,
  gradientColor: '#4f46e5',
  gradientType: 'linear',
  eyeFrameColor: '#0f172a',
  eyeBallColor: '#0f172a',
  pattern: 'rounded',
  eyeStyle: 'rounded',
  size: 1024,
  margin: 4,
  errorCorrection: 'M',
};

export const DEFAULT_LOGO: QrLogoConfig = {
  enabled: false,
  source: 'none',
  scale: 0.22,
  offsetX: 0,
  offsetY: 0,
  bgType: 'white',
  bgColor: '#ffffff',
  borderWidth: 2,
  borderColor: '#e2e8f0',
  shape: 'rounded',
  padding: 6,
};

export const DEFAULT_PROFILE_THEME: SocialProfileTheme = {
  backgroundColor: '#0f172a',
  textColor: '#f8fafc',
  buttonColor: '#4f46e5',
  buttonTextColor: '#ffffff',
  buttonShape: 'rounded',
  fontFamily: 'sans',
  layout: 'centered',
};

export const DEFAULT_PROFILE: SocialProfileConfig = {
  name: 'My Studio',
  bio: 'Privacy-first links & contact hub — hosted anywhere.',
  email: '',
  phone: '',
  website: '',
  hostedUrl: '',
  links: [
    {
      id: 'link-1',
      platform: 'instagram',
      title: 'Instagram',
      url: 'https://instagram.com/example',
      enabled: true,
    },
    {
      id: 'link-2',
      platform: 'whatsapp',
      title: 'WhatsApp',
      url: 'https://wa.me/15550100000',
      enabled: true,
    },
    {
      id: 'link-3',
      platform: 'youtube',
      title: 'YouTube',
      url: 'https://youtube.com/@example',
      enabled: true,
    },
  ],
  theme: DEFAULT_PROFILE_THEME,
};

export const DEFAULT_SETTINGS: AppSettings = {
  defaultFormat: 'png',
  defaultResolution: 1024,
  autoHighEcWithLogo: true,
  showScanabilityWarnings: true,
};
