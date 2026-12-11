import { useQuery } from '@tanstack/react-query';
import { Camera, Check, KeyRound, LogOut, Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Avatar, Page, Segmented, Skeleton, SpeakButton } from '../components/ui/bits.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { confirm, toast } from '../components/ui/feedback.jsx';
import { LANGS, setLang, useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { signOut, updateProfile, useMe } from '../lib/auth.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { useStore } from '../lib/store.js';
import { setTheme, ui } from '../lib/ui.js';

const PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini', url: 'https://aistudio.google.com/apikey' },
  { id: 'claude', name: 'Anthropic Claude', url: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', name: 'OpenAI', url: 'https://platform.openai.com/api-keys' },
];
const save = (patch) => updateProfile(patch).catch(toast.error);

function Section({ id, title, text, children }) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-x-10 gap-y-4 border-t border-line py-7 first:border-0 first:pt-0 md:grid-cols-[14rem_minmax(0,1fr)]" aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`} className="font-serif text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {text && <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted">{text}</p>}
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-[0.8125rem] text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function Account({ user }) {
  const t = useT();
  const fileInput = useRef(null);
  const [email, setEmail] = useState(user.email || '');
  const [busy, setBusy] = useState(false);

  async function uploadAvatar(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024) return toast.error(t('profile.avatarInvalid'));
    const body = new FormData();
    body.append('avatar', file);
    setBusy(true);
    try {
      const res = await api.upload('/profile/avatar', body);
      queryClient.setQueryData(['me'], res.user);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section id="account" title={t('profile.account')} text={t('profile.accountText')}>
      <div className="flex items-center gap-4">
        <Avatar user={user} className="size-16 text-2xl" />
        <div className="min-w-0">
          <div className="truncate font-serif text-xl font-semibold">{user.username}</div>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => (uploadAvatar(e.target.files[0]), (e.target.value = ''))} />
          <Button variant="secondary" size="sm" className="mt-1.5" loading={busy} onClick={() => fileInput.current.click()}>
            {!busy && <Camera aria-hidden />}
            {t('profile.changeAvatar')}
          </Button>
        </div>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          updateProfile({ email: email.trim() }).then(() => toast.success(t('common.saved')), toast.error);
        }}
      >
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="profile-email">
            {t('auth.email')}
          </label>
          <input id="profile-email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="email" />
        </div>
        <Button type="submit" variant="secondary" disabled={email.trim() === (user.email || '')}>
          {t('common.save')}
        </Button>
      </form>
    </Section>
  );
}

function Appearance({ user }) {
  const t = useT();
  const theme = useStore(ui, (s) => s.theme);
  const lang = useStore(ui, (s) => s.lang);
  return (
    <Section id="appearance" title={t('profile.appearance')} text={t('profile.appearanceText')}>
      <Row label={t('profile.theme')}>
        <Segmented
          label={t('profile.theme')}
          value={theme}
          onChange={(value) => {
            setTheme(value);
            save({ theme: value });
          }}
          options={[
            { value: 'light', label: t('profile.themes.light'), icon: Sun, showLabel: true },
            { value: 'dark', label: t('profile.themes.dark'), icon: Moon, showLabel: true },
            { value: 'system', label: t('profile.themes.system'), icon: Monitor, showLabel: true },
          ]}
        />
      </Row>
      <Row label={t('profile.language')}>
        <Segmented
          label={t('profile.language')}
          value={lang}
          onChange={(value) => {
            setLang(value);
            save({ ui_language: value });
          }}
          options={LANGS.map((l) => ({ value: l.id, label: l.label }))}
        />
      </Row>
      <Row label={t('profile.wordView')} hint={t('profile.wordViewHint')}>
        <Segmented
          label={t('profile.wordView')}
          value={user.word_view === 'bubble' ? 'bubble' : 'text'}
          onChange={(word_view) => save({ word_view })}
          options={[
            { value: 'text', label: t('words.viewText') },
            { value: 'bubble', label: t('words.viewBubble') },
          ]}
        />
      </Row>
    </Section>
  );
}

function Audio({ user }) {
  const t = useT();
  const voices = useQuery({ queryKey: ['voices'], queryFn: () => api.get('/tts/voices'), staleTime: Infinity });
  return (
    <Section id="audio" title={t('profile.audio')} text={t('profile.audioText')}>
      <Row label={t('profile.ttsEngine')} hint={t(user.tts_pref === 'webspeech' ? 'profile.ttsBrowserHint' : 'profile.ttsEdgeHint')}>
        <Segmented
          label={t('profile.ttsEngine')}
          value={user.tts_pref === 'webspeech' ? 'webspeech' : 'edge'}
          onChange={(tts_pref) => save({ tts_pref })}
          options={[
            { value: 'edge', label: t('profile.ttsEdge') },
            { value: 'webspeech', label: t('profile.ttsBrowser') },
          ]}
        />
      </Row>
      <Row label={t('profile.voice')}>
        <div className="flex items-center gap-1">
          <select className="field w-auto min-w-52" value={user.tts_voice || ''} aria-label={t('profile.voice')} onChange={(e) => save({ tts_voice: e.target.value })} disabled={!voices.data}>
            {(voices.data?.voices || [{ id: user.tts_voice, label: user.tts_voice }]).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <SpeakButton text="The quick brown fox jumps over the lazy dog." label={t('profile.voicePreview')} />
        </div>
      </Row>
      <Row label={t('profile.translator')} hint={t('profile.translatorHint')}>
        <Segmented
          label={t('profile.translator')}
          value={user.translate_pref === 'google' ? 'google' : 'mymemory'}
          onChange={(translate_pref) => save({ translate_pref })}
          options={[
            { value: 'mymemory', label: 'MyMemory' },
            { value: 'google', label: 'Google' },
          ]}
        />
      </Row>
    </Section>
  );
}

function ProviderCard({ provider, stored, fallback, onChanged }) {
  const t = useT();
  const id = useId();
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  // Live model list for the stored key — also proves the key works.
  const models = useQuery({
    queryKey: ['models', provider.id, stored?.masked],
    queryFn: () => api.get(`/profile/keys/${provider.id}/models`),
    enabled: !!stored,
    staleTime: 10 * 60_000,
    retry: false,
  });

  async function put(body, message) {
    setBusy(true);
    try {
      await api.put(`/profile/keys/${provider.id}`, body);
      setApiKey('');
      onChanged();
      toast.success(message);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!(await confirm({ title: t('profile.keyDeleteTitle'), message: t('profile.keyDeleteMessage', { name: provider.name }), confirmLabel: t('common.delete'), danger: true }))) return;
    try {
      await api.del(`/profile/keys/${provider.id}`);
      onChanged();
    } catch (err) {
      toast.error(err);
    }
  }

  const options = [...new Set([...(models.data?.models || []), stored?.model].filter(Boolean))];
  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-semibold">{provider.name}</h3>
        {stored ? (
          <span className="flex items-center gap-1 rounded-md bg-known-soft px-1.5 py-0.5 text-xs font-semibold text-known-text">
            <Check className="size-3" aria-hidden />
            <span className="font-mono">{stored.masked}</span>
          </span>
        ) : (
          <span className="text-xs text-faint">{t('profile.keyMissing')}</span>
        )}
        <a href={provider.url} target="_blank" rel="noreferrer" className="ml-auto text-xs font-semibold text-accent-text hover:underline">
          {t('profile.getKey')} ↗
        </a>
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          put({ apiKey: apiKey.trim(), model: stored?.model || undefined }, t('profile.keySaved'));
        }}
      >
        <input
          id={id}
          type="password"
          className="field flex-1 font-mono text-sm"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={stored ? t('profile.keyReplace') : t('profile.keyPlaceholder')}
          aria-label={t('profile.keyLabel', { name: provider.name })}
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" variant={stored ? 'secondary' : 'primary'} loading={busy} disabled={!apiKey.trim()}>
          {t('common.save')}
        </Button>
        {stored && (
          <IconButton label={t('common.delete')} className="hover:text-danger-text" onClick={remove}>
            <Trash2 />
          </IconButton>
        )}
      </form>

      {stored && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <label className="text-[0.8125rem] font-medium text-muted" htmlFor={`${id}-model`}>
            {t('profile.model')}
          </label>
          {models.isPending ? (
            <Skeleton className="h-10 w-56" />
          ) : (
            <select id={`${id}-model`} className="field w-auto min-w-56 max-w-full text-sm" value={stored.model || ''} disabled={busy} onChange={(e) => put({ model: e.target.value }, t('profile.modelSaved'))}>
              <option value="">{t('profile.modelDefault', { model: fallback })}</option>
              {options.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
          {models.isError && (
            <p className="basis-full text-[0.8125rem] text-danger-text" role="alert">
              {models.error.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AIKeys() {
  const t = useT();
  const keys = useQuery({ queryKey: ['ai-keys'], queryFn: () => api.get('/profile/keys') });
  return (
    <Section id="ai" title={t('profile.ai')} text={t('profile.aiText')}>
      {keys.isPending ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : keys.isError ? (
        <p className="text-sm text-danger-text">{keys.error.message}</p>
      ) : (
        <>
          {PROVIDERS.map((p) => (
            <ProviderCard key={p.id} provider={p} stored={keys.data.keys.find((k) => k.provider === p.id)} fallback={keys.data.defaults[p.id]} onChanged={keys.refetch} />
          ))}
          <p className="flex items-start gap-2 text-[0.8125rem] leading-relaxed text-faint">
            <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('profile.aiNote')}
          </p>
        </>
      )}
    </Section>
  );
}

export function Component() {
  const t = useT();
  const { data: user } = useMe();
  const { hash } = useLocation();
  useDocumentTitle(t('nav.profile'));
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <Page title={t('profile.title')} width="max-w-4xl">
      <Account user={user} />
      <Appearance user={user} />
      <Audio user={user} />
      <AIKeys />
      <Section id="session" title={t('profile.session')}>
        <div>
          <Button variant="secondary" onClick={signOut}>
            <LogOut aria-hidden />
            {t('profile.logout')}
          </Button>
        </div>
      </Section>
    </Page>
  );
}
