import { useEffect, useState, useCallback } from 'react';
import { Link2, Check, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi, type ConnectionsPayload } from '../../api/auth.api';
import { oauthUrl, type OAuthProvider } from '../../utils/constants';
import { PROVIDER_META, PROVIDER_ORDER } from '../auth/providerMeta';
import ErrorState from '../common/ErrorState';
import { RowsSkeleton } from '../common/Skeletons';
import { formatDate } from '../../utils/format';

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="card shadow-soft p-6">
    <div className="mb-5 pb-4 border-b border-gray-100">
      <h2 className="text-gray-900 font-semibold text-base flex items-center gap-2">
        <Link2 className="w-4 h-4 text-indigo-600" /> Connected Accounts
      </h2>
      <p className="text-gray-500 text-sm mt-1">
        Link a provider to sign in with one click. You can connect multiple providers to the same account.
      </p>
    </div>
    {children}
  </div>
);

const ConnectionsCard = () => {
  const [data, setData]         = useState<ConnectionsPayload | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [busy, setBusy]         = useState<OAuthProvider | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.getConnections();
      setData(res.data.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load connected accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const connectedProviders = new Set(data?.connections.map(c => c.provider));
  const isOnlyMethod = (provider: OAuthProvider) =>
    !!data && !data.hasPassword &&
    data.connections.length === 1 &&
    data.connections[0].provider === provider;

  const handleDisconnect = async (provider: OAuthProvider) => {
    const name = PROVIDER_META[provider].label;
    if (!window.confirm(`Disconnect ${name} from your account? You can reconnect it at any time.`)) return;
    setBusy(provider);
    try {
      const res = await authApi.disconnectOAuth(provider);
      setData(res.data.data);
      toast.success(`${name} disconnected`);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? `Failed to disconnect ${name}`);
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return <Card><RowsSkeleton rows={3} /></Card>;
  }

  if (error || !data) {
    return (
      <Card>
        <ErrorState kind="server" message={error ?? undefined} onRetry={load} compact />
      </Card>
    );
  }

  return (
    <Card>
      <div className="space-y-2.5">
        {PROVIDER_ORDER.map((provider) => {
          const { label, Icon } = PROVIDER_META[provider];
          const connection = data.connections.find(c => c.provider === provider);
          const isConnected = connectedProviders.has(provider);
          const isAvailable = data.available[provider];
          const onlyMethod  = isOnlyMethod(provider);

          return (
            <div
              key={provider}
              className="flex items-center gap-4 px-4 py-3.5 rounded-xl border border-gray-200"
            >
              <div className="w-9 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-gray-900 text-sm font-medium">{label}</p>
                  {isConnected && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-700 bg-green-50 px-1.5 py-0.5 rounded">
                      <Check className="w-3 h-3" /> Connected
                    </span>
                  )}
                </div>
                <p className="text-gray-400 text-xs mt-0.5 truncate">
                  {isConnected
                    ? `${connection?.email ?? ''}${connection?.connectedAt ? ` · linked ${formatDate(connection.connectedAt)}` : ''}`
                    : isAvailable
                      ? 'Not connected'
                      : 'Not configured on this server'}
                </p>
              </div>

              {/* Action */}
              <div className="shrink-0">
                {isConnected ? (
                  <button
                    onClick={() => handleDisconnect(provider)}
                    disabled={busy === provider || onlyMethod}
                    title={onlyMethod ? 'Set a password first — this is your only sign-in method' : undefined}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {busy === provider
                      ? <span className="w-3.5 h-3.5 border-2 border-gray-300 border-t-gray-500 rounded-full animate-spin" />
                      : onlyMethod
                        ? <ShieldAlert className="w-3.5 h-3.5" />
                        : null}
                    {onlyMethod ? 'Only method' : 'Disconnect'}
                  </button>
                ) : isAvailable ? (
                  <a
                    href={oauthUrl(provider)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
                  >
                    Connect
                  </a>
                ) : (
                  <span className="text-xs text-gray-300 font-medium px-2">Unavailable</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!data.hasPassword && (
        <div className="flex items-start gap-2 mt-5 p-3 rounded-xl bg-amber-50 border border-amber-100">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-amber-800 text-xs leading-relaxed">
            Your account has no password set — it relies entirely on connected providers. Set a password
            in the <strong>Security</strong> tab before disconnecting your last provider.
          </p>
        </div>
      )}
    </Card>
  );
};

export default ConnectionsCard;
