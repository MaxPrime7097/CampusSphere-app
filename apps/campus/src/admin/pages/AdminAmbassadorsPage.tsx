import { useCallback, useEffect, useState } from "react";
import {
  ArrowClockwise,
  Check,
  Copy,
  DeviceMobile,
  DownloadSimple,
  Gift,
  Globe,
  Megaphone,
  Pause,
  Play,
  Plus,
  ShareNetwork,
  Sparkle,
  Trash,
  TrendUp,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  createAdminAmbassador,
  deleteAdminAmbassador,
  getAdminGrowthOverview,
  updateAdminAmbassador,
  type AdminAmbassadorItem,
  type AdminGrowthOverview,
} from "@/services/api/admin.api";

const CHANNELS: Array<{ value: AdminAmbassadorItem["channel"]; label: string }> = [
  { value: "tiktok", label: "TikTok" },
  { value: "instagram", label: "Instagram" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "youtube", label: "YouTube" },
  { value: "campus", label: "Campus / Amphi" },
  { value: "other", label: "Autre" },
];

const PERIODS = [
  { days: 7, label: "7 jours" },
  { days: 30, label: "30 jours" },
  { days: 90, label: "90 jours" },
  { days: 365, label: "1 an" },
];

export function AdminAmbassadorsPage() {
  const { toast } = useToast();
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AdminGrowthOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    code: "",
    campus: "",
    city: "Douala",
    channel: "tiktok" as AdminAmbassadorItem["channel"],
    handle: "",
    notes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await getAdminGrowthOverview(days);
      setData(overview);
    } catch (err) {
      toast({
        title: "Erreur de chargement",
        description: err instanceof Error ? err.message : "Impossible de charger les données Growth.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [days, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast({ title: "Lien copié", description: text });
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast({ title: "Copie impossible", variant: "destructive" });
    }
  };

  const handleCreateAmbassador = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      toast({
        title: "Champs requis",
        description: "Renseigne au minimum le nom et le code ambassadeur.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAdminAmbassador({
        name: form.name.trim(),
        code: form.code.trim(),
        campus: form.campus.trim(),
        city: form.city.trim(),
        channel: form.channel,
        handle: form.handle.trim(),
        notes: form.notes.trim(),
      });
      toast({
        title: `Ambassadeur ${created.code} créé`,
        description: `Lien tracké prêt : ${created.tracked_url}`,
      });
      setForm({
        name: "",
        code: "",
        campus: "",
        city: "Douala",
        channel: "tiktok",
        handle: "",
        notes: "",
      });
      await loadData();
    } catch (err) {
      toast({
        title: "Création échouée",
        description: err instanceof Error ? err.message : "Vérifie que le code n'est pas déjà pris.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (amb: AdminAmbassadorItem) => {
    try {
      await updateAdminAmbassador(amb.id, { is_active: !amb.is_active });
      toast({
        title: amb.is_active ? `${amb.code} mis en pause` : `${amb.code} réactivé`,
      });
      await loadData();
    } catch (err) {
      toast({
        title: "Mise à jour impossible",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (amb: AdminAmbassadorItem) => {
    if (!window.confirm(`Supprimer l'ambassadeur ${amb.name} (${amb.code}) ? L'historique des inscrits est conservé.`)) {
      return;
    }
    try {
      await deleteAdminAmbassador(amb.id);
      toast({ title: `${amb.code} supprimé` });
      await loadData();
    } catch (err) {
      toast({
        title: "Suppression impossible",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    }
  };

  const funnel = data?.funnel;
  const referrals = data?.referrals;
  const ambassadors = data?.ambassadors ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
              <Megaphone className="h-5 w-5" weight="duotone" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Ambassadeurs & Growth Sphera</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Pilote l&apos;acquisition (TikTok, Instagram, WhatsApp, Campus), les liens ambassadeurs et les bonus de parrainage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border bg-card p-1">
            {PERIODS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setDays(p.days)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                  days === p.days
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <ArrowClockwise className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>
      </div>

      {/* Funnel KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Globe className="h-3.5 w-3.5 text-sky-500" />
              Visites trackées
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{funnel?.visits ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            + {funnel?.share_views ?? 0} vues partages
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <DownloadSimple className="h-3.5 w-3.5 text-emerald-500" />
              Clics App / APK
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{funnel?.download_clicks ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {funnel?.share_clicks ?? 0} clics partage
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <UserPlus className="h-3.5 w-3.5 text-indigo-500" />
              Inscriptions
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{funnel?.signups ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Sur {days} derniers jours
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Sparkle className="h-3.5 w-3.5 text-amber-500" />
              Activés (1er cours)
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{funnel?.activated_first_gen ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {funnel?.activation_rate ?? 0}% d&apos;activation
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <TrendUp className="h-3.5 w-3.5 text-violet-500" />
              Étudiants actifs (7j)
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{funnel?.active_7d_students ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Sessions mises à jour
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Gift className="h-3.5 w-3.5 text-rose-500" />
              Parrainages validés
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{referrals?.rewarded_referrals ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {referrals?.total_bonus_generations_granted ?? 0} générations bonus
          </CardContent>
        </Card>
      </div>

      {/* Create Ambassador + Channel Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4 text-emerald-500" />
              Nouvel Ambassadeur / Influenceur
            </CardTitle>
            <CardDescription>
              Crée un code dédié pour chaque ami influent ou ambassadeur campus afin de suivre ses visites, téléchargements et inscrits actifs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreateAmbassador(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="amb-name">Nom affiché</Label>
                <Input
                  id="amb-name"
                  placeholder="Ex : Sarah M."
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amb-code">Code unique (?ref=...)</Label>
                <Input
                  id="amb-code"
                  placeholder="Ex : SARAH237"
                  value={form.code}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                    }))
                  }
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amb-channel">Réseau principal</Label>
                <select
                  id="amb-channel"
                  value={form.channel}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      channel: e.target.value as AdminAmbassadorItem["channel"],
                    }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {CHANNELS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amb-handle">Compte / Handle (optionnel)</Label>
                <Input
                  id="amb-handle"
                  placeholder="Ex : @sarah_study"
                  value={form.handle}
                  onChange={(e) => setForm((prev) => ({ ...prev, handle: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amb-campus">Université / Campus</Label>
                <Input
                  id="amb-campus"
                  placeholder="Ex : Université de Douala / IUT"
                  value={form.campus}
                  onChange={(e) => setForm((prev) => ({ ...prev, campus: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amb-city">Ville</Label>
                <Input
                  id="amb-city"
                  placeholder="Douala, Yaoundé..."
                  value={form.city}
                  onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                />
              </div>

              <div className="sm:col-span-2 flex justify-end pt-1">
                <Button type="submit" disabled={submitting}>
                  <Plus className="h-4 w-4 mr-1.5" />
                  {submitting ? "Création..." : "Créer l'ambassadeur & générer le lien"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Platforms & Sources */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <DeviceMobile className="h-4 w-4 text-primary" />
              Sources & Plateformes
            </CardTitle>
            <CardDescription>Répartition des inscriptions ({days}j)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Plateformes
              </p>
              {(data?.platforms ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucune donnée plateforme sur cette période.</p>
              ) : (
                <div className="space-y-1.5">
                  {(data?.platforms ?? []).map((p) => (
                    <div key={p.platform} className="flex items-center justify-between text-xs">
                      <span className="font-medium capitalize">{p.platform.replace("_", " ")}</span>
                      <Badge variant="secondary">{p.count}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Canaux (UTM / Ref)
              </p>
              {(data?.sources ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucun canal enregistré.</p>
              ) : (
                <div className="space-y-1.5">
                  {(data?.sources ?? []).map((s) => (
                    <div key={s.source} className="flex items-center justify-between text-xs">
                      <span className="font-medium">{s.source}</span>
                      <Badge variant="outline">{s.count}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Ambassadors Leaderboard Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <UsersThree className="h-5 w-5 text-emerald-500" />
            Programme Campus Ambassadors ({ambassadors.length})
          </CardTitle>
          <CardDescription>
            Copie le lien tracké d&apos;un ambassadeur et suis en temps réel ses clics, inscriptions et étudiants réellement activés.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ambassadors.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">
              Aucun ambassadeur créé pour l&apos;instant. Ajoute ton premier ami influent ci-dessus !
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-3 pr-4 font-medium">Ambassadeur</th>
                    <th className="pb-3 px-3 font-medium">Canal / Campus</th>
                    <th className="pb-3 px-3 font-medium text-right">Visites</th>
                    <th className="pb-3 px-3 font-medium text-right">Clics APK</th>
                    <th className="pb-3 px-3 font-medium text-right">Inscrits</th>
                    <th className="pb-3 px-3 font-medium text-right">Activés</th>
                    <th className="pb-3 pl-3 font-medium text-right">Liens & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {ambassadors.map((amb) => (
                    <tr key={amb.id} className={!amb.is_active ? "opacity-60" : undefined}>
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold flex items-center gap-2">
                          <span>{amb.name}</span>
                          <Badge variant={amb.is_active ? "default" : "secondary"} className="font-mono text-[10px]">
                            {amb.code}
                          </Badge>
                        </div>
                        {amb.handle && (
                          <div className="text-xs text-muted-foreground mt-0.5">{amb.handle}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <Badge variant="outline" className="capitalize text-[11px]">
                          {amb.channel}
                        </Badge>
                        {(amb.campus || amb.city) && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {[amb.campus, amb.city].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono">{amb.stats.visits}</td>
                      <td className="py-3.5 px-3 text-right font-mono">{amb.stats.download_clicks}</td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold">{amb.stats.signups}</td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {amb.stats.activated}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{amb.stats.activation_rate}%</div>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void copyText(amb.tracked_url, `web-${amb.id}`)}
                            title="Copier le lien principal"
                          >
                            {copiedKey === `web-${amb.id}` ? (
                              <Check className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 mr-1" />
                            )}
                            Lien
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void copyText(amb.download_url, `dl-${amb.id}`)}
                            title="Copier le lien direct /download"
                          >
                            {copiedKey === `dl-${amb.id}` ? (
                              <Check className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                            ) : (
                              <DownloadSimple className="h-3.5 w-3.5 mr-1" />
                            )}
                            APK
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleToggleActive(amb)}
                            title={amb.is_active ? "Mettre en pause" : "Réactiver"}
                          >
                            {amb.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 text-emerald-500" />}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDelete(amb)}
                            title="Supprimer"
                          >
                            <Trash className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Top Organic Student Referrers */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShareNetwork className="h-4 w-4 text-emerald-500" />
            Top Parrains Étudiants (Candidats Ambassadeurs)
          </CardTitle>
          <CardDescription>
            Étudiants ayant activé le plus de camarades organiquement — parfaits à recruter comme Campus Ambassadors officiels.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(referrals?.top_referrers ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucun parrainage activé pour l&apos;instant. Dès qu&apos;un filleul génère son 1er cours, son parrain apparaît ici.
            </p>
          ) : (
            <div className="divide-y">
              {(referrals?.top_referrers ?? []).map((ref) => (
                <div key={ref.user_id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      <span>{ref.name}</span>
                      {ref.referral_code && (
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {ref.referral_code}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      @{ref.username}
                      {ref.university ? ` · ${ref.university}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {ref.activated_referrals} activé{ref.activated_referrals > 1 ? "s" : ""}
                    </div>
                    <div className="text-xs text-muted-foreground">+{ref.bonus_earned} générations</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
