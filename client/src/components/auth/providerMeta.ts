import type { OAuthProvider } from '../../utils/constants';
import { GoogleIcon, MicrosoftIcon, GitHubIcon } from './providerBrand';

export const PROVIDER_META: Record<OAuthProvider, { label: string; Icon: React.FC<{ className?: string }> }> = {
  google:    { label: 'Google',    Icon: GoogleIcon },
  microsoft: { label: 'Microsoft', Icon: MicrosoftIcon },
  github:    { label: 'GitHub',    Icon: GitHubIcon },
};

/** Stable display order for provider lists. */
export const PROVIDER_ORDER: OAuthProvider[] = ['google', 'microsoft', 'github'];
