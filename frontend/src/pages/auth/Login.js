import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth.context';
import {
  Eye,
  EyeOff,
  Lock,
  User,
  ArrowRight,
  Loader2,
  Radio,
  Newspaper,
  RadioTower,
  Search,
  MapPin,
  BarChart3,
  Shield,
  ShieldCheck,
  Server,
  FileCheck,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import {
  fetchTenantBranding,
  getLogoUrl,
} from '../../lib/tenantBranding';

const NAV_ITEMS = ['Monitor', 'Analyze', 'Investigate', 'Anticipate', 'Respond'];

const CAPABILITIES = [
  {
    icon: Radio,
    title: 'Social Media Monitoring',
    desc: 'Track X, Facebook, Instagram, YouTube and Telegram in real time.',
  },
  {
    icon: Newspaper,
    title: 'News Intelligence',
    desc: 'Monitor digital press and regional news for situational awareness.',
  },
  {
    icon: RadioTower,
    title: 'Digital Media Intelligence',
    desc: 'Surface signals across broadcast-style and online media channels.',
  },
  {
    icon: Search,
    title: 'OSINT & Investigations',
    desc: 'Profile lookup, content search and source investigation tools.',
  },
  {
    icon: MapPin,
    title: 'Events & Geospatial Intelligence',
    desc: 'Geo-tagged occasions and map-driven situational awareness.',
  },
  {
    icon: BarChart3,
    title: 'Intelligence Briefs',
    desc: 'Dashboards, daily reports and operational summary briefs.',
  },
];

const TRUST_BADGES = [
  { icon: ShieldCheck, label: 'Restricted System' },
  { icon: Server, label: 'Encrypted Access' },
  { icon: FileCheck, label: 'Audited & Compliant' },
];

const BASE_ALERT_ITEMS = [
  { tone: 'alert', tag: 'LIVE ALERT', text: 'Weather and emergency advisories under continuous monitoring' },
  { tone: 'news', tag: 'NEWS', text: 'Cybercrime framework updates shared with field agencies' },
  { tone: 'police', tag: 'OPS UPDATES', text: 'Operational briefs and public safety notices in circulation' },
];

const BASE_TRENDING_TAGS = [
  '#CyberSecurityAwareness',
  '#DigitalIndia',
  '#OSINT',
  '#CyberCrime',
  '#SituationalAwareness',
  '#DigitalIntelligence',
];

/** Build a tenant hashtag from branding title, e.g. "Odisha Police" → "#OdishaPolice" */
function tenantHashtag(title) {
  const slug = String(title || '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  if (!slug || /^(Blurasaga|BluraSaga)$/i.test(slug)) return null;
  return `#${slug}`;
}

function buildTrendingTags(title) {
  const tenantTag = tenantHashtag(title);
  const tags = [...BASE_TRENDING_TAGS];
  if (tenantTag && !tags.includes(tenantTag)) tags.splice(2, 0, tenantTag);
  return tags;
}

const fieldClass =
  'h-12 w-full rounded-xl border border-cyan-400/25 bg-[#06101f]/85 pl-10 text-[15px] text-white placeholder:text-white/40 shadow-none transition focus-visible:border-cyan-300/70 focus-visible:ring-1 focus-visible:ring-cyan-400/40';

const tickerTone = {
  alert: 'bg-red-500/90 text-white',
  news: 'bg-sky-500/90 text-white',
  police: 'bg-emerald-500/90 text-white',
  trending: 'bg-orange-500/90 text-white',
};

const Login = () => {
  const [branding, setBranding] = useState(null);
  const [brandingLoading, setBrandingLoading] = useState(true);
  const logoUrl = getLogoUrl(branding?.logo);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sessionConflict, setSessionConflict] = useState(null);
  const { login, user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    setBrandingLoading(true);
    fetchTenantBranding()
      .then((data) => {
        if (!isMounted || !data) return;
        setBranding({
          title: data.title,
          description: data.description,
          logo: data.logo,
          application_name: data.application_name || null,
          has_logo: Boolean(data.has_logo),
          port: data.port,
        });
      })
      .finally(() => {
        if (isMounted) setBrandingLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!branding?.title) return;

    document.title = branding.description
      ? `${branding.title} — ${branding.description}`
      : branding.title;

    if (logoUrl) {
      document.querySelectorAll("link[rel='icon'], link[rel='shortcut icon']").forEach((el) => {
        el.setAttribute('href', logoUrl);
      });
      let link = document.getElementById('app-favicon');
      if (!link) {
        link = document.createElement('link');
        link.id = 'app-favicon';
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = logoUrl;

      let appleLink = document.getElementById('app-apple-icon');
      if (!appleLink) {
        appleLink = document.createElement('link');
        appleLink.id = 'app-apple-icon';
        appleLink.rel = 'apple-touch-icon';
        document.head.appendChild(appleLink);
      }
      appleLink.href = logoUrl;

      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc && branding.description) {
        metaDesc.setAttribute('content', branding.description);
      }
    }
  }, [branding?.title, branding?.description, logoUrl]);

  if (authLoading || brandingLoading || !branding) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#000b1a]">
        <Loader2 className="h-7 w-7 animate-spin text-cyan-400/80" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const finishLogin = (userData) => {
    if (userData?.role === 'dial100') {
      navigate('/dial-100-incident-reporting');
    } else {
      navigate('/dashboard');
    }
  };

  const trendingTags = buildTrendingTags(branding?.title);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSessionConflict(null);
    try {
      const userData = await login(username, password, { port: branding?.port });
      finishLogin(userData);
    } catch (error) {
      if (error.response?.status === 409 && error.response?.data?.code === 'SESSION_ACTIVE') {
        setSessionConflict(error.response.data.session || {});
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForceLogin = async () => {
    setLoading(true);
    try {
      const userData = await login(username, password, { force: true, port: branding?.port });
      setSessionConflict(null);
      finishLogin(userData);
    } catch {
      // toast from context
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen relative min-h-screen w-full overflow-hidden bg-[#000b1a] text-white">
      <style>{`
        .login-screen input:-webkit-autofill,
        .login-screen input:-webkit-autofill:hover,
        .login-screen input:-webkit-autofill:focus {
          -webkit-text-fill-color: #f8fafc !important;
          caret-color: #f8fafc;
          box-shadow: 0 0 0 1000px #06101f inset !important;
          transition: background-color 99999s ease-in-out 0s;
        }
        .login-screen .login-glass {
          background: linear-gradient(160deg, rgba(8, 24, 48, 0.72) 0%, rgba(4, 14, 30, 0.82) 100%);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(0, 242, 255, 0.35);
          box-shadow:
            0 0 0 1px rgba(0, 242, 255, 0.08),
            0 0 28px rgba(0, 200, 255, 0.18),
            inset 0 1px 0 rgba(255, 255, 255, 0.08);
        }
        .login-screen .login-cap-panel {
          background: linear-gradient(180deg, rgba(6, 18, 38, 0.78) 0%, rgba(3, 12, 28, 0.88) 100%);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(56, 189, 248, 0.28);
          box-shadow: 0 0 24px rgba(0, 180, 255, 0.12);
        }
        .login-screen .login-ticker {
          background: linear-gradient(90deg, rgba(2, 10, 24, 0.94), rgba(6, 20, 40, 0.9));
          border-top: 1px solid rgba(56, 189, 248, 0.22);
        }
        @keyframes login-marquee {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .login-screen .login-marquee-viewport {
          overflow: hidden;
          min-width: 0;
          flex: 1 1 auto;
          mask-image: linear-gradient(90deg, transparent, #000 2%, #000 98%, transparent);
          -webkit-mask-image: linear-gradient(90deg, transparent, #000 2%, #000 98%, transparent);
        }
        .login-screen .login-marquee-track {
          display: flex;
          width: max-content;
          will-change: transform;
          animation: login-marquee 22s linear infinite;
        }
        .login-screen .login-marquee-track--slow {
          animation-duration: 32s;
        }
        .login-screen .login-marquee-group {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          gap: 1.75rem;
          padding-right: 1.75rem;
        }
        .login-screen .login-marquee-track:hover {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-screen .login-marquee-track {
            animation: none !important;
          }
        }
      `}</style>

      {/* Full-bleed BG — aspect variants swap by viewport so framing fits */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <picture className="absolute inset-0 block h-full w-full">
          {/* Phone portrait */}
          <source
            media="(max-width: 640px) and (orientation: portrait)"
            srcSet="/login-art/command-center-bg-mobile.jpg"
          />
          {/* Tablet / large phone portrait */}
          <source
            media="(max-width: 1024px) and (orientation: portrait)"
            srcSet="/login-art/command-center-bg-tablet-portrait.jpg"
          />
          {/* Tablet / small laptop landscape */}
          <source
            media="(max-width: 1100px)"
            srcSet="/login-art/command-center-bg-tablet.jpg"
          />
          {/* Desktop / wide screens */}
          <img
            src="/login-art/command-center-bg-desktop.jpg"
            alt=""
            className="h-full w-full object-cover object-center"
            sizes="100vw"
          />
        </picture>
        <div className="absolute inset-0 bg-[linear-gradient(105deg,rgba(0,8,20,0.48)_0%,rgba(0,12,28,0.28)_42%,rgba(0,10,24,0.58)_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_18%,rgba(0,180,255,0.12),transparent_52%)]" />
      </div>

      <div className="relative z-10 flex min-h-screen w-full flex-col">
        {/* Header — frosted bar; crest + title (no duplicate wordmark) */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#020a16]/65 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8 lg:py-3.5">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            {branding.has_logo ? (
              <>
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1 ring-1 ring-cyan-300/35 sm:h-14 sm:w-14">
                  <img
                    key={logoUrl}
                    src={logoUrl}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <h1 className="font-heading truncate text-base font-bold tracking-[0.06em] text-white sm:text-lg lg:text-xl">
                    {branding.title}
                  </h1>
                  <p className="truncate text-[10px] uppercase tracking-[0.16em] text-cyan-200/80 sm:text-[11px]">
                    Digital Intelligence Platform
                  </p>
                </div>
              </>
            ) : (
              <div className="min-w-0">
                <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1.5">
                  <img
                    key={logoUrl}
                    src={logoUrl}
                    alt={branding.title || 'BLURA SAGA'}
                    className="h-9 w-auto max-w-[160px] object-contain sm:h-10 sm:max-w-[180px]"
                  />
                </span>
                <p className="mt-1.5 truncate text-[10px] uppercase tracking-[0.16em] text-cyan-200/80 sm:text-[11px]">
                  Digital Intelligence Platform
                </p>
              </div>
            )}
          </div>

          <nav
            className="hidden items-center gap-0 rounded-full border border-white/10 bg-black/35 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/80 xl:flex"
            aria-label="Platform pillars"
          >
            {NAV_ITEMS.map((item, i) => (
              <React.Fragment key={item}>
                {i > 0 ? <span className="mx-1.5 text-cyan-400/35">|</span> : null}
                <span className="px-0.5">{item}</span>
              </React.Fragment>
            ))}
          </nav>

          <div className="flex shrink-0 items-center">
            <img
              src="/bcssl_white_logo.png"
              alt="BlueCloud Softech Solutions Limited"
              className="h-11 w-auto max-w-[200px] object-contain sm:h-12 sm:max-w-[240px] lg:h-14 lg:max-w-[280px]"
            />
          </div>
        </header>

        {/* Main stage */}
        <div className="flex flex-1 flex-col gap-6 px-4 pb-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:items-stretch lg:gap-8 lg:px-8 lg:pb-5 xl:grid-cols-[minmax(0,1fr)_420px]">
          {/* Left: open command-center view + capabilities (mockup composition) */}
          <section className="flex min-h-0 flex-col justify-end lg:pb-2">
            <div className="login-cap-panel hidden rounded-2xl p-5 lg:block xl:p-6">
              <div className="mb-4 flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-300/90">
                  Key Capabilities
                </p>
              </div>
              <ul className="grid grid-cols-3 gap-x-5 gap-y-4 xl:gap-x-8">
                {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
                  <li key={title} className="flex gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/25">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-snug text-white">{title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-white/50">{desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Right: glass sign-in card */}
          <section className="flex items-center justify-center lg:items-center lg:justify-end lg:self-stretch">
            <div className="login-glass relative w-full max-w-md overflow-hidden rounded-2xl p-6 sm:p-7 lg:max-w-none">
              <img
                src="/login-art/fingerprint-glow.jpg"
                alt=""
                className="pointer-events-none absolute -right-4 -top-6 h-44 w-44 object-cover opacity-40 mix-blend-screen sm:h-52 sm:w-52"
                aria-hidden="true"
              />

              <form onSubmit={handleSubmit} className="relative z-10 space-y-5" data-testid="login-form">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/40 shadow-[0_0_18px_rgba(34,211,238,0.25)]">
                    <span className="relative">
                      <Shield className="h-6 w-6" strokeWidth={1.6} />
                      <Lock className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2" strokeWidth={2.5} />
                    </span>
                  </span>
                  <div>
                    <h2 className="font-heading text-2xl font-semibold tracking-tight text-white sm:text-[1.7rem]">
                      Sign in
                    </h2>
                    <p className="mt-1 text-sm text-white/50">Authorized credentials only</p>
                  </div>
                </div>

                {sessionConflict && (
                  <div
                    className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-50"
                    data-testid="session-conflict"
                  >
                    <p className="font-semibold text-amber-200">Account already logged in</p>
                    <p className="mt-1 text-amber-100/80">
                      This account is active on another device. Continue here to end that session.
                    </p>
                    <dl className="mt-3 space-y-1 text-[13px] text-amber-50/90">
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-amber-200/70">Device</dt>
                        <dd>{sessionConflict.device_label || 'Unknown device'}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-amber-200/70">IP</dt>
                        <dd>{sessionConflict.ip || '—'}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-amber-200/70">Since</dt>
                        <dd>
                          {sessionConflict.created_at
                            ? new Date(sessionConflict.created_at).toLocaleString()
                            : '—'}
                        </dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-20 shrink-0 text-amber-200/70">Last seen</dt>
                        <dd>
                          {sessionConflict.last_seen_at
                            ? new Date(sessionConflict.last_seen_at).toLocaleString()
                            : '—'}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        onClick={handleForceLogin}
                        disabled={loading}
                        className="h-10 bg-amber-400 text-slate-950 hover:bg-amber-300"
                      >
                        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Login here
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setSessionConflict(null)}
                        className="h-10 text-amber-100 hover:bg-amber-500/20 hover:text-white"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label
                    htmlFor="username"
                    className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/55"
                  >
                    Username
                  </Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                    <Input
                      id="username"
                      type="text"
                      autoComplete="username"
                      placeholder="Username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      data-testid="username-input"
                      className={fieldClass}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="password"
                    className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/55"
                  >
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      data-testid="password-input"
                      className={`${fieldClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-white/40 transition hover:text-white/80"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  data-testid="login-submit-btn"
                  className="group h-12 w-full rounded-xl border-0 bg-[#ffb800] text-[15px] font-semibold text-[#0a0f18] shadow-[0_0_20px_rgba(255,184,0,0.35)] transition hover:bg-[#ffc933]"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing in…
                    </span>
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      Continue
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  )}
                </Button>

                <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
                  {TRUST_BADGES.map(({ icon: Icon, label }) => (
                    <div key={label} className="flex flex-col items-center gap-1.5 text-center">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-cyan-300/90 ring-1 ring-white/10">
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </span>
                      <span className="text-[10px] leading-tight text-white/45">{label}</span>
                    </div>
                  ))}
                </div>

                <p className="text-center text-[11px] text-white/35">
                  © 2026 {branding.title}. All Rights Reserved.
                </p>
              </form>
            </div>
          </section>

          {/* Mobile capabilities */}
          <section className="login-cap-panel rounded-2xl p-4 sm:p-5 lg:hidden">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-300/90">
              Key Capabilities
            </p>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
                <li key={title} className="flex gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/25">
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{title}</p>
                    <p className="mt-0.5 text-xs leading-snug text-white/50">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Bottom ticker — both rows continuously scroll */}
        <footer className="login-ticker relative z-10 shrink-0">
          <div className="flex items-center gap-3 px-3 py-2 sm:px-5">
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tickerTone.alert}`}
            >
              LIVE
            </span>
            <div className="login-marquee-viewport" aria-label="Live alerts">
              <div className="login-marquee-track login-marquee-track--slow text-[11px] sm:text-xs">
                {[0, 1].map((copy) => (
                  <div key={copy} className="login-marquee-group" aria-hidden={copy === 1 || undefined}>
                    {[0, 1].flatMap((rep) =>
                      BASE_ALERT_ITEMS.map((item) => (
                        <div
                          key={`${copy}-${rep}-${item.tag}`}
                          className="flex shrink-0 items-center gap-2 whitespace-nowrap"
                        >
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tickerTone[item.tone]}`}
                          >
                            {item.tag}
                          </span>
                          <span className="text-white/65">{item.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-white/10 px-3 py-2 sm:px-5">
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tickerTone.trending}`}
            >
              TRENDING
            </span>
            <div className="login-marquee-viewport" aria-label="Trending tags">
              <div className="login-marquee-track text-[11px] text-white/70 sm:text-xs">
                {[0, 1].map((copy) => (
                  <div key={copy} className="login-marquee-group" aria-hidden={copy === 1 || undefined}>
                    {[0, 1].flatMap((rep) =>
                      trendingTags.map((tag) => (
                        <span key={`${copy}-${rep}-${tag}`} className="whitespace-nowrap">
                          {tag}
                        </span>
                      ))
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Login;
