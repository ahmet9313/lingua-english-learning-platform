import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Upload, Key, Trash2, Check } from 'lucide-react';
import Button from '../components/common/Button';
import { profileApi, ttsApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useTheme } from '../context/ThemeContext';

const PROVIDERS = [
  { id: 'openai', label: 'OpenAI', placeholder: 'gpt-4o-mini' },
  { id: 'claude', label: 'Claude', placeholder: 'claude-sonnet-4-6' },
  { id: 'gemini', label: 'Gemini', placeholder: 'gemini-2.0-flash' },
];

export default function Profile() {
  const { t, lang, changeLang } = useI18n();
  const { user, refreshUser, updateUser } = useAuth();
  const { setTheme } = useTheme();
  const fileRef = useRef(null);
  const [keys, setKeys] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [savedFlash, setSavedFlash] = useState('');

  const { data: voiceData } = useQuery({ queryKey: ['voices'], queryFn: ttsApi.voices });

  const loadKeys = () => profileApi.getKeys().then((r) => setKeys(r.keys));
  useEffect(() => {
    loadKeys();
  }, []);

  const uploadAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await profileApi.uploadAvatar(file);
    await refreshUser();
    e.target.value = null;
  };

  const saveKey = async (provider) => {
    const d = drafts[provider] || {};
    if (!d.apiKey) return;
    await profileApi.setKey(provider, { apiKey: d.apiKey, model: d.model });
    setDrafts({ ...drafts, [provider]: { apiKey: '', model: d.model } });
    setSavedFlash(provider);
    setTimeout(() => setSavedFlash(''), 1500);
    loadKeys();
  };

  const deleteKey = async (provider) => {
    await profileApi.deleteKey(provider);
    loadKeys();
  };

  const setPref = (patch) => updateUser(patch).catch(() => {});

  const keyFor = (id) => keys.find((k) => k.provider === id);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-6">
      {/* Avatar */}
      <section className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700">
        <h2 className="font-bold text-lg mb-4">{t('profile.picture')}</h2>
        <div className="flex items-center gap-4">
          {user?.avatar_path ? (
            <img src={user.avatar_path} alt="" className="w-20 h-20 rounded-full object-cover" />
          ) : (
            <div className="w-20 h-20 rounded-full bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-300 font-black text-2xl">
              {(user?.username || '?')[0].toUpperCase()}
            </div>
          )}
          <div>
            <div className="font-bold text-slate-800 dark:text-slate-100">{user?.username}</div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={uploadAvatar} />
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => fileRef.current?.click()}>
              <Upload className="w-4 h-4" /> {t('profile.changePicture')}
            </Button>
          </div>
        </div>
      </section>

      {/* API Keys */}
      <section className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700">
        <h2 className="font-bold text-lg flex items-center gap-2">
          <Key className="w-5 h-5 text-indigo-500" /> {t('profile.apiKeys')}
        </h2>
        <p className="text-sm text-slate-400 mb-4">{t('profile.apiKeysHint')}</p>
        <div className="space-y-3">
          {PROVIDERS.map((p) => {
            const existing = keyFor(p.id);
            const draft = drafts[p.id] || {};
            return (
              <div key={p.id} className="border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">{p.label}</span>
                  {existing && (
                    <span className="flex items-center gap-2 text-xs text-emerald-600">
                      <span className="font-mono">{existing.masked}</span>
                      <button onClick={() => deleteKey(p.id)} className="text-slate-400 hover:text-red-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    placeholder={existing ? '••• yeni anahtarla değiştir' : `${p.label} API key`}
                    value={draft.apiKey || ''}
                    onChange={(e) => setDrafts({ ...drafts, [p.id]: { ...draft, apiKey: e.target.value } })}
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    placeholder={p.placeholder}
                    value={draft.model || ''}
                    onChange={(e) => setDrafts({ ...drafts, [p.id]: { ...draft, model: e.target.value } })}
                    className="sm:w-44 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <Button size="sm" onClick={() => saveKey(p.id)}>
                    {savedFlash === p.id ? <Check className="w-4 h-4" /> : t('common.save')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Settings */}
      <section className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700">
        <h2 className="font-bold text-lg mb-4">{t('profile.settings')}</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t('profile.language')}>
            <select
              value={lang}
              onChange={(e) => {
                changeLang(e.target.value);
                setPref({ ui_language: e.target.value });
              }}
              className="select"
            >
              <option value="tr">Türkçe</option>
              <option value="en">English</option>
            </select>
          </Field>
          <Field label={t('profile.theme')}>
            <select
              defaultValue={user?.theme || 'system'}
              onChange={(e) => {
                setTheme(e.target.value);
                setPref({ theme: e.target.value });
              }}
              className="select"
            >
              <option value="light">{t('profile.light')}</option>
              <option value="dark">{t('profile.dark')}</option>
              <option value="system">{t('profile.system')}</option>
            </select>
          </Field>
          <Field label={t('profile.ttsPref')}>
            <select defaultValue={user?.tts_pref || 'edge'} onChange={(e) => setPref({ tts_pref: e.target.value })} className="select">
              <option value="edge">Edge-TTS</option>
              <option value="webspeech">Web Speech</option>
            </select>
          </Field>
          <Field label={t('profile.ttsVoice')}>
            <select defaultValue={user?.tts_voice || 'en-US-AriaNeural'} onChange={(e) => setPref({ tts_voice: e.target.value })} className="select">
              {(voiceData?.voices || []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('profile.translatePref')}>
            <select defaultValue={user?.translate_pref || 'mymemory'} onChange={(e) => setPref({ translate_pref: e.target.value })} className="select">
              <option value="mymemory">MyMemory</option>
              <option value="google">Google</option>
            </select>
          </Field>
          <Field label={t('profile.wordView')}>
            <select defaultValue={user?.word_view || 'bubble'} onChange={(e) => setPref({ word_view: e.target.value })} className="select">
              <option value="bubble">{t('words.bubbleMode')}</option>
              <option value="text">{t('words.textMode')}</option>
            </select>
          </Field>
        </div>
      </section>
      <style>{`.select{width:100%;padding:0.5rem 0.75rem;border-radius:0.5rem;background:transparent;border:1px solid rgb(203 213 225 / 1);outline:none}.dark .select{border-color:rgb(51 65 85)}`}</style>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-slate-400 uppercase">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
