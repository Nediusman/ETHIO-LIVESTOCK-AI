import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Send, Settings2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

export const NotificationsPanel: React.FC = () => {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('vaccination_reminder');

  const notifsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{
        notifications: Array<{ id: string; category: string; title: string; body: string; channel: string; status: string; read_at: string | null; created_at: string }>;
        unreadCount: number;
      }>('/api/v1/notifications'),
  });

  const prefsQuery = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () =>
      apiFetch<{
        preferences: { in_app_enabled: boolean; push_enabled: boolean; sms_enabled: boolean; email_enabled: boolean; language: string };
      }>('/api/v1/notifications/preferences'),
  });

  const sendNotif = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/notifications/send', {
        method: 'POST',
        body: JSON.stringify({ category, title, body, channel: 'in_app', idempotencyKey: crypto.randomUUID() }),
      }),
    onSuccess: () => {
      setTitle('');
      setBody('');
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const updatePrefs = useMutation({
    mutationFn: (patch: { inAppEnabled?: boolean; smsEnabled?: boolean; emailEnabled?: boolean }) =>
      apiFetch('/api/v1/notifications/preferences', {
        method: 'PUT',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notification-prefs'] }),
  });

  const prefs = prefsQuery.data?.preferences;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <Bell className="h-5 w-5 text-green-700" />
            Notification Center ({notifsQuery.data?.unreadCount ?? 0} unread)
          </h3>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); sendNotif.mutate(); }} className="space-y-2 rounded-xl bg-stone-50 p-3">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs">
            <option value="vaccination_reminder">Vaccination Reminder</option>
            <option value="vet_appointment">Veterinary Appointment</option>
            <option value="disease_alert">Disease Alert</option>
            <option value="financial_reminder">Financial Reminder</option>
          </select>
          <input required placeholder="Reminder Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs" />
          <input required placeholder="Message" value={body} onChange={(e) => setBody(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs" />
          <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-green-800 px-3 py-1.5 text-xs font-semibold text-white"><Send className="h-3 w-3" /> Send Reminder</button>
        </form>

        <div className="space-y-2">
          {(notifsQuery.data?.notifications ?? []).map((n) => (
            <div key={n.id} className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs ${n.read_at ? 'border-stone-200 bg-stone-50' : 'border-green-200 bg-green-50'}`}>
              <div>
                <p className="font-bold text-stone-900">{n.title}</p>
                <p className="text-stone-700">{n.body}</p>
                <p className="mt-0.5 text-[11px] text-stone-500">{n.category} • {n.channel} • {n.status}</p>
              </div>
              {!n.read_at && (
                <button type="button" onClick={() => markRead.mutate(n.id)} className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-semibold ring-1 ring-stone-200">
                  <Check className="h-3 w-3" /> Read
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold text-stone-900">
          <Settings2 className="h-5 w-5 text-green-700" />
          Notification Preferences
        </h3>
        {prefs && (
          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between rounded-xl bg-stone-50 p-3">
              <span>In-App Notifications</span>
              <input type="checkbox" checked={prefs.in_app_enabled} onChange={(e) => updatePrefs.mutate({ inAppEnabled: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between rounded-xl bg-stone-50 p-3">
              <span>Email Notifications</span>
              <input type="checkbox" checked={prefs.email_enabled} onChange={(e) => updatePrefs.mutate({ emailEnabled: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between rounded-xl bg-stone-50 p-3">
              <span>SMS Alerts (Configurable Gateway)</span>
              <input type="checkbox" checked={prefs.sms_enabled} onChange={(e) => updatePrefs.mutate({ smsEnabled: e.target.checked })} />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
