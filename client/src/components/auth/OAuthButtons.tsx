import { oauthUrl } from '../../utils/constants';
import { PROVIDER_META, PROVIDER_ORDER } from './providerMeta';

interface Props {
  label?: string; // e.g. "Continue with" / "Sign up with"
}

/** Full-page navigation (not axios) — these hit /api/auth/{provider} directly so the browser follows the OAuth redirect chain. */
const OAuthButtons = ({ label = 'Continue with' }: Props) => (
  <div className="space-y-2.5">
    {PROVIDER_ORDER.map((key) => {
      const { label: name, Icon } = PROVIDER_META[key];
      return (
        <a
          key={key}
          href={oauthUrl(key)}
          aria-label={`${label} ${name}`}
          className="flex items-center justify-center gap-2.5 bg-white hover:bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-700 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-indigo-200"
        >
          <Icon />
          {label} {name}
        </a>
      );
    })}
  </div>
);

export default OAuthButtons;
